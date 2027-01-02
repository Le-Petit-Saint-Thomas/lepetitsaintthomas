import { ConfigProvider, Duration, Effect, Exit, Layer, Option, Redacted } from 'effect';
import { HttpServerRequest } from 'effect/http';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import type { JsonObject, JsonValue } from '#app/http.ts';
import {
  peerAddressOf,
  PROXY_CLIENT_IP_HEADER,
  PROXY_CLIENT_IP_SIG_HEADER,
  PROXY_CLIENT_IP_TS_HEADER,
  verifyForwardedClientIp,
} from '#app/routes.ts';
import { SERVER_MAX_REQUEST_BODY_BYTES } from '#app/server.ts';
import { withMailTimeout } from '#mail/mailer.ts';
import { withStorageTimeout } from '#storage/storage.ts';
import {
  cloudflareSiteverify,
  SITEVERIFY_URL,
  Turnstile,
  TurnstileLive,
  TurnstileUnavailable,
} from '#submissions/turnstile.ts';
import type { Fetcher, SiteverifyRequest } from '#submissions/turnstile.ts';
import { ADMIN, post, startApp } from '#test/app.ts';
import type { TestApp } from '#test/app.ts';

interface BookingPageResponse {
  readonly bookings: readonly JsonObject[];
  readonly count: number;
}

interface ValidationErrorsResponse {
  readonly errors: readonly { readonly path: readonly string[] }[];
}

const isBookingPageResponse = (value: unknown): value is BookingPageResponse =>
  typeof value === 'object' &&
  value !== null &&
  'bookings' in value &&
  Array.isArray(value.bookings) &&
  'count' in value &&
  typeof value.count === 'number';

const isValidationErrorsResponse = (value: unknown): value is ValidationErrorsResponse =>
  typeof value === 'object' && value !== null && 'errors' in value && Array.isArray(value.errors);

const compareOptionalStrings = (left: string | undefined, right: string | undefined): number =>
  (left ?? '').localeCompare(right ?? '');

const sendFloodContact = (lastName: string) =>
  app.request(
    '/contact',
    post({
      email: 'flood@example.com',
      firstName: 'A',
      lastName,
      message: 'x',
    })
  );

const sendDirectVisitor = (index: number) =>
  app.request(
    '/newsletterSubscription',
    post(
      { email: `visitor-${index}@example.com` },
      {
        // Believed only when the request came through the tunnel.
        'cf-connecting-ip': `198.51.100.${index}`,
        'x-forwarded-for': '203.0.113.7',
      }
    )
  );

const sendTunneledVisitor = (index: number) =>
  app.request(
    '/newsletterSubscription',
    post(
      { email: `tunnel-${index}@example.com` },
      {
        'cf-connecting-ip': `198.51.100.${index}`,
        // The peer Caddy saw: cloudflared, on the server itself.
        'x-forwarded-for': '127.0.0.1',
      }
    )
  );

const askSiteverify = (fetcher: Fetcher, timeout?: number) =>
  Effect.runPromiseExit(
    cloudflareSiteverify(
      fetcher,
      timeout
    )({ remoteip: '203.0.113.9', response: 'the-token', secret: 'the-secret' })
  );

const siteverifyRefusal = (code: string) => () =>
  Promise.resolve(Response.json({ 'error-codes': [code], success: false }));

let app: TestApp;

beforeAll(async () => {
  app = await startApp();
});

afterAll(async () => {
  await app.dispose();
});

beforeEach(async () => {
  await app.reset();
  // A day later: every budget window has passed.
  app.advance(25 * 60 * 60 * 1000);
});

// Saturday 5 December 2026, 12:15 in Paris (CET, UTC+1).
const table = {
  arrivalDate: '2026-12-05T11:15:00.000Z',
  category: 'RESTAURANT',
  email: 'camille@example.com',
  firstName: 'camille',
  lastName: 'MARTIN',
  phone: '+33612345678',
  seats: 4,
};

test('a table request is recorded and both emails leave', async () => {
  const answer = await app.request('/booking', post(table));

  expect(answer.status).toBe(201);
  await expect(answer.json()).resolves.toEqual({ id: expect.any(String) });

  const mail = app.sentMail;

  expect(mail.map((message) => message.to).toSorted(compareOptionalStrings)).toEqual([
    'camille@example.com',
    'restaurant@example.test',
  ]);
  expect(mail.map((message) => message.email.subject)).toContain(
    'Le Petit Saint Thomas - Demande de réservation'
  );

  const listed = await app.request('/booking?pageSize=5', { headers: ADMIN });
  const page: unknown = await listed.json();

  if (!isBookingPageResponse(page)) {
    throw new Error('Expected booking page response');
  }

  expect(page.count).toBe(1);
  expect(page.bookings[0]).toMatchObject({
    arrivalDate: '2026-12-05T11:15:00.000Z',
    category: 'RESTAURANT',
    email: 'camille@example.com',
    seats: 4,
  });
});

test.each([
  ['a Monday', '2026-12-07T11:15:00.000Z'],
  ['between services', '2026-12-05T15:00:00.000Z'],
  ['a Sunday evening', '2026-12-06T18:30:00.000Z'],
])('a table outside a service is refused: %s', async (_when, arrivalDate) => {
  const answer = await app.request('/booking', post({ ...table, arrivalDate }));

  expect(answer.status).toBe(400);
  await expect(answer.json()).resolves.toMatchObject({
    errors: [
      {
        message: 'arrivalDate is outside the restaurant service hours',
        path: ['arrivalDate'],
      },
    ],
    status: 400,
  });
  expect(app.sentMail).toHaveLength(0);
});

test.each([
  ['Feb 31 rollover', '2026-02-31T11:15:00.000Z'],
  ['Apr 31 rollover', '2026-04-31T11:15:00.000Z'],
  ['24:00:00 rollover', '2026-12-05T24:00:00.000Z'],
])('a table with an impossible calendar date or time is refused: %s', async (_why, arrivalDate) => {
  const answer = await app.request('/booking', post({ ...table, arrivalDate }));

  expect(answer.status).toBe(400);
  expect(app.sentMail).toHaveLength(0);
});

test('a restaurant table on a blocked date is refused while catering stays open', async () => {
  const blocked = await app.request(
    '/blocked-dates',
    post({ date: '2026-12-05', reason: 'Privatisation' }, ADMIN)
  );

  expect(blocked.status).toBe(201);

  const refusedTable = await app.request('/booking', post(table));

  expect(refusedTable.status).toBe(400);
  await expect(refusedTable.json()).resolves.toMatchObject({
    errors: [{ message: 'arrivalDate is on a blocked date', path: ['arrivalDate'] }],
    status: 400,
  });
  expect(app.sentMail).toHaveLength(0);

  const allowedCatering = await app.request(
    '/booking',
    post({
      arrivalDate: '2026-12-05T11:15:00.000Z',
      category: 'CATERING',
      email: 'camille@example.com',
      eventLocation: 'Challans',
      firstName: 'Camille',
      lastName: 'Martin',
      phone: '+33612345678',
    })
  );

  expect(allowedCatering.status).toBe(201);
});

test('CR/LF and control characters in contact or booking identity fields fail 400 with zero emails sent', async () => {
  const contactInjected = await app.request(
    '/contact',
    post({
      email: 'camille@example.com',
      firstName: 'Camille\r\nBcc: victim@example.com',
      lastName: 'Martin',
      message: 'Bonjour',
    })
  );

  expect(contactInjected.status).toBe(400);

  const bookingInjected = await app.request(
    '/booking',
    post({
      ...table,
      firstName: 'Camille\nDupont',
    })
  );

  expect(bookingInjected.status).toBe(400);
  expect(app.sentMail).toHaveLength(0);
});

test('a catering quote needs neither a party nor a date', async () => {
  const answer = await app.request(
    '/booking',
    post({
      category: 'CATERING',
      email: 'camille@example.com',
      eventLocation: 'Challans',
      firstName: 'Camille',
      lastName: 'Martin',
      phone: '+33612345678',
    })
  );

  expect(answer.status).toBe(201);
  expect(app.sentMail.map((message) => message.email.subject)).toContain(
    'Le Petit Saint Thomas - Demande de devis traiteur'
  );
});

test('every invalid field is reported at once', async () => {
  const answer = await app.request(
    '/booking',
    post({ category: 'RESTAURANT', email: 'nope', phone: '12' })
  );

  const parsed: unknown = await answer.json();

  if (!isValidationErrorsResponse(parsed)) {
    throw new Error('Expected validation errors response');
  }

  expect(answer.status).toBe(400);
  expect(parsed.errors.map((issue) => issue.path[0]).toSorted(compareOptionalStrings)).toEqual([
    'arrivalDate',
    'email',
    'firstName',
    'lastName',
    'phone',
    'seats',
  ]);
});

test('the backoffice lists and exports bookings; visitors cannot', async () => {
  await app.request('/booking', post({ ...table, firstName: '=cmd()', lastName: 'A "B"' }));

  expect((await app.request('/booking')).status).toBe(401);
  expect((await app.request('/booking/export/emails')).status).toBe(401);

  const csv = await app.request('/booking/export/emails', { headers: ADMIN });

  expect(csv.headers.get('content-type')).toContain('text/csv');
  await expect(csv.text()).resolves.toBe(
    'email,firstName,lastName\n"camille@example.com","\'=cmd()","A ""B"""'
  );

  const refused = await app.request('/booking?pageSize=500', {
    headers: ADMIN,
  });

  expect(refused.status).toBe(400);
});

test('a contact message goes to the visitor and, with reply-to, to Le Clos', async () => {
  const answer = await app.request(
    '/contact',
    post({
      email: ' camille@example.com ',
      firstName: 'Camille',
      lastName: 'Martin',
      message: 'Bonjour',
      phone: '',
    })
  );

  expect(answer.status).toBe(201);
  await expect(answer.json()).resolves.toEqual({ success: true });

  const owners = app.sentMail.find((message) => message.to === 'clos@example.test');

  expect(owners?.replyTo).toBe('camille@example.com');
  expect(owners?.email.subject).toBe(
    'Le Clos du Petit Saint Thomas - Nouveau message de Camille Martin'
  );
});

test('a newsletter subscription is recorded and announced', async () => {
  const answer = await app.request(
    '/newsletterSubscription',
    post({ email: 'camille@example.com' })
  );

  expect(answer.status).toBe(201);
  expect(app.sentMail[0]?.email.subject).toBe(
    'Le Petit Saint Thomas - Nouvelle inscription à notre newsletter !'
  );

  const invalid = await app.request('/newsletterSubscription', post({ email: 'not-an-address' }));

  expect(invalid.status).toBe(400);
});

test('the same submission twice within fifteen minutes is refused', async () => {
  const body = post({ email: 'twice@example.com' });

  expect((await app.request('/newsletterSubscription', body)).status).toBe(201);

  const again = await app.request('/newsletterSubscription', body);

  expect(again.status).toBe(429);
  expect(again.headers.get('retry-after')).toBe('900');

  app.advance(15 * 60 * 1000);

  expect((await app.request('/newsletterSubscription', body)).status).toBe(201);
});

test('one recipient gets at most three submissions an hour', async () => {
  expect((await sendFloodContact('one')).status).toBe(201);
  expect((await sendFloodContact('two')).status).toBe(201);
  expect((await sendFloodContact('three')).status).toBe(201);
  expect((await sendFloodContact('four')).status).toBe(429);
});

test('a malformed or oversized body is refused before any work', async () => {
  const malformed = await app.request('/booking', {
    body: '{not json',
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });

  expect(malformed.status).toBe(400);

  const huge = await app.request('/contact', post({ message: 'x'.repeat(200 * 1024) }));

  expect(huge.status).toBe(413);
});

test('a visitor cannot dodge the per-address budget with a header of their own', async () => {
  for (let index = 0; index < 10; index += 1) {
    const admitted = await sendDirectVisitor(index);

    expect([index, admitted.status]).toEqual([index, 201]);
  }

  const refused = await sendDirectVisitor(10);

  expect(refused.status).toBe(429);
});

test('behind the tunnel, each visitor has their own budget', async () => {
  for (let index = 0; index < 12; index += 1) {
    const admitted = await sendTunneledVisitor(index);

    expect([index, admitted.status]).toEqual([index, 201]);
  }
});

test('a body sent in chunks is cut off at the limit too', async () => {
  const chunk = new TextEncoder().encode('x'.repeat(64 * 1024));

  const answer = await app.request('/contact', {
    body: new ReadableStream({
      pull(controller) {
        controller.enqueue(chunk);
      },
    }),
    duplex: 'half',
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });

  expect(answer.status).toBe(413);
});

test('an address with a display name is not an address', async () => {
  const answer = await app.request(
    '/newsletterSubscription',
    post({ email: 'Someone<victim@example.com>' })
  );

  expect(answer.status).toBe(400);
});

test('without a Turnstile key, a submission needs no token, and a stray one is ignored', async () => {
  const without = await app.request(
    '/newsletterSubscription',
    post({ email: 'no-key@example.com' })
  );

  expect(without.status).toBe(201);

  const stray = await app.request(
    '/newsletterSubscription',
    post({ email: 'stray@example.com', turnstileToken: 'anything' })
  );

  expect(stray.status).toBe(201);
});

const checkWith = (env: Record<string, string>, token: JsonValue | undefined) =>
  Effect.runPromiseExit(
    Effect.gen(function* checked() {
      const turnstile = yield* Turnstile;

      yield* turnstile.check(token, '203.0.113.7');
    }).pipe(
      Effect.provide(
        TurnstileLive.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env))))
      )
    )
  );

test('TURNSTILE_SECRET_KEY, unset or empty, turns the check off; set, it is on and trimmed', async () => {
  expect(Exit.isSuccess(await checkWith({}, undefined))).toBe(true);
  expect(Exit.isSuccess(await checkWith({ TURNSTILE_SECRET_KEY: '' }, undefined))).toBe(true);
  expect(Exit.isSuccess(await checkWith({ TURNSTILE_SECRET_KEY: '   \n' }, undefined))).toBe(true);
  expect(Exit.isSuccess(await checkWith({ TURNSTILE_SECRET_KEY: 'secret' }, undefined))).toBe(
    false
  );
  expect(Exit.isSuccess(await checkWith({ TURNSTILE_SECRET_KEY: ' secret\n' }, '   '))).toBe(false);
});

describe('with a Turnstile key', () => {
  let guarded: TestApp;
  const asked: SiteverifyRequest[] = [];

  beforeAll(async () => {
    guarded = await startApp({
      turnstile: Turnstile.layer(Option.some(Redacted.make('test-turnstile-secret')), (request) => {
        asked.push(request);

        if (request.response === 'cloudflare-is-down') {
          return Effect.fail(new TurnstileUnavailable({ cause: 'unreachable' }));
        }

        return Effect.succeed(request.response === 'good-token');
      }),
    });
  });

  afterAll(async () => {
    await guarded.dispose();
  });

  beforeEach(async () => {
    asked.length = 0;
    await guarded.reset();
    guarded.advance(25 * 60 * 60 * 1000);
  });

  const subscribe = (body: JsonObject) =>
    guarded.request(
      '/newsletterSubscription',
      post({ email: 'guarded@example.com', ...body }, { 'x-forwarded-for': '203.0.113.9' })
    );

  test('a submission without a token or with a whitespace token is refused, without asking Cloudflare', async () => {
    const answer = await subscribe({});

    expect(answer.status).toBe(403);
    await expect(answer.json()).resolves.toEqual({ status: 403, title: 'Bot check failed' });

    const blank = await subscribe({ turnstileToken: '   ' });

    expect(blank.status).toBe(403);
    expect(asked).toHaveLength(0);
    expect(guarded.sentMail).toHaveLength(0);
  });

  test.each(['/booking', '/contact', '/newsletterSubscription'])(
    '%s refuses a missing token',
    async (path) => {
      const answer = await guarded.request(path, post({ ...table }));

      expect(answer.status).toBe(403);
    }
  );

  test('a token Cloudflare rejects is refused', async () => {
    const answer = await subscribe({ turnstileToken: 'bad-token' });

    expect(answer.status).toBe(403);
    expect(asked).toEqual([
      { remoteip: '203.0.113.9', response: 'bad-token', secret: 'test-turnstile-secret' },
    ]);
  });

  test('a good token is accepted and the submission is handled as before', async () => {
    const answer = await guarded.request(
      '/booking',
      post({ ...table, turnstileToken: 'good-token' })
    );

    expect(answer.status).toBe(201);
    expect(asked.map((request) => request.response)).toEqual(['good-token']);
  });

  test('when Cloudflare cannot answer, the submission goes through', async () => {
    const answer = await subscribe({ turnstileToken: 'cloudflare-is-down' });

    expect(answer.status).toBe(201);
  });

  test('a refused bot spends none of the shared budget', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await subscribe({})).status).toBe(403);
    }

    expect((await subscribe({ turnstileToken: 'good-token' })).status).toBe(201);
  });
});

describe("Cloudflare's siteverify", () => {
  interface Seen {
    body?: string;
    url?: string;
  }

  const answering =
    (answer: () => Promise<Response>, seen: Seen = {}): Fetcher =>
    (url, init) => {
      seen.url = url;
      seen.body = init?.body instanceof URLSearchParams ? init.body.toString() : '';

      return answer();
    };

  test('posts the secret, the token and the address', async () => {
    const seen: Seen = {};

    const exit = await askSiteverify(
      answering(() => Promise.resolve(Response.json({ success: true })), seen)
    );

    expect(exit).toEqual(Exit.succeed(true));
    expect(seen.url).toBe(SITEVERIFY_URL);
    expect(Object.fromEntries(new URLSearchParams(seen.body))).toEqual({
      remoteip: '203.0.113.9',
      response: 'the-token',
      secret: 'the-secret',
    });
  });

  test('a token Cloudflare refuses is a no', async () => {
    const exit = await askSiteverify(answering(siteverifyRefusal('invalid-input-response')));

    expect(exit).toEqual(Exit.succeed(false));
  });

  test.each([
    ['Cloudflare failing', siteverifyRefusal('internal-error')],
    ['the server key refused', siteverifyRefusal('invalid-input-secret')],
    ['an error status', () => Promise.resolve(new Response('', { status: 502 }))],
    ['no network', () => Promise.reject(new TypeError('fetch failed'))],
  ])('%s is not an answer', async (_why, answer) => {
    const exit = await askSiteverify(answering(answer));

    expect(Exit.isFailure(exit)).toBe(true);
  });

  test('a slow Cloudflare is given up on', async () => {
    const exit = await askSiteverify(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new Error('aborted'));
          });
        }),
      20
    );

    expect(Exit.isFailure(exit)).toBe(true);
  });
});

const signProxyIpWithWebCrypto = async (
  clientIp: string,
  timestampSeconds: number,
  secret: string
) => {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { hash: 'SHA-256', name: 'HMAC' },
    false,
    ['sign']
  );
  const rawSig = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${timestampSeconds}.${clientIp}`)
  );

  return Array.from(new Uint8Array(rawSig), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const makeProxyMockRequest = (headers: Record<string, string>) =>
  HttpServerRequest.fromWeb(new Request('http://api.test/newsletterSubscription', { headers }));

describe('SRE hardening regressions (validation limits, signed Worker IP forwarding, and I/O timeouts)', () => {
  test('booking fields exceeding DB column limits (phone > 15, seats > 500, name > 255) fail 400 with zero emails sent', async () => {
    const oversizedPhone = await app.request(
      '/booking',
      post({ ...table, phone: '+336123456789012' })
    );
    expect(oversizedPhone.status).toBe(400);

    const oversizedSeats = await app.request('/booking', post({ ...table, seats: 40_000 }));
    expect(oversizedSeats.status).toBe(400);

    const oversizedName = await app.request(
      '/booking',
      post({ ...table, firstName: 'A'.repeat(256) })
    );
    expect(oversizedName.status).toBe(400);

    expect(app.sentMail).toHaveLength(0);
  });

  test('peerAddressOf ignores empty x-forwarded-for or empty cf-connecting-ip values', () => {
    expect(peerAddressOf(makeProxyMockRequest({ 'x-forwarded-for': '   ' }), false)).toBe(
      'unknown'
    );
    expect(
      peerAddressOf(makeProxyMockRequest({ 'x-forwarded-for': '203.0.113.7,   ' }), false)
    ).toBe('203.0.113.7');
    expect(
      peerAddressOf(
        makeProxyMockRequest({
          'cf-connecting-ip': '   ',
          'x-forwarded-for': '127.0.0.1',
        }),
        false
      )
    ).toBe('127.0.0.1');
  });

  test('Gmail API and object-storage timeout wrappers abort hung operations cleanly', async () => {
    const mailExit = await Effect.runPromiseExit(
      withMailTimeout(Effect.never, Duration.millis(25))
    );
    expect(Exit.isFailure(mailExit)).toBe(true);

    const storageExit = await Effect.runPromiseExit(
      withStorageTimeout(Effect.never, Duration.millis(25))
    );
    expect(Exit.isFailure(storageExit)).toBe(true);
  });

  describe('with PROXY_TRUST_SECRET', () => {
    const PROXY_SECRET = 'shared-worker-origin-hmac-secret-0123456789';
    let proxied: TestApp;

    beforeAll(async () => {
      proxied = await startApp({ env: { PROXY_TRUST_SECRET: PROXY_SECRET } });
    });

    afterAll(async () => {
      await proxied.dispose();
    });

    beforeEach(async () => {
      await proxied.reset();
      proxied.advance(25 * 60 * 60 * 1000);
    });

    test('verified Worker-signed client IPs preserve distinct per-visitor budgets behind a single Worker egress IP, while forged or stale headers are ignored', async () => {
      const nowSeconds = Math.floor(Date.now() / 1000);

      // 12 distinct visitors all arriving via the SAME Cloudflare Worker egress IP (`2a06:98c0:3600::103`):
      // without PROXY_TRUST_SECRET they would collide on the 10/15min per-IP limit and fail at #11.
      for (let index = 0; index < 12; index += 1) {
        const visitorIp = `198.51.100.${index + 10}`;
        const sig = await signProxyIpWithWebCrypto(visitorIp, nowSeconds, PROXY_SECRET);

        const response = await proxied.request(
          '/newsletterSubscription',
          post(
            { email: `proxied-visitor-${index}@example.com` },
            {
              'cf-connecting-ip': '2a06:98c0:3600::103',
              'x-forwarded-for': '127.0.0.1',
              [PROXY_CLIENT_IP_HEADER]: visitorIp,
              [PROXY_CLIENT_IP_SIG_HEADER]: sig,
              [PROXY_CLIENT_IP_TS_HEADER]: String(nowSeconds),
            }
          )
        );

        expect([index, response.status]).toEqual([index, 201]);
      }

      // Direct verification edge cases: wrong secret, expired timestamp (>60s), and invalid IP literal are rejected.
      const validSig = await signProxyIpWithWebCrypto('203.0.113.5', nowSeconds, PROXY_SECRET);
      const staleSig = await signProxyIpWithWebCrypto(
        '203.0.113.5',
        nowSeconds - 120,
        PROXY_SECRET
      );

      expect(
        await verifyForwardedClientIp(
          makeProxyMockRequest({
            [PROXY_CLIENT_IP_HEADER]: '203.0.113.5',
            [PROXY_CLIENT_IP_SIG_HEADER]: validSig,
            [PROXY_CLIENT_IP_TS_HEADER]: String(nowSeconds),
          }),
          PROXY_SECRET,
          nowSeconds
        )
      ).toBe('203.0.113.5');

      expect(
        await verifyForwardedClientIp(
          makeProxyMockRequest({
            [PROXY_CLIENT_IP_HEADER]: '203.0.113.5',
            [PROXY_CLIENT_IP_SIG_HEADER]: validSig,
            [PROXY_CLIENT_IP_TS_HEADER]: String(nowSeconds),
          }),
          `  ${PROXY_SECRET}\r\n`,
          nowSeconds
        )
      ).toBe('203.0.113.5');

      const ipv6Sig = await signProxyIpWithWebCrypto('2001:DB8::1', nowSeconds, PROXY_SECRET);
      expect(
        await verifyForwardedClientIp(
          makeProxyMockRequest({
            [PROXY_CLIENT_IP_HEADER]: '2001:DB8::1',
            [PROXY_CLIENT_IP_SIG_HEADER]: ipv6Sig,
            [PROXY_CLIENT_IP_TS_HEADER]: String(nowSeconds),
          }),
          PROXY_SECRET,
          nowSeconds
        )
      ).toBe('2001:db8::1');

      expect(SERVER_MAX_REQUEST_BODY_BYTES).toBe(12 * 1024 * 1024);

      expect(
        await verifyForwardedClientIp(
          makeProxyMockRequest({
            [PROXY_CLIENT_IP_HEADER]: '203.0.113.5',
            [PROXY_CLIENT_IP_SIG_HEADER]: validSig,
            [PROXY_CLIENT_IP_TS_HEADER]: String(nowSeconds),
          }),
          'wrong-secret',
          nowSeconds
        )
      ).toBeUndefined();

      expect(
        await verifyForwardedClientIp(
          makeProxyMockRequest({
            [PROXY_CLIENT_IP_HEADER]: '203.0.113.5',
            [PROXY_CLIENT_IP_SIG_HEADER]: staleSig,
            [PROXY_CLIENT_IP_TS_HEADER]: String(nowSeconds - 120),
          }),
          PROXY_SECRET,
          nowSeconds
        )
      ).toBeUndefined();

      // Forged header falls back to Worker egress IP and hits the 10/15min cap on the 11th attempt.
      for (let index = 0; index < 10; index += 1) {
        const res = await proxied.request(
          '/newsletterSubscription',
          post(
            { email: `forged-${index}@example.com` },
            {
              'cf-connecting-ip': '2a06:98c0:3600::103',
              'x-forwarded-for': '127.0.0.1',
              [PROXY_CLIENT_IP_HEADER]: `203.0.113.${index + 1}`,
              [PROXY_CLIENT_IP_SIG_HEADER]: '0'.repeat(64),
              [PROXY_CLIENT_IP_TS_HEADER]: String(nowSeconds),
            }
          )
        );
        expect([index, res.status]).toEqual([index, 201]);
      }

      const eleventhForged = await proxied.request(
        '/newsletterSubscription',
        post(
          { email: 'forged-11@example.com' },
          {
            'cf-connecting-ip': '2a06:98c0:3600::103',
            'x-forwarded-for': '127.0.0.1',
            [PROXY_CLIENT_IP_HEADER]: '203.0.113.99',
            [PROXY_CLIENT_IP_SIG_HEADER]: '0'.repeat(64),
            [PROXY_CLIENT_IP_TS_HEADER]: String(nowSeconds),
          }
        )
      );
      expect(eleventhForged.status).toBe(429);
    });
  });
});
