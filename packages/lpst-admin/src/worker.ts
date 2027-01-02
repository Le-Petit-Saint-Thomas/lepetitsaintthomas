import * as Effect from 'effect/Effect';
import {
  applySecurityHeaders,
  hasMismatchedForwardedProto,
  healthResponse,
  jsonResponse,
  matchCanonicalRedirect,
  runApiHandler,
  RuntimeConfig,
  StructuredLoggerLive,
  withRequestLogging,
} from 'lpst-web-server';
import type {
  CanonicalUrlOptions,
  EnvRecord,
  WebRuntimeConfig,
} from 'lpst-web-server';

export const ADMIN_DEFAULTS: WebRuntimeConfig = {
  apiUrl: 'https://api.lepetitsaintthomas.com',
  appName: 'lpst-admin',
  siteUrl: 'https://admin.lepetitsaintthomas.com',
};

export const ADMIN_CANONICAL: CanonicalUrlOptions = {
  aliasHosts: ['www.admin.lepetitsaintthomas.com'],
  origin: ADMIN_DEFAULTS.siteUrl,
};

export interface AssetsFetcher {
  readonly fetch: (request: Request) => Promise<Response>;
}

export interface AdminWorkerEnv {
  readonly API_URL?: string;
  readonly ASSETS?: AssetsFetcher;
  readonly SITE_URL?: string;
}

const toEnvRecord = (env: AdminWorkerEnv): EnvRecord => ({
  API_URL: env.API_URL,
  SITE_URL: env.SITE_URL,
});

const publicConfigResponse = Effect.gen(function* publicConfig() {
  const config = yield* RuntimeConfig;

  return jsonResponse({
    apiUrl: config.apiUrl,
    appName: config.appName,
    siteUrl: config.siteUrl,
  });
});

const resolveCanonicalOrigin = (rawSiteUrl: string | undefined): string => {
  const trimmed = rawSiteUrl?.trim().replace(/\/$/u, '');

  if (trimmed === undefined || trimmed.length === 0) {
    return ADMIN_CANONICAL.origin;
  }

  if (!URL.canParse(trimmed)) {
    return ADMIN_CANONICAL.origin;
  }

  const parsed = new URL(trimmed);

  return parsed.protocol === 'http:' || parsed.protocol === 'https:'
    ? parsed.origin
    : ADMIN_CANONICAL.origin;
};

const STATIC_ASSET_EXTENSION_RE =
  /\.(?:avif|css|gif|ico|jpeg|jpg|js|json|map|mjs|otf|pdf|png|svg|ttf|txt|wasm|webp|woff|woff2|xml)$/iu;

const IMMUTABLE_ASSET_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const HTML_SHELL_CACHE_CONTROL = 'private, no-cache, no-store';

const isStaticAssetPath = (pathname: string): boolean => {
  const lower = pathname.toLowerCase();

  return (
    lower.startsWith('/assets/') ||
    lower.startsWith('/logos/') ||
    STATIC_ASSET_EXTENSION_RE.test(lower)
  );
};

const isHashedAssetPath = (pathname: string): boolean =>
  pathname.toLowerCase().startsWith('/assets/');

const cancelResponseBody = async (response: Response): Promise<void> => {
  try {
    await response.body?.cancel();
  } catch {
    // Ignore stream cancellation errors on discarded responses.
  }
};

const staticAssetNotFoundResponse = (method: string): Response =>
  new Response(method === 'HEAD' ? null : 'Not found', {
    headers: {
      'cache-control': 'no-store',
      'content-type': 'text/plain; charset=utf-8',
    },
    status: 404,
  });

/**
 * Ensures error responses are never cached (overwriting any upstream
 * `_headers` directive), admin HTML shells are never stored across
 * deployments (stale `index.html` breaks hashed `/assets/*` chunk loads), and
 * successful hashed `/assets/*` responses carry 1-year `immutable` caching.
 */
const withAdminCachePolicy = (
  response: Response,
  pathname: string,
  isSpaFallback: boolean
): Response => {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  const isError = response.status >= 400;
  const isHtml = contentType.startsWith('text/html');

  if (isError) {
    const headers = new Headers(response.headers);
    headers.set('cache-control', 'no-store');

    return new Response(response.body, {
      headers,
      status: response.status,
      statusText: response.statusText,
    });
  }

  if (isHtml || isSpaFallback) {
    const headers = new Headers(response.headers);
    headers.set('cache-control', HTML_SHELL_CACHE_CONTROL);

    return new Response(response.body, {
      headers,
      status: response.status,
      statusText: response.statusText,
    });
  }

  if (
    isHashedAssetPath(pathname) &&
    (response.status === 200 || response.status === 304)
  ) {
    const headers = new Headers(response.headers);
    headers.set('cache-control', IMMUTABLE_ASSET_CACHE_CONTROL);

    return new Response(response.body, {
      headers,
      status: response.status,
      statusText: response.statusText,
    });
  }

  return response;
};

const isReadMethod = (method: string): boolean =>
  method === 'GET' || method === 'HEAD';

const fetchSpaShell = async (
  assetsFetcher: AssetsFetcher,
  request: Request,
  url: URL
): Promise<Response> => {
  const buildShellRequest = (shellPath: '/' | '/index.html'): Request =>
    new Request(new URL(shellPath, url.origin), {
      headers: request.headers,
      method: request.method,
    });

  // Under Cloudflare's default `htmlHandling: 'auto-trailing-slash'`, `/`
  // serves `/index.html` with 200 OK whereas `/index.html` 307-redirects to
  // `/`. Try `/` first and fall back to `/index.html` when `htmlHandling` is
  // `'none'` or a custom asset fetcher keys directly on `/index.html`.
  if (url.pathname !== '/') {
    const rootResponse = await assetsFetcher.fetch(buildShellRequest('/'));

    if (rootResponse.status !== 404) {
      return rootResponse;
    }

    await cancelResponseBody(rootResponse);
  }

  if (url.pathname === '/index.html') {
    return staticAssetNotFoundResponse(request.method);
  }

  return await assetsFetcher.fetch(buildShellRequest('/index.html'));
};

const fetchAdminAssetOrSpa = async (
  assetsFetcher: AssetsFetcher,
  request: Request,
  url: URL
): Promise<Response> => {
  const response = await assetsFetcher.fetch(request);
  const staticAsset = isStaticAssetPath(url.pathname);
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';

  // Defensive guard: never serve an HTML document for a static asset path even
  // if an upstream asset layer falls back to index.html.
  if (
    staticAsset &&
    response.status < 400 &&
    contentType.startsWith('text/html')
  ) {
    await cancelResponseBody(response);

    return staticAssetNotFoundResponse(request.method);
  }

  if (response.status === 404) {
    if (staticAsset || !isReadMethod(request.method)) {
      await cancelResponseBody(response);

      return staticAssetNotFoundResponse(request.method);
    }

    await cancelResponseBody(response);
    const shellResponse = await fetchSpaShell(assetsFetcher, request, url);

    return withAdminCachePolicy(shellResponse, '/index.html', true);
  }

  return withAdminCachePolicy(response, url.pathname, false);
};

export const handleAdminWorkerRequest = async (
  request: Request,
  env: AdminWorkerEnv
): Promise<Response> => {
  const url = new URL(request.url);
  const origin = resolveCanonicalOrigin(env.SITE_URL);
  const mismatchedProto = hasMismatchedForwardedProto(request, url);
  const canonicalRedirect = matchCanonicalRedirect(request, {
    aliasHosts: ADMIN_CANONICAL.aliasHosts,
    origin,
  });

  if (canonicalRedirect !== undefined) {
    return applySecurityHeaders(
      new Response(null, {
        headers: {
          'cache-control': mismatchedProto
            ? 'no-store'
            : 'public, max-age=3600',
          location: canonicalRedirect.location,
        },
        status: canonicalRedirect.status,
      }),
      { noIndex: true }
    );
  }

  if (url.pathname === '/api/health') {
    if (!isReadMethod(request.method)) {
      return applySecurityHeaders(
        jsonResponse({ error: 'Method not allowed', status: 405 }, 405, {
          allow: 'GET, HEAD',
        }),
        { noIndex: true }
      );
    }

    const response = await runApiHandler(
      {
        defaults: ADMIN_DEFAULTS,
        request,
        workerEnv: toEnvRecord(env),
      },
      healthResponse
    );

    return applySecurityHeaders(response, { noIndex: true });
  }

  if (url.pathname === '/api/config') {
    if (!isReadMethod(request.method)) {
      return applySecurityHeaders(
        jsonResponse({ error: 'Method not allowed', status: 405 }, 405, {
          allow: 'GET, HEAD',
        }),
        { noIndex: true }
      );
    }

    const response = await runApiHandler(
      {
        defaults: ADMIN_DEFAULTS,
        request,
        workerEnv: toEnvRecord(env),
      },
      publicConfigResponse
    );

    return applySecurityHeaders(response, { noIndex: true });
  }

  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return applySecurityHeaders(
      jsonResponse(
        { error: 'Not found', status: 404, tag: 'NotFoundError' },
        404
      ),
      { noIndex: true }
    );
  }

  if (env.ASSETS !== undefined) {
    const assetsFetcher = env.ASSETS;

    const assetResponse = await Effect.runPromise(
      withRequestLogging(
        ADMIN_DEFAULTS.appName,
        request,
        Effect.promise(() =>
          fetchAdminAssetOrSpa(assetsFetcher, request, url)
        ).pipe(
          Effect.map((res) => applySecurityHeaders(res, { noIndex: true })),
          Effect.catchCause((cause) =>
            Effect.logError('Admin ASSETS fetch failed', cause).pipe(
              Effect.as(
                applySecurityHeaders(
                  new Response('Asset service unavailable', {
                    headers: {
                      'cache-control': 'no-store',
                      'content-type': 'text/plain; charset=utf-8',
                    },
                    status: 502,
                  }),
                  { noIndex: true }
                )
              )
            )
          )
        )
      ).pipe(Effect.provide(StructuredLoggerLive))
    );

    return assetResponse;
  }

  return applySecurityHeaders(
    new Response('Not found', {
      headers: { 'cache-control': 'no-store' },
      status: 404,
    }),
    {
      noIndex: true,
    }
  );
};

export default {
  fetch: handleAdminWorkerRequest,
};
