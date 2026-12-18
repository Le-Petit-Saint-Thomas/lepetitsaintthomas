import path from 'node:path';

import { describe, expect, test } from 'vitest';

import {
  ALL_BUILD_APPS,
  ALL_IMAGE_TARGETS,
  ALL_UNIT_ROOTS,
  GLOBAL_INPUTS,
  loadReverseWorkspaceDeps,
  selectTargets,
} from './ci-select.ts';

const repoRoot = path.join(import.meta.dirname, '..');
const reverseDeps = loadReverseWorkspaceDeps(repoRoot);

describe('selectTargets', () => {
  test('always runs the full suite when forceFull is true', () => {
    const result = selectTargets(['README.md'], reverseDeps, true);

    expect(result.full).toBe(true);
    expect(result.buildApps).toEqual([...ALL_BUILD_APPS]);
    expect(result.imageTargets).toEqual([...ALL_IMAGE_TARGETS]);
    expect(result.runServer).toBe(true);
    expect(result.runInfra).toBe(true);
    expect(result.unitRoots).toEqual(Object.values(ALL_UNIT_ROOTS));
  });

  test('reruns everything when any global input changes', () => {
    for (const input of GLOBAL_INPUTS) {
      const sample = input.endsWith('/') ? `${input}example.ts` : input;
      const result = selectTargets([sample], reverseDeps, false);

      expect(result.full).toBe(true);
      expect(result.runInfra).toBe(true);
      expect(result.runServer).toBe(true);
      expect(result.buildApps).toEqual([...ALL_BUILD_APPS]);
    }
  });

  test('narrows a single-site PR to only that site build and unit tests (no Docker web image)', () => {
    const result = selectTargets(
      ['packages/lpst-restaurant/src/components/astro/SiteFooter.astro'],
      reverseDeps,
      false
    );

    expect(result.full).toBe(false);
    expect(result.buildApps).toEqual(['lpst-restaurant']);
    expect(result.imageTargets).toEqual([]);
    expect(result.runServer).toBe(false);
    expect(result.runInfra).toBe(false);
    expect(result.unitRoots).toEqual(['packages/lpst-restaurant/src']);
  });

  test('propagates shared lpst-web-server changes to all three Cloudflare Workers web apps', () => {
    const result = selectTargets(
      ['packages/lpst-web-server/src/http.ts'],
      reverseDeps,
      false
    );

    expect(result.full).toBe(false);
    expect(result.buildApps).toEqual([
      'lpst-restaurant',
      'lpst-admin',
      'lpst-housing',
    ]);
    expect(result.imageTargets).toEqual([]);
    expect(result.unitRoots).toContain('packages/lpst-web-server/src');
    expect(result.unitRoots).toContain('packages/lpst-restaurant/src');
    expect(result.unitRoots).toContain('packages/lpst-admin/src');
    expect(result.unitRoots).toContain('packages/lpst-housing/src');
    expect(result.runServer).toBe(false);
    expect(result.runInfra).toBe(false);
  });

  test('propagates shared lpst-ui changes to Astro web sites', () => {
    const result = selectTargets(
      ['packages/lpst-ui/src/components/input.tsx'],
      reverseDeps,
      false
    );

    expect(result.full).toBe(false);
    expect(result.buildApps).toEqual(['lpst-restaurant', 'lpst-housing']);
    expect(result.imageTargets).toEqual([]);
    expect(result.runServer).toBe(false);
    expect(result.runInfra).toBe(false);
  });

  test('propagates lpst-emails changes to lpst-server and lpst-automation', () => {
    const result = selectTargets(
      ['packages/lpst-emails/src/emails/gift-card.tsx'],
      reverseDeps,
      false
    );

    expect(result.runServer).toBe(true);
    expect(result.imageTargets.map((target) => target.name)).toEqual([
      'lpst-server',
    ]);
    expect(result.unitRoots).toContain('packages/lpst-emails/src');
    expect(result.unitRoots).toContain('packages/lpst-automation/make');
    expect(result.runInfra).toBe(false);
  });

  test('propagates server.Dockerfile changes to the backend image and infra', () => {
    const result = selectTargets(
      ['packages/lpst-infra/docker/server.Dockerfile'],
      reverseDeps,
      false
    );

    expect(result.runInfra).toBe(true);
    expect(result.imageTargets.map((target) => target.name)).toEqual([
      'lpst-server',
    ]);
    expect(result.runServer).toBe(false);
  });

  test('propagates restaurant/housing public asset changes to lpst-emails tests', () => {
    const result = selectTargets(
      ['packages/lpst-restaurant/public/images/logo.png'],
      reverseDeps,
      false
    );

    expect(result.unitRoots).toContain('packages/lpst-restaurant/src');
    expect(result.unitRoots).toContain('packages/lpst-emails/src');
  });

  test('runs no heavy jobs for a docs-only PR', () => {
    const result = selectTargets(['README.md'], reverseDeps, false);

    expect(result.full).toBe(false);
    expect(result.buildApps).toEqual([]);
    expect(result.imageTargets).toEqual([]);
    expect(result.runServer).toBe(false);
    expect(result.runInfra).toBe(false);
    expect(result.unitRoots).toEqual([]);
  });
});
