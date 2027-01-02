import { Duration, Effect, Exit, Layer, Schema } from 'effect';
import { FetchHttpClient, HttpClient, HttpClientResponse } from 'effect/http';
import { describe, expect, test } from 'vitest';

import {
  AI_SEARCH_CITATION_CRAWLERS,
  AI_TRAINING_GROUNDING_CRAWLERS,
  applySecurityHeaders,
  assertAllowedOrigin,
  buildAiFriendlyRobotsConfig,
  buildJsonLdGraph,
  CLIENT_IP_HEADER,
  CLIENT_IP_SIG_HEADER,
  CLIENT_IP_TS_HEADER,
  collectEnvRecord,
  createTranslator,
  decodeJsonBody,
  decodeSearchParams,
  DEFAULT_HTML_CACHE_CONTROL,
  DEFAULT_NEGOTIATED_MARKDOWN_CACHE_CONTROL,
  estimateMarkdownTokens,
  extractClientIp,
  extractWorkerEnvFromLocals,
  ForbiddenOriginError,
  formatLinkHeader,
  formatMarkdownFrontmatter,
  formatMarkdownTable,
  formatRobotsTxt,
  formatSitemapIndexXml,
  formatSitemapXml,
  forwardVisitorHeaders,
  fromMarkdownPath,
  InvalidJsonError,
  joinMarkdownBlocks,
  jsonResponse,
  loadRuntimeConfig,
  matchCanonicalRedirect,
  matchRedirect,
  NotFoundError,
  PayloadTooLargeError,
  prefersMarkdown,
  readEnvFromCloudflareModule,
  resolveForwardedVisitorHeaders,
  runApiHandler,
  RuntimeConfig,
  RuntimeConfigError,
  runWebMiddleware,
  safeDecodePathname,
  serializeJsonLd,
  signForwardedClientIp,
  toErrorResponse,
  toMarkdownPath,
  toMarkdownUrl,
  UpstreamHttpError,
  UpstreamRequestError,
  upstreamGetJson,
  upstreamPostJson,
  ValidationError,
} from './index';
import type {
  CanonicalUrlOptions,
  MarkdownDocument,
  RedirectRule,
  WebRuntimeConfig,
} from './index';

const DEFAULTS: WebRuntimeConfig = {
  apiUrl: 'https://api.lepetitsaintthomas.com',
  appName: 'lpst-test',
  siteUrl: 'https://lepetitsaintthomas.com',
};

const mockHttpClientLayer = (
  handler: (request: {
    readonly method: string;
    readonly url: string;
    readonly headers: Record<string, string>;
  }) => Response | Promise<Response>
): Layer.Layer<HttpClient.HttpClient> =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.promise(async () => {
        const webResponse = await handler({
          headers: request.headers,
          method: request.method,
          url: request.url,
        });

        return HttpClientResponse.fromWeb(request, webResponse);
      })
    )
  );

describe('lpst-web-server config', () => {
  test('loads defaults and overrides from worker env record', async () => {
    const config = await Effect.runPromise(
      loadRuntimeConfig(DEFAULTS, {
        API_URL: 'https://staging-api.example.com/',
        PUBLIC_GA_ID: 'G-TEST123',
        PUBLIC_TURNSTILE_SITE_KEY: '0xTESTKEY',
      })
    );

    expect(config).toEqual({
      analyticsId: 'G-TEST123',
      apiUrl: 'https://staging-api.example.com',
      appName: 'lpst-test',
      siteUrl: 'https://lepetitsaintthomas.com',
      turnstileSiteKey: '0xTESTKEY',
    });
  });

  test('fails with RuntimeConfigError on invalid API_URL', async () => {
    const exit = await Effect.runPromiseExit(
      loadRuntimeConfig(DEFAULTS, { API_URL: 'not-a-url' })
    );

    expect(exit._tag).toBe('Failure');
  });

  test('collectEnvRecord prefers worker string bindings over fallback env and skips non-strings', () => {
    const rawWorkerEnv = {
      API_URL: 'https://worker.example.com',
      KV_BINDING: { get: () => null },
    };
    const record = collectEnvRecord(rawWorkerEnv, {
      API_URL: 'https://fallback.example.com',
      PUBLIC_GA_ID: 'G-FALLBACK',
    });

    expect(record.API_URL).toBe('https://worker.example.com');
    expect(record.PUBLIC_GA_ID).toBe('G-FALLBACK');
    expect('KV_BINDING' in record).toBe(false);
  });

  test('extractWorkerEnvFromLocals tolerates Astro 6+/7 throwing locals.runtime.env getter', () => {
    const astroV7Locals = {
      cfContext: {},
      runtime: {
        get env(): never {
          throw new Error(
            'Astro.locals.runtime.env has been removed in Astro v6.'
          );
        },
      },
    };

    expect(extractWorkerEnvFromLocals(astroV7Locals)).toBeUndefined();
    expect(
      extractWorkerEnvFromLocals({
        env: { API_URL: 'https://explicit.example.com' },
      })
    ).toEqual({ API_URL: 'https://explicit.example.com' });
  });
});

describe('lpst-web-server errors and decoding', () => {
  test('maps every Schema.TaggedError variant to deterministic HTTP responses', async () => {
    const cases = [
      { error: new InvalidJsonError({ message: 'bad json' }), status: 400 },
      {
        error: new ValidationError({
          issues: ['email: invalid'],
          message: 'Validation failed',
        }),
        status: 400,
      },
      {
        error: new NotFoundError({ message: 'Missing', path: '/nope' }),
        status: 404,
      },
      {
        error: new UpstreamHttpError({
          method: 'POST',
          status: 403,
          url: 'https://api.example.com/contact',
        }),
        status: 403,
      },
      {
        error: new UpstreamHttpError({
          method: 'GET',
          status: 500,
          url: 'https://api.example.com/menu/public',
        }),
        status: 502,
      },
      {
        error: new UpstreamRequestError({
          message: 'timeout',
          method: 'POST',
          url: 'https://api.example.com/booking',
        }),
        status: 502,
      },
      {
        error: new RuntimeConfigError({ key: 'API_URL', message: 'invalid' }),
        status: 500,
      },
    ];

    for (const item of cases) {
      const response = toErrorResponse(item.error);
      expect(response.status).toBe(item.status);
      const body = Schema.decodeUnknownSync(
        Schema.Struct({
          status: Schema.Finite,
          tag: Schema.String,
        })
      )(await response.json());
      expect(body.tag).toBe(item.error._tag);
      expect(body.status).toBe(item.status);
    }
  });

  test('decodeJsonBody validates payload and rejects malformed JSON or invalid fields', async () => {
    const ContactSchema = Schema.Struct({
      email: Schema.String.pipe(Schema.check(Schema.isMinLength(3))),
      name: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
    });

    const valid = await Effect.runPromise(
      decodeJsonBody(
        new Request('https://example.com/api/contact', {
          body: JSON.stringify({ email: 'a@b.fr', name: 'Alice' }),
          headers: { 'content-type': 'application/json' },
          method: 'POST',
        }),
        ContactSchema
      )
    );

    expect(valid).toEqual({ email: 'a@b.fr', name: 'Alice' });

    const badJsonExit = await Effect.runPromiseExit(
      decodeJsonBody(
        new Request('https://example.com/api/contact', {
          body: '{broken',
          method: 'POST',
        }),
        ContactSchema
      )
    );

    expect(badJsonExit._tag).toBe('Failure');

    const badFieldsExit = await Effect.runPromiseExit(
      decodeJsonBody(
        new Request('https://example.com/api/contact', {
          body: JSON.stringify({ email: 'x', name: '' }),
          method: 'POST',
        }),
        ContactSchema
      )
    );

    expect(badFieldsExit._tag).toBe('Failure');
  });

  test('decodeSearchParams decodes typed query parameters', async () => {
    const QuerySchema = Schema.Struct({
      from: Schema.optional(Schema.String),
      to: Schema.optional(Schema.String),
    });

    const decoded = await Effect.runPromise(
      decodeSearchParams(
        new URL(
          'https://example.com/api/blocked-dates?from=2026-06-01&to=2026-06-30'
        ),
        QuerySchema
      )
    );

    expect(decoded).toEqual({ from: '2026-06-01', to: '2026-06-30' });
  });
});

describe('lpst-web-server HTTP client and runApiHandler', () => {
  test('executes typed GET and POST upstream calls via Effect HttpClient', async () => {
    const seen: { method: string; url: string }[] = [];

    const httpLayer = mockHttpClientLayer((req) => {
      seen.push({ method: req.method, url: req.url });

      if (req.method === 'GET') {
        return new Response(JSON.stringify({ items: ['a', 'b'] }), {
          headers: { 'content-type': 'application/json' },
          status: 200,
        });
      }

      return new Response(JSON.stringify({ id: '42' }), {
        headers: { 'content-type': 'application/json' },
        status: 201,
      });
    });

    const getRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: httpLayer,
        request: new Request('https://lepetitsaintthomas.com/api/test'),
      },
      Effect.gen(function* handleGet() {
        const data = yield* upstreamGetJson({
          path: '/menu/public',
          query: { lang: 'fr' },
          responseSchema: Schema.Struct({ items: Schema.Array(Schema.String) }),
        });

        return jsonResponse(data);
      })
    );

    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toEqual({ items: ['a', 'b'] });
    expect(seen[0]).toEqual({
      method: 'GET',
      url: 'https://api.lepetitsaintthomas.com/menu/public?lang=fr',
    });

    const postRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: httpLayer,
        request: new Request('https://lepetitsaintthomas.com/api/contact', {
          method: 'POST',
        }),
      },
      Effect.gen(function* handlePost() {
        const cfg = yield* RuntimeConfig;
        const created = yield* upstreamPostJson({
          body: { hello: cfg.appName },
          path: '/contact',
          responseSchema: Schema.Struct({ id: Schema.String }),
        });

        return jsonResponse(created, 201);
      })
    );

    expect(postRes.status).toBe(201);
    expect(await postRes.json()).toEqual({ id: '42' });
  });

  test('runApiHandler catches RuntimeConfigError from invalid env bindings without throwing', async () => {
    const res = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: { API_URL: 'not-a-valid-url' },
        request: new Request('https://lepetitsaintthomas.com/api/health'),
      },
      Effect.gen(function* handleHealth() {
        const cfg = yield* RuntimeConfig;

        return jsonResponse({ apiUrl: cfg.apiUrl, ok: true });
      })
    );

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: 'Server configuration error',
      status: 500,
      tag: 'RuntimeConfigError',
    });
  });

  test('serializeJsonLd escapes script-closing markup while preserving valid JSON', () => {
    const data = {
      '@context': 'https://schema.org',
      name: '</script><script>alert(1)</script>',
    };
    const serialized = serializeJsonLd(data);

    expect(serialized.includes('<')).toBe(false);
    expect(JSON.parse(serialized)).toEqual(data);
  });

  test('forwardVisitorHeaders preserves cf-connecting-ip and x-forwarded-for', () => {
    const req = new Request('https://example.com/api/contact', {
      headers: {
        'cf-connecting-ip': '203.0.113.42',
        'x-forwarded-for': '198.51.100.1',
      },
    });

    expect(forwardVisitorHeaders(req)).toEqual({
      'cf-connecting-ip': '203.0.113.42',
      'x-forwarded-for': '198.51.100.1, 203.0.113.42',
    });
  });
});

describe('lpst-web-server middleware', () => {
  const RULES: readonly RedirectRule[] = [
    {
      destination: 'https://admin.lepetitsaintthomas.com/',
      kind: 'exact',
      preserveQuery: true,
      source: '/admin',
      status: 308,
    },
    {
      destinationPrefix: 'https://admin.lepetitsaintthomas.com/',
      kind: 'prefix',
      preserveQuery: true,
      sourcePrefix: '/admin',
      status: 308,
    },
    {
      destination: 'https://leclosdupetitsaintthomas.com/',
      kind: 'exact',
      source: '/housing',
      status: 301,
    },
  ];

  test('matchRedirect handles exact, wildcard prefix, trailing slashes, and query strings', () => {
    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/admin?error=auth_failed'),
        RULES
      )
    ).toEqual({
      location: 'https://admin.lepetitsaintthomas.com/?error=auth_failed',
      status: 308,
    });

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/admin/menus?tab=1'),
        RULES
      )
    ).toEqual({
      location: 'https://admin.lepetitsaintthomas.com/menus?tab=1',
      status: 308,
    });

    expect(
      matchRedirect(new URL('https://lepetitsaintthomas.com/housing/'), RULES)
    ).toEqual({
      location: 'https://leclosdupetitsaintthomas.com/',
      status: 301,
    });

    expect(
      matchRedirect(new URL('https://lepetitsaintthomas.com/menu'), RULES)
    ).toBeUndefined();
  });

  test('matchRedirect neutralizes protocol-relative open redirects on prefix rules', () => {
    const frRules: readonly RedirectRule[] = [
      {
        destinationPrefix: '/',
        kind: 'prefix',
        preserveQuery: true,
        sourcePrefix: '/fr',
        status: 308,
      },
      ...RULES,
    ];

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/fr//evil.com/phish?x=1'),
        frRules
      )
    ).toEqual({
      location: '/evil.com/phish?x=1',
      status: 308,
    });

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/fr///evil.com'),
        frRules
      )
    ).toEqual({
      location: '/evil.com',
      status: 308,
    });

    expect(
      matchRedirect(new URL('https://lepetitsaintthomas.com/fr///'), frRules)
    ).toEqual({
      location: '/',
      status: 308,
    });

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/admin//menus'),
        frRules
      )
    ).toEqual({
      location: 'https://admin.lepetitsaintthomas.com/menus',
      status: 308,
    });
  });

  test('runWebMiddleware applies redirects and security headers including noIndex', async () => {
    const redirected = await runWebMiddleware({
      appName: 'lpst-restaurant',
      next: () => Promise.resolve(new Response('should not run')),
      redirects: RULES,
      request: new Request('https://lepetitsaintthomas.com/housing'),
    });

    expect(redirected.status).toBe(301);
    expect(redirected.headers.get('location')).toBe(
      'https://leclosdupetitsaintthomas.com/'
    );
    expect(redirected.headers.get('x-content-type-options')).toBe('nosniff');

    const adminResponse = await runWebMiddleware({
      appName: 'lpst-admin',
      next: () => Promise.resolve(new Response('ok', { status: 200 })),
      request: new Request('https://admin.lepetitsaintthomas.com/'),
      security: { noIndex: true },
    });

    expect(adminResponse.status).toBe(200);
    expect(adminResponse.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(adminResponse.headers.get('x-frame-options')).toBe('SAMEORIGIN');
  });

  test('applySecurityHeaders preserves existing custom headers and supports optional contentSecurityPolicy', () => {
    const response = applySecurityHeaders(
      new Response('ok', { headers: { 'x-frame-options': 'DENY' } }),
      { contentSecurityPolicy: "default-src 'self'" }
    );

    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('referrer-policy')).toBe(
      'strict-origin-when-cross-origin'
    );
    expect(response.headers.get('content-security-policy')).toBe(
      "default-src 'self'"
    );

    const preservedCsp = applySecurityHeaders(
      new Response('ok', {
        headers: { 'content-security-policy': "default-src 'none'" },
      }),
      { contentSecurityPolicy: "default-src 'self'" }
    );

    expect(preservedCsp.headers.get('content-security-policy')).toBe(
      "default-src 'none'"
    );
  });

  test('matchCanonicalRedirect normalizes protocol, alias hosts, duplicate slashes, and trailing slashes with 301', () => {
    const canonical: CanonicalUrlOptions = {
      aliasHosts: [
        'www.lepetitsaintthomas.com',
        'restaurant-petit-st-thomas.com',
      ],
      origin: 'https://lepetitsaintthomas.com',
    };

    expect(
      matchCanonicalRedirect(
        new Request('https://lepetitsaintthomas.com/'),
        canonical
      )
    ).toBeUndefined();

    expect(
      matchCanonicalRedirect(
        new Request('https://lepetitsaintthomas.com/menu'),
        canonical
      )
    ).toBeUndefined();

    expect(
      matchCanonicalRedirect(
        new Request('https://lepetitsaintthomas.com/menu/'),
        canonical
      )
    ).toEqual({
      location: 'https://lepetitsaintthomas.com/menu',
      status: 301,
    });

    expect(
      matchCanonicalRedirect(
        new Request('http://www.lepetitsaintthomas.com//menu///?utm=1'),
        canonical
      )
    ).toEqual({
      location: 'https://lepetitsaintthomas.com/menu?utm=1',
      status: 301,
    });

    expect(
      matchCanonicalRedirect(
        new Request('http://lepetitsaintthomas.com/booking'),
        canonical
      )
    ).toEqual({
      location: 'https://lepetitsaintthomas.com/booking',
      status: 301,
    });

    expect(
      matchCanonicalRedirect(
        new Request('https://lepetitsaintthomas.com/menu', {
          headers: { 'x-forwarded-proto': 'http' },
        }),
        canonical
      )
    ).toEqual({
      location: 'https://lepetitsaintthomas.com/menu',
      status: 301,
    });

    expect(
      matchCanonicalRedirect(
        new Request('https://restaurant-petit-st-thomas.com/'),
        canonical
      )
    ).toEqual({
      location: 'https://lepetitsaintthomas.com/',
      status: 301,
    });

    // Behind a TLS-terminating proxy (`http:` URL + `x-forwarded-proto: https`),
    // path-only canonicalization must NEVER downgrade Location to `http:`.
    expect(
      matchCanonicalRedirect(
        new Request('http://lepetitsaintthomas.com/menu/', {
          headers: { 'x-forwarded-proto': 'https' },
        }),
        canonical
      )
    ).toEqual({
      location: 'https://lepetitsaintthomas.com/menu',
      status: 301,
    });

    expect(
      matchCanonicalRedirect(
        new Request('http://pr-42.lepetitsaintthomas.com/menu/', {
          headers: { 'x-forwarded-proto': 'https' },
        }),
        canonical
      )
    ).toEqual({
      location: 'https://pr-42.lepetitsaintthomas.com/menu',
      status: 301,
    });

    // Duplicate slashes on redirect sources match in a single hop.
    expect(
      matchRedirect(new URL('https://lepetitsaintthomas.com//housing//'), RULES)
    ).toEqual({
      location: 'https://leclosdupetitsaintthomas.com/',
      status: 301,
    });

    // Dev localhost, preview domains, POST requests, and static/API prefixes are never broken.
    expect(
      matchCanonicalRedirect(
        new Request('http://localhost:4321/menu'),
        canonical
      )
    ).toBeUndefined();
    expect(
      matchCanonicalRedirect(
        new Request('http://localhost:4321/menu/'),
        canonical
      )
    ).toEqual({
      location: 'http://localhost:4321/menu',
      status: 301,
    });
    expect(
      matchCanonicalRedirect(
        new Request('https://pr-42.lepetitsaintthomas.com/menu'),
        canonical
      )
    ).toBeUndefined();
    expect(
      matchCanonicalRedirect(
        new Request('https://www.lepetitsaintthomas.com/api/booking', {
          method: 'POST',
        }),
        canonical
      )
    ).toBeUndefined();
    for (const staticPath of [
      '/_astro/BaseLayout.hash.css',
      '/_img/hero.webp',
      '/api/health',
      '/assets/logo.svg',
      '/fonts/barlow-400.woff2',
    ]) {
      expect(
        matchCanonicalRedirect(
          new Request(`http://www.lepetitsaintthomas.com${staticPath}`),
          canonical
        )
      ).toBeUndefined();
    }
  });

  test('runWebMiddleware resolves single-hop canonical + redirect, sets revalidating cache headers on HTML, and noindex + no-store on 404', async () => {
    const canonical: CanonicalUrlOptions = {
      aliasHosts: ['www.lepetitsaintthomas.com'],
      origin: 'https://lepetitsaintthomas.com',
    };

    // Single-hop redirect when both alias host and redirect rule match.
    const singleHop = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      next: () => Promise.resolve(new Response('unused')),
      redirects: [
        {
          destination: '/booking',
          kind: 'exact',
          source: '/fr/booking',
          status: 308,
        },
        ...RULES,
      ],
      request: new Request(
        'http://www.lepetitsaintthomas.com/fr/booking/?type=catering'
      ),
    });

    expect(singleHop.status).toBe(308);
    expect(singleHop.headers.get('location')).toBe(
      'https://lepetitsaintthomas.com/booking?type=catering'
    );
    expect(singleHop.headers.get('cache-control')).toContain('max-age=');

    // 200 HTML response gets revalidating Cache-Control + Vary: Accept-Encoding so
    // browsers/CDNs never serve stale HTML referencing replaced /_astro/*.css hashes.
    const htmlRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      next: () =>
        Promise.resolve(
          new Response('<!doctype html><h1>ok</h1>', {
            headers: { 'content-type': 'text/html; charset=utf-8' },
            status: 200,
          })
        ),
      request: new Request('https://lepetitsaintthomas.com/menu'),
    });

    expect(htmlRes.status).toBe(200);
    expect(DEFAULT_HTML_CACHE_CONTROL).toBe(
      'public, max-age=0, must-revalidate'
    );
    expect(htmlRes.headers.get('cache-control')).toBe(
      'public, max-age=0, must-revalidate'
    );
    expect(htmlRes.headers.get('cache-control')).not.toContain('s-maxage');
    expect(htmlRes.headers.get('cache-control')).not.toContain(
      'stale-while-revalidate'
    );
    expect(htmlRes.headers.get('vary')).toContain('Accept-Encoding');

    // 200 HTML with Set-Cookie must NOT receive public CDN Cache-Control.
    const cookieHtmlRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      next: () =>
        Promise.resolve(
          new Response('<!doctype html><h1>session</h1>', {
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'set-cookie': 'sid=abc; Path=/; HttpOnly',
            },
            status: 200,
          })
        ),
      request: new Request('https://lepetitsaintthomas.com/menu'),
    });

    expect(cookieHtmlRes.status).toBe(200);
    expect(cookieHtmlRes.headers.get('cache-control')).toBeNull();

    // 404 response gets no-store + X-Robots-Tag: noindex, nofollow.
    const notFoundRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      next: () =>
        Promise.resolve(
          new Response('<!doctype html><h1>404</h1>', {
            headers: { 'content-type': 'text/html; charset=utf-8' },
            status: 404,
          })
        ),
      request: new Request('https://lepetitsaintthomas.com/missing-page'),
    });

    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get('cache-control')).toBe('no-store');
    expect(notFoundRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });

  test('SEO helpers format sitemap-index.xml, multi-sitemap robots.txt, and @graph JSON-LD', () => {
    const robots = formatRobotsTxt({
      additionalSitemaps: ['https://lepetitsaintthomas.com/sitemap-index.xml'],
      host: 'https://lepetitsaintthomas.com',
      rules: { allow: '/', disallow: ['/api/'], userAgent: '*' },
      sitemap: 'https://lepetitsaintthomas.com/sitemap.xml',
    });

    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain(
      'Sitemap: https://lepetitsaintthomas.com/sitemap.xml'
    );
    expect(robots).toContain(
      'Sitemap: https://lepetitsaintthomas.com/sitemap-index.xml'
    );

    const indexXml = formatSitemapIndexXml([
      { url: 'https://lepetitsaintthomas.com/sitemap.xml' },
    ]);

    expect(indexXml).toContain('<sitemapindex');
    expect(indexXml).toContain(
      '<loc>https://lepetitsaintthomas.com/sitemap.xml</loc>'
    );

    const graph = buildJsonLdGraph([
      {
        '@context': 'https://schema.org',
        '@id': 'https://lepetitsaintthomas.com/#org',
        '@type': 'Organization',
        name: 'Le Petit Saint Thomas',
        optionalField: undefined,
      },
      null,
      {
        '@id': 'https://lepetitsaintthomas.com/#website',
        '@type': 'WebSite',
        publisher: { '@id': 'https://lepetitsaintthomas.com/#org' },
      },
    ]);

    expect(graph['@context']).toBe('https://schema.org');
    expect(graph['@graph']).toHaveLength(2);
    expect('@context' in (graph['@graph'][0] ?? {})).toBe(false);
    expect('optionalField' in (graph['@graph'][0] ?? {})).toBe(false);
  });

  test('buildAiFriendlyRobotsConfig emits distinct commented search/citation vs training crawler policies', () => {
    const allowedRobots = formatRobotsTxt(
      buildAiFriendlyRobotsConfig({
        origin: 'https://lepetitsaintthomas.com',
      })
    );

    expect(allowedRobots).toContain(
      '# LLMs Index: https://lepetitsaintthomas.com/llms.txt'
    );
    expect(allowedRobots).toContain(
      '# LLMs Full Documentation: https://lepetitsaintthomas.com/llms-full.txt'
    );
    expect(allowedRobots).toContain(
      '# 1. Search, Answer-Engine Indexing & Live Citation Crawlers'
    );
    expect(allowedRobots).toContain(
      '# 2. AI Model Training & Foundation Grounding Crawlers'
    );

    for (const bot of [
      ...AI_SEARCH_CITATION_CRAWLERS,
      ...AI_TRAINING_GROUNDING_CRAWLERS,
    ]) {
      expect(allowedRobots).toContain(`User-agent: ${bot}`);
    }

    expect(allowedRobots).toContain('Disallow: /api/');

    const disallowedTrainingRobots = formatRobotsTxt(
      buildAiFriendlyRobotsConfig({
        origin: 'https://lepetitsaintthomas.com',
        trainingPolicy: 'disallow',
      })
    );

    expect(disallowedTrainingRobots).toContain('POLICY: DISALLOW');
    expect(disallowedTrainingRobots).toContain('User-agent: GPTBot');
    expect(disallowedTrainingRobots).toContain('Disallow: /\n');
  });

  test('prefersMarkdown and markdown URL helpers enforce RFC 9110 Accept semantics', () => {
    expect(prefersMarkdown(null)).toBe(false);
    expect(prefersMarkdown('')).toBe(false);
    expect(prefersMarkdown('*/*')).toBe(false);
    expect(prefersMarkdown('text/*')).toBe(false);
    expect(
      prefersMarkdown(
        'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      )
    ).toBe(false);
    expect(prefersMarkdown('text/markdown;q=0')).toBe(false);
    expect(prefersMarkdown('text/html;q=1.0, text/markdown;q=0.5')).toBe(false);
    expect(prefersMarkdown('text/html, text/markdown')).toBe(false);
    expect(prefersMarkdown('text/markdown;q=invalid')).toBe(false);
    // RFC 9110 §12.5.1: text/html matches */* and text/* wildcards, so higher-q wildcards win.
    expect(prefersMarkdown('text/markdown;q=0.5, */*;q=0.9')).toBe(false);
    expect(prefersMarkdown('text/markdown;q=0.5, text/*;q=0.8')).toBe(false);
    expect(
      prefersMarkdown('application/xhtml+xml, text/markdown;q=0.2, */*;q=0.8')
    ).toBe(false);
    expect(
      prefersMarkdown('text/markdown; charset=utf-8; q=0.5, text/html; q=0.8')
    ).toBe(false);

    expect(prefersMarkdown('text/markdown')).toBe(true);
    expect(prefersMarkdown('text/markdown; charset=utf-8')).toBe(true);
    expect(prefersMarkdown('text/x-markdown')).toBe(true);
    expect(prefersMarkdown('text/markdown, text/html;q=0.9, */*;q=0.8')).toBe(
      true
    );
    expect(prefersMarkdown('text/markdown, text/html')).toBe(true);
    expect(prefersMarkdown('text/html;q=0.5, text/markdown;q=0.9')).toBe(true);
    // Specificity breaks equal-quality ties against wildcards, and explicit text/html;q=0 overrides */*.
    expect(prefersMarkdown('*/*, text/markdown')).toBe(true);
    expect(prefersMarkdown('text/*, text/markdown')).toBe(true);
    expect(prefersMarkdown('text/markdown;q=0.8, text/*;q=0.8')).toBe(true);
    expect(
      prefersMarkdown('text/markdown;q=0.5, text/html;q=0, */*;q=0.9')
    ).toBe(true);
    expect(
      prefersMarkdown('text/markdown; charset=utf-8; q=0.9, text/html; q=0.8')
    ).toBe(true);

    expect(safeDecodePathname('/menu')).toBe('/menu');
    expect(safeDecodePathname('/%6denu.md')).toBe('/menu.md');
    expect(safeDecodePathname('/menu%2emd')).toBe('/menu.md');
    expect(safeDecodePathname('/%c0%af.md')).toBeUndefined();
    expect(safeDecodePathname('/foo%2fbar.md')).toBeUndefined();

    expect(toMarkdownPath('/')).toBe('/index.md');
    expect(toMarkdownPath('/en')).toBe('/en.md');
    expect(toMarkdownPath('/menu/')).toBe('/menu.md');
    expect(toMarkdownPath('/menu.md')).toBe('/menu.md');
    expect(toMarkdownUrl('https://lepetitsaintthomas.com/')).toBe(
      'https://lepetitsaintthomas.com/index.md'
    );
    expect(toMarkdownUrl('https://lepetitsaintthomas.com/en/menu')).toBe(
      'https://lepetitsaintthomas.com/en/menu.md'
    );

    expect(fromMarkdownPath('/menu')).toBeUndefined();
    expect(fromMarkdownPath('/.md')).toBeUndefined();
    expect(fromMarkdownPath('/index.md')).toEqual({ pagePath: '/' });
    expect(fromMarkdownPath('/menu.md')).toEqual({ pagePath: '/menu' });
    expect(fromMarkdownPath('/en/index.md')).toEqual({
      pagePath: '/en',
      redirectTo: '/en.md',
    });

    const table = formatMarkdownTable(
      ['Col A', 'Col B'],
      [['Row 1 | pipe', 'Line 1\nLine 2']]
    );

    expect(table).toContain(String.raw`| Row 1 \| pipe | Line 1 Line 2 |`);

    const doc = joinMarkdownBlocks([
      formatMarkdownFrontmatter([
        ['title', 'Test "Quoted"'],
        ['url', 'https://lepetitsaintthomas.com/'],
      ]),
      '# Heading',
      undefined,
      '',
      'Body text.',
    ]);

    expect(doc).toContain(String.raw`title: "Test \"Quoted\""`);
    expect(doc.endsWith('\n')).toBe(true);
    expect(estimateMarkdownTokens(doc)).toBeGreaterThan(0);
    expect(
      formatLinkHeader([
        {
          href: 'https://lepetitsaintthomas.com/menu.md',
          rel: 'alternate',
          type: 'text/markdown',
        },
      ])
    ).toBe(
      '<https://lepetitsaintthomas.com/menu.md>; rel="alternate"; type="text/markdown"'
    );
  });

  test('runWebMiddleware negotiates Accept: text/markdown, serves .md routes, and adds Link + Vary headers to HTML', async () => {
    const docs = new Map<string, MarkdownDocument>([
      [
        '/',
        {
          canonicalUrl: 'https://lepetitsaintthomas.com/',
          markdown: '# Le Petit Saint Thomas\n',
          markdownUrl: 'https://lepetitsaintthomas.com/index.md',
          title: 'Le Petit Saint Thomas',
        },
      ],
      [
        '/en',
        {
          canonicalUrl: 'https://lepetitsaintthomas.com/en',
          markdown: '# Le Petit Saint Thomas (EN)\n',
          markdownUrl: 'https://lepetitsaintthomas.com/en.md',
          title: 'Le Petit Saint Thomas',
        },
      ],
      [
        '/menu',
        {
          canonicalUrl: 'https://lepetitsaintthomas.com/menu',
          markdown: '# La Carte\n\nMenu Business — 25,00 €\n',
          markdownUrl: 'https://lepetitsaintthomas.com/menu.md',
          title: 'La Carte',
        },
      ],
    ]);

    const markdown = {
      llmsTxtUrl: 'https://lepetitsaintthomas.com/llms.txt',
      resolve: (pathname: string) => docs.get(pathname),
    };

    // 1. Default HTML request receives Link header + Vary: Accept, Accept-Encoding.
    const htmlRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      markdown,
      next: () =>
        Promise.resolve(
          new Response('<!doctype html><h1>La Carte</h1>', {
            headers: { 'content-type': 'text/html; charset=utf-8' },
            status: 200,
          })
        ),
      request: new Request('https://lepetitsaintthomas.com/menu', {
        headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
      }),
    });

    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('content-type')).toContain('text/html');
    expect(htmlRes.headers.get('link')).toContain(
      '<https://lepetitsaintthomas.com/menu.md>; rel="alternate"; type="text/markdown"'
    );
    expect(htmlRes.headers.get('link')).toContain(
      '<https://lepetitsaintthomas.com/llms.txt>; rel="describedby"; type="text/plain"'
    );
    expect(htmlRes.headers.get('vary')).toBe('Accept, Accept-Encoding');

    // 2. Accept: text/markdown short-circuits downstream and returns private Markdown directly.
    let downstreamCalled = false;
    const negotiatedRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      markdown,
      next: () => {
        downstreamCalled = true;

        return Promise.resolve(new Response('html'));
      },
      request: new Request('https://lepetitsaintthomas.com/menu', {
        headers: { accept: 'text/markdown, text/html;q=0.9' },
      }),
    });

    expect(downstreamCalled).toBe(false);
    expect(negotiatedRes.status).toBe(200);
    expect(negotiatedRes.headers.get('content-type')).toBe(
      'text/markdown; charset=utf-8'
    );
    expect(negotiatedRes.headers.get('cache-control')).toBe(
      DEFAULT_NEGOTIATED_MARKDOWN_CACHE_CONTROL
    );
    expect(negotiatedRes.headers.get('vary')).toBe('Accept, Accept-Encoding');
    expect(negotiatedRes.headers.get('link')).toContain(
      '<https://lepetitsaintthomas.com/menu>; rel="canonical"'
    );
    expect(
      Number(negotiatedRes.headers.get('x-markdown-tokens'))
    ).toBeGreaterThan(0);
    expect(await negotiatedRes.text()).toContain('Menu Business — 25,00 €');

    // 3. Companion .md route returns publicly cacheable Markdown without Vary: Accept fragmentation.
    const companionRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      markdown,
      next: () => Promise.resolve(new Response('unused')),
      request: new Request('https://lepetitsaintthomas.com/index.md'),
    });

    expect(companionRes.status).toBe(200);
    expect(companionRes.headers.get('content-type')).toBe(
      'text/markdown; charset=utf-8'
    );
    expect(companionRes.headers.get('cache-control')).toBe(
      DEFAULT_HTML_CACHE_CONTROL
    );
    expect(companionRes.headers.get('vary')).toBe('Accept-Encoding');
    expect(await companionRes.text()).toBe('# Le Petit Saint Thomas\n');

    const headRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      markdown,
      next: () => Promise.resolve(new Response('unused')),
      request: new Request('https://lepetitsaintthomas.com/menu.md', {
        method: 'HEAD',
      }),
    });

    expect(headRes.status).toBe(200);
    expect(headRes.headers.get('content-type')).toBe(
      'text/markdown; charset=utf-8'
    );
    expect(await headRes.text()).toBe('');

    // 4. /en/index.md canonicalizes to /en.md via 301 without downgrading TLS proxy proto.
    const aliasRedirect = await runWebMiddleware({
      appName: 'lpst-restaurant',
      markdown,
      next: () => Promise.resolve(new Response('unused')),
      request: new Request('http://lepetitsaintthomas.com/en/index.md', {
        headers: { 'x-forwarded-proto': 'https' },
      }),
    });

    expect(aliasRedirect.status).toBe(301);
    expect(aliasRedirect.headers.get('location')).toBe(
      'https://lepetitsaintthomas.com/en.md'
    );

    // 4b. Alias host + trailing slash + /en/index.md collapses into a single 301 hop.
    const singleHopAlias = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical: {
        aliasHosts: ['www.lepetitsaintthomas.com'],
        origin: 'https://lepetitsaintthomas.com',
      },
      markdown,
      next: () => Promise.resolve(new Response('unused')),
      request: new Request(
        'http://www.lepetitsaintthomas.com/en/index.md/?ref=ai'
      ),
    });

    expect(singleHopAlias.status).toBe(301);
    expect(singleHopAlias.headers.get('location')).toBe(
      'https://lepetitsaintthomas.com/en.md?ref=ai'
    );

    // 5. Unknown .md route (including nonexistent */index.md and malformed percent-encoding) returns 404 with no-store + noindex.
    const [
      missingMd,
      missingIndexMd,
      malformedPercentMd,
      encodedMd,
      encodedNegotiated,
      negotiated404,
    ] = await Promise.all([
      runWebMiddleware({
        appName: 'lpst-restaurant',
        markdown,
        next: () => Promise.resolve(new Response('unused')),
        request: new Request(
          'https://lepetitsaintthomas.com/does-not-exist.md'
        ),
      }),
      runWebMiddleware({
        appName: 'lpst-restaurant',
        markdown,
        next: () => Promise.resolve(new Response('unused')),
        request: new Request(
          'https://lepetitsaintthomas.com/nonexistent/index.md'
        ),
      }),
      runWebMiddleware({
        appName: 'lpst-restaurant',
        markdown,
        next: () => Promise.resolve(new Response('unused')),
        request: new Request('https://lepetitsaintthomas.com/%c0%af.md'),
      }),
      runWebMiddleware({
        appName: 'lpst-restaurant',
        markdown,
        next: () => Promise.resolve(new Response('unused')),
        request: new Request('https://lepetitsaintthomas.com/%6denu.md'),
      }),
      runWebMiddleware({
        appName: 'lpst-restaurant',
        markdown,
        next: () => Promise.resolve(new Response('html')),
        request: new Request('https://lepetitsaintthomas.com/%6denu', {
          headers: { accept: 'text/markdown' },
        }),
      }),
      runWebMiddleware({
        appName: 'lpst-restaurant',
        markdown,
        next: () =>
          Promise.resolve(
            new Response('<!doctype html><h1>404</h1>', {
              headers: { 'content-type': 'text/html; charset=utf-8' },
              status: 404,
            })
          ),
        request: new Request('https://lepetitsaintthomas.com/unknown-route', {
          headers: { accept: 'text/markdown' },
        }),
      }),
    ]);

    expect(missingMd.status).toBe(404);
    expect(missingMd.headers.get('cache-control')).toBe('no-store');
    expect(missingMd.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    expect(missingIndexMd.status).toBe(404);
    expect(missingIndexMd.headers.get('cache-control')).toBe('no-store');
    expect(missingIndexMd.headers.get('x-robots-tag')).toBe(
      'noindex, nofollow'
    );

    expect(malformedPercentMd.status).toBe(404);
    expect(encodedMd.status).toBe(200);
    expect(await encodedMd.text()).toContain('Menu Business — 25,00 €');
    expect(encodedNegotiated.status).toBe(200);
    expect(encodedNegotiated.headers.get('content-type')).toBe(
      'text/markdown; charset=utf-8'
    );
    expect(negotiated404.status).toBe(404);
    expect(negotiated404.headers.get('content-type')).toBe(
      'text/markdown; charset=utf-8'
    );
    expect(negotiated404.headers.get('vary')).toBe('Accept, Accept-Encoding');
    expect(negotiated404.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    // 6. Non-page endpoints (/api/health) are never hijacked by Accept: text/markdown.
    const apiRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      markdown,
      next: () =>
        Promise.resolve(
          new Response('{"ok":true}', {
            headers: { 'content-type': 'application/json' },
            status: 200,
          })
        ),
      request: new Request('https://lepetitsaintthomas.com/api/health', {
        headers: { accept: 'text/markdown' },
      }),
    });

    expect(apiRes.status).toBe(200);
    expect(apiRes.headers.get('content-type')).toBe('application/json');
  });
});

const checkOriginWithDefaults = (request: Request) =>
  runApiHandler(
    {
      defaults: DEFAULTS,
      fallbackEnv: {},
      request,
    },
    assertAllowedOrigin(request).pipe(Effect.as(jsonResponse({ ok: true })))
  );

describe('lpst-web-server SRE hardening regressions', () => {
  test('decodeJsonBody rejects declared and streamed oversized payloads with 413 PayloadTooLargeError', async () => {
    const PayloadSchema = Schema.Struct({ note: Schema.String });

    const declaredTooBig = new Request('https://example.com/api/contact', {
      body: JSON.stringify({ note: 'small' }),
      headers: {
        'content-length': '999999',
        'content-type': 'application/json',
      },
      method: 'POST',
    });

    const declaredExit = await Effect.runPromiseExit(
      decodeJsonBody(declaredTooBig, PayloadSchema, 256)
    );

    expect(Exit.isFailure(declaredExit)).toBe(true);
    expect(
      toErrorResponse(
        new PayloadTooLargeError({ maxBytes: 256, message: 'too large' })
      ).status
    ).toBe(413);

    const chunk = new TextEncoder().encode('a'.repeat(128));
    let pulls = 0;

    const streamedTooBig = new Request('https://example.com/api/contact', {
      body: new ReadableStream<Uint8Array>({
        pull(controller) {
          pulls += 1;
          controller.enqueue(chunk);

          if (pulls >= 10) {
            controller.close();
          }
        },
      }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });

    const streamedRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        request: streamedTooBig,
      },
      decodeJsonBody(streamedTooBig, PayloadSchema, 256).pipe(
        Effect.map((decoded) => jsonResponse(decoded))
      )
    );

    expect(streamedRes.status).toBe(413);
    expect(await streamedRes.json()).toMatchObject({
      status: 413,
      tag: 'PayloadTooLargeError',
    });
    expect(pulls).toBeLessThan(10);
  });

  test('upstreamGetJson enforces total timeout including stalled response bodies, caps body size, and forwards Retry-After on 429', async () => {
    const stalledBodyLayer = mockHttpClientLayer(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start() {
              // Headers arrive immediately; body stalls forever.
            },
          }),
          {
            headers: { 'content-type': 'application/json' },
            status: 200,
          }
        )
    );

    const stalledRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: stalledBodyLayer,
        request: new Request('https://lepetitsaintthomas.com/api/menus'),
      },
      upstreamGetJson({
        path: '/menu/public',
        responseSchema: Schema.Struct({ ok: Schema.Boolean }),
        timeout: Duration.millis(40),
      }).pipe(Effect.map((data) => jsonResponse(data)))
    );

    expect(stalledRes.status).toBe(502);
    expect(await stalledRes.json()).toMatchObject({
      status: 502,
      tag: 'UpstreamRequestError',
    });

    const oversizedLayer = mockHttpClientLayer(
      () =>
        new Response(JSON.stringify({ blob: 'x'.repeat(2048) }), {
          headers: { 'content-type': 'application/json' },
          status: 200,
        })
    );

    const oversizedRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: oversizedLayer,
        request: new Request('https://lepetitsaintthomas.com/api/menus'),
      },
      upstreamGetJson({
        maxBodyBytes: 256,
        path: '/menu/public',
        responseSchema: Schema.Struct({ blob: Schema.String }),
      }).pipe(Effect.map((data) => jsonResponse(data)))
    );

    expect(oversizedRes.status).toBe(502);
    expect(await oversizedRes.json()).toMatchObject({
      status: 502,
      tag: 'UpstreamRequestError',
    });

    const rateLimitedLayer = mockHttpClientLayer(
      () =>
        new Response(JSON.stringify({ title: 'Too many submissions' }), {
          headers: {
            'content-type': 'application/json',
            'retry-after': '120',
          },
          status: 429,
        })
    );

    const rateLimitedRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: rateLimitedLayer,
        request: new Request('https://lepetitsaintthomas.com/api/booking', {
          method: 'POST',
        }),
      },
      upstreamPostJson({
        body: { email: 'a@b.fr' },
        path: '/booking',
      }).pipe(Effect.map((data) => jsonResponse(data)))
    );

    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get('retry-after')).toBe('120');
  });

  test('assertAllowedOrigin rejects cross-site Origins with 403 and allows canonical/same-origin requests', async () => {
    const sameOrigin = await checkOriginWithDefaults(
      new Request('https://lepetitsaintthomas.com/api/booking', {
        headers: { origin: 'https://lepetitsaintthomas.com' },
        method: 'POST',
      })
    );
    expect(sameOrigin.status).toBe(200);

    const noOrigin = await checkOriginWithDefaults(
      new Request('https://lepetitsaintthomas.com/api/booking', {
        method: 'POST',
      })
    );
    expect(noOrigin.status).toBe(200);

    const foreign = await checkOriginWithDefaults(
      new Request('https://lepetitsaintthomas.com/api/booking', {
        headers: { origin: 'https://evil.example' },
        method: 'POST',
      })
    );
    expect(foreign.status).toBe(403);
    expect(await foreign.json()).toMatchObject({
      status: 403,
      tag: 'ForbiddenOriginError',
    });

    const malformed = await checkOriginWithDefaults(
      new Request('https://lepetitsaintthomas.com/api/booking', {
        headers: { origin: 'null' },
        method: 'POST',
      })
    );
    expect(malformed.status).toBe(403);
    expect(
      toErrorResponse(
        new ForbiddenOriginError({
          message: 'Origin not allowed',
          origin: 'null',
        })
      ).status
    ).toBe(403);
  });

  test('resolveForwardedVisitorHeaders attaches HMAC-signed visitor IP when PROXY_TRUST_SECRET is set', async () => {
    const secret = 'test-shared-proxy-secret-0123456789';
    const request = new Request('https://lepetitsaintthomas.com/api/booking', {
      headers: { 'cf-connecting-ip': '198.51.100.77' },
      method: 'POST',
    });

    const signedHeaders = await Effect.runPromise(
      resolveForwardedVisitorHeaders(request).pipe(
        Effect.provideService(RuntimeConfig, {
          ...DEFAULTS,
          proxyTrustSecret: secret,
        })
      )
    );

    expect(signedHeaders[CLIENT_IP_HEADER]).toBe('198.51.100.77');
    const ts = Number(signedHeaders[CLIENT_IP_TS_HEADER]);
    expect(Number.isSafeInteger(ts)).toBe(true);
    const expectedSig = await Effect.runPromise(
      signForwardedClientIp('198.51.100.77', secret, ts)
    );
    expect(signedHeaders[CLIENT_IP_SIG_HEADER]).toBe(expectedSig);
    expect(expectedSig).toMatch(/^[a-f0-9]{64}$/u);

    const unsignedHeaders = await Effect.runPromise(
      resolveForwardedVisitorHeaders(request).pipe(
        Effect.provideService(RuntimeConfig, DEFAULTS)
      )
    );
    expect(unsignedHeaders[CLIENT_IP_SIG_HEADER]).toBeUndefined();
  });

  test('runApiHandler and runWebMiddleware convert unexpected defects into 500 no-store responses (preventing Error 1101)', async () => {
    const apiRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        request: new Request('https://lepetitsaintthomas.com/api/booking', {
          method: 'POST',
        }),
      },
      Effect.die(new Error('boom inside handler'))
    );

    expect(apiRes.status).toBe(500);
    expect(apiRes.headers.get('cache-control')).toBe('no-store');
    expect(apiRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await apiRes.json()).toMatchObject({
      status: 500,
      tag: 'InternalError',
    });

    const mwRes = await runWebMiddleware({
      appName: 'lpst-restaurant',
      next: () => Promise.reject(new Error('SSR crash')),
      request: new Request('https://lepetitsaintthomas.com/menu'),
    });

    expect(mwRes.status).toBe(500);
    expect(mwRes.headers.get('cache-control')).toBe('no-store');
    expect(mwRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(mwRes.headers.get('x-content-type-options')).toBe('nosniff');
  });

  test('runWebMiddleware prevents X-Forwarded-Proto cache poisoning, protocol downgrade, non-GET/auth caching, and preview indexing', async () => {
    const canonical: CanonicalUrlOptions = {
      aliasHosts: ['www.lepetitsaintthomas.com'],
      origin: 'https://lepetitsaintthomas.com',
    };

    // Spoofed X-Forwarded-Proto: http on an https:// URL must NOT cache a 24h 301 self-redirect!
    const spoofedProtoRedirect = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      next: () => Promise.resolve(new Response('ok')),
      request: new Request('https://lepetitsaintthomas.com/menu', {
        headers: { 'x-forwarded-proto': 'http' },
      }),
    });

    expect(spoofedProtoRedirect.status).toBe(301);
    expect(spoofedProtoRedirect.headers.get('cache-control')).toBe('no-store');

    // Spoofed X-Forwarded-Proto: http on an https:// markdown index alias must NEVER downgrade to http://
    const mdDoc: MarkdownDocument = {
      canonicalUrl: 'https://lepetitsaintthomas.com/en',
      markdown: '# English Home\n',
      markdownUrl: 'https://lepetitsaintthomas.com/en.md',
      title: 'English Home',
    };
    const mdRedirect = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      markdown: {
        resolve: (pathname) => (pathname === '/en' ? mdDoc : undefined),
      },
      next: () => Promise.resolve(new Response('ok')),
      request: new Request('https://pr-7.lepetitsaintthomas.com/en/index.md', {
        headers: { 'x-forwarded-proto': 'http' },
      }),
    });

    expect(mdRedirect.status).toBe(301);
    expect(mdRedirect.headers.get('location')).toBe(
      'https://pr-7.lepetitsaintthomas.com/en.md'
    );
    expect(mdRedirect.headers.get('cache-control')).toBe('no-store');
    expect(mdRedirect.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    // Non-GET HTML and Authorization-carrying HTML must NEVER receive public CDN caching.
    const postHtml = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      next: () =>
        Promise.resolve(
          new Response('<!doctype html><h1>ok</h1>', {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        ),
      request: new Request('https://lepetitsaintthomas.com/menu', {
        method: 'POST',
      }),
    });
    expect(postHtml.headers.get('cache-control')).toBe('no-store');

    const authHtml = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      next: () =>
        Promise.resolve(
          new Response('<!doctype html><h1>ok</h1>', {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        ),
      request: new Request('https://lepetitsaintthomas.com/menu', {
        headers: { authorization: 'Bearer secret' },
      }),
    });
    expect(authHtml.headers.get('cache-control')).toBe('private, no-store');

    // Preview host HTML automatically receives X-Robots-Tag: noindex, nofollow.
    const previewHtml = await runWebMiddleware({
      appName: 'lpst-restaurant',
      canonical,
      next: () =>
        Promise.resolve(
          new Response('<!doctype html><h1>preview</h1>', {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        ),
      request: new Request('https://pr-99.lepetitsaintthomas.com/menu'),
    });
    expect(previewHtml.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });

  test('prefersMarkdown rejects pathological oversized Accept headers without burning CPU', () => {
    const hugeAccept = `${'text/plain;q=0.1, '.repeat(200)}text/markdown;q=1`;
    expect(hugeAccept.length).toBeGreaterThan(2048);
    expect(prefersMarkdown(hugeAccept)).toBe(false);

    const manyEntries = Array.from({ length: 64 }, (_, i) =>
      i === 60 ? 'text/markdown' : `application/x-${i};q=0.1`
    ).join(', ');
    expect(prefersMarkdown(manyEntries)).toBe(false);
  });

  test('readEnvFromCloudflareModule reads live env getters and tolerates non-string bindings without dropping valid strings', () => {
    let secret = 'secret-v1';
    let inRequestContext = false;

    const liveModule = {
      get env() {
        if (!inRequestContext) {
          throw new Error('Cannot access env outside request context');
        }

        return {
          API_URL: 'https://api.example.com',
          ASSETS: { fetch: () => new Response('ok') },
          PROXY_TRUST_SECRET: secret,
          PUBLIC_GA_ID: null,
          PUBLIC_TURNSTILE_SITE_KEY: 12_345,
        };
      },
    };

    // Throwing getter outside request context returns undefined cleanly.
    expect(readEnvFromCloudflareModule(liveModule)).toBeUndefined();

    // Once inside request context, valid string bindings survive non-string/null siblings.
    inRequestContext = true;
    expect(readEnvFromCloudflareModule(liveModule)).toEqual({
      API_URL: 'https://api.example.com',
      PROXY_TRUST_SECRET: 'secret-v1',
      PUBLIC_API_URL: undefined,
      PUBLIC_GA_ID: undefined,
      PUBLIC_MEASUREMENT_ID: undefined,
      PUBLIC_SITE_URL: undefined,
      PUBLIC_TURNSTILE_SITE_KEY: undefined,
      SITE_URL: undefined,
      TURNSTILE_SITE_KEY: undefined,
    });

    // Live updates on subsequent reads are observed rather than frozen.
    secret = 'secret-v2';
    expect(readEnvFromCloudflareModule(liveModule)?.PROXY_TRUST_SECRET).toBe(
      'secret-v2'
    );
  });

  test('readBoundedClientResponseText cancels workerd streams on declared oversize (2xx & non-2xx), and real FetchHttpClient aborts stalled bodies & rejects chunked oversize / empty 204', async () => {
    // 1. Declared oversized 2xx and 500 error responses cancel the body stream with 0 pulls.
    for (const status of [200, 500]) {
      let cancelled = false;
      let pulls = 0;

      const declaredOversizeLayer = mockHttpClientLayer(
        () =>
          new Response(
            new ReadableStream<Uint8Array>(
              {
                cancel() {
                  cancelled = true;
                },
                pull(controller) {
                  pulls += 1;
                  controller.enqueue(new Uint8Array(1024));
                },
              },
              { highWaterMark: 0 }
            ),
            {
              headers: {
                'content-length': String(2 * 1024 * 1024),
                'content-type': 'application/json',
              },
              status,
            }
          )
      );

      const res = await runApiHandler(
        {
          defaults: DEFAULTS,
          fallbackEnv: {},
          httpClientLayer: declaredOversizeLayer,
          request: new Request('https://lepetitsaintthomas.com/api/menus'),
        },
        upstreamGetJson({
          maxBodyBytes: 1024,
          path: '/menu/public',
          responseSchema: Schema.Struct({ ok: Schema.Boolean }),
        }).pipe(Effect.map((data) => jsonResponse(data)))
      );

      expect(res.status).toBe(502);
      expect(cancelled).toBe(true);
      expect(pulls).toBe(0);
    }

    // 2. Real FetchHttpClient against a local server: stalled body aborts cleanly, chunked oversize & empty 204 fail 502.
    let serverSawAbort = false;
    const server = Bun.serve({
      fetch(req) {
        const url = new URL(req.url);
        req.signal.addEventListener('abort', () => {
          serverSawAbort = true;
        });

        if (url.pathname === '/stall-body') {
          return new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(new TextEncoder().encode('{"partial":'));
              },
            }),
            { headers: { 'content-type': 'application/json' }, status: 200 }
          );
        }

        if (url.pathname === '/chunked-oversize') {
          return new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(
                  new TextEncoder().encode(
                    JSON.stringify({ blob: 'x'.repeat(2048) })
                  )
                );
                controller.close();
              },
            }),
            { headers: { 'content-type': 'application/json' }, status: 200 }
          );
        }

        if (url.pathname === '/empty-204') {
          return new Response(null, { status: 204 });
        }

        return Response.json({ ok: true });
      },
      hostname: '127.0.0.1',
      port: 0,
    });

    try {
      const localDefaults: WebRuntimeConfig = {
        ...DEFAULTS,
        apiUrl: `http://127.0.0.1:${server.port}`,
      };

      const stalled = await runApiHandler(
        {
          defaults: localDefaults,
          fallbackEnv: {},
          httpClientLayer: FetchHttpClient.layer,
          request: new Request('https://lepetitsaintthomas.com/api/menus'),
        },
        upstreamGetJson({
          path: '/stall-body',
          responseSchema: Schema.Struct({ ok: Schema.Boolean }),
          timeout: Duration.millis(80),
        }).pipe(Effect.map((data) => jsonResponse(data)))
      );
      expect(stalled.status).toBe(502);
      await Bun.sleep(40);
      expect(serverSawAbort).toBe(true);

      const chunked = await runApiHandler(
        {
          defaults: localDefaults,
          fallbackEnv: {},
          httpClientLayer: FetchHttpClient.layer,
          request: new Request('https://lepetitsaintthomas.com/api/menus'),
        },
        upstreamGetJson({
          maxBodyBytes: 256,
          path: '/chunked-oversize',
          responseSchema: Schema.Struct({ blob: Schema.String }),
        }).pipe(Effect.map((data) => jsonResponse(data)))
      );
      expect(chunked.status).toBe(502);

      const empty204 = await runApiHandler(
        {
          defaults: localDefaults,
          fallbackEnv: {},
          httpClientLayer: FetchHttpClient.layer,
          request: new Request('https://lepetitsaintthomas.com/api/menus'),
        },
        upstreamGetJson({
          path: '/empty-204',
          responseSchema: Schema.Struct({ ok: Schema.Boolean }),
        }).pipe(Effect.map((data) => jsonResponse(data)))
      );
      expect(empty204.status).toBe(502);

      // Successful API responses from runApiHandler also carry security headers.
      const okRes = await runApiHandler(
        {
          defaults: localDefaults,
          fallbackEnv: {},
          httpClientLayer: FetchHttpClient.layer,
          request: new Request('https://lepetitsaintthomas.com/api/menus'),
        },
        upstreamGetJson({
          path: '/ok',
          responseSchema: Schema.Struct({ ok: Schema.Boolean }),
        }).pipe(Effect.map((data) => jsonResponse(data)))
      );
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(okRes.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    } finally {
      await server.stop(true);
    }
  });

  test('runWebMiddleware cancels replaced 404 HTML streams, sets no-store on all 4xx responses, and extractClientIp lowercases IPv6', async () => {
    let downstreamCancelled = false;
    const replaced404 = await runWebMiddleware({
      appName: 'lpst-restaurant',
      markdown: { resolve: () => undefined },
      next: () =>
        Promise.resolve(
          new Response(
            new ReadableStream<Uint8Array>({
              cancel() {
                downstreamCancelled = true;
              },
              start(controller) {
                controller.enqueue(new TextEncoder().encode('<h1>404</h1>'));
              },
            }),
            {
              headers: { 'content-type': 'text/html; charset=utf-8' },
              status: 404,
            }
          )
        ),
      request: new Request('https://lepetitsaintthomas.com/nope', {
        headers: { accept: 'text/markdown' },
      }),
    });
    expect(replaced404.status).toBe(404);
    expect(downstreamCancelled).toBe(true);

    const methodNotAllowed = await runWebMiddleware({
      appName: 'lpst-restaurant',
      next: () =>
        Promise.resolve(new Response('Method Not Allowed', { status: 405 })),
      request: new Request('https://lepetitsaintthomas.com/api/health', {
        method: 'DELETE',
      }),
    });
    expect(methodNotAllowed.status).toBe(405);
    expect(methodNotAllowed.headers.get('cache-control')).toBe('no-store');

    expect(
      extractClientIp(
        new Request('https://lepetitsaintthomas.com/api/booking', {
          headers: { 'cf-connecting-ip': '2001:DB8::ABCD' },
        })
      )
    ).toBe('2001:db8::abcd');
  });

  test('loadRuntimeConfig strips repeated trailing slashes from API_URL and SITE_URL', async () => {
    const config = await Effect.runPromise(
      loadRuntimeConfig(DEFAULTS, {
        API_URL: 'https://staging-api.example.com///',
        SITE_URL: 'https://staging.example.com//',
      })
    );

    expect(config.apiUrl).toBe('https://staging-api.example.com');
    expect(config.siteUrl).toBe('https://staging.example.com');
  });

  test('upstreamGetJson and upstreamPostJson map upstream schema mismatches to 502 UpstreamRequestError instead of 400 ValidationError', async () => {
    const driftedUpstreamLayer = mockHttpClientLayer(
      () =>
        new Response(JSON.stringify({ unexpected: 123 }), {
          headers: { 'content-type': 'application/json' },
          status: 200,
        })
    );

    const getRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: driftedUpstreamLayer,
        request: new Request('https://lepetitsaintthomas.com/api/menus'),
      },
      upstreamGetJson({
        path: '/menu/public',
        responseSchema: Schema.Struct({ items: Schema.Array(Schema.String) }),
      }).pipe(Effect.map((data) => jsonResponse(data)))
    );

    expect(getRes.status).toBe(502);
    expect(await getRes.json()).toEqual({
      error: 'Upstream service unavailable',
      status: 502,
      tag: 'UpstreamRequestError',
    });

    const postRes = await runApiHandler(
      {
        defaults: DEFAULTS,
        fallbackEnv: {},
        httpClientLayer: driftedUpstreamLayer,
        request: new Request('https://lepetitsaintthomas.com/api/booking', {
          method: 'POST',
        }),
      },
      upstreamPostJson({
        body: { ok: true },
        path: '/booking',
        responseSchema: Schema.Struct({ id: Schema.String }),
      }).pipe(Effect.map((data) => jsonResponse(data)))
    );

    expect(postRes.status).toBe(502);
    expect(await postRes.json()).toEqual({
      error: 'Upstream service unavailable',
      status: 502,
      tag: 'UpstreamRequestError',
    });
  });

  test('extractClientIp, forwardVisitorHeaders, and resolveForwardedVisitorHeaders reject spoofed non-IP literals and deduplicate/cap chains', async () => {
    const bogusInputs = [
      'deadbeef',
      '....',
      ':::',
      '999.999.999.999',
      '01.2.3.4',
      '1.2.3.4:8080',
      '2001::db8::1',
      '1:2:3:4:5:6:7::8',
    ];

    for (const bogus of bogusInputs) {
      expect(
        extractClientIp(
          new Request('https://lepetitsaintthomas.com/api/booking', {
            headers: { 'x-forwarded-for': bogus },
          })
        )
      ).toBeUndefined();
    }

    // Valid IPv4, IPv6, IPv4-mapped IPv6, and trailing comma XFF are accepted.
    expect(
      extractClientIp(
        new Request('https://lepetitsaintthomas.com/api/booking', {
          headers: { 'x-forwarded-for': '198.51.100.1, ' },
        })
      )
    ).toBe('198.51.100.1');
    expect(
      extractClientIp(
        new Request('https://lepetitsaintthomas.com/api/booking', {
          headers: { 'cf-connecting-ip': '::ffff:192.0.2.128' },
        })
      )
    ).toBe('::ffff:192.0.2.128');

    // Spoofed garbage in x-forwarded-for is never signed with PROXY_TRUST_SECRET.
    const unsignedBogus = await Effect.runPromise(
      resolveForwardedVisitorHeaders(
        new Request('https://lepetitsaintthomas.com/api/booking', {
          headers: { 'x-forwarded-for': 'deadbeef' },
          method: 'POST',
        })
      ).pipe(
        Effect.provideService(RuntimeConfig, {
          ...DEFAULTS,
          proxyTrustSecret: 'test-secret',
        })
      )
    );
    expect(unsignedBogus).toEqual({});

    // forwardVisitorHeaders strips invalid IPs, avoids duplicating cf-connecting-ip, and caps XFF length.
    expect(
      forwardVisitorHeaders(
        new Request('https://lepetitsaintthomas.com/api/booking', {
          headers: {
            'cf-connecting-ip': '203.0.113.42',
            'x-forwarded-for': 'bad-hop, 198.51.100.1, 203.0.113.42',
          },
        })
      )
    ).toEqual({
      'cf-connecting-ip': '203.0.113.42',
      'x-forwarded-for': '198.51.100.1, 203.0.113.42',
    });

    const longChain = Array.from(
      { length: 12 },
      (_, i) => `198.51.100.${i + 1}`
    ).join(', ');
    const capped = forwardVisitorHeaders(
      new Request('https://lepetitsaintthomas.com/api/booking', {
        headers: { 'x-forwarded-for': longChain },
      })
    );
    expect(capped['x-forwarded-for']?.split(', ')).toHaveLength(8);
  });

  test('assertAllowedOrigin rejects empty Origin headers and cross-site Sec-Fetch-Site without Origin', async () => {
    const emptyOrigin = await checkOriginWithDefaults(
      new Request('https://lepetitsaintthomas.com/api/booking', {
        headers: { origin: '   ' },
        method: 'POST',
      })
    );
    expect(emptyOrigin.status).toBe(403);

    const crossSiteFetch = await checkOriginWithDefaults(
      new Request('https://lepetitsaintthomas.com/api/booking', {
        headers: { 'sec-fetch-site': 'cross-site' },
        method: 'POST',
      })
    );
    expect(crossSiteFetch.status).toBe(403);

    const sameOriginFetch = await checkOriginWithDefaults(
      new Request('https://lepetitsaintthomas.com/api/booking', {
        headers: { 'sec-fetch-site': 'same-origin' },
        method: 'POST',
      })
    );
    expect(sameOriginFetch.status).toBe(200);
  });

  test('createTranslator does not leak Object.prototype properties during lookup or interpolation', () => {
    const t = createTranslator(
      { greeting: 'Bonjour {name} {toString} {constructor}' },
      'common',
      'fr'
    );

    expect(t('greeting', { name: 'Alice' })).toBe(
      'Bonjour Alice {toString} {constructor}'
    );
    expect(() => t('toString')).toThrow(
      'Missing translation key "common.toString" for locale "fr"'
    );
  });

  test('matchRedirect joins preserved query parameters with & when destination already has a query string', () => {
    const rulesWithQuery: readonly RedirectRule[] = [
      {
        destination: '/booking?type=catering',
        kind: 'exact',
        preserveQuery: true,
        source: '/catering-request',
        status: 301,
      },
    ];

    expect(
      matchRedirect(
        new URL('https://lepetitsaintthomas.com/catering-request?utm=spring'),
        rulesWithQuery
      )
    ).toEqual({
      location: '/booking?type=catering&utm=spring',
      status: 301,
    });
  });

  test('serializeJsonLd escapes >, &, U+2028, U+2029 and formatSitemapXml escapes changeFrequency without blank link lines', () => {
    const data = {
      '@context': 'https://schema.org',
      name: 'A & B --> </script>\u2028\u2029',
    };
    const serialized = serializeJsonLd(data);

    expect(serialized).not.toContain('<');
    expect(serialized).not.toContain('>');
    expect(serialized).not.toContain('&');
    expect(serialized).not.toContain('\u2028');
    expect(serialized).not.toContain('\u2029');
    expect(JSON.parse(serialized)).toEqual(data);

    const xml = formatSitemapXml([
      {
        alternates: { languages: {} },
        changeFrequency: 'weekly<&>',
        priority: 0.8,
        url: 'https://lepetitsaintthomas.com/',
      },
    ]);

    expect(xml).toContain('<changefreq>weekly&lt;&amp;&gt;</changefreq>');
    expect(xml).not.toContain('</loc>\n\n');
  });
});
