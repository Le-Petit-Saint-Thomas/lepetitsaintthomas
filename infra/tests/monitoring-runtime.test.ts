import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';
import test from 'node:test';

import { baseConfig, publicKey, runStack } from './fixtures/stack.js';

const { join } = nodePath;

const config = {
  ...baseConfig,
  monitoring: {
    ageRecipient: `age1${'q'.repeat(58)}`,
    enabled: true,
    productionSshHostKey: publicKey(5),
    published: false,
    reconcileGeneration: 'initial',
    runtimeEnabled: true,
    sshHostKey: publicKey(4),
    sshPublicKey: publicKey(2),
  },
  monitoringAdminPassword: 'PASSWORD_SENTINEL',
  monitoringSshPrivateKey: 'MONITOR_PRIVATE_SENTINEL',
  productionMonitoringSshPrivateKey: 'PROD_PRIVATE_SENTINEL',
};
test('trusted runtime transport registers exactly two retained commands without public secrets', () => {
  const stack = runStack(config);
  const cmds = stack.resources.filter((r) => r.type === 'command:remote:Command');
  assert.equal(cmds.length, 2);
  for (const cmd of cmds) {
    assert.equal(cmd.inputs.logging, 'none');
    assert.equal(cmd.inputs.addPreviousOutputInEnv, false);
    assert.equal(cmd.inputs.update, cmd.inputs.create);
    assert.equal(cmd.inputs.delete, undefined);
    assert.equal(stack.options[cmd.name].protect, true);
    assert.equal(stack.options[cmd.name].retainOnDelete, true);
    assert.deepEqual(stack.options[cmd.name].additionalSecretOutputs, [
      'stdout',
      'stderr',
      'connection',
    ]);
    assert.doesNotMatch(cmd.inputs.create, /PASSWORD_SENTINEL|PRIVATE_SENTINEL/u);
  }
  const runtime = cmds.find((c) => c.name === 'lpst-kuma-runtime');
  assert.ok(runtime);
  assert.equal(
    runtime.inputs.connection.value.hostKey,
    publicKey(4).split(' ').slice(0, 2).join(' ')
  );
  assert.ok(runtime.inputs.stdin.value);
  const pulse = cmds.find((c) => c.name === 'lpst-kuma-production-pulse');
  assert.ok(pulse);
  assert.equal(
    pulse.inputs.connection.value.hostKey,
    publicKey(5).split(' ').slice(0, 2).join(' ')
  );
  assert.ok(pulse.inputs.stdin.value);
  assert.doesNotMatch(JSON.stringify(stack.outputs), /SENTINEL|pushUrl|api\/push/u);
});
test('deterministic public artifacts exclude secrets and state', async () => {
  const { readMonitoringArtifacts } = await import('../src/monitoring-artifacts.js');
  const a = readMonitoringArtifacts();
  const b = readMonitoringArtifacts();
  assert.deepEqual(a, b);
  assert.match(a.payloadSha256, /^[a-f0-9]{64}$/u);
  assert.ok(a.files['scripts/reconcile.sh']);
  assert.equal(
    Object.keys(a.files).some(
      (p) => p.includes('tests/') || p.includes('state/') || p.endsWith('.env')
    ),
    false
  );
});
test('protected reconciliations use updates when mode or generation changes', () => {
  const initial = runStack(config);
  const changed = runStack({
    ...config,
    monitoring: { ...config.monitoring, published: true, reconcileGeneration: 'next' },
  });
  for (const name of ['lpst-kuma-runtime', 'lpst-kuma-production-pulse']) {
    assert.deepEqual(initial.options[name].ignoreChanges, ['triggers']);
    const before = initial.resources
      .filter((r) => r.type === 'command:remote:Command')
      .find((r) => r.name === name);
    assert.ok(before);
    const after = changed.resources
      .filter((r) => r.type === 'command:remote:Command')
      .find((r) => r.name === name);
    assert.ok(after);
    assert.notEqual(before.inputs.update, after.inputs.update);
    assert.equal(changed.options[name].protect, true);
  }
  const generationOnly = runStack({
    ...config,
    monitoring: { ...config.monitoring, reconcileGeneration: 'next' },
  });
  for (const name of ['lpst-kuma-runtime', 'lpst-kuma-production-pulse']) {
    const before = initial.resources
      .filter((r) => r.type === 'command:remote:Command')
      .find((r) => r.name === name);
    const after = generationOnly.resources
      .filter((r) => r.type === 'command:remote:Command')
      .find((r) => r.name === name);
    assert.ok(before);
    assert.ok(after);
    assert.notEqual(before.inputs.update, after.inputs.update);
  }
});
test('a fresh operator MFA code stays in private runtime stdin', () => {
  const stack = runStack({ ...config, monitoringAdminTotp: '123456' });
  const runtime = stack.resources
    .filter((r) => r.type === 'command:remote:Command')
    .find((r) => r.name === 'lpst-kuma-runtime');
  assert.ok(runtime);
  assert.equal(JSON.parse(runtime.inputs.stdin.value).credentials.totp, '123456');
  assert.doesNotMatch(runtime.inputs.create, /123456/u);
});
test('both generated SSH entrypoints validate exact artifact bytes before executing', () => {
  const stack = runStack(config);
  const root = mkdtempSync(join(tmpdir(), 'kuma-stage-'));
  mkdirSync(join(root, 'state'));
  try {
    for (const command of stack.resources.filter((r) => r.type === 'command:remote:Command')) {
      const marker = join(root, 'executed');
      const operation = command.inputs.create
        .replace(/\/opt\/lpst(?:-monitoring)?\/state\//u, `${root}/state/`)
        .replace(
          /timeout --signal=TERM --kill-after=10 (?:600|120) bash[^\n]+\n$/u,
          `touch '${marker}'\n`
        );
      const correct = spawnSync('bash', ['-c', operation], {
        encoding: 'utf-8',
        input: command.inputs.stdin.value,
      });
      assert.equal(correct.status, 0, correct.stderr);
      assert.equal(existsSync(marker), true);
      rmSync(marker);
      const bundle = JSON.parse(command.inputs.stdin.value);
      const [name] = Object.keys(bundle.files);
      bundle.files[name] += '\ntampered\n';
      const bad = spawnSync('bash', ['-c', operation], {
        encoding: 'utf-8',
        input: JSON.stringify(bundle),
      });
      assert.notEqual(bad.status, 0);
      assert.equal(existsSync(marker), false);
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
