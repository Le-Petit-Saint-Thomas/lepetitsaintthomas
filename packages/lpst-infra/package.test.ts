import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { test } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));

interface Project {
  targets: Record<string, { cache?: boolean; dependsOn?: unknown[] }>;
}

interface TaskGraph {
  tasks: {
    tasks: Record<string, { target: { project: string; target: string } }>;
  };
}

const nxJson = <T>(args: string[]): T => {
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
    execFileSync('node_modules/.bin/nx', args, {
      cwd: repositoryRoot,
      encoding: 'utf-8',
      env,
      maxBuffer: 16 * 1024 * 1024,
      timeout: 30_000,
    })
  );
};

test('Nx includes the infrastructure workspace', () => {
  assert.ok(nxJson<string[]>(['show', 'projects', '--json']).includes('lpst-infra'));
});

test('infrastructure validation never schedules cloud mutations', () => {
  const project = nxJson<Project>(['show', 'project', 'lpst-infra', '--json']);

  assert.notEqual(project.targets.preview.cache, true);
  assert.notEqual(project.targets.apply.cache, true);

  for (const target of ['typecheck', 'test']) {
    assert.ok(project.targets[target], `lpst-infra:${target} must exist`);
    assert.doesNotMatch(JSON.stringify(project.targets[target].dependsOn ?? []), /preview|apply/u);

    // --graph=stdout resolves dependencies without executing any task, even
    // when this check runs inside the root test command it is inspecting.
    const graph = nxJson<TaskGraph>(['run-many', '-t', target, '--graph=stdout']);

    assert.ok(graph.tasks.tasks[`lpst-infra:${target}`], `root ${target} must include lpst-infra`);

    for (const task of Object.values(graph.tasks.tasks)) {
      assert.ok(
        !['preview', 'apply'].includes(task.target.target),
        `${target} schedules ${task.target.project}:${task.target.target}`
      );
    }
  }
});
