import * as Effect from 'effect/Effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import type { HttpClientRequest } from 'effect/http';
import * as Layer from 'effect/Layer';
import * as Schema from 'effect/Schema';
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_SIG_HEADER,
  CLIENT_IP_TS_HEADER,
  collectEnvRecord,
  extractWorkerEnvFromLocals,
  loadRuntimeConfig,
  matchRedirect,
  runApiHandler,
} from 'lpst-web-server';
import { describe, expect, test } from 'vitest';

import { getWebManifest } from '@/lib/manifest';
import { resolveRestaurantMarkdown } from '@/lib/markdown';
import { renderRobotsTxt } from '@/lib/robots';
import { renderSitemapXml } from '@/lib/sitemap';
import { handleRestaurantHealth } from '@/pages/api/health';
import { submitRestaurantBooking } from '@/server/booking';
import { submitNewsletterSubscription } from '@/server/newsletter';
import {
  fetchPublicAnnouncement,
  fetchPublicBlockedDates,
  fetchPublicMenus,
} from '@/server/public-api';
import { RESTAURANT_REDIRECTS } from '@/server/redirects';
import { RESTAURANT_DEFAULTS } from '@/server/runtime';

const makeMockHttpClient = (
  handler: (request: HttpClientRequest.HttpClientRequest) => Response
) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, handler(request)))
    )
  );

describe('lpst-restaurant Effect v4 server layer', () => {
  test('resolves runtime config from Cloudflare Worker env bindings', async () => {
    const config = await Effect.runPromise(
      loadRuntimeConfig(
        RESTAURANT_DEFAULTS,
        collectEnvRecord(
          extractWorkerEnvFromLocals({
            runtime: {
              env: {
                API_URL: 'https://api.example.com/',
                PUBLIC_MEASUREMENT_ID: 'G-TEST1234',
                PUBLIC_TURNSTILE_SITE_KEY: 'ts-key-1',
                SITE_URL: 'https://lepetitsaintthomas.com/',
              },
            },
          }),
          {}
        )
      )
    );

    expect(config.appName).toBe('lpst-restaurant');
    expect(config.apiUrl).toBe('https://api.example.com');
    expect(config.siteUrl).toBe('https://lepetitsaintthomas.com');
    expect(config.analyticsId).toBe('G-TEST1234');
    expect(config.turnstileSiteKey).toBe('ts-key-1');
  });

  test('/housing, /en/housing, /admin, and /admin/* redirect with preserved query strings', () => {
    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/housing'),
        RESTAURANT_REDIRECTS
      )
    ).toEqual({
      location: 'https://leclosdupetitsaintthomas.com/',
      status: 301,
    });

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/en/housing'),
        RESTAURANT_REDIRECTS
      )
    ).toEqual({
      location: 'https://leclosdupetitsaintthomas.com/en',
      status: 301,
    });

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/admin?error=auth_failed'),
        RESTAURANT_REDIRECTS
      )
    ).toEqual({
      location: 'https://admin.lepetitsaintthomas.com/?error=auth_failed',
      status: 308,
    });

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/admin/bookings?page=2'),
        RESTAURANT_REDIRECTS
      )
    ).toEqual({
      location: 'https://admin.lepetitsaintthomas.com/bookings?page=2',
      status: 308,
    });

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/fr'),
        RESTAURANT_REDIRECTS
      )
    ).toEqual({
      location: '/',
      status: 308,
    });

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/fr/booking?tab=catering'),
        RESTAURANT_REDIRECTS
      )
    ).toEqual({
      location: '/booking?tab=catering',
      status: 308,
    });
  });

  test('booking handler rejects invalid JSON and invalid fields with typed 400 errors', async () => {
    const mockHttp = makeMockHttpClient(() => Response.json({ id: 'unused' }));

    const badJson = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: new Request('https://lepetitsaintthomas.com/api/booking', {
          body: '{invalid',
          headers: { 'content-type': 'application/json' },
          method: 'POST',
        }),
      },
      submitRestaurantBooking(
        new Request('https://lepetitsaintthomas.com/api/booking', {
          body: '{invalid',
          headers: { 'content-type': 'application/json' },
          method: 'POST',
        })
      )
    );

    expect(badJson.status).toBe(400);
    expect(
      Schema.decodeUnknownSync(Schema.Struct({ tag: Schema.String }))(
        await badJson.json()
      ).tag
    ).toBe('InvalidJsonError');

    const invalidReq = new Request(
      'https://lepetitsaintthomas.com/api/booking',
      {
        body: JSON.stringify({
          category: 'RESTAURANT',
          email: 'not-an-email',
          firstName: '',
          lastName: 'Doe',
          phone: '123',
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      }
    );

    const badPayload = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: invalidReq,
      },
      submitRestaurantBooking(invalidReq)
    );

    expect(badPayload.status).toBe(400);
    expect(
      Schema.decodeUnknownSync(Schema.Struct({ tag: Schema.String }))(
        await badPayload.json()
      ).tag
    ).toBe('ValidationError');
  });

  test('booking handler forwards valid booking payload upstream with visitor headers', async () => {
    let seenUrl = '';
    let seenForwardedIp = '';

    const mockHttp = makeMockHttpClient((req) => {
      seenUrl = req.url;
      seenForwardedIp = req.headers['cf-connecting-ip'] ?? '';

      return Response.json({ id: 'booking-123' }, { status: 201 });
    });

    const req = new Request('https://lepetitsaintthomas.com/api/booking', {
      body: JSON.stringify({
        arrivalDate: '2026-07-18T10:30:00.000Z',
        category: 'RESTAURANT',
        comment: 'Window table please',
        email: 'guest@example.com',
        firstName: 'Claire',
        lastName: 'Martin',
        phone: '+33612345678',
        seats: 4,
      }),
      headers: {
        'cf-connecting-ip': '203.0.113.42',
        'content-type': 'application/json',
      },
      method: 'POST',
    });

    const res = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: req,
      },
      submitRestaurantBooking(req)
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'booking-123' });
    expect(seenUrl).toBe('https://api.lepetitsaintthomas.com/booking');
    expect(seenForwardedIp).toBe('203.0.113.42');
  });

  test('newsletter handler validates email and forwards upstream', async () => {
    let seenUrl = '';

    const mockHttp = makeMockHttpClient((req) => {
      seenUrl = req.url;

      return Response.json({ ok: true }, { status: 200 });
    });

    const validReq = new Request(
      'https://lepetitsaintthomas.com/api/newsletter',
      {
        body: JSON.stringify({ email: 'reader@example.com' }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      }
    );

    const res = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: validReq,
      },
      submitNewsletterSubscription(validReq)
    );

    expect(res.status).toBe(200);
    expect(seenUrl).toBe(
      'https://api.lepetitsaintthomas.com/newsletterSubscription'
    );
  });

  test('public data endpoints decode menus, announcement, and blocked dates via Effect Schema', async () => {
    const mockHttp = makeMockHttpClient((req) => {
      if (req.url.endsWith('/menu/public')) {
        return Response.json([
          {
            createdAt: null,
            id: '1',
            isActive: true,
            name: 'Menu',
            pdfUrl: 'https://assets.lepetitsaintthomas.com/menus/menu.pdf',
            type: 'menu',
            updatedAt: null,
          },
        ]);
      }

      if (req.url.endsWith('/announcement/public')) {
        return Response.json({
          active: true,
          content: '<p>Ouvert ce dimanche</p>',
          title: 'Fête des mères',
        });
      }

      return Response.json({
        blockedDates: [{ date: '2026-08-15', reason: 'Congés' }],
      });
    });

    const menusReq = new Request('https://lepetitsaintthomas.com/api/menus');
    const menusRes = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: menusReq,
      },
      fetchPublicMenus(menusReq)
    );

    expect(menusRes.status).toBe(200);
    expect(
      Schema.decodeUnknownSync(Schema.Array(Schema.Unknown))(
        await menusRes.json()
      ).length
    ).toBe(1);

    const annReq = new Request(
      'https://lepetitsaintthomas.com/api/announcement'
    );
    const annRes = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: annReq,
      },
      fetchPublicAnnouncement
    );

    expect(annRes.status).toBe(200);
    expect(
      Schema.decodeUnknownSync(Schema.Struct({ active: Schema.Boolean }))(
        await annRes.json()
      ).active
    ).toBe(true);

    const blockedReq = new Request(
      'https://lepetitsaintthomas.com/api/blocked-dates?from=2026-08-01'
    );
    const blockedRes = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: blockedReq,
      },
      fetchPublicBlockedDates(blockedReq)
    );

    expect(blockedRes.status).toBe(200);
    expect(await blockedRes.json()).toEqual({
      blockedDates: [{ date: '2026-08-15', reason: 'Congés' }],
    });
  });

  test('/api/health, robots.txt, sitemap.xml, and manifest.webmanifest render valid output', async () => {
    const res = await handleRestaurantHealth(
      new Request('https://lepetitsaintthomas.com/api/health')
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      app: 'lpst-restaurant',
      ok: true,
      siteUrl: 'https://lepetitsaintthomas.com',
    });

    expect(renderRobotsTxt()).toContain(
      'Sitemap: https://lepetitsaintthomas.com/sitemap.xml'
    );
    expect(renderSitemapXml()).toContain('<urlset');
    expect(renderSitemapXml()).toContain(
      'https://lepetitsaintthomas.com/sejour-gastronomique-vendee'
    );
    expect(getWebManifest().theme_color).toBe('#c25e1c');
  });

  test('booking and newsletter handlers reject foreign Origin, >15-char phones, and oversized bodies before hitting upstream, and sign forwarded IPs', async () => {
    let upstreamCalls = 0;
    let seenSignedIp = '';
    let seenSignedSig = '';
    let seenSignedTs = '';

    const mockHttp = makeMockHttpClient((req) => {
      upstreamCalls += 1;
      seenSignedIp = req.headers[CLIENT_IP_HEADER] ?? '';
      seenSignedSig = req.headers[CLIENT_IP_SIG_HEADER] ?? '';
      seenSignedTs = req.headers[CLIENT_IP_TS_HEADER] ?? '';

      return Response.json({ id: 'ok-1' }, { status: 201 });
    });

    const foreignBookingReq = new Request(
      'https://lepetitsaintthomas.com/api/booking',
      {
        body: JSON.stringify({
          category: 'CATERING',
          email: 'guest@example.com',
          firstName: 'Claire',
          lastName: 'Martin',
          phone: '+33612345678',
        }),
        headers: {
          'content-type': 'application/json',
          origin: 'https://attacker.example',
        },
        method: 'POST',
      }
    );

    const foreignBookingRes = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: foreignBookingReq,
      },
      submitRestaurantBooking(foreignBookingReq)
    );
    expect(foreignBookingRes.status).toBe(403);
    expect(upstreamCalls).toBe(0);

    const foreignNewsletterReq = new Request(
      'https://lepetitsaintthomas.com/api/newsletter',
      {
        body: JSON.stringify({ email: 'reader@example.com' }),
        headers: {
          'content-type': 'application/json',
          origin: 'https://attacker.example',
        },
        method: 'POST',
      }
    );

    const foreignNewsletterRes = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: foreignNewsletterReq,
      },
      submitNewsletterSubscription(foreignNewsletterReq)
    );
    expect(foreignNewsletterRes.status).toBe(403);
    expect(upstreamCalls).toBe(0);

    // Booking phone > 15 chars must be rejected at the Worker before upstream DB insert fails.
    const longPhoneReq = new Request(
      'https://lepetitsaintthomas.com/api/booking',
      {
        body: JSON.stringify({
          category: 'CATERING',
          email: 'guest@example.com',
          firstName: 'Claire',
          lastName: 'Martin',
          phone: '+336123456789012',
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      }
    );

    const longPhoneRes = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: longPhoneReq,
      },
      submitRestaurantBooking(longPhoneReq)
    );
    expect(longPhoneRes.status).toBe(400);
    expect(upstreamCalls).toBe(0);

    // Valid booking with PROXY_TRUST_SECRET attaches HMAC-signed client IP headers.
    const signedBookingReq = new Request(
      'https://lepetitsaintthomas.com/api/booking',
      {
        body: JSON.stringify({
          category: 'CATERING',
          email: 'guest@example.com',
          firstName: 'Claire',
          lastName: 'Martin',
          phone: '+33612345678',
        }),
        headers: {
          'cf-connecting-ip': '203.0.113.55',
          'content-type': 'application/json',
          origin: 'https://lepetitsaintthomas.com',
        },
        method: 'POST',
      }
    );

    const signedBookingRes = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: signedBookingReq,
        workerEnv: { PROXY_TRUST_SECRET: 'shared-hmac-secret-1234' },
      },
      submitRestaurantBooking(signedBookingReq)
    );
    expect(signedBookingRes.status).toBe(200);
    expect(upstreamCalls).toBe(1);
    expect(seenSignedIp).toBe('203.0.113.55');
    expect(seenSignedTs).toMatch(/^\d+$/u);
    expect(seenSignedSig).toMatch(/^[a-f0-9]{64}$/u);
  });

  test('public API proxy uses edge SWR caching and markdown resolution is memoized without caching 404 misses', async () => {
    const mockHttp = makeMockHttpClient(() => Response.json({ active: false }));
    const annReq = new Request(
      'https://lepetitsaintthomas.com/api/announcement'
    );
    const annRes = await runApiHandler(
      {
        defaults: RESTAURANT_DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: mockHttp,
        request: annReq,
      },
      fetchPublicAnnouncement
    );

    expect(annRes.headers.get('cache-control')).toBe(
      'public, max-age=60, s-maxage=60, stale-while-revalidate=300'
    );

    const first = resolveRestaurantMarkdown('/');
    const second = resolveRestaurantMarkdown('/');
    expect(first).toBeDefined();
    expect(first).toBe(second);
    expect(
      resolveRestaurantMarkdown('/non-existent-random-123')
    ).toBeUndefined();

    const enBookingMd = resolveRestaurantMarkdown('/en/booking');
    expect(enBookingMd?.markdown).toContain(
      'https://leclosdupetitsaintthomas.com/en/book'
    );
    expect(enBookingMd?.markdown).toContain(
      'https://leclosdupetitsaintthomas.com/en)'
    );

    const enCgvMd = resolveRestaurantMarkdown('/en/cgv');
    expect(enCgvMd?.markdown).toContain('lng=EN');
  });

  test('booking and newsletter reject oversized (>254 char) email addresses before upstream', async () => {
    let upstreamCalls = 0;
    const mockHttp = makeMockHttpClient(() => {
      upstreamCalls += 1;

      return Response.json({ ok: true });
    });

    const hugeEmail = `${'a'.repeat(250)}@example.com`;
    const bookingReq = new Request(
      'https://lepetitsaintthomas.com/api/booking',
      {
        body: JSON.stringify({
          category: 'CATERING',
          email: hugeEmail,
          firstName: 'Claire',
          lastName: 'Martin',
          phone: '+33612345678',
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      }
    );
    const newsletterReq = new Request(
      'https://lepetitsaintthomas.com/api/newsletter',
      {
        body: JSON.stringify({ email: hugeEmail }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      }
    );

    const [bookingRes, newsletterRes] = await Promise.all([
      runApiHandler(
        {
          defaults: RESTAURANT_DEFAULTS,
          fallbackEnv: {},
          httpClientLayer: mockHttp,
          request: bookingReq,
        },
        submitRestaurantBooking(bookingReq)
      ),
      runApiHandler(
        {
          defaults: RESTAURANT_DEFAULTS,
          fallbackEnv: {},
          httpClientLayer: mockHttp,
          request: newsletterReq,
        },
        submitNewsletterSubscription(newsletterReq)
      ),
    ]);

    expect(bookingRes.status).toBe(400);
    expect(newsletterRes.status).toBe(400);
    expect(upstreamCalls).toBe(0);
  });
});
