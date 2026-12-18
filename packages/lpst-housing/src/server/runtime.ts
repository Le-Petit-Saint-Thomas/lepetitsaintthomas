import type * as Effect from 'effect/Effect';
import type { HttpClient } from 'effect/http';
import { resolveRuntimeConfig, runAstroApi } from 'lpst-web-server';
import type {
  AstroCloudflareLocals,
  WebRuntimeConfig,
  WebServerError,
} from 'lpst-web-server';
import type { RuntimeConfig } from 'lpst-web-server';

export const HOUSING_DEFAULTS: WebRuntimeConfig = {
  apiUrl: 'https://api.lepetitsaintthomas.com',
  appName: 'lpst-housing',
  siteUrl: 'https://leclosdupetitsaintthomas.com',
};

export const resolveHousingRuntimeConfig = (
  locals?: AstroCloudflareLocals
): Promise<WebRuntimeConfig> => resolveRuntimeConfig(HOUSING_DEFAULTS, locals);

export const runHousingApi = (
  request: Request,
  locals: AstroCloudflareLocals | undefined,
  effect: Effect.Effect<
    Response,
    WebServerError,
    RuntimeConfig | HttpClient.HttpClient
  >
): Promise<Response> => runAstroApi(HOUSING_DEFAULTS, request, locals, effect);
