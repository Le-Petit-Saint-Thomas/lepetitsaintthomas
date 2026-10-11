import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

import { baseConfig, publicKey, runStack } from '../test-support/stack.js';

const config = {
  ...baseConfig,
  mercurialRuntime: {
    enabled: true,
    reconcileGeneration: 'initial',
    sshHostKey: publicKey(4),
  },
  mercurialRuntimeEnv: 'DATABASE_URL=ENV_SECRET_SENTINEL\n',
  mercurialRuntimeSshPrivateKey: 'PRIVATE_KEY_SENTINEL',
};

test('Mercurial uses one protected retained command on the existing pinned host, with only secret stdin', () => {
  const stack = runStack(config);
  const commands = stack.resources.filter((resource) => resource.type === 'command:remote:Command');
  assert.equal(commands.length, 1);
  const [runtime] = commands;
  assert.equal(runtime.name, 'lpst-mercurial-runtime');
  assert.equal(runtime.inputs.logging, 'none');
  assert.equal(runtime.inputs.addPreviousOutputInEnv, false);
  assert.equal(runtime.inputs.connection.value.host, stack.outputs.publicIpv4);
  assert.equal(runtime.inputs.connection.value.user, 'root');
  assert.equal(
    runtime.inputs.connection.value.hostKey,
    publicKey(4).split(' ').slice(0, 2).join(' ')
  );
  assert.equal(runtime.inputs.create, runtime.inputs.update);
  assert.equal(runtime.inputs.delete, undefined);
  assert.ok(runtime.inputs.stdin.value);
  assert.equal(stack.options[runtime.name].protect, true);
  assert.equal(stack.options[runtime.name].retainOnDelete, true);
  assert.deepEqual(stack.options[runtime.name].ignoreChanges, ['triggers']);
  assert.deepEqual(stack.options[runtime.name].additionalSecretOutputs, [
    'stdout',
    'stderr',
    'connection',
  ]);
  assert.doesNotMatch(runtime.inputs.create, /ENV_SECRET_SENTINEL|PRIVATE_KEY_SENTINEL/u);
  assert.doesNotMatch(JSON.stringify(stack.outputs), /ENV_SECRET_SENTINEL|PRIVATE_KEY_SENTINEL/u);
});

test('Mercurial reconciliation generation changes update bytes without replacement triggers', () => {
  const initial = runStack(config);
  const changed = runStack({
    ...config,
    mercurialRuntime: { ...config.mercurialRuntime, reconcileGeneration: 'next' },
  });
  const before = initial.resources.find((resource) => resource.type === 'command:remote:Command');
  const after = changed.resources.find((resource) => resource.type === 'command:remote:Command');
  assert.ok(before && after);
  assert.notEqual(before.inputs.update, after.inputs.update);
  assert.deepEqual(changed.options[after.name].ignoreChanges, ['triggers']);
});

test('Mercurial SSH entrypoint verifies exact artifact names and bytes before running the root installer', () => {
  const runtime = runStack(config).resources.find(
    (resource) => resource.type === 'command:remote:Command'
  );
  assert.ok(runtime);
  const root = mkdtempSync(nodePath.join(tmpdir(), 'mercurial-stage-'));
  mkdirSync(nodePath.join(root, 'state'));
  try {
    const marker = nodePath.join(root, 'executed');
    const operation = runtime.inputs.create
      // Staging ownership/ancestor enforcement is exercised on actual Linux.
      // This portable test isolates the verified bundle decoder after that gate.
      .replace(
        /work=\$\(python3 - <<'LPST_PROTECTED_STAGE_ROOT'[\s\S]*?\n\)/u,
        `work=$(mktemp -d '${root}/state/stage.XXXXXX')`
      )
      .replace(/timeout --signal=TERM --kill-after=10 180 bash[^\n]+\n$/u, `touch '${marker}'\n`);
    const result = spawnSync('bash', ['-c', operation], {
      encoding: 'utf-8',
      input: runtime.inputs.stdin.value,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(marker), true);
    rmSync(marker);
    for (const tamper of [
      (bundle: { files: Record<string, string> }) => {
        bundle.files['compose.yaml'] += '\ntampered\n';
      },
      (bundle: { files: Record<string, string> }) => {
        bundle.files['unexpected.sh'] = 'touch unwanted';
      },
    ]) {
      const bundle = JSON.parse(runtime.inputs.stdin.value);
      tamper(bundle);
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
