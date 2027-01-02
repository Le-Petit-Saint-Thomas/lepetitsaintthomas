import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';
import * as RemovalPolicy from 'alchemy/RemovalPolicy';
import { Stage } from 'alchemy/Stage';
import * as Config from 'effect/Config';
import * as ConfigProvider from 'effect/ConfigProvider';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Record from 'effect/Record';
import * as Redacted from 'effect/Redacted';

export const DEFAULT_API_URL = 'https://api.lepetitsaintthomas.com';
export const PROD_MENUS_BUCKET_NAME = 'lpst-menus';

export interface StageApps {
  readonly admin: string;
  readonly api: string;
  readonly housing: string;
  readonly restaurant: string;
}

export type WorkerAppKey = keyof StageApps;

const STAGE_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u;
const RELEASE_SHA_RE = /^[a-f0-9]{7,40}$/iu;
const PRODUCTION_STAGES: ReadonlySet<string> = new Set(['prod', 'production']);

const MIN_CPU_MS = 10;
const MAX_CPU_MS = 500;
const MIN_SUBREQUESTS = 1;
const MAX_SUBREQUESTS = 50;

const configFailure = (message: string): Config.ConfigError =>
  new Config.ConfigError(new ConfigProvider.SourceError({ message }));

const packageDir = (name: string): string =>
  decodeURIComponent(new URL(`../../${name}`, import.meta.url).pathname);

export const WORKER_ROOT_DIRS = {
  admin: packageDir('lpst-admin'),
  api: packageDir('lpst-server'),
  housing: packageDir('lpst-housing'),
  restaurant: packageDir('lpst-restaurant'),
} as const;

export const PRODUCTION_HOSTNAMES: StageApps = {
  admin: 'admin.lepetitsaintthomas.com',
  api: 'api.lepetitsaintthomas.com',
  housing: 'leclosdupetitsaintthomas.com',
  restaurant: 'lepetitsaintthomas.com',
};

export const PRODUCTION_ASSETS_HOST = 'assets.lepetitsaintthomas.com';

export const PRODUCTION_REDIRECT_HOSTNAMES = {
  housing: ['www.leclosdupetitsaintthomas.com'],
  restaurant: [
    'www.lepetitsaintthomas.com',
    'restaurant-petit-st-thomas.com',
    'www.restaurant-petit-st-thomas.com',
  ],
} as const;

/**
 * Immutable deployment identity invariants for production Workers and D1.
 * Changing a stack name, logical ID, database name, or physical script name
 * forces an Alchemy replace, which risks Cloudflare Error 100116 hostname
 * collisions or live downtime.
 */
export const WORKER_STACK_INVARIANTS = {
  admin: {
    logicalId: 'Admin',
    prodDomain: PRODUCTION_HOSTNAMES.admin,
    prodScriptName: 'lpst-admin-prod',
    stackName: 'LpstAdmin',
  },
  api: {
    databaseLogicalId: 'ApiDb',
    logicalId: 'Api',
    prodAliases: [PRODUCTION_ASSETS_HOST],
    prodDatabaseName: 'lpst-db-prod',
    prodDomain: PRODUCTION_HOSTNAMES.api,
    prodScriptName: 'lpst-api-prod',
    stackName: 'LpstApi',
  },
  housing: {
    logicalId: 'Housing',
    prodDomain: PRODUCTION_HOSTNAMES.housing,
    prodRedirects: PRODUCTION_REDIRECT_HOSTNAMES.housing,
    prodScriptName: 'lpst-housing-prod',
    stackName: 'LpstHousing',
  },
  restaurant: {
    logicalId: 'Restaurant',
    prodDomain: PRODUCTION_HOSTNAMES.restaurant,
    prodRedirects: PRODUCTION_REDIRECT_HOSTNAMES.restaurant,
    prodScriptName: 'lpst-restaurant-prod',
    stackName: 'LpstRestaurant',
  },
} as const;

export const isValidStage = (stage: string): boolean => STAGE_LABEL_RE.test(stage);

export const isProductionStage = (stage: string): boolean => PRODUCTION_STAGES.has(stage);

export const validateStage = (stage: string): Effect.Effect<string, Config.ConfigError> =>
  isValidStage(stage)
    ? Effect.succeed(stage)
    : Effect.fail(
        configFailure(
          `Invalid Alchemy stage "${stage}": expected a lowercase DNS label (1-32 chars, [a-z0-9-])`
        )
      );

/**
 * Validates that a stage is safe to deploy. Explicitly refuses `"production"`
 * so operators never accidentally create duplicate `lpst-*-production` Workers
 * at `production.*` hostnames outside the canonical `prod` (`lpst-*-prod`)
 * domain and rollback contract.
 */
export const validateDeployStage = (stage: string): Effect.Effect<string, Config.ConfigError> =>
  Effect.gen(function* checkDeployStage() {
    const validStage = yield* validateStage(stage);

    if (validStage === 'production') {
      return yield* Effect.fail(
        configFailure(
          'Refusing ambiguous stage "production": use canonical stage "prod" so Worker script names (lpst-*-prod) and custom domains never drift.'
        )
      );
    }

    return validStage;
  });

const assertValidStageSync = (stage: string): void => {
  if (!isValidStage(stage)) {
    throw new Error(
      `Invalid Alchemy stage "${stage}": expected a lowercase DNS label (1-32 chars, [a-z0-9-])`
    );
  }
};

/**
 * Deterministic Cloudflare Worker script name (`<= 54` chars) pinned explicitly
 * so CI version snapshots, rollbacks, and log queries never chase random suffixes.
 */
export const resolveWorkerScriptName = (app: WorkerAppKey, stage: string): string => {
  assertValidStageSync(stage);

  return `lpst-${app}-${stage}`;
};

/** Deterministic Cloudflare D1 database name pinned per stage. */
export const resolveD1DatabaseName = (stage: string): string => {
  assertValidStageSync(stage);

  return `lpst-db-${stage}`;
};

/** Deterministic assets hostname pinned per stage (`assets.*` in prod). */
export const resolveAssetsHostname = (stage: string): string => {
  assertValidStageSync(stage);

  return stage === 'prod' ? PRODUCTION_ASSETS_HOST : `${stage}-assets.lepetitsaintthomas.com`;
};

/**
 * Resolves custom domains per Alchemy stage (`prod` uses canonical production
 * domains; preview stages use deterministic stage-prefixed hostnames).
 */
export const resolveStageHostnames = (stage: string): StageApps => {
  assertValidStageSync(stage);

  if (stage === 'prod') {
    return PRODUCTION_HOSTNAMES;
  }

  return {
    admin: `${stage}-admin.lepetitsaintthomas.com`,
    api: `${stage}-api.lepetitsaintthomas.com`,
    housing: `${stage}.leclosdupetitsaintthomas.com`,
    restaurant: `${stage}.lepetitsaintthomas.com`,
  };
};

export const resolveStageUrls = (stage: string): StageApps => {
  const hosts = resolveStageHostnames(stage);

  return {
    admin: `https://${hosts.admin}`,
    api: `https://${hosts.api}`,
    housing: `https://${hosts.housing}`,
    restaurant: `https://${hosts.restaurant}`,
  };
};

/**
 * Resolves Cloudflare Worker domain binding configuration, attaching zero-JS
 * Cloudflare edge 301 redirects for `www.*` and the legacy domain in `prod`,
 * and attaching the `assets.*` alias on the API Worker.
 */
export const resolveWorkerDomainConfig = (
  app: WorkerAppKey,
  stage: string
): string | Cloudflare.WorkerDomainConfig => {
  assertValidStageSync(stage);

  const canonical = resolveStageHostnames(stage)[app];

  if (stage !== 'prod') {
    return canonical;
  }

  if (app === 'api') {
    return {
      aliases: [PRODUCTION_ASSETS_HOST],
      name: canonical,
    };
  }

  if (app === 'restaurant') {
    return {
      name: canonical,
      redirects: [...PRODUCTION_REDIRECT_HOSTNAMES.restaurant],
    };
  }

  if (app === 'housing') {
    return {
      name: canonical,
      redirects: [...PRODUCTION_REDIRECT_HOSTNAMES.housing],
    };
  }

  return canonical;
};

/**
 * Disables `*.workers.dev` and version preview URLs in production so
 * `lpst-admin` can never bypass Cloudflare Access and public sites/API can
 * never bypass zone WAF/rate limits or leak duplicate indexable origins.
 */
export const resolveWorkersDevConfig = (stage: string): false | Cloudflare.WorkersDevConfig => {
  assertValidStageSync(stage);

  if (isProductionStage(stage)) {
    return false;
  }

  return {
    enabled: true,
    previewsEnabled: true,
  };
};

/**
 * Enables persisted Workers Logs, Issues, and sampled Traces with query-string
 * redaction so production incidents are debuggable without leaking URL tokens.
 */
export const resolveWorkerObservability = (stage: string): Cloudflare.WorkerObservability => {
  assertValidStageSync(stage);

  return {
    enabled: true,
    headSamplingRate: 1,
    issues: { enabled: true },
    logs: {
      enabled: true,
      headSamplingRate: 1,
      invocationLogs: true,
      persist: true,
    },
    redactQueryString: true,
    traces: {
      enabled: true,
      headSamplingRate: isProductionStage(stage) ? 0.1 : 1,
      persist: true,
    },
  };
};

/**
 * Attaches git commit SHA annotations to full 100% cutover deployments so
 * Cloudflare Workers Versions maps each rollback candidate to an exact commit.
 */
export const resolveWorkerVersionMetadata = (
  stage: string,
  releaseSha: string | undefined
): Cloudflare.WorkerVersionOptions | undefined => {
  assertValidStageSync(stage);

  if (releaseSha === undefined) {
    return undefined;
  }

  const normalized = releaseSha.trim().toLowerCase();

  if (!RELEASE_SHA_RE.test(normalized)) {
    return undefined;
  }

  return {
    message: `deploy ${stage} @ ${normalized.slice(0, 12)}`,
    tag: normalized,
  };
};

const parseBoundedInt = (
  name: string,
  raw: string,
  min: number,
  max: number
): Effect.Effect<number, Config.ConfigError> => {
  if (!/^\d+$/u.test(raw)) {
    return Effect.fail(configFailure(`Invalid ${name} "${raw}": expected an integer`));
  }

  const parsed = Number(raw);

  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return Effect.fail(
      configFailure(`Invalid ${name} "${raw}": expected an integer between ${min} and ${max}`)
    );
  }

  return Effect.succeed(parsed);
};

/**
 * Optional Cloudflare Workers Paid-plan CPU and subrequest limits. Kept opt-in
 * via `WORKER_CPU_MS` / `WORKER_SUBREQUESTS` so Free-plan accounts (which
 * reject custom `limits.cpu_ms`) do not fail deploy while Paid accounts can
 * enforce hard upper bounds.
 */
export const resolveWorkerLimits = (input: {
  readonly cpuMs?: string | undefined;
  readonly subrequests?: string | undefined;
}): Effect.Effect<Cloudflare.WorkerLimits | undefined, Config.ConfigError> =>
  Effect.gen(function* parseLimits() {
    const cpuMs =
      input.cpuMs === undefined
        ? undefined
        : yield* parseBoundedInt('WORKER_CPU_MS', input.cpuMs, MIN_CPU_MS, MAX_CPU_MS);

    const subrequests =
      input.subrequests === undefined
        ? undefined
        : yield* parseBoundedInt(
            'WORKER_SUBREQUESTS',
            input.subrequests,
            MIN_SUBREQUESTS,
            MAX_SUBREQUESTS
          );

    if (cpuMs === undefined && subrequests === undefined) {
      return undefined;
    }

    if (cpuMs !== undefined && subrequests !== undefined) {
      return { cpuMs, subrequests };
    }

    return cpuMs !== undefined ? { cpuMs } : { subrequests };
  });

const optionalEnv = (name: string): Effect.Effect<string | undefined> =>
  Config.option(Config.String(name)).pipe(
    Effect.map((value) => {
      if (Option.isNone(value)) {
        return undefined;
      }

      const trimmed = value.value.trim();

      return trimmed.length === 0 ? undefined : trimmed;
    }),
    Effect.orElseSucceed(() => undefined)
  );

const optionalSecret = (name: string): Effect.Effect<Redacted.Redacted<string> | undefined> =>
  Config.option(Config.Redacted(name)).pipe(
    Effect.map((value) => {
      if (Option.isNone(value)) {
        return undefined;
      }

      const trimmed = Redacted.value(value.value).trim();

      return trimmed.length === 0 ? undefined : Redacted.make(trimmed);
    }),
    Effect.orElseSucceed(() => undefined)
  );

const requiredEnvForProd = (
  stage: string,
  name: string
): Effect.Effect<string | undefined, Config.ConfigError> =>
  Effect.gen(function* readRequiredEnv() {
    const value = yield* optionalEnv(name);

    if (value === undefined && isProductionStage(stage)) {
      return yield* Effect.fail(configFailure(`Missing required production env var: ${name}`));
    }

    return value;
  });

const requiredSecretForProd = (
  stage: string,
  name: string
): Effect.Effect<Redacted.Redacted<string> | undefined, Config.ConfigError> =>
  Effect.gen(function* readRequiredSecret() {
    const value = yield* optionalSecret(name);

    if (value === undefined && isProductionStage(stage)) {
      return yield* Effect.fail(configFailure(`Missing required production secret: ${name}`));
    }

    return value;
  });

export const resolveApiUrlForStage = (
  stage: string,
  configured: string | undefined
): Effect.Effect<string, Config.ConfigError> => {
  const candidate = configured ?? DEFAULT_API_URL;

  if (!URL.canParse(candidate)) {
    return Effect.fail(configFailure(`Invalid API_URL "${candidate}": expected a valid URL`));
  }

  const parsed = new URL(candidate);

  if (isProductionStage(stage) && parsed.protocol !== 'https:') {
    return Effect.fail(
      configFailure(`Invalid API_URL "${candidate}" for stage "${stage}": HTTPS is required`)
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return Effect.fail(
      configFailure(`Invalid API_URL "${candidate}": expected http: or https: URL`)
    );
  }

  if (
    parsed.username !== '' ||
    parsed.password !== '' ||
    (parsed.pathname !== '' && parsed.pathname !== '/') ||
    parsed.search !== '' ||
    parsed.hash !== ''
  ) {
    return Effect.fail(
      configFailure(
        `Invalid API_URL "${candidate}": credentials, paths, query strings, and fragments are not allowed`
      )
    );
  }

  return Effect.succeed(parsed.origin);
};

const readReleaseSha = Effect.gen(function* readSha() {
  const releaseSha = yield* optionalEnv('RELEASE_SHA');

  if (releaseSha !== undefined) {
    return releaseSha;
  }

  return yield* optionalEnv('GITHUB_SHA');
});

const readConfiguredLimits = Effect.gen(function* readLimits() {
  const cpuMs = yield* optionalEnv('WORKER_CPU_MS');
  const subrequests = yield* optionalEnv('WORKER_SUBREQUESTS');

  return yield* resolveWorkerLimits({ cpuMs, subrequests });
});

type WorkerEnvValue = string | Redacted.Redacted<string>;

/**
 * Reads and validates the runtime secrets and addresses required by the API
 * Worker (`LpstApi`). Production stages fail fast if any required Auth or
 * Gmail Domain-Wide Delegation secret is absent.
 */
export const readApiWorkerEnvVars = (
  stage: string
): Effect.Effect<readonly (readonly [string, WorkerEnvValue])[], Config.ConfigError> =>
  Effect.gen(function* readApiEnv() {
    const betterAuthSecret = yield* requiredSecretForProd(stage, 'BETTER_AUTH_SECRET');
    const googleClientId = yield* requiredEnvForProd(stage, 'GOOGLE_CLIENT_ID');
    const googleClientSecret = yield* requiredSecretForProd(stage, 'GOOGLE_CLIENT_SECRET');
    const gmailServiceAccountEmail = yield* requiredEnvForProd(
      stage,
      'GMAIL_SERVICE_ACCOUNT_EMAIL'
    );
    const gmailServiceAccountPrivateKey = yield* requiredSecretForProd(
      stage,
      'GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY'
    );
    const gmailServiceAccountPrivateKeyId = yield* optionalEnv(
      'GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY_ID'
    );
    const gmailSenderEmail = yield* requiredEnvForProd(stage, 'GMAIL_SENDER_EMAIL');
    const mailFrom = yield* optionalEnv('MAIL_FROM');
    const reservationEmail = yield* requiredEnvForProd(stage, 'LPST_RESERVATION_EMAIL');
    const housingContactEmail = yield* optionalEnv('LCST_CONTACT_EMAIL');
    const giftCardApiKey = yield* optionalSecret('GIFT_CARD_API_KEY');
    const turnstileSecretKey = yield* optionalSecret('TURNSTILE_SECRET_KEY');
    const proxyTrustSecret = yield* optionalSecret('PROXY_TRUST_SECRET');

    const entries: [string, WorkerEnvValue][] = [];

    const pushIfPresent = (key: string, value: WorkerEnvValue | undefined) => {
      if (value !== undefined) {
        entries.push([key, value]);
      }
    };

    pushIfPresent('BETTER_AUTH_SECRET', betterAuthSecret);
    pushIfPresent('GOOGLE_CLIENT_ID', googleClientId);
    pushIfPresent('GOOGLE_CLIENT_SECRET', googleClientSecret);
    pushIfPresent('GMAIL_SERVICE_ACCOUNT_EMAIL', gmailServiceAccountEmail);
    pushIfPresent('GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY', gmailServiceAccountPrivateKey);
    pushIfPresent('GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY_ID', gmailServiceAccountPrivateKeyId);
    pushIfPresent('GMAIL_SENDER_EMAIL', gmailSenderEmail);
    pushIfPresent('MAIL_FROM', mailFrom);
    pushIfPresent('LPST_RESERVATION_EMAIL', reservationEmail);
    pushIfPresent('LCST_CONTACT_EMAIL', housingContactEmail);
    pushIfPresent('GIFT_CARD_API_KEY', giftCardApiKey);
    pushIfPresent('TURNSTILE_SECRET_KEY', turnstileSecretKey);
    pushIfPresent('PROXY_TRUST_SECRET', proxyTrustSecret);

    return entries;
  });

/**
 * `lpst-server` Effect v4 API Worker (`api.lepetitsaintthomas.com` +
 * `assets.lepetitsaintthomas.com`), backed by an EU Cloudflare D1 database
 * (with automatic Drizzle SQL migrations and `RemovalPolicy.protect` in prod)
 * and native R2 binding for the `lpst-menus` bucket.
 */
export const apiWorkerProgram = Effect.gen(function* deployApi() {
  const rawStage = yield* Stage;
  const stage = yield* validateDeployStage(rawStage);
  const invariant = WORKER_STACK_INVARIANTS.api;
  const scriptName = resolveWorkerScriptName('api', stage);
  const databaseName = resolveD1DatabaseName(stage);
  const urls = resolveStageUrls(stage);
  const assetsHost = resolveAssetsHostname(stage);
  const domain = resolveWorkerDomainConfig('api', stage);
  const releaseSha = yield* readReleaseSha;
  const version = resolveWorkerVersionMetadata(stage, releaseSha);
  const limits = yield* readConfiguredLimits;
  const secretEntries = yield* readApiWorkerEnvVars(stage);

  const database = yield* Cloudflare.D1.Database(invariant.databaseLogicalId, {
    jurisdiction: 'eu',
    migrations: `${WORKER_ROOT_DIRS.api}/drizzle`,
    name: databaseName,
    primaryLocationHint: 'weur',
  }).pipe(RemovalPolicy.protect(stage === 'prod'));

  const menusBucket =
    stage === 'prod'
      ? Cloudflare.R2.Bucket.lookup({
          jurisdiction: 'eu',
          name: PROD_MENUS_BUCKET_NAME,
        })
      : yield* Cloudflare.R2.Bucket('PreviewMenus', {
          jurisdiction: 'eu',
          name: `${PROD_MENUS_BUCKET_NAME}-${stage}`,
        });

  const envEntries: readonly (readonly [string, WorkerEnvValue])[] = [
    ['ADMIN_CLIENT_URL', urls.admin],
    ['ASSETS_HOST', assetsHost],
    ['NODE_ENV', isProductionStage(stage) ? 'production' : 'development'],
    ['SERVER_URL', urls.api],
    ['STORAGE_PUBLIC_BASE_URL', `https://${assetsHost}`],
    ...secretEntries,
  ];

  const worker = yield* Cloudflare.Worker(invariant.logicalId, {
    compatibility: {
      date: '2026-08-25',
      flags: ['nodejs_compat'],
    },
    domain,
    env: {
      ...Record.fromEntries(envEntries),
      DB: database,
      MENUS_BUCKET: menusBucket,
    },
    limits,
    main: `${WORKER_ROOT_DIRS.api}/src/worker.ts`,
    name: scriptName,
    observability: resolveWorkerObservability(stage),
    version,
    workersDev: resolveWorkersDevConfig(stage),
  });

  return {
    assetsHost,
    databaseName,
    domain: resolveStageHostnames(stage).api,
    scriptName,
    siteUrl: urls.api,
    stage,
    workerUrl: worker.url,
  };
});

const makeAstroWorkerProgram = (options: {
  readonly analyticsEnvKey: 'PUBLIC_GA_ID' | 'PUBLIC_MEASUREMENT_ID';
  readonly app: 'housing' | 'restaurant';
}) =>
  Effect.gen(function* deployAstroWorker() {
    const rawStage = yield* Stage;
    const stage = yield* validateDeployStage(rawStage);
    const invariant = WORKER_STACK_INVARIANTS[options.app];
    const scriptName = resolveWorkerScriptName(options.app, stage);
    const canonicalDomain = resolveStageHostnames(stage)[options.app];
    const domain = resolveWorkerDomainConfig(options.app, stage);
    const siteUrl = `https://${canonicalDomain}`;
    const configuredApiUrl = yield* optionalEnv('API_URL');
    const apiUrl = yield* resolveApiUrlForStage(stage, configuredApiUrl);
    const turnstileSiteKey = yield* optionalEnv('PUBLIC_TURNSTILE_SITE_KEY');
    const analyticsId = yield* optionalEnv(options.analyticsEnvKey);
    const proxyTrustSecret = yield* optionalSecret('PROXY_TRUST_SECRET');
    const releaseSha = yield* readReleaseSha;
    const version = resolveWorkerVersionMetadata(stage, releaseSha);
    const limits = yield* readConfiguredLimits;

    const envEntries: [string, WorkerEnvValue][] = [
      ['ALCHEMY_ASTRO_BUILD', '1'],
      ['API_URL', apiUrl],
      ['PUBLIC_API_URL', apiUrl],
      ['PUBLIC_SITE_URL', siteUrl],
      ['SITE_URL', siteUrl],
    ];

    if (analyticsId !== undefined) {
      envEntries.push([options.analyticsEnvKey, analyticsId]);
    }

    if (turnstileSiteKey !== undefined) {
      envEntries.push(['PUBLIC_TURNSTILE_SITE_KEY', turnstileSiteKey]);
    }

    if (proxyTrustSecret !== undefined) {
      envEntries.push(['PROXY_TRUST_SECRET', proxyTrustSecret]);
    }

    const worker = yield* Cloudflare.Website.Astro(invariant.logicalId, {
      astro: {
        output: 'server',
        site: siteUrl,
      },
      domain,
      env: Record.fromEntries(envEntries),
      limits,
      name: scriptName,
      observability: resolveWorkerObservability(stage),
      prerenderEnvironment: 'node',
      rootDir: WORKER_ROOT_DIRS[options.app],
      sessionKVBindingName: false,
      version,
      workersDev: resolveWorkersDevConfig(stage),
    });

    return {
      domain: canonicalDomain,
      scriptName,
      siteUrl,
      stage,
      workerUrl: worker.url,
    };
  });

/** `lpst-restaurant` Astro 7 + Effect v4 Cloudflare Worker. */
export const restaurantWorkerProgram = makeAstroWorkerProgram({
  analyticsEnvKey: 'PUBLIC_MEASUREMENT_ID',
  app: 'restaurant',
});

/** `lpst-housing` Astro 7 + Effect v4 Cloudflare Worker. */
export const housingWorkerProgram = makeAstroWorkerProgram({
  analyticsEnvKey: 'PUBLIC_GA_ID',
  app: 'housing',
});

/**
 * Routes every `lpst-admin` request through `src/worker.ts` with
 * `notFoundHandling: 'none'` so missing/stale `/assets/*` bundles never fall
 * back to `200 text/html` or receive `immutable` caching on `404` from
 * Cloudflare's Asset Worker `_headers`, while SPA routes explicitly fall back
 * to the app shell with `Cache-Control: private, no-cache, no-store`.
 */
export const ADMIN_ASSETS_CONFIG = {
  notFoundHandling: 'none',
  runWorkerFirst: true,
} as const;

/**
 * `lpst-admin` Effect UI + Cloudflare Worker (`src/worker.ts` serves
 * `/api/health`, `/api/config`, immutable `/assets/*`, and SPA routes with
 * `X-Robots-Tag: noindex`).
 */
export const adminWorkerProgram = Effect.gen(function* deployAdmin() {
  const rawStage = yield* Stage;
  const stage = yield* validateDeployStage(rawStage);
  const invariant = WORKER_STACK_INVARIANTS.admin;
  const scriptName = resolveWorkerScriptName('admin', stage);
  const domain = resolveStageHostnames(stage).admin;
  const siteUrl = `https://${domain}`;
  const configuredApiUrl = yield* optionalEnv('API_URL');
  const apiUrl = yield* resolveApiUrlForStage(stage, configuredApiUrl);
  const releaseSha = yield* readReleaseSha;
  const version = resolveWorkerVersionMetadata(stage, releaseSha);
  const limits = yield* readConfiguredLimits;

  const worker = yield* Cloudflare.Website.EffectUI(invariant.logicalId, {
    assets: ADMIN_ASSETS_CONFIG,
    domain,
    env: {
      API_URL: apiUrl,
      SITE_URL: siteUrl,
      VITE_API_URL: apiUrl,
    },
    limits,
    main: 'src/worker.ts',
    name: scriptName,
    observability: resolveWorkerObservability(stage),
    rootDir: WORKER_ROOT_DIRS.admin,
    version,
    workersDev: resolveWorkersDevConfig(stage),
  });

  return {
    domain,
    scriptName,
    siteUrl,
    stage,
    workerUrl: worker.url,
  };
});

/**
 * Guards the unified `LpstWorkers` multi-app stack against deploying to
 * production stages (`prod` / `production`), where each application must be
 * deployed via its dedicated single-owner stack to prevent custom-domain
 * split-brain and destructive ownership conflicts.
 */
export const assertUnifiedStackStage = (stage: string): Effect.Effect<string, Config.ConfigError> =>
  Effect.gen(function* checkUnifiedStage() {
    const validStage = yield* validateStage(stage);

    if (isProductionStage(validStage)) {
      return yield* Effect.fail(
        configFailure(
          'Refusing to deploy unified LpstWorkers stack to production; deploy LpstApi (src/api.stack.ts), LpstRestaurant (src/restaurant.stack.ts), LpstHousing (src/housing.stack.ts), and LpstAdmin (src/admin.stack.ts) individually to avoid custom-domain split-brain.'
        )
      );
    }

    return validStage;
  });

/**
 * Unified stack deploying all four LPST Workers (API + D1 + 3 web apps) on
 * preview/dev stages. Explicitly refuses production stages (`prod` /
 * `production`) so a multi-app deploy can never create split-brain state or
 * fight the dedicated single-owner production stacks.
 */
export const allWorkersProgram = Effect.gen(function* deployAllWorkers() {
  const rawStage = yield* Stage;

  yield* assertUnifiedStackStage(rawStage);

  const api = yield* apiWorkerProgram;
  const restaurant = yield* restaurantWorkerProgram;
  const housing = yield* housingWorkerProgram;
  const admin = yield* adminWorkerProgram;

  return {
    admin,
    api,
    housing,
    restaurant,
  };
});

export const WorkersStack = Alchemy.Stack(
  'LpstWorkers',
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  allWorkersProgram
);

export default WorkersStack;
