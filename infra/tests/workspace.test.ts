import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const infrastructureRoot = fileURLToPath(new URL('../', import.meta.url));

type Project = {
  targets: Record<string, { cache?: boolean; dependsOn?: unknown[] }>;
};

type TaskGraph = {
  tasks: {
    tasks: Record<string, { target: { project: string; target: string } }>;
  };
};

function pnpmJson<T>(args: string[]): T {
  const env: NodeJS.ProcessEnv = { ...process.env, CI: 'true', NX_DAEMON: 'false', NX_TUI: 'false' };
  for (const key of Object.keys(env)) {
    if (/^(PULUMI_|HCLOUD_|CLOUDFLARE_|AWS_)/.test(key)) delete env[key];
  }

  return JSON.parse(execFileSync('pnpm', ['--silent', ...args], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env,
    maxBuffer: 16 * 1024 * 1024,
    timeout: 30_000,
  })) as T;
}

test('pnpm and Nx include the infrastructure workspace', () => {
  const packages = pnpmJson<{ name: string; path: string }[]>([
    'list', '--recursive', '--depth', '-1', '--json',
  ]);
  assert.equal(packages.find(pkg => pkg.name === '@lpst/infra')?.path, infrastructureRoot.replace(/\/$/, ''));
  assert.ok(pnpmJson<string[]>(['nx', 'show', 'projects', '--json']).includes('infra'));
});

test('infrastructure validation never schedules cloud mutations', () => {
  assert.ok(pnpmJson<string[]>(['nx', 'show', 'projects', '--json']).includes('infra'), 'infra must be an Nx project');
  const project = pnpmJson<Project>(['nx', 'show', 'project', 'infra', '--json']);
  assert.equal(project.targets.preview.cache, false);
  assert.equal(project.targets.apply.cache, false);

  for (const target of ['build', 'test', 'lint']) {
    assert.ok(project.targets[target], `infra:${target} must exist`);
    assert.doesNotMatch(JSON.stringify(project.targets[target].dependsOn ?? []), /preview|apply/);

    // --graph=stdout resolves dependencies without executing any task, even
    // when this check runs inside the root test command it is inspecting.
    const graph = pnpmJson<TaskGraph>(['run', target, '--graph=stdout']);
    assert.ok(graph.tasks.tasks[`infra:${target}`], `root ${target} must include infra`);
    for (const task of Object.values(graph.tasks.tasks)) {
      assert.ok(!['preview', 'apply'].includes(task.target.target), `${target} schedules ${task.target.project}:${task.target.target}`);
    }
  }
});
