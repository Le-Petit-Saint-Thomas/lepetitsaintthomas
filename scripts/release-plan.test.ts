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

test('Dockerfile and Alchemy stack changes trigger their corresponding releases', () => {
  expect(
    projects([], ['packages/lpst-infra/docker/server.Dockerfile'])
  ).toEqual(['lpst-server']);
  expect(projects([], ['packages/lpst-infra/src/workers.stack.ts'])).toEqual([
    'lpst-restaurant',
    'lpst-admin',
    'lpst-housing',
  ]);
  expect(projects([], ['packages/lpst-infra/src/admin.stack.ts'])).toEqual([
    'lpst-admin',
  ]);
});

test('the server is released first, so a site never calls an API that is not there yet', () => {
  expect(RELEASES[0]?.project).toBe('lpst-server');
  expect(projects(['lpst-housing', 'lpst-server'])).toEqual([
    'lpst-server',
    'lpst-housing',
  ]);
});

test('every release declares a clean Docker or Cloudflare Workers target and an HTTPS check', () => {
  for (const release of RELEASES) {
    expect(release.url).toMatch(/^https:\/\//u);
    expect(release.healthUrl).toMatch(/^https:\/\//u);

    if (release.target === 'docker') {
      expect(release.image).toBe('lepetitsaintthomas/backend');
      expect(release.service).toBe('backend');
      expect(release.dockerfile).toBe(
        'packages/lpst-infra/docker/server.Dockerfile'
      );
      expect(release.workerName).toBe('');
    } else {
      expect(release.stack).toMatch(
        /^src\/(?:restaurant|admin|housing)\.stack\.ts$/u
      );
      expect(release.workerName).toMatch(
        /^lpst-(?:restaurant|admin|housing)-prod$/u
      );
      expect(release.healthUrl).toMatch(/\/api\/health$/u);
      expect(release.dockerfile).toBe('');
      expect(release.image).toBe('');
    }
  }
});
