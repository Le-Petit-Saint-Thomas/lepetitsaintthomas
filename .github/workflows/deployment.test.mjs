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
    'cloudflare-workers',
    'backend',
    'src/api.stack.ts',
    'lpst-api-prod',
  ],
  [
    'lpst-restaurant',
    'cloudflare-workers',
    'website-restaurant',
    'src/restaurant.stack.ts',
    'lpst-restaurant-prod',
  ],
  [
    'lpst-admin',
    'cloudflare-workers',
    'website-admin',
    'src/admin.stack.ts',
    'lpst-admin-prod',
  ],
  [
    'lpst-housing',
    'cloudflare-workers',
    'website-housing',
    'src/housing.stack.ts',
    'lpst-housing-prod',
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

test('nothing is released unless every check passed on main (with zero Docker or Hetzner jobs)', () => {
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
  ]) {
    assert.ok(ci.jobs[job], `${job} must exist`);
    assert.ok(gate.needs.includes(job), `the gate must wait for ${job}`);
  }

  assert.equal(ci.jobs.images, undefined, 'Docker images job must be removed');
  assert.equal(
    ci.jobs.server.services,
    undefined,
    'server job must not require Postgres/Mailpit Docker services'
  );
  assert.equal(
    existsSync(join(root, '.github/workflows/deploy-hetzner-config.yml')),
    false
  );
  assert.equal(existsSync(join(root, '.github/scripts/hetzner-ssh.sh')), false);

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
  assert.match(
    ci.jobs.plan.steps.at(-1).run,
    /git tag --merged "\$HEAD" --list 'release-\*'/u
  );
  assert.equal(ci.jobs.release.needs, 'plan');
  assert.match(ci.jobs.release.if, /needs\.plan\.outputs\.any == 'true'/u);

  const dependabot = parse(
    readFileSync(join(root, '.github/dependabot.yml'), 'utf-8')
  );
  assert.equal(
    dependabot.updates.some((entry) => entry['package-ecosystem'] === 'docker'),
    false,
    'retired Docker Dependabot ecosystem must stay removed'
  );

  // `--cwd` must follow `bun run` so server tests actually execute.
  const serverRun = ci.jobs.server.steps.find((step) =>
    step.run?.includes('server tests')
  );

  assert.ok(serverRun, 'server job must run server tests');
  assert.match(serverRun.run, /bun run --cwd packages\/lpst-server test/u);
  assert.doesNotMatch(serverRun.run, /bun --cwd\b/u);
});

test('the release plan routes all four apps (API + D1 first, then web apps) to Cloudflare Workers via Alchemy', async () => {
  const { RELEASES } = await import(join(root, 'scripts/release-plan.ts'));

  assert.deepEqual(
    RELEASES.map((release) => [
      release.project,
      release.target,
      release.environment,
      release.stack,
      release.workerName,
    ]),
    releases
  );

  for (const release of RELEASES) {
    assert.ok(
      existsSync(join(root, 'packages/lpst-infra', release.stack)),
      release.stack
    );
  }
});

test('applications are released one at a time via Alchemy Cloudflare Workers with version snapshot, strict HTTPS checks, and atomic rollback', () => {
  const { release } = workflow('ci').jobs;

  assert.equal(release.strategy['max-parallel'], 1);
  assert.equal(release.strategy['fail-fast'], true);
  assert.equal(release.environment, '${{ matrix.release.environment }}');

  // Zero Docker or SSH steps remain in the release pipeline.
  assert.equal(
    release.steps.some((step) => step.uses?.startsWith('docker/')),
    false
  );
  assert.equal(
    release.steps.some((step) => step.run?.includes('hetzner-ssh.sh')),
    false
  );

  const workerSnapshot = release.steps.find(
    (step) => step.name === 'Record live Cloudflare Worker version'
  );
  assert.ok(workerSnapshot, 'Worker snapshot step must exist before deploy');
  assert.equal(workerSnapshot.id, 'worker_snapshot');
  assert.match(workerSnapshot.run, /bun src\/worker-rollback\.ts capture/u);
  assert.doesNotMatch(workerSnapshot.run, /\$\{\{/u);

  const workerDeploy = release.steps.find(
    (step) => step.name === 'Deploy Cloudflare Worker via Alchemy'
  );

  assert.ok(workerDeploy, 'Cloudflare Workers Alchemy deploy step must exist');
  assert.equal(workerDeploy['working-directory'], 'packages/lpst-infra');
  assert.equal(workerDeploy.env.RELEASE_SHA, '${{ github.sha }}');
  assert.equal(
    workerDeploy.env.PROXY_TRUST_SECRET,
    '${{ secrets.PROXY_TRUST_SECRET }}'
  );
  assert.equal(
    workerDeploy.env.GMAIL_SERVICE_ACCOUNT_EMAIL,
    '${{ secrets.GMAIL_SERVICE_ACCOUNT_EMAIL }}'
  );
  assert.equal(
    workerDeploy.env.GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY,
    '${{ secrets.GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY }}'
  );
  assert.equal(
    workerDeploy.env.GMAIL_SENDER_EMAIL,
    '${{ vars.GMAIL_SENDER_EMAIL }}'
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
});

test('the deploy and rollback steps refuse anything but known Alchemy stacks and Worker script names', () => {
  const { release } = workflow('ci').jobs;
  const directory = fixture();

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
    'lpst-api-prod; rm -rf /',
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
  for (const name of ['ci', 'infra', 'production-health']) {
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

test('privileged infra preview excludes forks, manual operations require main, and HCLOUD_TOKEN is gone', () => {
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
  assert.ok(
    Number.isInteger(w.jobs['wait-for-ci']['timeout-minutes']) &&
      w.jobs['wait-for-ci']['timeout-minutes'] > 0,
    'wait-for-ci must define a bounded timeout-minutes'
  );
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
    assert.equal(action.env.HCLOUD_TOKEN, undefined);
    assert.ok(job.steps.some((s) => s.run?.includes('pulumi config refresh')));
  }

  assert.equal(w.concurrency['cancel-in-progress'], false);
});

test('production health checks public Cloudflare Workers and live D1 reads without SSH', () => {
  const w = workflow('production-health');
  assert.deepEqual(w.on.schedule, [{ cron: '17 */6 * * *' }]);
  assert.ok(Object.hasOwn(w.on, 'workflow_dispatch'));
  assert.equal(
    w.jobs.health.steps.some((s) => s.run?.includes('ssh')),
    false
  );

  const publicCheck = w.jobs.health.steps.find(
    (s) => s.name === 'Check public HTTPS'
  );

  assert.equal(publicCheck.if, '!cancelled()');

  for (const url of [
    'https://api.lepetitsaintthomas.com/health',
    'https://api.lepetitsaintthomas.com/menu/public',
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

const makeCurlRunner = (directory) => {
  const { bashEnv, bin } = makeCurlStub(directory);
  let runIndex = 0;

  return (step, rules, extraEnv = {}) => {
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
};

test('CI release public HTTPS script enforces strict 200/Access checks and handles curl failures cleanly', () => {
  const ciStep = workflow('ci').jobs.release.steps.find(
    (step) => step.name === 'Check the public address'
  );
  const runWithRules = makeCurlRunner(fixture());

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

  // 5. Admin 302 passes ONLY when Location starts with https://<team>.cloudflareaccess.com/.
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

  // 7. API Worker passes ONLY when /health is 200 OK AND /menu/public returns a 200 D1 JSON array.
  assert.equal(
    runWithRules(
      ciStep,
      {
        'https://api.lepetitsaintthomas.com/health': { body: 'OK', code: 200 },
        'https://api.lepetitsaintthomas.com/menu/public': {
          body: '[]',
          code: 200,
        },
      },
      {
        HEALTH_URL: 'https://api.lepetitsaintthomas.com/menu/public',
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
        'https://api.lepetitsaintthomas.com/menu/public': {
          body: '[]',
          code: 200,
        },
      },
      {
        HEALTH_URL: 'https://api.lepetitsaintthomas.com/menu/public',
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
        'https://api.lepetitsaintthomas.com/health': { body: 'OK', code: 200 },
        'https://api.lepetitsaintthomas.com/menu/public': {
          body: '{"error":"d1 failed"}',
          code: 500,
        },
      },
      {
        HEALTH_URL: 'https://api.lepetitsaintthomas.com/menu/public',
        PROJECT: 'lpst-server',
        URL: 'https://api.lepetitsaintthomas.com/health',
      }
    ).status,
    0
  );
});

test('production-health public HTTPS script verifies Workers and D1 reads and rejects spoofed Access redirects', () => {
  const prodStep = workflow('production-health').jobs.health.steps.find(
    (step) => step.name === 'Check public HTTPS'
  );
  const runWithRules = makeCurlRunner(fixture());

  const healthyProdRules = {
    'https://admin.lepetitsaintthomas.com/': {
      body: '',
      code: 302,
      headers:
        'HTTP/2 302\r\nlocation: https://lpst.cloudflareaccess.com/cdn-cgi/access/login\r\n',
    },
    'https://api.lepetitsaintthomas.com/health': { body: 'OK', code: 200 },
    'https://api.lepetitsaintthomas.com/menu/public': { body: '[]', code: 200 },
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
      'https://api.lepetitsaintthomas.com/menu/public': {
        body: '{"error":"d1 failed"}',
        code: 200,
      },
    }).status,
    0
  );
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
