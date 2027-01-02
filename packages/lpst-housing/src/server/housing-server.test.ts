import { Effect, Layer } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_SIG_HEADER,
  CLIENT_IP_TS_HEADER,
  matchRedirect,
  RuntimeConfig,
  StructuredLoggerLive,
  toErrorResponse,
} from 'lpst-web-server';
import { describe, expect, test } from 'vitest';

import { resolveHousingMarkdown } from '@/lib/markdown';
import { renderRobotsTxt } from '@/lib/robots';
import { renderSitemapXml } from '@/lib/sitemap';
import { handleHousingHealth } from '@/pages/api/health';
import { submitHousingContact } from '@/server/contact';
import { HOUSING_REDIRECTS } from '@/server/redirects';
import {
  HOUSING_DEFAULTS,
  resolveHousingRuntimeConfig,
} from '@/server/runtime';

const testRuntimeLayer = (
  handler: (req: Request) => Promise<Response> | Response
) => {
  const client = HttpClient.make((request) =>
    Effect.promise(async () => {
      const headers = new Headers();

      for (const [k, v] of Object.entries(request.headers)) {
        headers.set(k, v);
      }

      const bodyText =
        request.body._tag === 'Uint8Array'
          ? new TextDecoder().decode(request.body.body)
          : undefined;

      const webRequest = new Request(request.url, {
        body: bodyText,
        headers,
        method: request.method,
      });

      const webResponse = await handler(webRequest);

      return HttpClientResponse.fromWeb(request, webResponse);
    })
  );

  return Layer.mergeAll(
    StructuredLoggerLive,
    Layer.succeed(HttpClient.HttpClient, client),
    Layer.succeed(RuntimeConfig, {
      apiUrl: 'https://api.example.test',
      appName: HOUSING_DEFAULTS.appName,
      siteUrl: HOUSING_DEFAULTS.siteUrl,
    })
  );
};

describe('lpst-housing Effect v4 server layer', () => {
  test('resolves runtime config from Cloudflare Worker env bindings', async () => {
    const config = await resolveHousingRuntimeConfig({
      runtime: {
        env: {
          API_URL: 'https://api.staging.lepetitsaintthomas.com/',
          PUBLIC_GA_ID: 'G-TEST1234',
          PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
        },
      },
    });

    expect(config.apiUrl).toBe('https://api.staging.lepetitsaintthomas.com');
    expect(config.analyticsId).toBe('G-TEST1234');
    expect(config.turnstileSiteKey).toBe('1x00000000000000000000AA');
  });

  test('/api/health returns 200 JSON', async () => {
    const response = await handleHousingHealth(
      new Request('https://leclosdupetitsaintthomas.com/api/health')
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      app: 'lpst-housing',
      ok: true,
      siteUrl: 'https://leclosdupetitsaintthomas.com',
    });
  });

  test('/housing and /en/housing redirect permanently with HTTP 301', () => {
    const fr = matchRedirect(
      new URL('https://leclosdupetitsaintthomas.com/housing'),
      HOUSING_REDIRECTS
    );

    expect(fr?.status).toBe(301);
    expect(fr?.location).toBe('/hebergements/le-clos-du-petit-saint-thomas');

    const en = matchRedirect(
      new URL('https://leclosdupetitsaintthomas.com/en/housing'),
      HOUSING_REDIRECTS
    );

    expect(en?.status).toBe(301);
    expect(en?.location).toBe('/en/hebergements/le-clos-du-petit-saint-thomas');

    const frRoot = matchRedirect(
      new URL('https://leclosdupetitsaintthomas.com/fr'),
      HOUSING_REDIRECTS
    );
    expect(frRoot).toEqual({ location: '/', status: 308 });

    const frSub = matchRedirect(
      new URL('https://leclosdupetitsaintthomas.com/fr/services?tab=spa'),
      HOUSING_REDIRECTS
    );
    expect(frSub).toEqual({ location: '/services?tab=spa', status: 308 });
  });

  test('contact handler validates payload and forwards valid submissions upstream', async () => {
    let forwardedUrl = '';
    let forwardedBody: unknown;

    const request = new Request(
      'https://leclosdupetitsaintthomas.com/api/contact',
      {
        body: JSON.stringify({
          email: 'guest@example.com',
          firstName: 'Camille',
          lastName: 'Martin',
          message: 'Bonjour, nous souhaitons privatiser Le Clos.',
          phone: '0600000000',
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }
    );

    const response = await Effect.runPromise(
      submitHousingContact(request).pipe(
        Effect.catch((error) => Effect.succeed(toErrorResponse(error))),
        Effect.provide(
          testRuntimeLayer(async (upstreamRequest) => {
            forwardedUrl = upstreamRequest.url;
            forwardedBody = await upstreamRequest.json();

            return Response.json({ id: 'contact-1' }, { status: 201 });
          })
        )
      )
    );

    expect(response.status).toBe(200);
    expect(forwardedUrl).toBe('https://api.example.test/contact');
    expect(forwardedBody).toMatchObject({
      email: 'guest@example.com',
      firstName: 'Camille',
      lastName: 'Martin',
    });
  });

  test('contact handler rejects malformed JSON and invalid payloads with typed 400 errors', async () => {
    const badJson = new Request(
      'https://leclosdupetitsaintthomas.com/api/contact',
      {
        body: '{invalid',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }
    );

    const badJsonRes = await Effect.runPromise(
      submitHousingContact(badJson).pipe(
        Effect.catch((error) => Effect.succeed(toErrorResponse(error))),
        Effect.provide(testRuntimeLayer(() => new Response('ok')))
      )
    );

    expect(badJsonRes.status).toBe(400);
    expect(await badJsonRes.json()).toMatchObject({ tag: 'InvalidJsonError' });

    const invalidEmail = new Request(
      'https://leclosdupetitsaintthomas.com/api/contact',
      {
        body: JSON.stringify({
          email: 'not-an-email',
          firstName: 'Camille',
          lastName: 'Martin',
          message: 'Bonjour',
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }
    );

    const invalidEmailRes = await Effect.runPromise(
      submitHousingContact(invalidEmail).pipe(
        Effect.catch((error) => Effect.succeed(toErrorResponse(error))),
        Effect.provide(testRuntimeLayer(() => new Response('ok')))
      )
    );

    expect(invalidEmailRes.status).toBe(400);
    expect(await invalidEmailRes.json()).toMatchObject({
      tag: 'ValidationError',
    });

    const oversizedPayloads = [
      {
        email: 'guest@example.com',
        firstName: 'A'.repeat(101),
        lastName: 'Martin',
        message: 'Bonjour',
      },
      {
        email: `${'a'.repeat(245)}@example.com`,
        firstName: 'Camille',
        lastName: 'Martin',
        message: 'Bonjour',
      },
      {
        email: 'guest@example.com',
        firstName: 'Camille',
        lastName: 'Martin',
        message: 'Bonjour',
        phone: '0'.repeat(41),
      },
      {
        email: 'guest@example.com',
        firstName: 'Camille',
        lastName: 'Martin',
        message: 'Bonjour',
        phone: ' 0600000000 ',
      },
    ];

    for (const payload of oversizedPayloads) {
      const res = await Effect.runPromise(
        submitHousingContact(
          new Request('https://leclosdupetitsaintthomas.com/api/contact', {
            body: JSON.stringify(payload),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          })
        ).pipe(
          Effect.catch((error) => Effect.succeed(toErrorResponse(error))),
          Effect.provide(testRuntimeLayer(() => new Response('ok')))
        )
      );

      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ tag: 'ValidationError' });
    }
  });

  test('contact handler surfaces upstream HTTP refusal status cleanly', async () => {
    const request = new Request(
      'https://leclosdupetitsaintthomas.com/api/contact',
      {
        body: JSON.stringify({
          email: 'guest@example.com',
          firstName: 'Camille',
          lastName: 'Martin',
          message: 'Bonjour',
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }
    );

    const response = await Effect.runPromise(
      submitHousingContact(request).pipe(
        Effect.catch((error) => Effect.succeed(toErrorResponse(error))),
        Effect.provide(
          testRuntimeLayer(() =>
            Response.json({ message: 'Turnstile failed' }, { status: 403 })
          )
        )
      )
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      tag: 'UpstreamHttpError',
    });
  });

  test('robots.txt and sitemap.xml render valid output', () => {
    const robotsTxt = renderRobotsTxt();
    expect(robotsTxt).toContain('User-agent: *');
    expect(robotsTxt).toContain(
      'Sitemap: https://leclosdupetitsaintthomas.com/sitemap.xml'
    );

    const sitemapXml = renderSitemapXml();
    expect(sitemapXml).toContain('<urlset');
    expect(sitemapXml).toContain(
      '<loc>https://leclosdupetitsaintthomas.com</loc>'
    );
    expect(sitemapXml).toContain(
      'href="https://leclosdupetitsaintthomas.com/en/services"'
    );
  });

  test('contact handler blocks foreign Origin, signs forwarded client IP with PROXY_TRUST_SECRET, and memoizes markdown lookups', async () => {
    let upstreamCalls = 0;

    const foreignRequest = new Request(
      'https://leclosdupetitsaintthomas.com/api/contact',
      {
        body: JSON.stringify({
          email: 'guest@example.com',
          firstName: 'Camille',
          lastName: 'Martin',
          message: 'Bonjour',
        }),
        headers: {
          'content-type': 'application/json',
          origin: 'https://evil.example',
        },
        method: 'POST',
      }
    );

    const foreignResponse = await Effect.runPromise(
      submitHousingContact(foreignRequest).pipe(
        Effect.catch((error) => Effect.succeed(toErrorResponse(error))),
        Effect.provide(
          testRuntimeLayer(() => {
            upstreamCalls += 1;

            return Response.json({ success: true });
          })
        )
      )
    );

    expect(foreignResponse.status).toBe(403);
    expect(upstreamCalls).toBe(0);

    let seenIp = '';
    let seenSig = '';
    let seenTs = '';

    const signedRequest = new Request(
      'https://leclosdupetitsaintthomas.com/api/contact',
      {
        body: JSON.stringify({
          email: 'guest@example.com',
          firstName: 'Camille',
          lastName: 'Martin',
          message: 'Bonjour',
        }),
        headers: {
          'cf-connecting-ip': '198.51.100.88',
          'content-type': 'application/json',
          origin: 'https://leclosdupetitsaintthomas.com',
        },
        method: 'POST',
      }
    );

    const signedLayer = Layer.mergeAll(
      StructuredLoggerLive,
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((req) => {
          seenIp = req.headers[CLIENT_IP_HEADER] ?? '';
          seenSig = req.headers[CLIENT_IP_SIG_HEADER] ?? '';
          seenTs = req.headers[CLIENT_IP_TS_HEADER] ?? '';

          return Effect.succeed(
            HttpClientResponse.fromWeb(
              req,
              Response.json({ success: true }, { status: 201 })
            )
          );
        })
      ),
      Layer.succeed(RuntimeConfig, {
        apiUrl: 'https://api.example.test',
        appName: HOUSING_DEFAULTS.appName,
        proxyTrustSecret: 'housing-shared-secret',
        siteUrl: HOUSING_DEFAULTS.siteUrl,
      })
    );

    const signedResponse = await Effect.runPromise(
      submitHousingContact(signedRequest).pipe(
        Effect.catch((error) => Effect.succeed(toErrorResponse(error))),
        Effect.provide(signedLayer)
      )
    );

    expect(signedResponse.status).toBe(200);
    expect(seenIp).toBe('198.51.100.88');
    expect(seenTs).toMatch(/^\d+$/u);
    expect(seenSig).toMatch(/^[a-f0-9]{64}$/u);

    const firstDoc = resolveHousingMarkdown('/');
    const secondDoc = resolveHousingMarkdown('/');
    expect(firstDoc).toBeDefined();
    expect(firstDoc).toBe(secondDoc);
    expect(resolveHousingMarkdown('/missing-page-xyz')).toBeUndefined();
  });
});
