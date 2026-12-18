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

/**
 * Ensures error responses and admin HTML shells are never stored in shared
 * caches or stale browser caches across deployments (stale `index.html` after
 * a deploy breaks hashed `/assets/*` chunk loads).
 */
const withAdminCachePolicy = (response: Response): Response => {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  const isError = response.status >= 400;
  const isHtml = contentType.startsWith('text/html');

  if (isHtml) {
    const headers = new Headers(response.headers);
    headers.set('cache-control', 'private, no-cache, no-store');

    return new Response(response.body, {
      headers,
      status: response.status,
      statusText: response.statusText,
    });
  }

  if (!isError || response.headers.has('cache-control')) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.set('cache-control', 'no-store');

  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  });
};

const isReadMethod = (method: string): boolean =>
  method === 'GET' || method === 'HEAD';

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
        Effect.promise(() => assetsFetcher.fetch(request)).pipe(
          Effect.map((res) =>
            applySecurityHeaders(withAdminCachePolicy(res), { noIndex: true })
          ),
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
