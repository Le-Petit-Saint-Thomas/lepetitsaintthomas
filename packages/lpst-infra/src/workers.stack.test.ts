import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import * as ConfigProvider from 'effect/ConfigProvider';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import { describe, expect, test } from 'vitest';

import AdminStack from './admin.stack.js';
import ApiStack from './api.stack.js';
import HousingStack from './housing.stack.js';
import RestaurantStack from './restaurant.stack.js';
import WorkersStack, {
  ADMIN_ASSETS_CONFIG,
  assertUnifiedStackStage,
  DEFAULT_API_URL,
  isProductionStage,
  isValidStage,
  PRODUCTION_ASSETS_HOST,
  PRODUCTION_HOSTNAMES,
  PRODUCTION_REDIRECT_HOSTNAMES,
  readApiWorkerEnvVars,
  resolveApiUrlForStage,
  resolveAssetsHostname,
  resolveD1DatabaseName,
  resolveStageHostnames,
  resolveStageUrls,
  resolveWorkerDomainConfig,
  resolveWorkerLimits,
  resolveWorkerObservability,
  resolveWorkerScriptName,
  resolveWorkersDevConfig,
  resolveWorkerVersionMetadata,
  validateDeployStage,
  validateStage,
  WORKER_ROOT_DIRS,
  WORKER_STACK_INVARIANTS,
} from './workers.stack.js';

describe('Alchemy Cloudflare Workers stacks', () => {
  test('resolves production and preview hostnames, D1 names, aliases, redirects, and URLs deterministically', () => {
    expect(resolveStageHostnames('prod')).toEqual(PRODUCTION_HOSTNAMES);
    expect(resolveStageUrls('prod')).toEqual({
      admin: 'https://admin.lepetitsaintthomas.com',
      api: 'https://api.lepetitsaintthomas.com',
      housing: 'https://leclosdupetitsaintthomas.com',
      restaurant: 'https://lepetitsaintthomas.com',
    });

    expect(resolveStageHostnames('pr-42')).toEqual({
      admin: 'pr-42-admin.lepetitsaintthomas.com',
      api: 'pr-42-api.lepetitsaintthomas.com',
      housing: 'pr-42.leclosdupetitsaintthomas.com',
      restaurant: 'pr-42.lepetitsaintthomas.com',
    });
    expect(resolveD1DatabaseName('prod')).toBe('lpst-db-prod');
    expect(resolveD1DatabaseName('pr-42')).toBe('lpst-db-pr-42');
    expect(resolveAssetsHostname('prod')).toBe(PRODUCTION_ASSETS_HOST);
    expect(resolveAssetsHostname('pr-42')).toBe('pr-42-assets.lepetitsaintthomas.com');
    expect(DEFAULT_API_URL).toBe('https://api.lepetitsaintthomas.com');

    expect(resolveWorkerDomainConfig('api', 'prod')).toEqual({
      aliases: ['assets.lepetitsaintthomas.com'],
      name: 'api.lepetitsaintthomas.com',
    });
    expect(resolveWorkerDomainConfig('restaurant', 'prod')).toEqual({
      name: 'lepetitsaintthomas.com',
      redirects: [...PRODUCTION_REDIRECT_HOSTNAMES.restaurant],
    });
    expect(resolveWorkerDomainConfig('housing', 'prod')).toEqual({
      name: 'leclosdupetitsaintthomas.com',
      redirects: [...PRODUCTION_REDIRECT_HOSTNAMES.housing],
    });
    expect(resolveWorkerDomainConfig('admin', 'prod')).toBe('admin.lepetitsaintthomas.com');
    expect(resolveWorkerDomainConfig('api', 'pr-42')).toBe('pr-42-api.lepetitsaintthomas.com');
    expect(resolveWorkerDomainConfig('restaurant', 'pr-42')).toBe('pr-42.lepetitsaintthomas.com');
  });

  test('exports named Alchemy stacks for the API, each web app, and the unified Workers stack', () => {
    expect(ApiStack.stackName).toBe('LpstApi');
    expect(RestaurantStack.stackName).toBe('LpstRestaurant');
    expect(HousingStack.stackName).toBe('LpstHousing');
    expect(AdminStack.stackName).toBe('LpstAdmin');
    expect(WorkersStack.stackName).toBe('LpstWorkers');
  });

  test('all Worker rootDirs, Drizzle migrations, Astro configs, and Effect UI Worker entry + headers exist on disk', () => {
    expect(existsSync(WORKER_ROOT_DIRS.api)).toBe(true);
    expect(existsSync(WORKER_ROOT_DIRS.restaurant)).toBe(true);
    expect(existsSync(WORKER_ROOT_DIRS.housing)).toBe(true);
    expect(existsSync(WORKER_ROOT_DIRS.admin)).toBe(true);

    const apiWorkerEntry = path.join(WORKER_ROOT_DIRS.api, 'src/worker.ts');
    const apiMigrationsDir = path.join(WORKER_ROOT_DIRS.api, 'drizzle');
    const restaurantAstroConfig = path.join(WORKER_ROOT_DIRS.restaurant, 'astro.config.ts');
    const housingAstroConfig = path.join(WORKER_ROOT_DIRS.housing, 'astro.config.ts');
    const adminWorkerEntry = path.join(WORKER_ROOT_DIRS.admin, 'src/worker.ts');
    const adminHeaders = path.join(WORKER_ROOT_DIRS.admin, 'public/_headers');

    expect(existsSync(apiWorkerEntry)).toBe(true);
    expect(existsSync(apiMigrationsDir)).toBe(true);
    expect(existsSync(restaurantAstroConfig)).toBe(true);
    expect(existsSync(housingAstroConfig)).toBe(true);
    expect(existsSync(adminWorkerEntry)).toBe(true);
    expect(existsSync(adminHeaders)).toBe(true);

    const restaurantConfigSource = readFileSync(restaurantAstroConfig, 'utf8');
    const housingConfigSource = readFileSync(housingAstroConfig, 'utf8');

    const workersStackSource = readFileSync(
      path.join(import.meta.dirname, 'workers.stack.ts'),
      'utf8'
    );

    expect(restaurantConfigSource).toContain('ALCHEMY_ASTRO_BUILD');
    expect(housingConfigSource).toContain('ALCHEMY_ASTRO_BUILD');
    expect(restaurantConfigSource).toContain('session: false');
    expect(housingConfigSource).toContain('session: false');
    expect(workersStackSource).toContain("prerenderEnvironment: 'node'");
    const adminHeadersSource = readFileSync(adminHeaders, 'utf8');
    expect(adminHeadersSource).toContain('X-Robots-Tag: noindex, nofollow');
    expect(adminHeadersSource).not.toContain('immutable');
  });

  test('routes lpst-admin through Worker with notFoundHandling none so missing /assets/* never return 200 HTML or immutable 404s', () => {
    expect(ADMIN_ASSETS_CONFIG).toEqual({
      notFoundHandling: 'none',
      runWorkerFirst: true,
    });
  });

  test('legacy Docker and Hetzner directories have been removed completely', () => {
    const dockerDir = path.resolve(import.meta.dirname, '../docker');
    const deployDir = path.resolve(import.meta.dirname, '../deploy');
    const hetznerSource = path.resolve(import.meta.dirname, 'hetzner.ts');

    expect(existsSync(dockerDir)).toBe(false);
    expect(existsSync(deployDir)).toBe(false);
    expect(existsSync(hetznerSource)).toBe(false);
  });

  test('pins immutable production stack names, logical IDs, D1 database name, script names, and domains to prevent destructive renames', () => {
    expect(WORKER_STACK_INVARIANTS).toEqual({
      admin: {
        logicalId: 'Admin',
        prodDomain: 'admin.lepetitsaintthomas.com',
        prodScriptName: 'lpst-admin-prod',
        stackName: 'LpstAdmin',
      },
      api: {
        databaseLogicalId: 'ApiDb',
        logicalId: 'Api',
        prodAliases: ['assets.lepetitsaintthomas.com'],
        prodDatabaseName: 'lpst-db-prod',
        prodDomain: 'api.lepetitsaintthomas.com',
        prodScriptName: 'lpst-api-prod',
        stackName: 'LpstApi',
      },
      housing: {
        logicalId: 'Housing',
        prodDomain: 'leclosdupetitsaintthomas.com',
        prodRedirects: ['www.leclosdupetitsaintthomas.com'],
        prodScriptName: 'lpst-housing-prod',
        stackName: 'LpstHousing',
      },
      restaurant: {
        logicalId: 'Restaurant',
        prodDomain: 'lepetitsaintthomas.com',
        prodRedirects: [
          'www.lepetitsaintthomas.com',
          'restaurant-petit-st-thomas.com',
          'www.restaurant-petit-st-thomas.com',
        ],
        prodScriptName: 'lpst-restaurant-prod',
        stackName: 'LpstRestaurant',
      },
    });

    expect(resolveWorkerScriptName('api', 'prod')).toBe('lpst-api-prod');
    expect(resolveWorkerScriptName('restaurant', 'prod')).toBe('lpst-restaurant-prod');
    expect(resolveWorkerScriptName('housing', 'prod')).toBe('lpst-housing-prod');
    expect(resolveWorkerScriptName('admin', 'prod')).toBe('lpst-admin-prod');
    expect(resolveWorkerScriptName('api', 'pr-42')).toBe('lpst-api-pr-42');
    expect(ApiStack.stackName).toBe(WORKER_STACK_INVARIANTS.api.stackName);
    expect(RestaurantStack.stackName).toBe(WORKER_STACK_INVARIANTS.restaurant.stackName);
    expect(HousingStack.stackName).toBe(WORKER_STACK_INVARIANTS.housing.stackName);
    expect(AdminStack.stackName).toBe(WORKER_STACK_INVARIANTS.admin.stackName);
  });

  test('validates required production secrets for the API Worker while allowing optional preview configs', async () => {
    const missingProdExit = await Effect.runPromiseExit(
      readApiWorkerEnvVars('prod').pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({})))
      )
    );

    expect(Exit.isFailure(missingProdExit)).toBe(true);

    const previewEntries = await Effect.runPromise(
      readApiWorkerEnvVars('pr-42').pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({})))
      )
    );

    expect(previewEntries).toEqual([]);

    const prodEntries = await Effect.runPromise(
      readApiWorkerEnvVars('prod').pipe(
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnvRecord({
              BETTER_AUTH_SECRET: 'auth-secret',
              GMAIL_SENDER_EMAIL: 'contact@lepetitsaintthomas.com',
              GMAIL_SERVICE_ACCOUNT_EMAIL: 'lpst-mailer@lpst-prod.iam.gserviceaccount.com',
              GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY: 'pem-key',
              GOOGLE_CLIENT_ID: 'client-id',
              GOOGLE_CLIENT_SECRET: 'client-secret',
              LPST_RESERVATION_EMAIL: 'reservation@lepetitsaintthomas.com',
              PROXY_TRUST_SECRET: 'proxy-secret',
            })
          )
        )
      )
    );

    expect(prodEntries.map(([key]) => key)).toEqual([
      'BETTER_AUTH_SECRET',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'GMAIL_SERVICE_ACCOUNT_EMAIL',
      'GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY',
      'GMAIL_SENDER_EMAIL',
      'LPST_RESERVATION_EMAIL',
      'PROXY_TRUST_SECRET',
    ]);
  });

  test('rejects invalid stage labels and blocks unified LpstWorkers stack from deploying to production', async () => {
    expect(isValidStage('prod')).toBe(true);
    expect(isValidStage('pr-42')).toBe(true);
    expect(isProductionStage('prod')).toBe(true);
    expect(isProductionStage('production')).toBe(true);
    expect(isProductionStage('pr-42')).toBe(false);

    for (const badStage of ['', 'PROD', 'feat/branch', '-leading', 'trailing-', 'a'.repeat(33)]) {
      expect(isValidStage(badStage)).toBe(false);
      expect(() => resolveStageHostnames(badStage)).toThrow();
      expect(() => resolveWorkerScriptName('admin', badStage)).toThrow();
      expect(() => resolveD1DatabaseName(badStage)).toThrow();
      const exit = await Effect.runPromiseExit(validateStage(badStage));
      expect(Exit.isFailure(exit)).toBe(true);
    }

    for (const prodStage of ['prod', 'production']) {
      const exit = await Effect.runPromiseExit(assertUnifiedStackStage(prodStage));

      expect(Exit.isFailure(exit)).toBe(true);
    }

    expect(await Effect.runPromise(validateDeployStage('prod'))).toBe('prod');
    expect(await Effect.runPromise(validateDeployStage('pr-42'))).toBe('pr-42');
    expect(Exit.isFailure(await Effect.runPromiseExit(validateDeployStage('production')))).toBe(
      true
    );

    expect(await Effect.runPromise(assertUnifiedStackStage('pr-42'))).toBe('pr-42');
  });

  test('disables workers.dev on prod, enables persisted observability with query redaction, validates version SHA, limits, and API_URL', async () => {
    expect(resolveWorkersDevConfig('prod')).toBe(false);
    expect(resolveWorkersDevConfig('production')).toBe(false);
    expect(resolveWorkersDevConfig('pr-42')).toEqual({
      enabled: true,
      previewsEnabled: true,
    });

    const prodObs = resolveWorkerObservability('prod');
    expect(prodObs.enabled).toBe(true);
    expect(prodObs.redactQueryString).toBe(true);
    expect(prodObs.issues).toEqual({ enabled: true });
    expect(prodObs.logs?.persist).toBe(true);
    expect(prodObs.logs?.invocationLogs).toBe(true);
    expect(prodObs.traces?.enabled).toBe(true);
    expect(prodObs.traces?.headSamplingRate).toBe(0.1);
    expect(resolveWorkerObservability('pr-42').traces?.headSamplingRate).toBe(1);

    expect(resolveWorkerVersionMetadata('prod', undefined)).toBeUndefined();
    expect(resolveWorkerVersionMetadata('prod', 'not-a-sha')).toBeUndefined();
    expect(
      resolveWorkerVersionMetadata('prod', 'ABCDEF1234567890abcdef1234567890abcdef12')
    ).toEqual({
      message: 'deploy prod @ abcdef123456',
      tag: 'abcdef1234567890abcdef1234567890abcdef12',
    });

    expect(await Effect.runPromise(resolveWorkerLimits({}))).toBeUndefined();
    expect(
      await Effect.runPromise(resolveWorkerLimits({ cpuMs: '50', subrequests: '25' }))
    ).toEqual({ cpuMs: 50, subrequests: 25 });
    expect(await Effect.runPromise(resolveWorkerLimits({ cpuMs: '30' }))).toEqual({ cpuMs: 30 });
    expect(Exit.isFailure(await Effect.runPromiseExit(resolveWorkerLimits({ cpuMs: '5' })))).toBe(
      true
    );
    expect(
      Exit.isFailure(await Effect.runPromiseExit(resolveWorkerLimits({ cpuMs: '9999' })))
    ).toBe(true);
    expect(
      Exit.isFailure(await Effect.runPromiseExit(resolveWorkerLimits({ subrequests: '0' })))
    ).toBe(true);
    expect(
      Exit.isFailure(await Effect.runPromiseExit(resolveWorkerLimits({ subrequests: '51' })))
    ).toBe(true);

    expect(
      await Effect.runPromise(resolveApiUrlForStage('prod', 'https://api.lepetitsaintthomas.com/'))
    ).toBe('https://api.lepetitsaintthomas.com');
    expect(
      Exit.isFailure(
        await Effect.runPromiseExit(
          resolveApiUrlForStage('prod', 'http://api.lepetitsaintthomas.com')
        )
      )
    ).toBe(true);
    expect(
      Exit.isFailure(await Effect.runPromiseExit(resolveApiUrlForStage('pr-42', 'not-a-url')))
    ).toBe(true);
    for (const badApiUrl of [
      'https://user:pass@api.lepetitsaintthomas.com',
      'https://api.lepetitsaintthomas.com/v1',
      'https://api.lepetitsaintthomas.com?token=secret',
      'https://api.lepetitsaintthomas.com#frag',
    ]) {
      expect(
        Exit.isFailure(await Effect.runPromiseExit(resolveApiUrlForStage('prod', badApiUrl)))
      ).toBe(true);
    }
  });
});
