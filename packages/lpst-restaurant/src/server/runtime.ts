import type * as Effect from 'effect/Effect';
import type { HttpClient } from 'effect/http';
import { resolveRuntimeConfig, runAstroApi } from 'lpst-web-server';
import type {
  AstroCloudflareLocals,
  RuntimeConfig,
  WebRuntimeConfig,
  WebServerError,
} from 'lpst-web-server';

export const RESTAURANT_DEFAULTS: WebRuntimeConfig = {
  apiUrl: 'https://api.lepetitsaintthomas.com',
  appName: 'lpst-restaurant',
  siteUrl: 'https://lepetitsaintthomas.com',
};

export const resolveRestaurantRuntimeConfig = (
  locals?: AstroCloudflareLocals
): Promise<WebRuntimeConfig> =>
  resolveRuntimeConfig(RESTAURANT_DEFAULTS, locals);

export const runRestaurantApi = (
  request: Request,
  locals: AstroCloudflareLocals | undefined,
  effect: Effect.Effect<
    Response,
    WebServerError,
    RuntimeConfig | HttpClient.HttpClient
  >
): Promise<Response> =>
  runAstroApi(RESTAURANT_DEFAULTS, request, locals, effect);
