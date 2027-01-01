import { expect, test } from 'bun:test';

import { planReleases, RELEASES } from './release-plan.ts';

const projects = (
  affected: readonly string[],
  changed: readonly string[] = []
) => planReleases(affected, changed).map((release) => release.project);

test('only the applications a change affects are released', () => {
  expect(projects(['lpst-restaurant', 'lpst-ui'])).toEqual(['lpst-restaurant']);
  expect(projects(['lpst-emails', 'lpst-server'])).toEqual(['lpst-server']);
  expect(projects(['lpst-infra'])).toEqual([]);
  expect(projects([])).toEqual([]);
});

test('a shared package releases every application that imports it', () => {
  // Nx lists the dependents itself: the plan only keeps the deployable ones.
  expect(
    projects([
      'lpst-web-server',
      'lpst-admin',
      'lpst-restaurant',
      'lpst-housing',
    ])
  ).toEqual(['lpst-restaurant', 'lpst-admin', 'lpst-housing']);
});

test('Alchemy stack changes trigger their corresponding Cloudflare Worker releases', () => {
  expect(projects([], ['packages/lpst-infra/src/api.stack.ts'])).toEqual([
    'lpst-server',
  ]);
  expect(projects([], ['packages/lpst-infra/src/workers.stack.ts'])).toEqual([
    'lpst-server',
    'lpst-restaurant',
    'lpst-admin',
    'lpst-housing',
  ]);
  expect(projects([], ['packages/lpst-infra/src/admin.stack.ts'])).toEqual([
    'lpst-admin',
  ]);
});

test('the API server is released first, so a site never calls an API or D1 schema that is not live yet', () => {
  expect(RELEASES[0]?.project).toBe('lpst-server');
  expect(projects(['lpst-housing', 'lpst-server'])).toEqual([
    'lpst-server',
    'lpst-housing',
  ]);
});

test('every release targets Cloudflare Workers via Alchemy with an HTTPS health check', () => {
  for (const release of RELEASES) {
    expect(release.target).toBe('cloudflare-workers');
    expect(release.url).toMatch(/^https:\/\//u);
    expect(release.healthUrl).toMatch(/^https:\/\//u);
    expect(release.stack).toMatch(
      /^src\/(?:api|restaurant|admin|housing)\.stack\.ts$/u
    );
    expect(release.workerName).toMatch(
      /^lpst-(?:api|restaurant|admin|housing)-prod$/u
    );
  }

  expect(RELEASES[0]?.healthUrl).toBe(
    'https://api.lepetitsaintthomas.com/menu/public'
  );
});
