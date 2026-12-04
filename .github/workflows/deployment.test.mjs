import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  chmodSync,
  existsSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const { resolve, join } = nodePath;

const root = resolve(import.meta.dirname, '../..');

const { parse } = createRequire(join(root, 'packages/lpst-infra/package.json'))(
  'yaml'
);

const workflow = (name) => {
  const file = join(root, '.github/workflows', `${name}.yml`);
  assert.ok(existsSync(file), `${name} workflow is required`);

  return parse(readFileSync(file, 'utf-8'));
};

const fixture = (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'lpst-workflows-'));
  t.onTestFinished(() => rmSync(directory, { force: true, recursive: true }));

  return directory;
};

const runStep = (step, env, directory) => {
  const output = join(directory, 'output');
  writeFileSync(output, '');

  const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', step.run], {
    cwd: root,
    encoding: 'utf-8',
    env: { ...process.env, GITHUB_OUTPUT: output, ...env },
    timeout: 5000,
  });

  return {
    ...result,
    outputs: Object.fromEntries(
      readFileSync(output, 'utf-8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => line.split('='))
    ),
  };
};

const releases = [
  ['lpst-server', 'backend', 'backend', 'lepetitsaintthomas/backend'],
  [
    'lpst-restaurant',
    'restaurant',
    'website-restaurant',
    'lepetitsaintthomas/web-restaurant',
  ],
  ['lpst-admin', 'admin', 'website-admin', 'lepetitsaintthomas/web-admin'],
  [
    'lpst-housing',
    'housing',
    'website-housing',
    'lepetitsaintthomas/web-housing',
  ],
];

const pinned = /^[\w./-]+@[0-9a-f]{40}$/u;

test('CI runs on every pull request and every main commit, unfiltered', () => {
  const ci = workflow('ci');
  assert.deepEqual(ci.on.push.branches, ['main']);
  assert.equal(ci.on.push.paths, undefined);
  assert.equal(ci.on.push['paths-ignore'], undefined);
  assert.ok('pull_request' in ci.on);
  assert.ok('merge_group' in ci.on);
  assert.equal(ci.on.pull_request_target, undefined);
  assert.deepEqual(ci.permissions, { contents: 'read' });
  // A run on main is never cancelled: it may be halfway through a release.
  assert.equal(
    ci.concurrency['cancel-in-progress'],
    "${{ github.event_name == 'pull_request' }}"
  );
});

test('nothing is released unless every check passed on main', () => {
  const ci = workflow('ci');
  const gate = ci.jobs.ci;

  for (const job of [
    'select',
    'checks',
    'secrets',
    'test',
    'build',
    'server',
    'infra',
    'images',
  ]) {
    assert.ok(ci.jobs[job], `${job} must exist`);
    assert.ok(gate.needs.includes(job), `the gate must wait for ${job}`);
  }

  // Main and merge_group force the full suite and forbid any skipped job.
  assert.match(ci.jobs.select.steps.at(-1).run, /--full/u);
  assert.match(gate.steps[0].run, /\.value\.result != "success"/u);
  assert.equal(
    gate.steps[0].env.REQUIRE_FULL,
    "${{ github.event_name != 'pull_request' }}"
  );
  assert.equal(ci.jobs.plan.needs, 'ci');
  assert.match(ci.jobs.plan.if, /github\.event_name == 'push'/u);
  assert.match(ci.jobs.plan.if, /github\.ref == 'refs\/heads\/main'/u);
  assert.match(ci.jobs.plan.if, /needs\.ci\.result == 'success'/u);
  assert.equal(ci.jobs.release.needs, 'plan');
  assert.match(ci.jobs.release.if, /needs\.plan\.outputs\.any == 'true'/u);

  // `bun --cwd <dir> run <script>` silently prints `bun run` usage and exits 0;
  // `--cwd` must follow `bun run` so server integration tests actually execute.
  const serverRun = ci.jobs.server.steps.find((step) =>
    step.run?.includes('server tests')
  );

  assert.ok(serverRun, 'server job must run server tests');
  assert.match(serverRun.run, /bun run --cwd packages\/lpst-server test/u);
  assert.doesNotMatch(serverRun.run, /bun --cwd\b/u);
});

test('the release plan names the services, images and environments the host knows', async () => {
  const { RELEASES } = await import(join(root, 'scripts/release-plan.ts'));

  assert.deepEqual(
    RELEASES.map((release) => [
      release.project,
      release.service,
      release.environment,
      release.image,
    ]),
    releases
  );

  const compose = parse(
    readFileSync(
      join(root, 'packages/lpst-infra/deploy/hetzner/compose.yaml'),
      'utf-8'
    )
  );

  for (const release of RELEASES) {
    assert.ok(compose.services[release.service], release.service);
    assert.ok(existsSync(join(root, release.dockerfile)), release.dockerfile);
  }
});

test('applications are released one at a time, by digest, and checked in public', () => {
  const { release } = workflow('ci').jobs;

  assert.equal(release.strategy['max-parallel'], 1);
  assert.equal(release.strategy['fail-fast'], true);
  assert.equal(release.environment, '${{ matrix.release.environment }}');

  const image = release.steps.find((step) =>
    step.uses?.startsWith('docker/build-push-action@')
  );

  assert.equal(image.id, 'image');
  assert.equal(image.with.platforms, 'linux/amd64');
  assert.equal(image.with.push, true);
  assert.equal(image.with.file, '${{ matrix.release.dockerfile }}');
  assert.deepEqual(image.with.tags.trim().split('\n'), [
    '${{ matrix.release.image }}:latest',
    '${{ matrix.release.image }}:sha-${{ github.sha }}',
  ]);

  const deploy = release.steps.find(
    (step) => step.name === 'Deploy the digest'
  );

  assert.equal(deploy.env.IMAGE_DIGEST, '${{ steps.image.outputs.digest }}');
  assert.match(deploy.run, /\^sha256:\[0-9a-f\]\{64\}\$ \]\] \|\|/u);
  assert.match(
    deploy.run,
    /\/opt\/lpst\/scripts\/deploy-service\.sh "\$SERVICE" "\$IMAGE_REPOSITORY@\$IMAGE_DIGEST"/u
  );
  // No workflow value is pasted into the shell: only variables are.
  assert.doesNotMatch(deploy.run, /\$\{\{/u);

  const names = release.steps.map((step) => step.name ?? step.uses);

  assert.ok(
    names.indexOf('Deploy the digest') <
      names.indexOf('Check the public address')
  );

  const cleanup = release.steps.at(-1);

  assert.equal(cleanup.name, 'Remove the SSH credentials');
  assert.equal(cleanup.if, '${{ always() }}');
});

test('the deploy step refuses anything but a digest and a known service', (t) => {
  const { release } = workflow('ci').jobs;

  const deploy = release.steps.find(
    (step) => step.name === 'Deploy the digest'
  );

  const directory = fixture(t);
  const bin = join(directory, 'bin');
  const log = join(directory, 'ssh.log');

  spawnSync('mkdir', ['-p', bin]);
  writeFileSync(join(bin, 'ssh'), `#!/bin/sh\necho "$@" >> "${log}"\n`);
  chmodSync(join(bin, 'ssh'), 0o755);

  const run = (env) =>
    runStep(
      deploy,
      {
        IMAGE_DIGEST: `sha256:${'a'.repeat(64)}`,
        IMAGE_REPOSITORY: 'lepetitsaintthomas/backend',
        LPST_SSH_CONFIG: '/dev/null',
        PATH: `${bin}:${process.env.PATH}`,
        SERVICE: 'backend',
        ...env,
      },
      directory
    );

  assert.equal(run({}).status, 0);
  assert.match(
    readFileSync(log, 'utf-8'),
    /deploy-service\.sh backend lepetitsaintthomas\/backend@sha256:a{64}/u
  );

  for (const env of [
    { IMAGE_DIGEST: 'latest' },
    { IMAGE_DIGEST: '' },
    { IMAGE_DIGEST: `sha256:${'a'.repeat(63)}` },
    { SERVICE: 'postgres' },
    { SERVICE: 'backend; rm -rf /' },
  ]) {
    assert.notEqual(run(env).status, 0, JSON.stringify(env));
  }
});

test('only the notes job may write to the repository', () => {
  const ci = workflow('ci');

  for (const [name, job] of Object.entries(ci.jobs)) {
    if (name === 'notes') {
      assert.deepEqual(job.permissions, { contents: 'write' });
      assert.deepEqual(job.needs, ['plan', 'release']);
      assert.match(job.if, /needs\.release\.result == 'success'/u);
    } else {
      assert.equal(job.permissions, undefined, name);
    }
  }
});

test('every action is pinned to a commit and checkouts keep no credentials', () => {
  for (const name of [
    'ci',
    'infra',
    'deploy-hetzner-config',
    'production-health',
  ]) {
    for (const [job, { steps }] of Object.entries(workflow(name).jobs)) {
      for (const step of steps ?? []) {
        if (step.uses === undefined || step.uses.startsWith('./')) {
          continue;
        }

        assert.match(step.uses, pinned, `${name}/${job}: ${step.uses}`);

        if (step.uses.startsWith('actions/checkout@')) {
          assert.equal(step.with?.['persist-credentials'], false);
        }
      }
    }
  }
});

test('privileged infra preview excludes forks and manual operations require main', () => {
  const w = workflow('infra');
  assert.equal(w.on.pull_request_target, undefined);
  assert.match(
    w.jobs.preview.if,
    /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/u
  );
  assert.match(w.jobs.preview.if, /dependabot/u);
  assert.match(w.jobs.preview.if, /vars\.PULUMI_STACK/u);
  assert.match(w.jobs.apply.if, /github\.ref == 'refs\/heads\/main'/u);
  assert.match(w.jobs.apply.if, /needs\.wait-for-ci\.result == 'success'/u);
  assert.equal(w.jobs.apply.needs, 'wait-for-ci');
  assert.equal(w.on.workflow_dispatch.inputs.operation.default, 'preview');

  for (const job of [w.jobs.preview, w.jobs.apply]) {
    assert.equal(job.environment, 'infrastructure');
    assert.ok(job.steps.some((s) => s.uses === './.github/actions/setup'));

    const action = job.steps.find(
      (s) => s.uses?.startsWith('pulumi/actions@') && s.with.command
    );

    assert.equal(action.with['pulumi-version'], '3.277.0');
    assert.equal(action.with['work-dir'], 'packages/lpst-infra');
    assert.equal(action.with['stack-name'], '${{ vars.PULUMI_STACK }}');
    assert.equal(action.with['comment-on-pr'], false);
    assert.ok(job.steps.some((s) => s.run?.includes('pulumi config refresh')));
  }

  assert.equal(w.concurrency['cancel-in-progress'], false);
});

test('configuration deployment is gated, serialized, and uses only the installed privileged helper', () => {
  const w = workflow('deploy-hetzner-config');
  assert.equal(w.on.pull_request, undefined);
  assert.equal(w.on.pull_request_target, undefined);
  assert.equal(w.concurrency['cancel-in-progress'], false);
  assert.match(w.jobs.deploy.if, /github\.ref == 'refs\/heads\/main'/u);
  assert.match(w.jobs.deploy.if, /vars\.DEPLOY_TARGET == 'hetzner'/u);
  assert.equal(w.jobs.deploy.needs, 'wait-for-ci');
  assert.match(w.jobs.deploy.if, /needs\.wait-for-ci\.result == 'success'/u);

  const step = w.jobs.deploy.steps.find(
    (s) => s.name === 'Install shared configuration'
  );

  assert.match(step.run, /mktemp -d \/opt\/lpst\/staging\/config\./u);
  assert.match(step.run, /sudo \/usr\/local\/sbin\/lpst-apply-config/u);
  assert.doesNotMatch(
    step.run,
    /systemd|\.env|compose.*(?:up|down)|prune|\/usr\/local\/sbin.*cp/u
  );
});

test('production health checks public HTTPS for scheduled and manual runs', () => {
  const w = workflow('production-health');
  assert.deepEqual(w.on.schedule, [{ cron: '17 */6 * * *' }]);
  assert.ok(Object.hasOwn(w.on, 'workflow_dispatch'));
  assert.match(w.jobs.health.if, /vars\.DEPLOY_TARGET == 'hetzner'/u);
  assert.match(w.jobs.health.if, /github\.event_name == 'workflow_dispatch'/u);

  const host = w.jobs.health.steps.find(
    (s) => s.name === 'Check host and target services'
  );

  assert.equal(host.if, '!cancelled()');
  assert.match(host.run, /check-host\.sh/u);

  const publicCheck = w.jobs.health.steps.find(
    (s) => s.name === 'Check public HTTPS'
  );

  assert.equal(publicCheck.if, '!cancelled()');

  for (const url of [
    'https://api.lepetitsaintthomas.com/health',
    'https://lepetitsaintthomas.com/',
    'https://admin.lepetitsaintthomas.com/',
    'https://leclosdupetitsaintthomas.com/',
  ]) {
    assert.ok(publicCheck.run.includes(url));
  }

  assert.ok(
    w.jobs.health.steps.some((s) => s.run?.includes('GITHUB_STEP_SUMMARY'))
  );
});

test('verified SSH rejects missing or malformed credentials and enables strict host checking', (t) => {
  const script = join(root, '.github/scripts/hetzner-ssh.sh');
  assert.ok(existsSync(script), 'verified SSH setup is required');
  const directory = fixture(t);
  const key = join(directory, 'fixture-key');
  assert.equal(
    spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', key])
      .status,
    0
  );

  const hostKey = readFileSync(`${key}.pub`, 'utf-8')
    .trim()
    .split(' ')
    .slice(0, 2)
    .join(' ');

  const environment = {
    ...process.env,
    GITHUB_ENV: join(directory, 'env'),
    HETZNER_HOST: '192.0.2.7',
    HETZNER_KNOWN_HOSTS: `192.0.2.7 ${hostKey}\n`,
    HETZNER_PRIVATE_KEY: readFileSync(key, 'utf-8'),
    HETZNER_USERNAME: 'deploy',
    RUNNER_TEMP: directory,
  };

  for (const overrides of [
    { HETZNER_KNOWN_HOSTS: '' },
    { HETZNER_HOST: 'host\nProxyCommand malicious' },
    { HETZNER_USERNAME: 'root;false' },
    { HETZNER_PRIVATE_KEY: 'invalid' },
    { HETZNER_KNOWN_HOSTS: `192.0.2.8 ${hostKey}` },
  ]) {
    assert.notEqual(
      spawnSync('bash', [script], {
        encoding: 'utf-8',
        env: { ...environment, ...overrides },
      }).status,
      0
    );
  }

  writeFileSync(environment.GITHUB_ENV, '');

  const result = spawnSync('bash', [script], {
    encoding: 'utf-8',
    env: environment,
  });

  assert.equal(result.status, 0, result.stderr);

  const values = Object.fromEntries(
    readFileSync(environment.GITHUB_ENV, 'utf-8')
      .trim()
      .split('\n')
      .map((line) => line.split('='))
  );

  const config = spawnSync(
    'ssh',
    ['-G', '-F', values.LPST_SSH_CONFIG, 'lpst'],
    { encoding: 'utf-8' }
  );

  assert.equal(config.status, 0, config.stderr);
  assert.match(config.stdout, /stricthostkeychecking true/u);
  assert.match(config.stdout, /batchmode yes/u);
  assert.match(config.stdout, /hostname 192\.0\.2\.7/u);
  assert.doesNotMatch(
    readFileSync(values.LPST_SSH_CONFIG, 'utf-8'),
    /StrictHostKeyChecking no|ssh-keyscan/u
  );
});
