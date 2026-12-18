import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import type { FixtureConfiguration, ProviderFixture, StackResult } from './stack-types.js';

export type {
  FixtureConfiguration,
  ProviderFixture,
  ResourceOfType,
  ResourceType,
  StackResult,
} from './stack-types.js';

const infrastructureRoot = fileURLToPath(new URL('../', import.meta.url));

export const publicKey = (index = 0): string => {
  const type = Buffer.from('ssh-ed25519');
  const key = Buffer.alloc(32, 1);
  key.writeUInt32BE(index);
  const wire = Buffer.alloc(4 + type.length + 4 + key.length);
  wire.writeUInt32BE(type.length);
  type.copy(wire, 4);
  wire.writeUInt32BE(key.length, 4 + type.length);
  key.copy(wire, 8 + type.length);

  return `ssh-ed25519 ${wire.toString('base64')} fixture-${index}`;
};

export const baseConfig = {
  cloudflareAccountId: 'a'.repeat(32),
  sshPublicKeys: [publicKey()],
};

export const run = (config: FixtureConfiguration = baseConfig, fixture: ProviderFixture = {}) => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(?:PULUMI_|HCLOUD_|CLOUDFLARE_|AWS_)/u.test(key)
    )
  );

  Object.assign(env, {
    LPST_PROVIDER_FIXTURE: JSON.stringify(fixture),
    LPST_TEST_CONFIG: JSON.stringify(config),
  });
  // Sentinels detect accidental credential interpolation into user data/outputs.
  Object.assign(env, {
    CLOUDFLARE_API_TOKEN: 'test-cloudflare-secret',
    HCLOUD_TOKEN: 'test-hcloud-secret',
  });

  return spawnSync('bun', ['test-support/run-stack.ts'], {
    cwd: infrastructureRoot,
    encoding: 'utf-8',
    env,
    maxBuffer: 4 * 1024 * 1024,
    timeout: 30_000,
  });
};

const isStackResult = (value: unknown): value is StackResult =>
  typeof value === 'object' &&
  value !== null &&
  'options' in value &&
  'outputs' in value &&
  'providerIds' in value &&
  'resources' in value &&
  Array.isArray(value.resources);

export const runStack = (
  config: FixtureConfiguration = baseConfig,
  fixture: ProviderFixture = {}
): StackResult => {
  const result = run(config, fixture);
  assert.equal(result.status, 0, result.stderr || String(result.error));

  const line = result.stdout
    .split('\n')
    .find((candidate) => candidate.startsWith('LPST_MOCK_RESULT='));

  assert.ok(line, 'mocked entrypoint must return its registered resources and outputs');

  const parsed: unknown = JSON.parse(line.slice('LPST_MOCK_RESULT='.length));
  assert.ok(isStackResult(parsed), 'mocked entrypoint must emit a valid StackResult');

  return parsed;
};
