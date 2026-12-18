import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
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

import { onTestFinished, test } from 'vitest';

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

const fixture = () => {
  const directory = mkdtempSync(join(tmpdir(), 'lpst-workflows-'));
  onTestFinished(() => rmSync(directory, { force: true, recursive: true }));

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
  [
    'lpst-server',
    'docker',
    'backend',
    'backend',
    'lepetitsaintthomas/backend',
    '',
  ],
  [
    'lpst-restaurant',
    'cloudflare-workers',
    '',
    'website-restaurant',
    '',
    'src/restaurant.stack.ts',
  ],
  [
    'lpst-admin',
    'cloudflare-workers',
    '',
    'website-admin',
    '',
    'src/admin.stack.ts',
  ],
  [
    'lpst-housing',
    'cloudflare-workers',
    '',
    'website-housing',
    '',
    'src/housing.stack.ts',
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

test('the release plan routes backend to Hetzner Docker and web apps to Cloudflare Workers via Alchemy', async () => {
  const { RELEASES } = await import(join(root, 'scripts/release-plan.ts'));

  assert.deepEqual(
    RELEASES.map((release) => [
      release.project,
      release.target,
      release.service,
      release.environment,
      release.image,
      release.stack,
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
    if (release.target === 'docker') {
      assert.ok(compose.services[release.service], release.service);
      assert.ok(existsSync(join(root, release.dockerfile)), release.dockerfile);
    } else {
      assert.equal(compose.services[release.project], undefined);
      assert.ok(
        existsSync(join(root, 'packages/lpst-infra', release.stack)),
        release.stack
      );
    }
  }
});

test('applications are released one at a time, by digest (backend) or Alchemy Workers (web), and checked in public', () => {
  const { release } = workflow('ci').jobs;

  assert.equal(release.strategy['max-parallel'], 1);
  assert.equal(release.strategy['fail-fast'], true);
  assert.equal(release.environment, '${{ matrix.release.environment }}');

  const image = release.steps.find((step) =>
    step.uses?.startsWith('docker/build-push-action@')
  );

  assert.equal(image.id, 'image');
  assert.equal(image.if, "${{ matrix.release.target == 'docker' }}");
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

  assert.equal(deploy.if, "${{ matrix.release.target == 'docker' }}");
  assert.equal(deploy.env.IMAGE_DIGEST, '${{ steps.image.outputs.digest }}');
  assert.match(deploy.run, /\^sha256:\[0-9a-f\]\{64\}\$ \]\] \|\|/u);
  assert.match(
    deploy.run,
    /\/opt\/lpst\/scripts\/deploy-service\.sh "\$SERVICE" "\$IMAGE_REPOSITORY@\$IMAGE_DIGEST"/u
  );
  // No workflow value is pasted into the shell: only variables are.
  assert.doesNotMatch(deploy.run, /\$\{\{/u);

  const workerSnapshot = release.steps.find(
    (step) => step.name === 'Record live Cloudflare Worker version'
  );
  assert.ok(workerSnapshot, 'Worker snapshot step must exist before deploy');
  assert.equal(workerSnapshot.id, 'worker_snapshot');
  assert.equal(
    workerSnapshot.if,
    "${{ matrix.release.target == 'cloudflare-workers' }}"
  );
  assert.match(workerSnapshot.run, /bun src\/worker-rollback\.ts capture/u);
  assert.doesNotMatch(workerSnapshot.run, /\$\{\{/u);

  const workerDeploy = release.steps.find(
    (step) => step.name === 'Deploy Cloudflare Worker via Alchemy'
  );

  assert.ok(workerDeploy, 'Cloudflare Workers Alchemy deploy step must exist');
  assert.equal(
    workerDeploy.if,
    "${{ matrix.release.target == 'cloudflare-workers' }}"
  );
  assert.equal(workerDeploy['working-directory'], 'packages/lpst-infra');
  assert.equal(workerDeploy.env.RELEASE_SHA, '${{ github.sha }}');
  assert.equal(
    workerDeploy.env.PROXY_TRUST_SECRET,
    '${{ secrets.PROXY_TRUST_SECRET }}'
  );
  assert.match(
    workerDeploy.run,
    /bunx --bun alchemy deploy --yes --no-input --stage prod --config "\$STACK"/u
  );
  assert.doesNotMatch(workerDeploy.run, /\$\{\{/u);

  const workerRollback = release.steps.find(
    (step) => step.name === 'Rollback Cloudflare Worker on failed verification'
  );
  assert.ok(workerRollback, 'Worker rollback step must exist on failure');
  assert.match(workerRollback.if, /failure\(\)/u);
  assert.match(
    workerRollback.if,
    /steps\.worker_snapshot\.outputs\.version_id != ''/u
  );
  assert.match(workerRollback.run, /bun src\/worker-rollback\.ts rollback/u);
  assert.doesNotMatch(workerRollback.run, /\$\{\{/u);

  const names = release.steps.map((step) => step.name ?? step.uses);

  assert.ok(
    names.indexOf('Record live Cloudflare Worker version') <
      names.indexOf('Deploy Cloudflare Worker via Alchemy')
  );
  assert.ok(
    names.indexOf('Deploy the digest') <
      names.indexOf('Check the public address')
  );
  assert.ok(
    names.indexOf('Deploy Cloudflare Worker via Alchemy') <
      names.indexOf('Check the public address')
  );
  assert.ok(
    names.indexOf('Check the public address') <
      names.indexOf('Rollback Cloudflare Worker on failed verification')
  );

  const publicCheck = release.steps.find(
    (step) => step.name === 'Check the public address'
  );
  assert.equal(publicCheck.env.HEALTH_URL, '${{ matrix.release.healthUrl }}');
  assert.match(publicCheck.run, /"ok":true/u);
  assert.match(publicCheck.run, /cloudflareaccess\\\.com\//u);
  assert.doesNotMatch(publicCheck.run, /2\?\?\|3\?\?/u);
  assert.doesNotMatch(publicCheck.run, /\$\{\{/u);

  const cleanup = release.steps.at(-1);

  assert.equal(cleanup.name, 'Remove the SSH credentials');
  assert.equal(cleanup.if, '${{ always() }}');
});

test('the deploy steps refuse anything but a valid digest/backend service or a known Alchemy stack', () => {
  const { release } = workflow('ci').jobs;

  const deploy = release.steps.find(
    (step) => step.name === 'Deploy the digest'
  );

  const directory = fixture();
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
    { SERVICE: 'restaurant' },
    { SERVICE: 'admin' },
    { SERVICE: 'housing' },
    { SERVICE: 'backend; rm -rf /' },
  ]) {
    assert.notEqual(run(env).status, 0, JSON.stringify(env));
  }

  const workerDeploy = release.steps.find(
    (step) => step.name === 'Deploy Cloudflare Worker via Alchemy'
  );

  for (const badStack of [
    '',
    'src/workers.stack.ts',
    '../evil.ts',
    'src/admin.stack.ts; rm -rf /',
  ]) {
    assert.notEqual(
      runStep(workerDeploy, { STACK: badStack }, directory).status,
      0,
      badStack
    );
  }

  const workerSnapshot = release.steps.find(
    (step) => step.name === 'Record live Cloudflare Worker version'
  );
  const workerRollback = release.steps.find(
    (step) => step.name === 'Rollback Cloudflare Worker on failed verification'
  );

  for (const badWorker of [
    '',
    'lpst-workers-prod',
    'lpst-admin-dev',
    'lpst-admin-prod; rm -rf /',
  ]) {
    assert.notEqual(
      runStep(workerSnapshot, { WORKER_NAME: badWorker }, directory).status,
      0,
      badWorker
    );
    assert.notEqual(
      runStep(workerRollback, { WORKER_NAME: badWorker }, directory).status,
      0,
      badWorker
    );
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
    'https://lepetitsaintthomas.com/api/health',
    'https://admin.lepetitsaintthomas.com/',
    'https://admin.lepetitsaintthomas.com/api/health',
    'https://leclosdupetitsaintthomas.com/',
    'https://leclosdupetitsaintthomas.com/api/health',
  ]) {
    assert.ok(publicCheck.run.includes(url), url);
  }

  assert.doesNotMatch(publicCheck.run, /\^\[23\]\[0-9\]\{2\}\$/u);

  assert.ok(
    w.jobs.health.steps.some((s) => s.run?.includes('GITHUB_STEP_SUMMARY'))
  );
});

const makeCurlStub = (directory) => {
  const bin = join(directory, 'bin');
  mkdirSync(bin, { recursive: true });
  // No-op sleep so retry loops complete immediately in unit tests.
  writeFileSync(join(bin, 'sleep'), '#!/bin/sh\nexit 0\n');
  chmodSync(join(bin, 'sleep'), 0o755);

  const bashEnv = join(directory, 'bash-env.sh');
  // Pure bash-builtin stubs (zero child process spawns) reading per-URL fixture files.
  // Supports simulated exit-7 network errors (printing 000 to stdout just like real curl).
  writeFileSync(
    bashEnv,
    `sleep() { :; }
curl() {
  local header_file=""
  local body_file=""
  local url=""
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --dump-header) header_file="$2"; shift 2 ;;
      --output) body_file="$2"; shift 2 ;;
      --write-out|--connect-timeout|--max-time) shift 2 ;;
      -*) shift ;;
      *) url="$1"; shift ;;
    esac
  done
  local key="\${url//[^A-Za-z0-9]/_}"
  local dir="$CURL_FIXTURE_DIR/$key"
  if [ -f "$dir/network_error" ]; then
    printf '000'
    return 7
  fi
  if [ -n "$header_file" ] && [ -f "$dir/headers" ]; then
    local content=""
    IFS= read -r -d '' content < "$dir/headers" || true
    printf '%s' "$content" > "$header_file"
  fi
  if [ -n "$body_file" ] && [ -f "$dir/body" ]; then
    local content=""
    IFS= read -r -d '' content < "$dir/body" || true
    printf '%s' "$content" > "$body_file"
  fi
  if [ -f "$dir/code" ]; then
    local code=""
    IFS= read -r -d '' code < "$dir/code" || true
    printf '%s' "$code"
  else
    printf '500'
  fi
}
`
  );

  return { bashEnv, bin };
};

test('CI release and production-health public HTTPS scripts enforce strict 200/Access checks and handle curl failures cleanly', () => {
  const ciStep = workflow('ci').jobs.release.steps.find(
    (step) => step.name === 'Check the public address'
  );
  const prodStep = workflow('production-health').jobs.health.steps.find(
    (step) => step.name === 'Check public HTTPS'
  );
  const directory = fixture();
  const { bashEnv, bin } = makeCurlStub(directory);

  let runIndex = 0;
  const runWithRules = (step, rules, extraEnv = {}) => {
    runIndex += 1;
    const rulesDir = join(directory, `rules-${runIndex}`);
    mkdirSync(rulesDir, { recursive: true });

    for (const [url, spec] of Object.entries(rules)) {
      const key = url.replaceAll(/[^A-Za-z0-9]/gu, '_');
      const entryDir = join(rulesDir, key);
      mkdirSync(entryDir, { recursive: true });

      if (spec.networkError) {
        writeFileSync(join(entryDir, 'network_error'), '1');
      } else {
        writeFileSync(join(entryDir, 'code'), String(spec.code ?? 200));
        writeFileSync(join(entryDir, 'body'), spec.body ?? '');
        writeFileSync(join(entryDir, 'headers'), spec.headers ?? '');
      }
    }

    return runStep(
      step,
      {
        BASH_ENV: bashEnv,
        CURL_FIXTURE_DIR: rulesDir,
        PATH: `${bin}:${process.env.PATH}`,
        ...extraEnv,
      },
      directory
    );
  };

  // 1. Restaurant Worker passes ONLY when homepage is 200 AND /api/health returns 200 with "ok":true.
  const okWorker = runWithRules(
    ciStep,
    {
      'https://lepetitsaintthomas.com/': { body: '<html>ok</html>', code: 200 },
      'https://lepetitsaintthomas.com/api/health': {
        body: '{"app":"lpst-restaurant","ok":true}',
        code: 200,
      },
    },
    {
      HEALTH_URL: 'https://lepetitsaintthomas.com/api/health',
      PROJECT: 'lpst-restaurant',
      URL: 'https://lepetitsaintthomas.com/',
    }
  );
  assert.equal(okWorker.status, 0, okWorker.stderr);

  // 2. 301 self-redirect loop MUST fail verification (triggers rollback).
  const redirectLoop = runWithRules(
    ciStep,
    {
      'https://lepetitsaintthomas.com/': {
        body: '',
        code: 301,
        headers: 'HTTP/2 301\r\nlocation: https://lepetitsaintthomas.com/\r\n',
      },
    },
    {
      HEALTH_URL: 'https://lepetitsaintthomas.com/api/health',
      PROJECT: 'lpst-restaurant',
      URL: 'https://lepetitsaintthomas.com/',
    }
  );
  assert.notEqual(redirectLoop.status, 0);

  // 3. 200 homepage + 500 /api/health MUST fail verification.
  const brokenHealth = runWithRules(
    ciStep,
    {
      'https://lepetitsaintthomas.com/': { body: '<html>ok</html>', code: 200 },
      'https://lepetitsaintthomas.com/api/health': {
        body: '{"ok":false}',
        code: 500,
      },
    },
    {
      HEALTH_URL: 'https://lepetitsaintthomas.com/api/health',
      PROJECT: 'lpst-restaurant',
      URL: 'https://lepetitsaintthomas.com/',
    }
  );
  assert.notEqual(brokenHealth.status, 0);

  // 4. Curl network error (exit 7 + "000") must NOT double-print "000\n000" and must fail cleanly.
  const netErr = runWithRules(
    ciStep,
    {
      'https://lepetitsaintthomas.com/': { networkError: true },
    },
    {
      HEALTH_URL: 'https://lepetitsaintthomas.com/api/health',
      PROJECT: 'lpst-restaurant',
      URL: 'https://lepetitsaintthomas.com/',
    }
  );
  assert.notEqual(netErr.status, 0);
  assert.match(netErr.stdout, /-> 000\); retrying/u);
  assert.doesNotMatch(netErr.stdout, /000\n000/u);

  // 5. Admin 302 passes ONLY when Location starts with https://<team>.cloudflareaccess.com/
  //    (handles both `Location: https://...` and header without space `LOCATION:https://...`).
  const validAccess = runWithRules(
    ciStep,
    {
      'https://admin.lepetitsaintthomas.com/': {
        body: '',
        code: 302,
        headers:
          'HTTP/2 302\r\nLOCATION:https://lpst-team.cloudflareaccess.com/cdn-cgi/access/login\r\n',
      },
    },
    {
      HEALTH_URL: 'https://admin.lepetitsaintthomas.com/api/health',
      PROJECT: 'lpst-admin',
      URL: 'https://admin.lepetitsaintthomas.com/',
    }
  );
  assert.equal(validAccess.status, 0, validAccess.stderr);

  // 6. Admin 302 to evil domain, missing Location, or unanchored substring spoof MUST fail.
  for (const badHeaders of [
    'HTTP/2 302\r\nlocation: https://evil.example/login\r\n',
    'HTTP/2 302\r\nlocation: https://evil.example/?x= https://lpst-team.cloudflareaccess.com/\r\n',
    'HTTP/2 302\r\nlocation: https://lpst-team.cloudflareaccess.com.evil.example/\r\n',
    'HTTP/2 302\r\n',
  ]) {
    const badAdmin = runWithRules(
      ciStep,
      {
        'https://admin.lepetitsaintthomas.com/': {
          body: '',
          code: 302,
          headers: badHeaders,
        },
      },
      {
        HEALTH_URL: 'https://admin.lepetitsaintthomas.com/api/health',
        PROJECT: 'lpst-admin',
        URL: 'https://admin.lepetitsaintthomas.com/',
      }
    );
    assert.notEqual(badAdmin.status, 0, badHeaders);
  }

  // 7. Backend passes ONLY on 200 with exact body "OK".
  assert.equal(
    runWithRules(
      ciStep,
      {
        'https://api.lepetitsaintthomas.com/health': { body: 'OK', code: 200 },
      },
      {
        HEALTH_URL: 'https://api.lepetitsaintthomas.com/health',
        PROJECT: 'lpst-server',
        URL: 'https://api.lepetitsaintthomas.com/health',
      }
    ).status,
    0
  );
  assert.notEqual(
    runWithRules(
      ciStep,
      {
        'https://api.lepetitsaintthomas.com/health': {
          body: 'DEGRADED',
          code: 200,
        },
      },
      {
        HEALTH_URL: 'https://api.lepetitsaintthomas.com/health',
        PROJECT: 'lpst-server',
        URL: 'https://api.lepetitsaintthomas.com/health',
      }
    ).status,
    0
  );

  // 8. production-health.yml passes when all endpoints are healthy and rejects spoofed Access redirects.
  const healthyProdRules = {
    'https://admin.lepetitsaintthomas.com/': {
      body: '',
      code: 302,
      headers:
        'HTTP/2 302\r\nlocation: https://lpst.cloudflareaccess.com/cdn-cgi/access/login\r\n',
    },
    'https://api.lepetitsaintthomas.com/health': { body: 'OK', code: 200 },
    'https://leclosdupetitsaintthomas.com/': { body: '<html/>', code: 200 },
    'https://leclosdupetitsaintthomas.com/api/health': {
      body: '{"ok":true}',
      code: 200,
    },
    'https://lepetitsaintthomas.com/': { body: '<html/>', code: 200 },
    'https://lepetitsaintthomas.com/api/health': {
      body: '{"ok":true}',
      code: 200,
    },
  };
  assert.equal(runWithRules(prodStep, healthyProdRules).status, 0);
  assert.notEqual(
    runWithRules(prodStep, {
      ...healthyProdRules,
      'https://admin.lepetitsaintthomas.com/': {
        body: '',
        code: 302,
        headers:
          'HTTP/2 302\r\nlocation: https://evil.example/?r= https://lpst.cloudflareaccess.com/\r\n',
      },
    }).status,
    0
  );
});

test('verified SSH rejects missing or malformed credentials and enables strict host checking', () => {
  const script = join(root, '.github/scripts/hetzner-ssh.sh');
  assert.ok(existsSync(script), 'verified SSH setup is required');
  const directory = fixture();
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
