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

export const baseConfig = {
  cloudflareAccountId: 'a'.repeat(32),
};

export const run = (config: FixtureConfiguration = baseConfig, fixture: ProviderFixture = {}) => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(?:PULUMI_|CLOUDFLARE_|AWS_)/u.test(key))
  );

  Object.assign(env, {
    LPST_PROVIDER_FIXTURE: JSON.stringify(fixture),
    LPST_TEST_CONFIG: JSON.stringify(config),
  });
  // Sentinel detects accidental credential interpolation into outputs.
  Object.assign(env, {
    CLOUDFLARE_API_TOKEN: 'test-cloudflare-secret',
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
