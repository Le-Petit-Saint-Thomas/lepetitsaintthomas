import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import { describe, expect, test } from 'vitest';

import AdminStack from './admin.stack.js';
import HousingStack from './housing.stack.js';
import RestaurantStack from './restaurant.stack.js';
import WorkersStack, {
  assertUnifiedStackStage,
  DEFAULT_API_URL,
  isProductionStage,
  isValidStage,
  PRODUCTION_HOSTNAMES,
  resolveApiUrlForStage,
  resolveStageHostnames,
  resolveStageUrls,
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
  test('resolves production and preview hostnames and URLs deterministically', () => {
    expect(resolveStageHostnames('prod')).toEqual(PRODUCTION_HOSTNAMES);
    expect(resolveStageUrls('prod')).toEqual({
      admin: 'https://admin.lepetitsaintthomas.com',
      housing: 'https://leclosdupetitsaintthomas.com',
      restaurant: 'https://lepetitsaintthomas.com',
    });

    expect(resolveStageHostnames('pr-42')).toEqual({
      admin: 'pr-42-admin.lepetitsaintthomas.com',
      housing: 'pr-42.leclosdupetitsaintthomas.com',
      restaurant: 'pr-42.lepetitsaintthomas.com',
    });
    expect(DEFAULT_API_URL).toBe('https://api.lepetitsaintthomas.com');
  });

  test('exports named Alchemy stacks for each web app and the unified Workers stack', () => {
    expect(RestaurantStack.stackName).toBe('LpstRestaurant');
    expect(HousingStack.stackName).toBe('LpstHousing');
    expect(AdminStack.stackName).toBe('LpstAdmin');
    expect(WorkersStack.stackName).toBe('LpstWorkers');
  });

  test('all web app rootDirs, Astro configs, and Effect UI Worker entry + headers exist on disk', () => {
    expect(existsSync(WORKER_ROOT_DIRS.restaurant)).toBe(true);
    expect(existsSync(WORKER_ROOT_DIRS.housing)).toBe(true);
    expect(existsSync(WORKER_ROOT_DIRS.admin)).toBe(true);

    const restaurantAstroConfig = path.join(WORKER_ROOT_DIRS.restaurant, 'astro.config.ts');
    const housingAstroConfig = path.join(WORKER_ROOT_DIRS.housing, 'astro.config.ts');
    const adminWorkerEntry = path.join(WORKER_ROOT_DIRS.admin, 'src/worker.ts');
    const adminHeaders = path.join(WORKER_ROOT_DIRS.admin, 'public/_headers');

    expect(existsSync(restaurantAstroConfig)).toBe(true);
    expect(existsSync(housingAstroConfig)).toBe(true);
    expect(existsSync(adminWorkerEntry)).toBe(true);
    expect(existsSync(adminHeaders)).toBe(true);

    // Alchemy injects its own Cloudflare adapter and fails if an Astro config
    // already declares one, so `astro.config.ts` disables the local adapter
    // when `ALCHEMY_ASTRO_BUILD=1` is set in the Alchemy Worker env. Both sites
    // also explicitly disable Astro KV sessions (`session: false`).
    const restaurantConfigSource = readFileSync(restaurantAstroConfig, 'utf8');
    const housingConfigSource = readFileSync(housingAstroConfig, 'utf8');

    expect(restaurantConfigSource).toContain('ALCHEMY_ASTRO_BUILD');
    expect(housingConfigSource).toContain('ALCHEMY_ASTRO_BUILD');
    expect(restaurantConfigSource).toContain('session: false');
    expect(housingConfigSource).toContain('session: false');
    expect(readFileSync(adminHeaders, 'utf8')).toContain('X-Robots-Tag: noindex, nofollow');
  });

  test('legacy Next.js web.Dockerfile has been removed in favor of Cloudflare Workers', () => {
    const webDockerfile = path.resolve(import.meta.dirname, '../docker/web.Dockerfile');
    const serverDockerfile = path.resolve(import.meta.dirname, '../docker/server.Dockerfile');

    expect(existsSync(webDockerfile)).toBe(false);
    expect(existsSync(serverDockerfile)).toBe(true);
  });

  test('pins immutable production stack names, logical IDs, script names, and domains to prevent destructive renames', () => {
    expect(WORKER_STACK_INVARIANTS).toEqual({
      admin: {
        logicalId: 'Admin',
        prodDomain: 'admin.lepetitsaintthomas.com',
        prodScriptName: 'lpst-admin-prod',
        stackName: 'LpstAdmin',
      },
      housing: {
        logicalId: 'Housing',
        prodDomain: 'leclosdupetitsaintthomas.com',
        prodScriptName: 'lpst-housing-prod',
        stackName: 'LpstHousing',
      },
      restaurant: {
        logicalId: 'Restaurant',
        prodDomain: 'lepetitsaintthomas.com',
        prodScriptName: 'lpst-restaurant-prod',
        stackName: 'LpstRestaurant',
      },
    });

    expect(resolveWorkerScriptName('restaurant', 'prod')).toBe('lpst-restaurant-prod');
    expect(resolveWorkerScriptName('housing', 'prod')).toBe('lpst-housing-prod');
    expect(resolveWorkerScriptName('admin', 'prod')).toBe('lpst-admin-prod');
    expect(resolveWorkerScriptName('restaurant', 'pr-42')).toBe('lpst-restaurant-pr-42');
    expect(RestaurantStack.stackName).toBe(WORKER_STACK_INVARIANTS.restaurant.stackName);
    expect(HousingStack.stackName).toBe(WORKER_STACK_INVARIANTS.housing.stackName);
    expect(AdminStack.stackName).toBe(WORKER_STACK_INVARIANTS.admin.stackName);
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
      const exit = await Effect.runPromiseExit(validateStage(badStage));
      expect(Exit.isFailure(exit)).toBe(true);
    }

    for (const prodStage of ['prod', 'production']) {
      const exit = await Effect.runPromiseExit(assertUnifiedStackStage(prodStage));

      expect(Exit.isFailure(exit)).toBe(true);
    }

    // Ambiguous `production` stage is refused on single-app stacks too so nobody
    // deploys rogue `lpst-*-production` scripts outside `lpst-*-prod` rollback/DNS.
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
      'https://api.lepetitsaintthomas.com?token=secret',
      'https://api.lepetitsaintthomas.com#frag',
    ]) {
      expect(
        Exit.isFailure(await Effect.runPromiseExit(resolveApiUrlForStage('prod', badApiUrl)))
      ).toBe(true);
    }
  });
});
