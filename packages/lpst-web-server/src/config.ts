import {
  Config,
  ConfigProvider,
  Context,
  Effect,
  Layer,
  Option,
  Schema,
} from 'effect';

import { RuntimeConfigError } from './errors';
import { StructuredLoggerLive } from './logger';

export const WebEnvBindingsSchema = Schema.Struct({
  API_URL: Schema.optional(Schema.String),
  PROXY_TRUST_SECRET: Schema.optional(Schema.String),
  PUBLIC_API_URL: Schema.optional(Schema.String),
  PUBLIC_GA_ID: Schema.optional(Schema.String),
  PUBLIC_MEASUREMENT_ID: Schema.optional(Schema.String),
  PUBLIC_SITE_URL: Schema.optional(Schema.String),
  PUBLIC_TURNSTILE_SITE_KEY: Schema.optional(Schema.String),
  SITE_URL: Schema.optional(Schema.String),
  TURNSTILE_SITE_KEY: Schema.optional(Schema.String),
});

export type EnvRecord = typeof WebEnvBindingsSchema.Type;

export interface AstroCloudflareLocals {
  readonly cfContext?: object;
  readonly env?: EnvRecord;
  readonly runtime?: {
    readonly env?: EnvRecord;
  };
}

export const WebRuntimeConfigSchema = Schema.Struct({
  analyticsId: Schema.optional(Schema.String),
  apiUrl: Schema.String,
  appName: Schema.String,
  proxyTrustSecret: Schema.optional(Schema.String),
  siteUrl: Schema.String,
  turnstileSiteKey: Schema.optional(Schema.String),
});

export type WebRuntimeConfig = typeof WebRuntimeConfigSchema.Type;

export class RuntimeConfig extends Context.Service<
  RuntimeConfig,
  WebRuntimeConfig
>()('lpst-web-server/RuntimeConfig') {}

const normalizeOptional = (
  value: Option.Option<string>
): string | undefined => {
  if (Option.isNone(value)) {
    return undefined;
  }

  const trimmed = value.value.trim();

  return trimmed.length === 0 ? undefined : trimmed;
};

const stripTrailingSlash = (url: string): string =>
  url.endsWith('/') ? url.slice(0, -1) : url;

const isValidHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);

    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Extracts Worker env bindings from Astro `locals` when explicitly provided
 * (e.g. unit tests or custom adapters), safely tolerating Astro 6+/7's throwing
 * `locals.runtime.env` deprecation getter.
 */
export const extractWorkerEnvFromLocals = (
  locals?: AstroCloudflareLocals
): EnvRecord | undefined => {
  if (locals === undefined) {
    return undefined;
  }

  if (locals.env !== undefined) {
    return locals.env;
  }

  try {
    return locals.runtime?.env;
  } catch {
    return undefined;
  }
};

const CLOUDFLARE_WORKERS_SPECIFIER = 'cloudflare:workers';

export interface CloudflareWorkersEnvNamespace {
  readonly env?: object | null;
}

const isNonNullObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null;

const isCloudflareWorkersNamespace = (
  value: unknown
): value is CloudflareWorkersEnvNamespace =>
  isNonNullObject(value) && 'env' in value;

const isStringValue = (value: unknown): value is string =>
  typeof value === 'string';

/**
 * Reads known string runtime bindings live from a `cloudflare:workers` module
 * namespace, safely ignoring non-string bindings (`ASSETS`, KV namespaces,
 * `null`, numbers) and tolerating getters that throw outside request context.
 */
export const readEnvFromCloudflareModule = (
  mod: CloudflareWorkersEnvNamespace | undefined
): EnvRecord | undefined => {
  if (mod === undefined) {
    return undefined;
  }

  let rawEnv: object | null | undefined;

  try {
    rawEnv = mod.env;
  } catch {
    return undefined;
  }

  if (!isNonNullObject(rawEnv)) {
    return undefined;
  }

  const strings = new Map<string, string>();

  for (const [key, value] of Object.entries(rawEnv)) {
    if (isStringValue(value)) {
      strings.set(key, value);
    }
  }

  return {
    API_URL: strings.get('API_URL'),
    PROXY_TRUST_SECRET: strings.get('PROXY_TRUST_SECRET'),
    PUBLIC_API_URL: strings.get('PUBLIC_API_URL'),
    PUBLIC_GA_ID: strings.get('PUBLIC_GA_ID'),
    PUBLIC_MEASUREMENT_ID: strings.get('PUBLIC_MEASUREMENT_ID'),
    PUBLIC_SITE_URL: strings.get('PUBLIC_SITE_URL'),
    PUBLIC_TURNSTILE_SITE_KEY: strings.get('PUBLIC_TURNSTILE_SITE_KEY'),
    SITE_URL: strings.get('SITE_URL'),
    TURNSTILE_SITE_KEY: strings.get('TURNSTILE_SITE_KEY'),
  };
};

let cachedCloudflareWorkersModule: CloudflareWorkersEnvNamespace | undefined;
let cloudflareWorkersImportAttempted = false;

/**
 * Reads runtime bindings from Cloudflare's built-in `cloudflare:workers` module
 * when executing inside `workerd` (Cloudflare Workers / Astro 7 adapter),
 * returning `undefined` cleanly in Node/Bun test environments. Caches only the
 * live module namespace reference once per isolate and evaluates `mod.env`
 * fresh on every request so request-scoped getters never freeze on first read.
 */
export const readCloudflareWorkersEnv: Effect.Effect<EnvRecord | undefined> =
  Effect.suspend(() => {
    if (cloudflareWorkersImportAttempted) {
      return Effect.sync(() =>
        readEnvFromCloudflareModule(cachedCloudflareWorkersModule)
      );
    }

    return Effect.tryPromise({
      catch: () => undefined,
      try: () => import(/* @vite-ignore */ CLOUDFLARE_WORKERS_SPECIFIER),
    }).pipe(
      Effect.map((mod) =>
        isCloudflareWorkersNamespace(mod) ? mod : undefined
      ),
      Effect.tap((mod) =>
        Effect.sync(() => {
          cachedCloudflareWorkersModule = mod;
          cloudflareWorkersImportAttempted = true;
        })
      ),
      Effect.map((mod) => readEnvFromCloudflareModule(mod)),
      Effect.catch(() =>
        Effect.sync(() => {
          cachedCloudflareWorkersModule = undefined;
          cloudflareWorkersImportAttempted = true;

          return undefined;
        })
      )
    );
  });

/**
 * Extracts known string runtime bindings from a Cloudflare Worker `env` object
 * (ignoring non-string bindings like KV, R2, or Fetcher) and merges with fallbackEnv.
 */
export const collectEnvRecord = (
  workerEnv?: EnvRecord,
  fallbackEnv?: EnvRecord
): EnvRecord => ({
  API_URL: workerEnv?.API_URL ?? fallbackEnv?.API_URL,
  PROXY_TRUST_SECRET:
    workerEnv?.PROXY_TRUST_SECRET ?? fallbackEnv?.PROXY_TRUST_SECRET,
  PUBLIC_API_URL: workerEnv?.PUBLIC_API_URL ?? fallbackEnv?.PUBLIC_API_URL,
  PUBLIC_GA_ID: workerEnv?.PUBLIC_GA_ID ?? fallbackEnv?.PUBLIC_GA_ID,
  PUBLIC_MEASUREMENT_ID:
    workerEnv?.PUBLIC_MEASUREMENT_ID ?? fallbackEnv?.PUBLIC_MEASUREMENT_ID,
  PUBLIC_SITE_URL: workerEnv?.PUBLIC_SITE_URL ?? fallbackEnv?.PUBLIC_SITE_URL,
  PUBLIC_TURNSTILE_SITE_KEY:
    workerEnv?.PUBLIC_TURNSTILE_SITE_KEY ??
    fallbackEnv?.PUBLIC_TURNSTILE_SITE_KEY,
  SITE_URL: workerEnv?.SITE_URL ?? fallbackEnv?.SITE_URL,
  TURNSTILE_SITE_KEY:
    workerEnv?.TURNSTILE_SITE_KEY ?? fallbackEnv?.TURNSTILE_SITE_KEY,
});

const readRuntimeConfigWithProvider = (
  defaults: WebRuntimeConfig,
  provider: ConfigProvider.ConfigProvider
): Effect.Effect<WebRuntimeConfig, RuntimeConfigError> =>
  Effect.gen(function* readConfig() {
    const apiUrlOpt = yield* Config.option(Config.String('API_URL'));
    const publicApiUrlOpt = yield* Config.option(
      Config.String('PUBLIC_API_URL')
    );
    const siteUrlOpt = yield* Config.option(Config.String('SITE_URL'));
    const publicSiteUrlOpt = yield* Config.option(
      Config.String('PUBLIC_SITE_URL')
    );
    const publicTurnstileOpt = yield* Config.option(
      Config.String('PUBLIC_TURNSTILE_SITE_KEY')
    );
    const turnstileOpt = yield* Config.option(
      Config.String('TURNSTILE_SITE_KEY')
    );
    const gaIdOpt = yield* Config.option(Config.String('PUBLIC_GA_ID'));
    const measurementIdOpt = yield* Config.option(
      Config.String('PUBLIC_MEASUREMENT_ID')
    );
    const proxyTrustSecretOpt = yield* Config.option(
      Config.String('PROXY_TRUST_SECRET')
    );

    const rawApiUrl =
      normalizeOptional(apiUrlOpt) ??
      normalizeOptional(publicApiUrlOpt) ??
      defaults.apiUrl;

    const rawSiteUrl =
      normalizeOptional(siteUrlOpt) ??
      normalizeOptional(publicSiteUrlOpt) ??
      defaults.siteUrl;

    const turnstileSiteKey =
      normalizeOptional(publicTurnstileOpt) ??
      normalizeOptional(turnstileOpt) ??
      defaults.turnstileSiteKey;

    const analyticsId =
      normalizeOptional(gaIdOpt) ??
      normalizeOptional(measurementIdOpt) ??
      defaults.analyticsId;

    const proxyTrustSecret =
      normalizeOptional(proxyTrustSecretOpt) ?? defaults.proxyTrustSecret;

    const apiUrl = stripTrailingSlash(rawApiUrl);
    const siteUrl = stripTrailingSlash(rawSiteUrl);

    if (!isValidHttpUrl(apiUrl)) {
      return yield* new RuntimeConfigError({
        key: 'API_URL',
        message: `Invalid API_URL: "${rawApiUrl}"`,
      });
    }

    if (!isValidHttpUrl(siteUrl)) {
      return yield* new RuntimeConfigError({
        key: 'SITE_URL',
        message: `Invalid SITE_URL: "${rawSiteUrl}"`,
      });
    }

    return {
      analyticsId,
      apiUrl,
      appName: defaults.appName,
      proxyTrustSecret,
      siteUrl,
      turnstileSiteKey,
    };
  }).pipe(
    Effect.provide(ConfigProvider.layer(provider)),
    Effect.catchTag('ConfigError', (error) =>
      Effect.fail(
        new RuntimeConfigError({
          key: 'ConfigProvider',
          message: String(error),
        })
      )
    )
  );

/** Loads and validates runtime configuration through Effect Config. */
export const loadRuntimeConfig = (
  defaults: WebRuntimeConfig,
  envRecord: EnvRecord
): Effect.Effect<WebRuntimeConfig, RuntimeConfigError> =>
  readRuntimeConfigWithProvider(
    defaults,
    ConfigProvider.fromEnvRecord(envRecord)
  );

const buildConfigProvider = (
  workerEnv?: EnvRecord,
  fallbackEnv?: EnvRecord
): ConfigProvider.ConfigProvider => {
  const explicit = ConfigProvider.fromEnvRecord(
    collectEnvRecord(workerEnv, fallbackEnv)
  );

  return fallbackEnv === undefined
    ? ConfigProvider.orElse(explicit, ConfigProvider.fromEnv())
    : explicit;
};

export const makeRuntimeConfigLayer = (
  defaults: WebRuntimeConfig,
  workerEnv?: EnvRecord,
  fallbackEnv?: EnvRecord
): Layer.Layer<RuntimeConfig, RuntimeConfigError> =>
  Layer.effect(
    RuntimeConfig,
    Effect.gen(function* buildRuntimeConfig() {
      const cfEnv =
        workerEnv === undefined && fallbackEnv === undefined
          ? yield* readCloudflareWorkersEnv
          : undefined;

      return yield* readRuntimeConfigWithProvider(
        defaults,
        buildConfigProvider(workerEnv ?? cfEnv, fallbackEnv)
      );
    })
  );

/** Resolves runtime configuration for an Astro SSR request from Worker env bindings. */
export const resolveRuntimeConfig = (
  defaults: WebRuntimeConfig,
  locals?: AstroCloudflareLocals
): Promise<WebRuntimeConfig> =>
  Effect.runPromise(
    Effect.gen(function* resolveConfig() {
      const explicitEnv = extractWorkerEnvFromLocals(locals);
      const cfEnv =
        explicitEnv === undefined ? yield* readCloudflareWorkersEnv : undefined;

      return yield* readRuntimeConfigWithProvider(
        defaults,
        buildConfigProvider(explicitEnv ?? cfEnv)
      );
    }).pipe(Effect.provide(StructuredLoggerLive))
  );
