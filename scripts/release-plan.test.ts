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
    projects(['lpst-ui', 'lpst-admin', 'lpst-restaurant', 'lpst-housing'])
  ).toEqual(['lpst-restaurant', 'lpst-admin', 'lpst-housing']);
});

test("a Dockerfile's change rebuilds the images built from it", () => {
  expect(projects([], ['packages/lpst-infra/docker/web.Dockerfile'])).toEqual([
    'lpst-restaurant',
    'lpst-admin',
    'lpst-housing',
  ]);
  expect(
    projects([], ['packages/lpst-infra/docker/server.Dockerfile'])
  ).toEqual(['lpst-server']);
});

test('the server is released first, so a site never calls an API that is not there yet', () => {
  expect(RELEASES[0]?.project).toBe('lpst-server');
  expect(projects(['lpst-housing', 'lpst-server'])).toEqual([
    'lpst-server',
    'lpst-housing',
  ]);
});

test('every release names a digest-addressable image and an HTTPS check', () => {
  for (const release of RELEASES) {
    expect(release.image).toMatch(/^lepetitsaintthomas\/[a-z-]+$/u);
    expect(release.url).toMatch(/^https:\/\//u);
    expect(release.dockerfile).toMatch(
      /^packages\/lpst-infra\/docker\/(?:server|web)\.Dockerfile$/u
    );
  }
});
