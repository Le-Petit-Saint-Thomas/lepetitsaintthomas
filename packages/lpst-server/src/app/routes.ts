// Every route of the API, with the paths, bodies and answers the sites, the
// backoffice and the Make scenario already use.
import { timingSafeEqual } from 'node:crypto';

import { Config, Effect, Option, Redacted } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { Announcements } from '#announcement/announcements.ts';
import { answered, asRecord, json, readJson, refuse } from '#app/http.ts';
import type { RouteError } from '#app/http.ts';
import { Auth } from '#auth/auth.ts';
import { authBasePath, googleCallbackPath, legacyGoogleCallbackPath } from '#auth/options.ts';
import { BlockedDates } from '#blocked-dates/blocked-dates.ts';
import { Bookings } from '#booking/bookings.ts';
import { Messages } from '#contact/messages.ts';
import { decodeName, GiftCards } from '#gift-card/gift-cards.ts';
import { Menus } from '#menu/menus.ts';
import { isByteRange, isMenuKey } from '#menu/object-key.ts';
import { Storage } from '#storage/storage.ts';
import type { StoredFile } from '#storage/storage.ts';
import { SubmissionLimit } from '#submissions/limit.ts';
import type { Form } from '#submissions/limit.ts';
import { Turnstile } from '#submissions/turnstile.ts';

type Request = HttpServerRequest.HttpServerRequest;

const queryOf = (request: Request): URLSearchParams =>
  new URL(request.url, 'http://localhost').searchParams;

const LOOPBACK = new Set(['127.0.0.1', '::1']);

/**
 * The visitor's address. Caddy writes the peer it saw as the last
 * `x-forwarded-for` entry, whatever the visitor sent. When that peer is the
 * server itself, the request came through Cloudflare's tunnel, and only then
 * is Cloudflare's own header believed: a visitor reaching Caddy directly
 * cannot make the peer a loopback address.
 */
export const addressOf = (request: Request): string => {
  const peer = request.headers['x-forwarded-for']?.split(',').at(-1)?.trim();
  const viaTunnel = peer !== undefined && LOOPBACK.has(peer);

  return (
    (viaTunnel ? request.headers['cf-connecting-ip']?.trim() : undefined) ??
    peer ??
    Option.getOrElse(request.remoteAddress, () => 'unknown')
  );
};

/** The header Better Auth reads the visitor's address from: set here, never by the visitor. */
export const VISITOR_HEADER = 'x-lpst-visitor';

const MAX_PDF_BYTES = 10 * 1024 * 1024;

/** The PDF and the published flag of a menu upload (multipart or JSON). */
const readMenuChange = (request: Request) =>
  Effect.gen(function* readMenuChange() {
    const published = (value: unknown) =>
      value === undefined || value === null ? undefined : value === 'true' || value === true;

    if (!(request.headers['content-type'] ?? '').startsWith('multipart/')) {
      const body = asRecord(yield* readJson(request));

      return { isActive: published(body['isActive']), pdf: undefined };
    }

    // The form's own overhead is small beside the file's limit.
    if (Number(request.headers['content-length'] ?? 0) > MAX_PDF_BYTES + 65_536) {
      return yield* refuse(413, { error: 'The PDF exceeds 10 MB' });
    }

    const unreadable = refuse(400, { error: 'Unreadable upload' });

    const web = yield* HttpServerRequest.toWeb(request).pipe(Effect.mapError(() => unreadable));

    const form = yield* Effect.tryPromise({
      catch: () => unreadable,
      try: () => web.formData(),
    });

    const file = form.get('pdf');

    if (!(file instanceof File)) {
      return { isActive: published(form.get('isActive')), pdf: undefined };
    }

    if (file.type !== 'application/pdf') {
      return yield* refuse(400, { error: 'Only PDF files are allowed' });
    }

    if (file.size > MAX_PDF_BYTES) {
      return yield* refuse(413, { error: 'The PDF exceeds 10 MB' });
    }

    return {
      isActive: published(form.get('isActive')),
      pdf: new Uint8Array(yield* Effect.promise(() => file.arrayBuffer())),
    };
  });

const PDF_ORIGINS: ReadonlySet<string> = new Set([
  'https://lepetitsaintthomas.com',
  'https://www.lepetitsaintthomas.com',
  'https://admin.lepetitsaintthomas.com',
  'https://leclosdupetitsaintthomas.com',
  'https://www.leclosdupetitsaintthomas.com',
]);

// Menu PDFs are public and read without credentials: they carry their own
// CORS answer, with the range and cache headers a PDF reader needs.
const pdfCors = (request: Request): Record<string, string> => {
  const { origin } = request.headers;

  return origin !== undefined && PDF_ORIGINS.has(origin)
    ? {
        'access-control-allow-origin': origin,
        'access-control-expose-headers':
          'Accept-Ranges, Content-Range, Content-Length, ETag, Last-Modified',
        vary: 'Origin',
      }
    : { vary: 'Origin' };
};

const pdfHeaders = (file: StoredFile): Record<string, string> => ({
  'accept-ranges': 'bytes',
  'cache-control': 'public, max-age=60',
  'content-disposition': 'inline',
  'content-type': 'application/pdf',
  ...(file.contentLength === undefined ? {} : { 'content-length': String(file.contentLength) }),
  ...(file.contentRange === undefined ? {} : { 'content-range': file.contentRange }),
  ...(file.etag === undefined ? {} : { etag: file.etag }),
  ...(file.lastModified === undefined ? {} : { 'last-modified': file.lastModified.toUTCString() }),
});

// The reader's copy is current: its ETag matches, or (without one) it is
// no older than the file.
const isFresh = (request: Request, file: StoredFile): boolean => {
  const tags = request.headers['if-none-match'];

  if (tags !== undefined) {
    return (
      file.etag !== undefined &&
      tags.split(',').some((tag) => {
        const candidate = tag.trim();

        return candidate === '*' || candidate === file.etag;
      })
    );
  }

  const since = Date.parse(request.headers['if-modified-since'] ?? '');

  return (
    file.lastModified !== undefined &&
    !Number.isNaN(since) &&
    Math.floor(file.lastModified.getTime() / 1000) * 1000 <= since
  );
};

const bare = (status: number, headers: Record<string, string> = {}) =>
  HttpServerResponse.empty({ headers, status });

export const RoutesLive = HttpRouter.use(
  Effect.fn(function* routes(router) {
    const auth = yield* Auth;
    const bookings = yield* Bookings;
    const messages = yield* Messages;
    const menus = yield* Menus;
    const announcements = yield* Announcements;
    const blockedDates = yield* BlockedDates;
    const giftCards = yield* GiftCards;
    const storage = yield* Storage;
    const limit = yield* SubmissionLimit;
    const turnstile = yield* Turnstile;
    const giftCardKey = yield* Config.option(Config.Redacted('GIFT_CARD_API_KEY'));

    const route = (
      method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | '*',
      path: `/${string}`,
      handler: (
        request: Request
      ) => Effect.Effect<
        HttpServerResponse.HttpServerResponse,
        RouteError,
        HttpRouter.RouteContext | HttpServerRequest.ParsedSearchParams
      >
    ) => router.add(method, path, (request) => answered(handler(request)));

    /**
     * A public form: past the bot check, admitted by the shared budget, then
     * handled. The check comes first, so a bot without a token spends none
     * of the budget real visitors share.
     */
    const form = (
      path: `/${string}`,
      name: Form,
      submit: (body: Record<string, unknown>) => Effect.Effect<unknown, RouteError>
    ) =>
      route('POST', path, (request) =>
        Effect.gen(function* submitted() {
          const { turnstileToken, ...body } = asRecord(yield* readJson(request));
          const address = addressOf(request);

          yield* turnstile.check(turnstileToken, address);
          yield* limit.admit(name, body, address);

          return json(yield* submit(body), 201);
        })
      );

    yield* route('GET', '/health', () => Effect.succeed(HttpServerResponse.text('OK')));

    // Better Auth: sign-in, callbacks, session, passkeys, sign-out.
    yield* route('*', `${authBasePath}/*`, (request) =>
      Effect.gen(function* authenticate() {
        const web = yield* HttpServerRequest.toWeb(request).pipe(
          Effect.mapError(() => refuse(400, { error: 'Unreadable request' }))
        );

        const url = new URL(web.url);

        if (url.pathname === legacyGoogleCallbackPath) {
          url.pathname = googleCallbackPath;
        }

        // Better Auth limits attempts per visitor: it is told the address
        // this server trusts, in a header no visitor can set.
        const forwarded = new globalThis.Request(url.href, web as RequestInit);

        forwarded.headers.set(VISITOR_HEADER, addressOf(request));

        const answer = yield* Effect.promise(() => auth.handle(forwarded));

        return HttpServerResponse.fromWeb(answer);
      })
    );

    yield* form('/booking', 'booking', bookings.request);
    yield* form('/contact', 'contact', messages.contact);
    yield* form('/newsletterSubscription', 'newsletter', messages.subscribe);

    yield* route('GET', '/booking', (request) =>
      Effect.gen(function* listBookings() {
        yield* auth.admin(request);

        const query = queryOf(request);

        return json(
          yield* bookings.list({
            pageNumber: Number(query.get('pageNumber') ?? 1),
            pageSize: Number(query.get('pageSize') ?? 10),
          })
        );
      })
    );

    yield* route('GET', '/booking/export/emails', (request) =>
      Effect.gen(function* exportEmails() {
        yield* auth.admin(request);

        return HttpServerResponse.text(yield* bookings.exportEmails, {
          contentType: 'text/csv',
          headers: {
            'content-disposition': 'attachment; filename="booking-emails.csv"',
          },
        });
      })
    );

    // Menu PDFs, public and read-only, straight from the private bucket.
    yield* route('*', '/menu/files/*', (request) =>
      Effect.gen(function* menuFile() {
        const cors = pdfCors(request);

        if (request.method === 'OPTIONS') {
          return bare(204, {
            ...cors,
            'access-control-allow-headers': 'Range, If-Range, If-None-Match, If-Modified-Since',
            'access-control-allow-methods': 'GET, HEAD',
            'access-control-max-age': '3600',
          });
        }

        const head = request.method === 'HEAD';

        if (!head && request.method !== 'GET') {
          return bare(405, { ...cors, allow: 'GET, HEAD, OPTIONS' });
        }

        // The key is decoded once, here: a literal percent sequence in a
        // key stays, and a malformed one is not a file.
        const raw = (request.url.split('?')[0] ?? '').slice('/menu/files/'.length);

        const key = yield* Effect.try({
          catch: () => refuse(404, {}),
          try: () => decodeURIComponent(raw),
        }).pipe(Effect.catch(() => Effect.succeed('')));

        if (!isMenuKey(key)) {
          return bare(404, cors);
        }

        // If-Range needs a validator this server does not check: the whole
        // current PDF is sent rather than a range of a newer one.
        const range =
          head || request.headers['if-range'] !== undefined ? undefined : request.headers['range'];

        if (range !== undefined && !isByteRange(range)) {
          return bare(416, cors);
        }

        return yield* storage.get(key, { head, range }).pipe(
          Effect.map((file) => {
            const headers = { ...cors, ...pdfHeaders(file) };

            if (isFresh(request, file)) {
              void file.body?.cancel();

              return bare(304, headers);
            }

            return head || file.body === undefined
              ? bare(file.contentRange === undefined ? 200 : 206, headers)
              : HttpServerResponse.fromWeb(
                  new Response(file.body, {
                    headers,
                    status: file.contentRange === undefined ? 200 : 206,
                  })
                );
          }),
          Effect.catch((error) =>
            error.status === 404 || error.status === 416
              ? Effect.succeed(bare(error.status, cors))
              : Effect.logWarning('Menu PDF storage read failed').pipe(Effect.as(bare(502, cors)))
          )
        );
      })
    );

    yield* route('GET', '/menu', (request) =>
      Effect.gen(function* allMenus() {
        yield* auth.admin(request);

        return json(yield* menus.all);
      })
    );

    yield* route('GET', '/menu/public', () =>
      Effect.map(menus.published, (published) => json(published))
    );

    yield* route('GET', '/menu/public/:type', () =>
      Effect.gen(function* publicMenu() {
        const { type } = yield* HttpRouter.params;

        return json(yield* menus.publishedOf(type ?? ''));
      })
    );

    yield* route('PUT', '/menu/:type', (request) =>
      Effect.gen(function* saveMenu() {
        yield* auth.admin(request);

        const { type } = yield* HttpRouter.params;

        return json(yield* menus.save(type ?? '', yield* readMenuChange(request)));
      })
    );

    yield* route('PATCH', '/menu/:type/toggle', (request) =>
      Effect.gen(function* toggleMenu() {
        yield* auth.admin(request);

        const { type } = yield* HttpRouter.params;

        return json(yield* menus.toggle(type ?? ''));
      })
    );

    yield* route('DELETE', '/menu/:type', (request) =>
      Effect.gen(function* deleteMenu() {
        yield* auth.admin(request);

        const { type } = yield* HttpRouter.params;

        yield* menus.remove(type ?? '');

        return json({ success: true });
      })
    );

    yield* route('GET', '/announcement/public', () =>
      Effect.map(announcements.published, (published) =>
        json(
          published === undefined
            ? { active: false }
            : {
                active: true,
                content: published.content,
                title: published.title,
              }
        )
      )
    );

    yield* route('GET', '/announcement', (request) =>
      Effect.gen(function* currentAnnouncement() {
        yield* auth.admin(request);

        return json(
          (yield* announcements.current) ?? {
            content: '',
            id: null,
            isActive: false,
            title: '',
          }
        );
      })
    );

    yield* route('PUT', '/announcement', (request) =>
      Effect.gen(function* saveAnnouncement() {
        yield* auth.admin(request);

        return json(yield* announcements.save(asRecord(yield* readJson(request, 1024 * 1024))));
      })
    );

    yield* route('PATCH', '/announcement/toggle', (request) =>
      Effect.gen(function* toggleAnnouncement() {
        yield* auth.admin(request);

        return json(yield* announcements.toggle);
      })
    );

    yield* route('GET', '/blocked-dates', (request) =>
      Effect.map(blockedDates.list(Object.fromEntries(queryOf(request))), (found) => json(found))
    );

    yield* route('POST', '/blocked-dates', (request) =>
      Effect.gen(function* blockDates() {
        yield* auth.admin(request);

        return json(yield* blockedDates.block(asRecord(yield* readJson(request))), 201);
      })
    );

    yield* route('DELETE', '/blocked-dates/:date', (request) =>
      Effect.gen(function* unblockDate() {
        yield* auth.admin(request);

        const { date } = yield* HttpRouter.params;

        return json(yield* blockedDates.unblock(date ?? ''));
      })
    );

    yield* route('GET', '/gift-card/analytics', (request) =>
      Effect.gen(function* giftCardAnalytics() {
        yield* auth.admin(request);

        return json(yield* giftCards.analytics(Object.fromEntries(queryOf(request))));
      })
    );

    // Make's fulfilment call, authenticated by a dedicated key before its
    // body is read. Without a valid key configured, it is off (503).
    yield* route('POST', '/gift-card', (request) =>
      Effect.gen(function* issueGiftCard() {
        const key = Option.match(giftCardKey, {
          onNone: () => '',
          onSome: Redacted.value,
        });

        if (!/^[a-f0-9]{64}$/u.test(key)) {
          return yield* refuse(503, {
            status: 503,
            title: 'Gift-card integration unavailable',
          });
        }

        const token = /^Bearer (?<token>[a-f0-9]{64})$/u.exec(
          request.headers['authorization'] ?? ''
        )?.groups?.['token'];

        if (
          token === undefined ||
          !timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(key, 'hex'))
        ) {
          return yield* refuse(
            401,
            { status: 401, title: 'Unauthorized' },
            { 'www-authenticate': 'Bearer' }
          );
        }

        const body = yield* readJson(request).pipe(
          Effect.mapError((refusal) =>
            refuse(refusal.status, {
              status: refusal.status,
              title: 'Invalid gift-card request body',
            })
          )
        );

        return json(yield* giftCards.issue(asRecord(body)), 201);
      })
    );

    // Anything else: the same JSON 404 as ever, through the edge like the rest.
    yield* route('*', '/*', () =>
      Effect.succeed(
        json(
          {
            status: 404,
            title: 'The specified resource was not found.',
            type: 'https://tools.ietf.org/html/rfc7231#section-6.5.4',
          },
          404
        )
      )
    );

    // A helper for the Make scenario: PayPal's Latin-1 names, made readable.
    yield* route('POST', '/make/decode-name', (request) =>
      Effect.gen(function* decodeNames() {
        const body = asRecord(yield* readJson(request));

        const part = (value: unknown) => decodeName(typeof value === 'string' ? value : '');

        const firstName = part(body['firstName']);
        const lastName = part(body['lastName']);

        return json({
          firstName,
          fullName: `${firstName} ${lastName}`.trim(),
          lastName,
        });
      })
    );
  })
);
