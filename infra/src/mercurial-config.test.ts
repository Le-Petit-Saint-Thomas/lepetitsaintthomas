import assert from 'node:assert/strict';

import { test } from 'vitest';

import { baseConfig, publicKey, run, runStack } from '../test-support/stack.js';

const runtime = {
  enabled: true,
  reconcileGeneration: 'initial',
  sshHostKey: publicKey(4),
};
const secrets = {
  mercurialRuntimeEnv: 'DATABASE_URL=ENV_SECRET_SENTINEL\n',
  mercurialRuntimeSshPrivateKey: 'PRIVATE_KEY_SENTINEL',
};

test('absent or disabled Mercurial runtime leaves the existing production resources unchanged', () => {
  const existing = runStack(baseConfig);
  const disabled = runStack({ ...baseConfig, mercurialRuntime: { enabled: false } });
  assert.deepEqual(existing.resources, disabled.resources);
  assert.deepEqual(existing.outputs, disabled.outputs);
});

test('Mercurial runtime rejects incomplete metadata and secrets before any deployment', () => {
  for (const mercurialRuntime of [
    { ...runtime, enabled: 'yes' },
    { ...runtime, sshHostKey: 'ssh-ed25519 AAAA' },
    { ...runtime, reconcileGeneration: 'invalid;command' },
    { ...runtime, serverType: 'another-host' },
  ]) {
    const result = run({ ...baseConfig, ...secrets, mercurialRuntime });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Invalid Mercurial runtime configuration/u);
    assert.doesNotMatch(result.stderr, /ENV_SECRET_SENTINEL|PRIVATE_KEY_SENTINEL/u);
  }
  for (const missing of Object.keys(secrets)) {
    const remaining = Object.fromEntries(
      Object.entries(secrets).filter(([name]) => name !== missing)
    );
    const result = run({ ...baseConfig, ...remaining, mercurialRuntime: runtime });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Invalid Mercurial runtime configuration/u);
  }
});
