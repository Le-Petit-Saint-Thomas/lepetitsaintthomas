import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type * as pulumi from '@pulumi/pulumi';
const infrastructureRoot = fileURLToPath(new URL('../../', import.meta.url));
export function publicKey(index = 0): string {
  const type = Buffer.from('ssh-ed25519');
  const key = Buffer.alloc(32, 1);
  key.writeUInt32BE(index);
  const wire = Buffer.alloc(4 + type.length + 4 + key.length);
  wire.writeUInt32BE(type.length);
  type.copy(wire, 4);
  wire.writeUInt32BE(key.length, 4 + type.length);
  key.copy(wire, 8 + type.length);
  return `ssh-ed25519 ${wire.toString('base64')} fixture-${index}`;
}

export const baseConfig = {
  cloudflareAccountId: 'a'.repeat(32),
  sshPublicKeys: [publicKey()],
};
export type RegisteredResource = { type: string; name: string; id?: string; inputs: Record<string, any> };
export type StackResult = {
  resources: RegisteredResource[];
  options: Record<string, { protect?: boolean; ignoreChanges?: string[]; import?: string }>;
  outputs: Record<string, unknown>;
  providerIds: Record<string, string>;
};
export type ProviderFixture = { previous?: StackResult; existingDns?: string[]; existingSshKeys?: Record<string, string> };
export function run(config: Record<string, unknown> = baseConfig, fixture: ProviderFixture = {}) {
  const env = { ...process.env, LPST_TEST_CONFIG: JSON.stringify(config), LPST_PROVIDER_FIXTURE: JSON.stringify(fixture) };
  for (const key of Object.keys(env)) {
    if (/^(PULUMI_|HCLOUD_|CLOUDFLARE_|AWS_)/.test(key)) delete (env as NodeJS.ProcessEnv)[key];
  }
  // Sentinels detect accidental credential interpolation into user data/outputs.
  Object.assign(env, { HCLOUD_TOKEN: 'test-hcloud-secret', CLOUDFLARE_API_TOKEN: 'test-cloudflare-secret' });
  return spawnSync(process.execPath, ['--import', 'tsx', 'tests/fixtures/run-stack.ts'], {
    cwd: infrastructureRoot, env, encoding: 'utf8', timeout: 30_000, maxBuffer: 4 * 1024 * 1024,
  });
}
export function runStack(config: Record<string, unknown> = baseConfig, fixture: ProviderFixture = {}): StackResult {
  const result = run(config, fixture);
  assert.equal(result.status, 0, result.stderr || String(result.error));
  const line = result.stdout.split('\n').find(line => line.startsWith('LPST_MOCK_RESULT='));
  assert.ok(line, 'mocked entrypoint must return its registered resources and outputs');
  return JSON.parse(line.slice('LPST_MOCK_RESULT='.length));
}
