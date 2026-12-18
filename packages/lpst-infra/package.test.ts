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

const nxJson = <T>(args: string[], guard: (value: unknown) => value is T): T => {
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

  const parsed: unknown = JSON.parse(
    execFileSync('node_modules/.bin/nx', args, {
      cwd: repositoryRoot,
      encoding: 'utf-8',
      env,
      maxBuffer: 16 * 1024 * 1024,
      timeout: 30_000,
    })
  );

  assert.ok(guard(parsed), `unexpected JSON from nx ${args.join(' ')}`);

  return parsed;
};

const isString = (value: unknown): value is string => typeof value === 'string';

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isString);

const isProject = (value: unknown): value is Project =>
  typeof value === 'object' && value !== null && 'targets' in value;

const isTaskGraph = (value: unknown): value is TaskGraph =>
  typeof value === 'object' &&
  value !== null &&
  'tasks' in value &&
  typeof value.tasks === 'object' &&
  value.tasks !== null &&
  'tasks' in value.tasks;

test('Nx includes the infrastructure workspace', () => {
  const projects = nxJson(['show', 'projects', '--json'], isStringArray);
  assert.ok(projects.includes('lpst-infra'));
});

test('infrastructure validation never schedules cloud mutations', () => {
  const project = nxJson(['show', 'project', 'lpst-infra', '--json'], isProject);

  for (const mutatingTarget of [
    'preview',
    'apply',
    'workers:plan',
    'workers:deploy',
    'workers:plan:api',
    'workers:deploy:api',
    'workers:plan:restaurant',
    'workers:deploy:restaurant',
    'workers:plan:housing',
    'workers:deploy:housing',
    'workers:plan:admin',
    'workers:deploy:admin',
  ]) {
    assert.notEqual(
      project.targets[mutatingTarget]?.cache,
      true,
      `${mutatingTarget} must not be cached`
    );
  }

  for (const target of ['typecheck', 'test']) {
    assert.ok(project.targets[target], `lpst-infra:${target} must exist`);
    assert.doesNotMatch(
      JSON.stringify(project.targets[target].dependsOn ?? []),
      /preview|apply|workers:/u
    );

    // --graph=stdout resolves dependencies without executing any task, even
    // when this check runs inside the root test command it is inspecting.
    const graph = nxJson(['run-many', '-t', target, '--graph=stdout'], isTaskGraph);

    assert.ok(graph.tasks.tasks[`lpst-infra:${target}`], `root ${target} must include lpst-infra`);

    for (const task of Object.values(graph.tasks.tasks)) {
      assert.ok(
        !['preview', 'apply'].includes(task.target.target) &&
          !task.target.target.startsWith('workers:'),
        `${target} schedules ${task.target.project}:${task.target.target}`
      );
    }
  }
});
