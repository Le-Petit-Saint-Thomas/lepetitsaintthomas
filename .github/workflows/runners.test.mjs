import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

import { test } from 'vitest';

const { parse } = createRequire(
  new URL('../../infra/package.json', import.meta.url)
)('yaml');

const root = new URL('../../', import.meta.url);
const workflows = new URL('./', import.meta.url);
const files = readdirSync(workflows).filter((name) => name.endsWith('.yml'));
const workflow = (name) =>
  parse(readFileSync(new URL(name, workflows), 'utf-8'));

for (const name of files) {
  if (name === 'runner-smoke.yml') {
    continue;
  }
  test(`${name}: all jobs use bounded disposable pools after activation`, () => {
    for (const [id, job] of Object.entries(workflow(name).jobs)) {
      const pool =
        id === 'wait-for-ci' ||
        [
          'production-health.yml',
          'mercurial-mailboxes.yml',
          'deploy-hetzner-config.yml',
        ].includes(name)
          ? 'control'
          : 'build';
      assert.match(
        job['runs-on'],
        /fromJSON\(vars\.LPST_RUNNERS_ENABLED == 'true'/u
      );
      const selections = [
        ...job['runs-on'].matchAll(/'(?<selection>\[[^']+\])'/gu),
      ].map((match) => JSON.parse(match.groups.selection));
      assert.deepEqual(selections, [
        ['self-hosted', 'linux', 'x64', `lpst-${pool}`],
        ['ubuntu-latest'],
      ]);
      assert.ok(
        job['timeout-minutes'] > 0 &&
          job['timeout-minutes'] <= (pool === 'build' ? 60 : 35),
        `${name}/${id}: bounded timeout is required`
      );
      assert.ok(
        !JSON.stringify(job).includes('lpst-provisioner'),
        'workflow code must never execute on Kuma'
      );
    }
  });
}

test('CI always verifies controller code outside Nx roots', () => {
  assert.ok(
    workflow('ci.yml').jobs.ci.steps.some(
      (step) => step.run === 'pnpm test:runners'
    )
  );
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf-8'));
  assert.equal(
    pkg.scripts['test:runners'],
    "python3 -B -m unittest discover -s deploy/github-runners -p 'test_*.py' -v"
  );
  const infra = JSON.parse(
    readFileSync(new URL('infra/package.json', root), 'utf-8')
  );
  assert.ok(
    infra.scripts['test:workflows'].includes(
      '.github/workflows/runners.test.mjs'
    )
  );
  for (const target of ['test', 'test:deploy']) {
    assert.ok(
      infra.nx.targets[target].inputs.includes(
        '{workspaceRoot}/deploy/github-runners/**/*'
      )
    );
  }
});

test('manual smoke qualifies a chosen pool without production credentials', () => {
  const smoke = workflow('runner-smoke.yml');
  assert.deepEqual(smoke.on.workflow_dispatch.inputs.pool.options, [
    'build',
    'control',
  ]);
  assert.equal(smoke.jobs.smoke.if, "vars.LPST_RUNNERS_ENABLED == 'true'");
  assert.match(smoke.jobs.smoke['runs-on'], /lpst-\{0\}/u);
  assert.ok(smoke.jobs.smoke['timeout-minutes'] <= 10);
  assert.equal(smoke.permissions.contents, 'read');
  assert.equal(smoke.permissions.actions, 'read');
  assert.ok(!JSON.stringify(smoke).includes('secrets.'));
  assert.ok(
    smoke.jobs.smoke.steps.some((step) =>
      step.run?.includes('docker buildx version')
    )
  );
  assert.ok(
    smoke.jobs.smoke.steps.some((step) => step.run?.includes('gh api'))
  );
});

test('pre-merge Audit qualification exercises the same API access as deployment gates', () => {
  const audit = workflow('audit.yml');
  assert.equal(audit.permissions?.actions, 'read');
  assert.ok(
    audit.jobs.audit.steps.some((step) => step.run?.includes('gh api'))
  );
});
