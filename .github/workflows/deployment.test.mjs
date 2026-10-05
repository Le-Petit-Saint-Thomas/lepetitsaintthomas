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
const { parse } = createRequire(join(root, 'infra/package.json'))('yaml');
const workflow = (name) => {
  const file = join(root, '.github/workflows', `${name}.yml`);
  assert.ok(existsSync(file), `${name} workflow is required`);
  return parse(readFileSync(file, 'utf-8'));
};
const apps = [
  [
    'backend',
    'backend',
    'backend',
    'https://api.lepetitsaintthomas.com/health',
  ],
  [
    'website-restaurant',
    'restaurant',
    'web-restaurant',
    'https://lepetitsaintthomas.com/',
  ],
  [
    'website-admin',
    'admin',
    'web-admin',
    'https://admin.lepetitsaintthomas.com/',
  ],
  [
    'website-housing',
    'housing',
    'web-housing',
    'https://leclosdupetitsaintthomas.com/',
  ],
];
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

test('CI keeps an unfiltered push run for every main commit', () => {
  const ci = workflow('ci');
  assert.deepEqual(ci.on.push.branches, ['main']);
  assert.equal(ci.on.push.paths, undefined);
  assert.equal(ci.on.push['paths-ignore'], undefined);
  assert.ok(ci.on.pull_request);
  assert.equal(ci.on.pull_request_target, undefined);
});

for (const [app, service, repository, url] of apps) {
  test(`${app}: dispatches use Hetzner and reject the retired EC2 target`, (t) => {
    const w = workflow(`deploy-${app}`);
    assert.equal(w.on.workflow_dispatch.inputs.target.default, 'current');
    assert.deepEqual(w.on.workflow_dispatch.inputs.target.options, [
      'current',
      'hetzner',
    ]);
    assert.deepEqual(w.on.push.branches, ['main']);
    assert.equal(w.on.pull_request, undefined);
    assert.equal(w.on.pull_request_target, undefined);
    assert.equal(w.concurrency['cancel-in-progress'], false);
    assert.equal(w.jobs.deploy.environment, app);
    const step = w.jobs.deploy.steps.find((s) => s.id === 'target');
    assert.ok(step, 'deployment must resolve and validate its target');
    const directory = fixture(t);
    for (const [automatic, requested, target, publicCheck] of [
      ['', '', 'hetzner', 'true'],
      ['hetzner', 'current', 'hetzner', 'true'],
      ['hetzner', 'hetzner', 'hetzner', 'true'],
    ]) {
      const result = runStep(
        step,
        { DEPLOY_TARGET: automatic, REQUESTED_TARGET: requested },
        directory
      );
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(result.outputs, { target, verify_public: publicCheck });
    }
    for (const [automatic, requested] of [
      ['ec2', 'current'],
      ['ec2', 'hetzner'],
      ['invalid', 'current'],
      ['hetzner', 'invalid'],
      ['invalid', 'hetzner'],
    ]) {
      assert.notEqual(
        runStep(
          step,
          { DEPLOY_TARGET: automatic, REQUESTED_TARGET: requested },
          directory
        ).status,
        0
      );
    }
  });

  test(`${app}: filters still deploy app and workspace changes only`, () => {
    const w = workflow(`deploy-${app}`);
    const expected = [
      `apps/${app}/**`,
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'package.json',
      'scripts/prepare-husky.mjs',
      '.dockerignore',
      `.github/workflows/deploy-${app}.yml`,
      '.github/scripts/hetzner-ssh.sh',
    ];
    if (['website-restaurant', 'website-admin'].includes(app)) {
      expected.push('libs/**');
    }
    if (app === 'website-housing') {
      expected.push(
        '!apps/website-housing/**.md',
        '!apps/website-housing/docs/**'
      );
    }
    assert.deepEqual([...w.on.push.paths].toSorted(), expected.toSorted());
    assert.equal(w.on.workflow_run, undefined);
  });

  test(`${app}: same-commit CI failure prevents deployment`, (t) => {
    const w = workflow(`deploy-${app}`);
    assert.equal(w.jobs['wait-for-ci'].if, "github.event_name == 'push'");
    assert.equal(w.jobs.deploy.needs, 'wait-for-ci');
    assert.match(w.jobs.deploy.if, /needs\.wait-for-ci\.result == 'success'/u);
    assert.match(
      w.jobs.deploy.if,
      /github\.event_name == 'workflow_dispatch'/u
    );
    assert.match(w.jobs.deploy.if, /github\.ref == 'refs\/heads\/main'/u);
    const poll = w.jobs['wait-for-ci'].steps.find((s) => s.run);
    assert.match(
      poll.run,
      /ci\.yml\/runs\?head_sha=\$\{\{ github.sha \}\}&event=push/u
    );
    const directory = fixture(t);
    const gh = join(directory, 'gh');
    writeFileSync(gh, '#!/bin/sh\nprintf "%s\\n" "$CI_STATE"\n');
    writeFileSync(join(directory, 'sleep'), '#!/bin/sh\nexit 0\n');
    chmodSync(gh, 0o755);
    chmodSync(join(directory, 'sleep'), 0o755);
    const step = {
      run: poll.run
        .replaceAll('${{ github.repository }}', 'owner/repo')
        .replaceAll('${{ github.sha }}', 'a'.repeat(40)),
    };
    for (const [state, code] of [
      ['completed success', 0],
      ['completed failure', 1],
      ['completed cancelled', 1],
      ['pending none', 1],
    ]) {
      assert.equal(
        runStep(
          step,
          { CI_STATE: state, PATH: `${directory}:${process.env.PATH}` },
          directory
        ).status,
        code
      );
    }
  });

  test(`${app}: publishes immutable amd64 releases only to Hetzner`, () => {
    const w = workflow(`deploy-${app}`);
    const { steps } = w.jobs.deploy;
    const image = steps.find((s) =>
      s.uses?.startsWith('docker/build-push-action@')
    );
    assert.equal(image.id, 'image');
    assert.equal(image.with.platforms, 'linux/amd64');
    assert.equal(image.with.file, `apps/${app}/Dockerfile`);
    assert.equal(image.with.push, true);
    assert.deepEqual(image.with.tags.trim().split('\n'), [
      `lepetitsaintthomas/${repository}:latest`,
      `lepetitsaintthomas/${repository}:sha-${'${{ github.sha }}'}`,
    ]);
    const ec2 = steps.filter((s) => s.with?.host === '${{ secrets.EC2_HOST }}');
    assert.equal(
      ec2.length,
      0,
      'retired EC2 hosts must have no deployment steps'
    );
    const deploy = steps.find((s) => s.name === 'Deploy digest to Hetzner');
    assert.equal(deploy.if, "steps.target.outputs.target == 'hetzner'");
    assert.equal(
      deploy.env.IMAGE_REF,
      `lepetitsaintthomas/${repository}@${'${{ steps.image.outputs.digest }}'}`
    );
    assert.match(
      deploy.run,
      new RegExp(`/opt/lpst/scripts/deploy-service\\.sh ${service} `, 'u')
    );
    assert.doesNotMatch(deploy.run, /compose.*down|prune|Caddyfile/u);
    const health = steps.find((s) => s.name === 'Verify deployment health');
    assert.equal(health.if, "steps.target.outputs.verify_public == 'true'");
    assert.ok(health.run.includes(url));
    const ssh = steps.find((s) => s.name === 'Prepare verified Hetzner SSH');
    assert.equal(ssh.if, "steps.target.outputs.target == 'hetzner'");
    for (const secret of [
      'HETZNER_HOST',
      'HETZNER_USERNAME',
      'HETZNER_PRIVATE_KEY',
      'HETZNER_KNOWN_HOSTS',
    ]) {
      assert.equal(ssh.env[secret], `\${{ secrets.${secret} }}`);
    }
  });
}

test('Mercurial: publication is explicitly manual and normal runs still activate', (t) => {
  const w = workflow('deploy-mercurial');
  const { inputs } = w.on.workflow_dispatch;
  assert.ok(
    inputs.publish_only,
    'initial image publication requires an explicit input'
  );
  assert.equal(inputs.publish_only.type, 'boolean');
  assert.equal(inputs.publish_only.default, false);
  assert.match(inputs.publish_only.description, /initial.*activation/iu);
  assert.equal(inputs.target.default, 'current');
  assert.deepEqual(inputs.target.options, ['current', 'hetzner']);
  assert.deepEqual(w.on.push.branches, ['main']);
  assert.equal(w.on.pull_request, undefined);
  assert.equal(w.on.pull_request_target, undefined);
  assert.equal(w.concurrency['cancel-in-progress'], false);
  assert.equal(w.jobs.deploy.environment, 'mercurial');
  assert.match(w.jobs.deploy.if, /github\.ref == 'refs\/heads\/main'/u);
  assert.equal(w.jobs.deploy.needs, 'wait-for-ci');
  assert.equal(w.jobs['wait-for-ci'].if, "github.event_name == 'push'");
  assert.match(w.jobs.deploy.if, /needs\.wait-for-ci\.result == 'success'/u);
  assert.match(w.jobs.deploy.if, /github\.event_name == 'workflow_dispatch'/u);
  assert.match(
    w.jobs['wait-for-ci'].steps.find((s) => s.run).run,
    /ci\.yml\/runs\?head_sha=\$\{\{ github.sha \}\}&event=push/u
  );

  const step = w.jobs.deploy.steps.find((s) => s.id === 'target');
  assert.equal(step.env.EVENT_NAME, '${{ github.event_name }}');
  assert.equal(
    step.env.PUBLISH_ONLY,
    "${{ inputs.publish_only == true && 'true' || 'false' }}"
  );
  const directory = fixture(t);
  for (const [event, requested, publishOnly, activate] of [
    ['push', 'current', 'false', 'true'],
    ['workflow_dispatch', 'current', 'false', 'true'],
    ['workflow_dispatch', 'hetzner', 'false', 'true'],
    ['workflow_dispatch', 'current', 'true', 'false'],
    ['workflow_dispatch', 'hetzner', 'true', 'false'],
  ]) {
    const result = runStep(
      step,
      {
        DEPLOY_TARGET: 'hetzner',
        EVENT_NAME: event,
        PUBLISH_ONLY: publishOnly,
        REQUESTED_TARGET: requested,
      },
      directory
    );
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.outputs, {
      activate,
      target: 'hetzner',
      verify_public: activate,
    });
  }
  for (const overrides of [
    { EVENT_NAME: 'push', PUBLISH_ONLY: 'true' },
    { PUBLISH_ONLY: '' },
    { PUBLISH_ONLY: 'TRUE' },
    { PUBLISH_ONLY: '0' },
    { PUBLISH_ONLY: 'false\nactivate=false' },
    { DEPLOY_TARGET: 'ec2' },
    { REQUESTED_TARGET: 'ec2' },
  ]) {
    const result = runStep(
      step,
      {
        DEPLOY_TARGET: 'hetzner',
        EVENT_NAME: 'workflow_dispatch',
        PUBLISH_ONLY: 'false',
        REQUESTED_TARGET: 'current',
        ...overrides,
      },
      directory
    );
    assert.notEqual(result.status, 0);
    assert.deepEqual(result.outputs, {});
  }
});

const activationStepEnabled = (condition, outputs) =>
  condition
    .replaceAll(/^\$\{\{\s*|\s*\}\}$/gu, '')
    .split('&&')
    .every((clause) => {
      const expression = clause.trim();
      if (expression === 'always()') {
        return true;
      }
      const comparison = expression.match(
        /^steps\.target\.outputs\.(?<field>target|activate|verify_public) == '(?<value>[^']+)'$/u
      );
      assert.ok(comparison, `Unexpected activation condition: ${expression}`);
      return outputs[comparison.groups.field] === comparison.groups.value;
    });

test('Mercurial: publication cannot prepare SSH, deploy, clean up credentials or probe public HTTPS', () => {
  const { steps } = workflow('deploy-mercurial').jobs.deploy;
  const activation = steps.filter(
    (step) =>
      /\bssh\b|LPST_SSH_|deploy-service\.sh|api\/auth\/ok|api\/mercurial\/inventories/u.test(
        step.run ?? ''
      ) ||
      step.uses?.includes('ssh') ||
      step.with?.host ||
      Object.keys(step.env ?? {}).some((name) => name.startsWith('HETZNER_'))
  );
  assert.deepEqual(
    activation.map((step) => step.name),
    [
      'Prepare verified Hetzner SSH',
      'Deploy digest to Hetzner',
      'Verify HTTPS and authentication boundaries',
      'Remove Hetzner SSH credentials',
    ]
  );
  for (const step of activation) {
    assert.equal(
      activationStepEnabled(step.if, {
        activate: 'false',
        target: 'hetzner',
        verify_public: 'false',
      }),
      false,
      `${step.name} must be skipped during publication`
    );
    assert.equal(
      activationStepEnabled(step.if, {
        activate: 'true',
        target: 'hetzner',
        verify_public: 'true',
      }),
      true,
      `${step.name} must remain enabled for normal deployment`
    );
    assert.match(step.if, /steps\.target\.outputs\.activate == 'true'/u);
  }
  assert.match(activation.at(-1).if, /always\(\)/u);
  const [ssh, deploy] = activation;
  for (const secret of [
    'HETZNER_HOST',
    'HETZNER_USERNAME',
    'HETZNER_PRIVATE_KEY',
    'HETZNER_KNOWN_HOSTS',
  ]) {
    assert.equal(ssh.env[secret], `\${{ secrets.${secret} }}`);
  }
  assert.equal(ssh.run, 'bash .github/scripts/hetzner-ssh.sh');
  assert.equal(deploy.env.IMAGE_REPOSITORY, 'lepetitsaintthomas/mercurial');
  assert.match(deploy.run, /sha256:.*\[0-9a-f\]\{64\}/u);
  assert.match(
    deploy.run,
    /\/opt\/lpst\/scripts\/deploy-service\.sh mercurial "\$IMAGE_REF"/u
  );
  assert.doesNotMatch(deploy.run, /compose.*down|prune|Caddyfile/u);
});

test('Mercurial: publication emits only the validated immutable amd64 image reference', (t) => {
  const { deploy } = workflow('deploy-mercurial').jobs;
  const image = deploy.steps.find((s) => s.id === 'image');
  assert.match(image.uses, /^docker\/build-push-action@/u);
  assert.equal(image.if, undefined);
  assert.equal(image.with.platforms, 'linux/amd64');
  assert.equal(image.with.file, 'apps/mercurial/Dockerfile');
  assert.equal(image.with.push, true);
  assert.equal(
    image.with.tags.trim(),
    'lepetitsaintthomas/mercurial:sha-${{ github.sha }}'
  );
  const release = deploy.steps.find((s) => s.id === 'release');
  assert.ok(release, 'published releases must expose their qualified digest');
  assert.equal(release.if, undefined);
  assert.equal(release.env.IMAGE_REPOSITORY, 'lepetitsaintthomas/mercurial');
  assert.equal(release.env.IMAGE_DIGEST, '${{ steps.image.outputs.digest }}');
  assert.equal(
    deploy.outputs.image_ref,
    '${{ steps.release.outputs.image_ref }}'
  );
  assert.equal(
    deploy.steps.find((s) => s.name === 'Deploy digest to Hetzner').env
      .IMAGE_REF,
    '${{ steps.release.outputs.image_ref }}'
  );
  const directory = fixture(t);
  const summary = join(directory, 'summary');
  writeFileSync(summary, '');
  const digest = `sha256:${'a'.repeat(64)}`;
  const imageRef = `lepetitsaintthomas/mercurial@${digest}`;
  const run = (value) =>
    runStep(
      release,
      {
        GITHUB_STEP_SUMMARY: summary,
        IMAGE_DIGEST: value,
        IMAGE_REPOSITORY: 'lepetitsaintthomas/mercurial',
      },
      directory
    );
  const succeeded = run(digest);
  assert.equal(succeeded.status, 0, succeeded.stderr);
  assert.deepEqual(succeeded.outputs, { image_ref: imageRef });
  assert.ok(succeeded.stdout.includes(imageRef));
  assert.ok(readFileSync(summary, 'utf-8').includes(imageRef));
  for (const value of [
    '',
    'sha256:a',
    `sha256:${'A'.repeat(64)}`,
    'latest',
    `${digest}\nactivate=true`,
  ]) {
    const failed = run(value);
    assert.notEqual(failed.status, 0);
    assert.deepEqual(failed.outputs, {});
  }
});

test('Mercurial: normal activation still requires public auth 200 and anonymous inventory 401', (t) => {
  const step = workflow('deploy-mercurial').jobs.deploy.steps.find(
    (s) => s.name === 'Verify HTTPS and authentication boundaries'
  );
  const directory = fixture(t);
  writeFileSync(join(directory, 'sleep'), '#!/bin/sh\nexit 0\n', {
    mode: 0o755,
  });
  writeFileSync(
    join(directory, 'curl'),
    `#!/usr/bin/env bash
case "\${!#}" in
  https://mercurial.lepetitsaintthomas.com/api/auth/ok) printf '%s' "$FAKE_AUTH_STATUS" ;;
  https://mercurial.lepetitsaintthomas.com/api/mercurial/inventories) printf '%s' "$FAKE_INVENTORY_STATUS" ;;
  *) exit 2 ;;
esac
`,
    { mode: 0o755 }
  );
  for (const [auth, inventory, expected] of [
    ['200', '401', 0],
    ['301', '401', 1],
    ['200', '200', 1],
    ['503', '401', 1],
  ]) {
    const result = runStep(
      step,
      {
        FAKE_AUTH_STATUS: auth,
        FAKE_INVENTORY_STATUS: inventory,
        PATH: `${directory}:${process.env.PATH}`,
      },
      directory
    );
    assert.equal(result.status, expected, result.stderr);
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
    assert.ok(
      job.steps.some((s) => s.run === 'pnpm install --frozen-lockfile')
    );
    const action = job.steps.find(
      (s) => s.uses?.startsWith('pulumi/actions@') && s.with.command
    );
    assert.equal(action.with['pulumi-version'], '3.267.0');
    assert.equal(action.with['work-dir'], 'infra');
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
  for (const { 3: url } of apps) {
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
