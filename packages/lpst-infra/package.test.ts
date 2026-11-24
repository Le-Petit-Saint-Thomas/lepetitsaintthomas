import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { test } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const infrastructureRoot = import.meta.dirname;

interface Project {
  targets: Record<string, { cache?: boolean; dependsOn?: unknown[] }>;
}

interface TaskGraph {
  tasks: {
    tasks: Record<string, { target: { project: string; target: string } }>;
  };
}

const pnpmJson = <T>(args: string[]): T => {
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) => !/^(?:PULUMI_|HCLOUD_|CLOUDFLARE_|AWS_)/u.test(key)
      )
    ),
    CI: 'true',
    NX_DAEMON: 'false',
    NX_TUI: 'false',
  };

  return JSON.parse(
    execFileSync('pnpm', ['--silent', ...args], {
      cwd: repositoryRoot,
      encoding: 'utf-8',
      env,
      maxBuffer: 16 * 1024 * 1024,
      timeout: 30_000,
    })
  );
};

test('pnpm and Nx include the infrastructure workspace', () => {
  const packages = pnpmJson<{ name: string; path: string }[]>([
    'list',
    '--recursive',
    '--depth',
    '-1',
    '--json',
  ]);
  assert.equal(
    packages.find((pkg) => pkg.name === 'lpst-infra')?.path,
    infrastructureRoot.replace(/\/$/u, '')
  );
  assert.ok(pnpmJson<string[]>(['nx', 'show', 'projects', '--json']).includes('lpst-infra'));
});

test('infrastructure validation never schedules cloud mutations', () => {
  assert.ok(
    pnpmJson<string[]>(['nx', 'show', 'projects', '--json']).includes('lpst-infra'),
    'lpst-infra must be an Nx project'
  );
  const project = pnpmJson<Project>(['nx', 'show', 'project', 'lpst-infra', '--json']);
  assert.equal(project.targets.preview.cache, false);
  assert.equal(project.targets.apply.cache, false);

  for (const target of ['build', 'test', 'lint']) {
    assert.ok(project.targets[target], `lpst-infra:${target} must exist`);
    assert.doesNotMatch(JSON.stringify(project.targets[target].dependsOn ?? []), /preview|apply/u);

    // --graph=stdout resolves dependencies without executing any task, even
    // when this check runs inside the root test command it is inspecting.
    const graph = pnpmJson<TaskGraph>(['run', target, '--graph=stdout']);
    assert.ok(graph.tasks.tasks[`lpst-infra:${target}`], `root ${target} must include lpst-infra`);
    for (const task of Object.values(graph.tasks.tasks)) {
      assert.ok(
        !['preview', 'apply'].includes(task.target.target),
        `${target} schedules ${task.target.project}:${task.target.target}`
      );
    }
  }
});
