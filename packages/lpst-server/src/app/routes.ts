// Every route of the API, with the paths, bodies and answers the sites, the
// backoffice and the Make scenario already use.
import { Clock, Config, Context, Effect, Option, Record, Redacted } from 'effect';
import { Mac } from 'effect/crypto';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { Announcements } from '#announcement/announcements.ts';
import { answered, asRecord, isJsonString, json, readJson, refuse } from '#app/http.ts';
import type { JsonObject, JsonResponseBody, JsonValue, RouteError } from '#app/http.ts';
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

/**
 * Set to `true` by the Cloudflare Worker entrypoint (`src/worker.ts`) where
 * Cloudflare's edge strips and sets `cf-connecting-ip` authoritatively.
 * Standalone/local servers leave this absent (`false`) so direct callers
 * cannot spoof `cf-connecting-ip`.
 */
export class TrustCloudflareEdge extends Context.Service<TrustCloudflareEdge, boolean>()(
  'lpst-server/app/TrustCloudflareEdge'
) {}

const queryOf = (request: Request): URLSearchParams =>
  new URL(request.url, 'http://localhost').searchParams;

const LOOPBACK = new Set(['127.0.0.1', '::1']);

const textEncoder = new TextEncoder();

const constantTimeHexEqual = (left: string, right: string): boolean =>
  Mac.timingSafeEqual(textEncoder.encode(left), textEncoder.encode(right));

export const PROXY_CLIENT_IP_HEADER = 'x-lpst-client-ip';
export const PROXY_CLIENT_IP_TS_HEADER = 'x-lpst-client-ip-ts';
export const PROXY_CLIENT_IP_SIG_HEADER = 'x-lpst-client-ip-sig';

const MAX_PROXY_SIGNATURE_SKEW_SECONDS = 60;
const HEX_SHA256_RE = /^[a-f0-9]{64}$/u;
const CLIENT_IP_RE = /^[0-9a-fA-F.:]+$/u;

const computeProxyIpSignature = async (
  clientIp: string,
  timestampSeconds: number,
  secret: string
): Promise<string> => {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { hash: 'SHA-256', name: 'HMAC' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    textEncoder.encode(`${timestampSeconds}.${clientIp}`)
  );

  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join(
    ''
  );
};

/**
 * Verifies an HMAC-authenticated visitor IP forwarded by our Cloudflare
 * Workers (`lpst-restaurant` / `lpst-housing`). Cloudflare overwrites
 * `cf-connecting-ip` on Worker-to-zone subrequests with the Worker egress IP;
 * verifying this signed triad preserves per-visitor budgets and Turnstile
 * `remoteip` without letting direct callers spoof client addresses.
 */
export const verifyForwardedClientIp = async (
  request: Request,
  secret: string,
  nowSeconds: number
): Promise<string | undefined> => {
  const normalizedSecret = secret.trim();

  if (normalizedSecret === '') {
    return undefined;
  }

  const clientIp = request.headers[PROXY_CLIENT_IP_HEADER]?.trim();
  const rawTimestamp = request.headers[PROXY_CLIENT_IP_TS_HEADER]?.trim();
  const signature = request.headers[PROXY_CLIENT_IP_SIG_HEADER]?.trim().toLowerCase();

  if (
    clientIp === undefined ||
    rawTimestamp === undefined ||
    signature === undefined ||
    clientIp.length === 0 ||
    clientIp.length > 45 ||
    !CLIENT_IP_RE.test(clientIp) ||
    !/^\d{1,12}$/u.test(rawTimestamp) ||
    !HEX_SHA256_RE.test(signature)
  ) {
    return undefined;
  }

  const timestampSeconds = Number(rawTimestamp);

  if (
    !Number.isSafeInteger(timestampSeconds) ||
    Math.abs(nowSeconds - timestampSeconds) > MAX_PROXY_SIGNATURE_SKEW_SECONDS
  ) {
    return undefined;
  }

  const expected = await computeProxyIpSignature(clientIp, timestampSeconds, normalizedSecret);

  return constantTimeHexEqual(signature, expected) ? clientIp.toLowerCase() : undefined;
};

/**
 * The visitor's address. On Cloudflare Workers (`trustCloudflareEdge: true`),
 * `cf-connecting-ip` is written authoritatively by Cloudflare's edge.
 * In standalone/local runs, `cf-connecting-ip` is trusted only behind a
 * loopback reverse proxy; otherwise the last `x-forwarded-for` peer or socket
 * remote address is used.
 */
export const peerAddressOf = (request: Request, trustCloudflareEdge = false): string => {
  if (trustCloudflareEdge) {
    const cfIp = request.headers['cf-connecting-ip']?.trim();

    if (cfIp !== undefined && cfIp !== '') {
      return cfIp;
    }
  }

  const forwardedParts = request.headers['x-forwarded-for']
    ?.split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
  const peer = forwardedParts?.at(-1);
  const viaLoopback = peer !== undefined && LOOPBACK.has(peer);
  const loopbackCfIp = viaLoopback ? request.headers['cf-connecting-ip']?.trim() : undefined;

  return (
    (loopbackCfIp !== undefined && loopbackCfIp !== '' ? loopbackCfIp : undefined) ??
    peer ??
    Option.getOrElse(request.remoteAddress, () => 'unknown')
  );
};

/** The header Better Auth reads the visitor's address from: set here, never by the visitor. */
export const VISITOR_HEADER = 'x-lpst-visitor';

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const PDF_MAGIC_PREFIX = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

const hasPdfMagic = (bytes: Uint8Array): boolean =>
  bytes.byteLength >= PDF_MAGIC_PREFIX.length &&
  PDF_MAGIC_PREFIX.every((byte, index) => bytes[index] === byte);

const readPublishedFlag = (value: JsonValue | File | null | undefined) =>
  value === undefined || value === null ? undefined : value === 'true' || value === true;

const decodeNamePart = (value: JsonValue | undefined) =>
  decodeName(isJsonString(value) ? value : '');

/** The PDF and the published flag of a menu upload (multipart or JSON). */
const readMenuChange = (request: Request) =>
  Effect.gen(function* readMenuChange() {
    if (!(request.headers['content-type'] ?? '').toLowerCase().startsWith('multipart/')) {
      const payload = yield* readJson(request);
      const body = asRecord(payload);

      return { isActive: readPublishedFlag(body['isActive']), pdf: undefined };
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
      return { isActive: readPublishedFlag(form.get('isActive')), pdf: undefined };
    }

    if (file.type !== 'application/pdf') {
      return yield* refuse(400, { error: 'Only PDF files are allowed' });
    }

    if (file.size > MAX_PDF_BYTES) {
      return yield* refuse(413, { error: 'The PDF exceeds 10 MB' });
    }

    const buffer = yield* Effect.promise(() => file.arrayBuffer());
    const bytes = new Uint8Array(buffer);

    if (!hasPdfMagic(bytes)) {
      return yield* refuse(400, { error: 'Only PDF files are allowed' });
    }

    return {
      isActive: readPublishedFlag(form.get('isActive')),
      pdf: bytes,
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

const IMMUTABLE_MENU_KEY_RE = /^menus\/[a-z0-9_-]+\/\d{10,}\.pdf$/u;

const pdfCacheControl = (key: string): string =>
  IMMUTABLE_MENU_KEY_RE.test(key) ? 'public, max-age=31536000, immutable' : 'public, max-age=60';

const pdfHeaders = (key: string, file: StoredFile) => {
  const entries: [string, string][] = [
    ['accept-ranges', 'bytes'],
    ['cache-control', pdfCacheControl(key)],
    ['content-disposition', 'inline'],
    ['content-type', 'application/pdf'],
  ];

  if (file.contentLength !== undefined) {
    entries.push(['content-length', String(file.contentLength)]);
  }

  if (file.contentRange !== undefined) {
    entries.push(['content-range', file.contentRange]);
  }

  if (file.etag !== undefined) {
    entries.push(['etag', file.etag]);
  }

  if (file.lastModified !== undefined) {
    entries.push(['last-modified', file.lastModified.toUTCString()]);
  }

  return Record.fromEntries(entries);
};

const pdfNotModifiedHeaders = (key: string, file: StoredFile) => {
  const entries: [string, string][] = [
    ['accept-ranges', 'bytes'],
    ['cache-control', pdfCacheControl(key)],
  ];

  if (file.etag !== undefined) {
    entries.push(['etag', file.etag]);
  }

  if (file.lastModified !== undefined) {
    entries.push(['last-modified', file.lastModified.toUTCString()]);
  }

  return Record.fromEntries(entries);
};

// RFC 9110 §8.8.3.2 weak comparison: strip optional `W/` prefix on either side.
const stripWeakEtagPrefix = (etag: string): string =>
  etag.startsWith('W/') || etag.startsWith('w/') ? etag.slice(2) : etag;

// The reader's copy is current: its ETag matches (weak comparison), or
// (without one) it is no older than the file.
const isFresh = (request: Request, file: StoredFile): boolean => {
  const tags = request.headers['if-none-match'];

  if (tags !== undefined) {
    if (file.etag === undefined) {
      return false;
    }

    const current = stripWeakEtagPrefix(file.etag.trim());

    return tags.split(',').some((tag) => {
      const candidate = tag.trim();

      return candidate === '*' || stripWeakEtagPrefix(candidate) === current;
    });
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
    const trustEdgeOption = yield* Effect.serviceOption(TrustCloudflareEdge);
    const trustCloudflareEdge = Option.getOrElse(trustEdgeOption, () => false);
    const giftCardKey = yield* Config.option(Config.Redacted('GIFT_CARD_API_KEY'));
    const rawProxyTrustSecret = yield* Config.option(Config.Redacted('PROXY_TRUST_SECRET'));
    const proxyTrustSecret = Option.filter(
      rawProxyTrustSecret,
      (value) => Redacted.value(value).trim() !== ''
    );

    const resolveAddress = (request: Request): Effect.Effect<string> =>
      Option.match(proxyTrustSecret, {
        onNone: () => Effect.succeed(peerAddressOf(request, trustCloudflareEdge)),
        onSome: (secret) =>
          Effect.gen(function* resolveSignedAddress() {
            const nowMs = yield* Clock.currentTimeMillis;
            const nowSeconds = Math.floor(nowMs / 1000);
            const secretValue = Redacted.value(secret).trim();
            const hasSignedHeader =
              request.headers[PROXY_CLIENT_IP_SIG_HEADER] !== undefined ||
              request.headers[PROXY_CLIENT_IP_HEADER] !== undefined;

            if (hasSignedHeader) {
              const verified = yield* Effect.promise(() =>
                verifyForwardedClientIp(request, secretValue, nowSeconds)
              );

              if (verified !== undefined) {
                return verified;
              }

              yield* Effect.logWarning(
                'Rejected forwarded client IP signature; falling back to peer address'
              );
            }

            return peerAddressOf(request, trustCloudflareEdge);
          }),
      });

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
      submit: (body: JsonObject) => Effect.Effect<JsonResponseBody, RouteError>
    ) =>
      route('POST', path, (request) =>
        Effect.gen(function* submitted() {
          const payload = yield* readJson(request);
          const { turnstileToken, ...body } = asRecord(payload);
          const address = yield* resolveAddress(request);

          yield* turnstile.check(turnstileToken, address);
          yield* limit.admit(name, body, address);

          const result = yield* submit(body);

          return json(result, 201);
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
        const forwarded = new globalThis.Request(url.href, web);
        const visitorAddress = yield* resolveAddress(request);

        forwarded.headers.set(VISITOR_HEADER, visitorAddress);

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

        const page = yield* bookings.list({
          pageNumber: Number(query.get('pageNumber') ?? 1),
          pageSize: Number(query.get('pageSize') ?? 10),
        });

        return json(page);
      })
    );

    yield* route('GET', '/booking/export/emails', (request) =>
      Effect.gen(function* exportEmails() {
        yield* auth.admin(request);

        const csv = yield* bookings.exportEmails;

        return HttpServerResponse.text(csv, {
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
        }).pipe(Effect.orElseSucceed(() => ''));

        if (!isMenuKey(key)) {
          return bare(404, cors);
        }

        // If-Range needs a validator this server does not check: the whole
        // current PDF is sent rather than a range of a newer one.
        const range =
          head || request.headers['if-range'] !== undefined ? undefined : request.headers['range'];

        const hasConditionalValidator =
          request.headers['if-none-match'] !== undefined ||
          request.headers['if-modified-since'] !== undefined;

        const handleStorageError = (error: {
          readonly contentRange?: string | undefined;
          readonly status: number | undefined;
        }) => {
          if (error.status === 404) {
            return Effect.succeed(bare(404, cors));
          }

          if (error.status === 416) {
            const rangeHeaders =
              error.contentRange === undefined
                ? cors
                : { ...cors, 'content-range': error.contentRange };

            return Effect.succeed(bare(416, rangeHeaders));
          }

          return Effect.logWarning('Menu PDF storage read failed').pipe(Effect.as(bare(502, cors)));
        };

        // Per RFC 9110 §13.2.2, conditional validators are evaluated before
        // Range so a fresh client gets a clean 304 without a Range read or 416.
        if (!head && range !== undefined && hasConditionalValidator) {
          const headResult = yield* storage.get(key, { head: true }).pipe(
            Effect.map((meta) =>
              isFresh(request, meta)
                ? bare(304, { ...cors, ...pdfNotModifiedHeaders(key, meta) })
                : null
            ),
            Effect.catch(handleStorageError)
          );

          if (headResult !== null) {
            return headResult;
          }
        }

        if (range !== undefined && !isByteRange(range)) {
          return bare(416, cors);
        }

        return yield* storage.get(key, { head, range }).pipe(
          Effect.map((file) => {
            if (isFresh(request, file)) {
              void file.body?.cancel();

              return bare(304, { ...cors, ...pdfNotModifiedHeaders(key, file) });
            }

            const headers = { ...cors, ...pdfHeaders(key, file) };

            return head || file.body === undefined
              ? bare(file.contentRange === undefined ? 200 : 206, headers)
              : HttpServerResponse.fromWeb(
                  new Response(file.body, {
                    headers,
                    status: file.contentRange === undefined ? 200 : 206,
                  })
                );
          }),
          Effect.catch(handleStorageError)
        );
      })
    );

    yield* route('GET', '/menu', (request) =>
      Effect.gen(function* allMenus() {
        yield* auth.admin(request);

        const all = yield* menus.all;

        return json(all);
      })
    );

    yield* route('GET', '/menu/public', () =>
      Effect.map(menus.published, (published) => json(published))
    );

    yield* route('GET', '/menu/public/:type', () =>
      Effect.gen(function* publicMenu() {
        const { type } = yield* HttpRouter.params;
        const found = yield* menus.publishedOf(type ?? '');

        return json(found);
      })
    );

    yield* route('PUT', '/menu/:type', (request) =>
      Effect.gen(function* saveMenu() {
        yield* auth.admin(request);

        const { type } = yield* HttpRouter.params;
        const change = yield* readMenuChange(request);
        const saved = yield* menus.save(type ?? '', change);

        return json(saved);
      })
    );

    yield* route('PATCH', '/menu/:type/toggle', (request) =>
      Effect.gen(function* toggleMenu() {
        yield* auth.admin(request);

        const { type } = yield* HttpRouter.params;
        const toggled = yield* menus.toggle(type ?? '');

        return json(toggled);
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

        const current = yield* announcements.current;

        return json(
          current ?? {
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

        const payload = yield* readJson(request, 1024 * 1024);
        const saved = yield* announcements.save(asRecord(payload));

        return json(saved);
      })
    );

    yield* route('PATCH', '/announcement/toggle', (request) =>
      Effect.gen(function* toggleAnnouncement() {
        yield* auth.admin(request);

        const toggled = yield* announcements.toggle;

        return json(toggled);
      })
    );

    yield* route('GET', '/blocked-dates', (request) =>
      Effect.map(blockedDates.list(Object.fromEntries(queryOf(request))), (found) => json(found))
    );

    yield* route('POST', '/blocked-dates', (request) =>
      Effect.gen(function* blockDates() {
        yield* auth.admin(request);

        const payload = yield* readJson(request);
        const blocked = yield* blockedDates.block(asRecord(payload));

        return json(blocked, 201);
      })
    );

    yield* route('DELETE', '/blocked-dates/:date', (request) =>
      Effect.gen(function* unblockDate() {
        yield* auth.admin(request);

        const { date } = yield* HttpRouter.params;
        const unblocked = yield* blockedDates.unblock(date ?? '');

        return json(unblocked);
      })
    );

    yield* route('GET', '/gift-card/analytics', (request) =>
      Effect.gen(function* giftCardAnalytics() {
        yield* auth.admin(request);

        const analytics = yield* giftCards.analytics(Object.fromEntries(queryOf(request)));

        return json(analytics);
      })
    );

    // Make's fulfilment call, authenticated by a dedicated key before its
    // body is read. Without a valid key configured, it is off (503).
    yield* route('POST', '/gift-card', (request) =>
      Effect.gen(function* issueGiftCard() {
        const key = Option.match(giftCardKey, {
          onNone: () => '',
          onSome: (secret) => Redacted.value(secret).trim(),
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

        if (token === undefined || !constantTimeHexEqual(token, key)) {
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

        const issued = yield* giftCards.issue(asRecord(body));

        return json(issued, 201);
      })
    );

    // A helper for the Make scenario: PayPal's Latin-1 names, made readable.
    yield* route('POST', '/make/decode-name', (request) =>
      Effect.gen(function* decodeNames() {
        const payload = yield* readJson(request);
        const body = asRecord(payload);

        const firstName = decodeNamePart(body['firstName']);
        const lastName = decodeNamePart(body['lastName']);

        return json({
          firstName,
          fullName: `${firstName} ${lastName}`.trim(),
          lastName,
        });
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
  })
);
