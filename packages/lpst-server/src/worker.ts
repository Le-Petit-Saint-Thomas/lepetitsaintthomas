// Cloudflare Worker entrypoint for the LPST API (`api.lepetitsaintthomas.com`
// + `assets.lepetitsaintthomas.com`), backed by D1, native R2, and Gmail API.
import type { D1Database } from '@cloudflare/workers-types';
import { ConfigProvider, Layer } from 'effect';
import { FetchHttpClient, HttpRouter } from 'effect/http';

import { TrustCloudflareEdge } from '#app/routes.ts';
import { AppLive, SECURITY_HEADERS, SERVER_MAX_REQUEST_BODY_BYTES } from '#app/server.ts';
import { D1Binding } from '#shared/database.ts';
import { R2Binding } from '#storage/storage.ts';
import type { R2BucketLike } from '#storage/storage.ts';

export const DEFAULT_ASSETS_HOST = 'assets.lepetitsaintthomas.com';

export interface WorkerEnv {
  readonly ADMIN_CLIENT_URL?: string;
  readonly ASSETS_HOST?: string;
  readonly BETTER_AUTH_SECRET?: string;
  readonly DB: D1Database;
  readonly GIFT_CARD_API_KEY?: string;
  readonly GMAIL_SENDER_EMAIL?: string;
  readonly GMAIL_SERVICE_ACCOUNT_EMAIL?: string;
  readonly GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY?: string;
  readonly GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY_ID?: string;
  readonly GOOGLE_CLIENT_ID?: string;
  readonly GOOGLE_CLIENT_SECRET?: string;
  readonly LCST_CONTACT_EMAIL?: string;
  readonly LPST_RESERVATION_EMAIL?: string;
  readonly MAIL_FROM?: string;
  readonly MENUS_BUCKET: R2BucketLike;
  readonly NODE_ENV?: string;
  readonly PROXY_TRUST_SECRET?: string;
  readonly SERVER_URL?: string;
  readonly STORAGE_PUBLIC_BASE_URL?: string;
  readonly TURNSTILE_SECRET_KEY?: string;
}

const isString = (value: unknown): value is string => typeof value === 'string';

const makeWorkerConfigProvider = (env: WorkerEnv) => {
  const entries: Record<string, string> = {};

  for (const [key, value] of Object.entries(env)) {
    if (isString(value)) {
      entries[key] = value;
    }
  }

  return ConfigProvider.fromEnvRecord(entries);
};

const ASSETS_ALLOWED_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export type AssetsRewriteResult =
  | { readonly kind: 'forward'; readonly request: Request; readonly stripSetCookie: boolean }
  | { readonly kind: 'respond'; readonly response: Response };

/**
 * Enforces the `assets.lepetitsaintthomas.com` contract on the Worker:
 * - Only `GET` / `HEAD` / `OPTIONS` on `/menus/*` are served, rewritten to
 *   `/menu/files/menus/*`.
 * - Incoming `Cookie` and `Authorization` headers are stripped, and outgoing
 *   `Set-Cookie` headers are removed so menu PDFs stay cookie-free & cacheable.
 * - Any other path on the assets host returns `404`.
 */
export const rewriteAssetsRequest = (
  request: Request,
  assetsHost: string = DEFAULT_ASSETS_HOST
): AssetsRewriteResult => {
  const url = new URL(request.url);

  if (url.hostname.toLowerCase() !== assetsHost.toLowerCase()) {
    return { kind: 'forward', request, stripSetCookie: false };
  }

  if (!url.pathname.startsWith('/menus/')) {
    return {
      kind: 'respond',
      response: new Response(null, { headers: SECURITY_HEADERS, status: 404 }),
    };
  }

  if (!ASSETS_ALLOWED_METHODS.has(request.method)) {
    return {
      kind: 'respond',
      response: new Response(null, {
        headers: { ...SECURITY_HEADERS, allow: 'GET, HEAD, OPTIONS' },
        status: 405,
      }),
    };
  }

  const rewrittenUrl = new URL(url.href);

  rewrittenUrl.pathname = `/menu/files${url.pathname}`;

  const headers = new Headers(request.headers);

  headers.delete('cookie');
  headers.delete('authorization');

  return {
    kind: 'forward',
    request: new Request(rewrittenUrl.href, {
      headers,
      method: request.method,
    }),
    stripSetCookie: true,
  };
};

const makeWorkerLayer = (env: WorkerEnv) =>
  AppLive.pipe(
    Layer.provide(Layer.succeed(D1Binding, env.DB)),
    Layer.provide(Layer.succeed(R2Binding, env.MENUS_BUCKET)),
    Layer.provide(Layer.succeed(TrustCloudflareEdge, true)),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(ConfigProvider.layer(makeWorkerConfigProvider(env)))
  );

const buildWebHandler = (env: WorkerEnv) => HttpRouter.toWebHandler(makeWorkerLayer(env));

type WebHandlerEntry = ReturnType<typeof buildWebHandler>;

/**
 * Builds a Cloudflare Worker `fetch` handler caching the compiled router and
 * refreshing GCP credentials per `env` instance within an isolate.
 */
export const createWorkerHandler = () => {
  const handlers = new WeakMap<WorkerEnv, WebHandlerEntry>();

  const handlerFor = (env: WorkerEnv): WebHandlerEntry => {
    const existing = handlers.get(env);

    if (existing !== undefined) {
      return existing;
    }

    const created = buildWebHandler(env);

    handlers.set(env, created);

    return created;
  };

  return {
    dispose: async (env: WorkerEnv): Promise<void> => {
      const existing = handlers.get(env);

      if (existing !== undefined) {
        handlers.delete(env);
        await existing.dispose();
      }
    },
    fetch: async (request: Request, env: WorkerEnv): Promise<Response> => {
      const contentLength = Number(request.headers.get('content-length') ?? 0);

      if (Number.isFinite(contentLength) && contentLength > SERVER_MAX_REQUEST_BODY_BYTES) {
        return new Response('{"status":413,"title":"Request body is too large"}', {
          headers: {
            ...SECURITY_HEADERS,
            'content-type': 'application/json; charset=utf-8',
          },
          status: 413,
        });
      }

      const assetsHost =
        isString(env.ASSETS_HOST) && env.ASSETS_HOST.trim() !== ''
          ? env.ASSETS_HOST.trim()
          : DEFAULT_ASSETS_HOST;

      const rewritten = rewriteAssetsRequest(request, assetsHost);

      if (rewritten.kind === 'respond') {
        return rewritten.response;
      }

      const response = await handlerFor(env).handler(rewritten.request);

      if (!rewritten.stripSetCookie || !response.headers.has('set-cookie')) {
        return response;
      }

      const cleanHeaders = new Headers(response.headers);

      cleanHeaders.delete('set-cookie');

      const nullBodyStatus =
        response.status === 101 ||
        response.status === 204 ||
        response.status === 205 ||
        response.status === 304;

      if (nullBodyStatus) {
        void response.body?.cancel();
      }

      return new Response(nullBodyStatus ? null : response.body, {
        headers: cleanHeaders,
        status: response.status,
        statusText: response.statusText,
      });
    },
  };
};

const defaultWorker = createWorkerHandler();

export default {
  fetch: defaultWorker.fetch,
};
