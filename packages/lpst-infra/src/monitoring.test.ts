import assert from 'node:assert/strict';

import { test } from 'vitest';
import { parse } from 'yaml';

import { baseConfig, publicKey, runStack } from '../test-support/stack.js';

const isCloudInit = (value: unknown): value is { packages: string[]; ssh_pwauth: boolean } =>
  typeof value === 'object' &&
  value !== null &&
  'packages' in value &&
  Array.isArray(value.packages) &&
  'ssh_pwauth' in value;

const enabled = {
  ...baseConfig,
  monitoring: { enabled: true, sshPublicKey: publicKey(2) },
  primaryIpImportId: '601',
  serverImportId: '501',
};

const base = { ...enabled, monitoring: undefined };

test('disabled monitoring preserves graph and outputs', () => {
  const a = runStack(base);
  const b = runStack({ ...base, monitoring: { enabled: false } });
  assert.deepEqual(b, a);
});

test('protected CX23 preserves every adopted production input', () => {
  const a = runStack(base);
  const b = runStack(enabled);
  assert.deepEqual(
    b.resources.filter((r) => !r.name.startsWith('lpst-kuma')),
    a.resources
  );
  const resources = b.resources.filter((r) => r.name.startsWith('lpst-kuma'));
  assert.equal(resources.length, 4);

  for (const r of resources) {
    assert.equal(b.options[r.name].protect, true);
  }

  const server = resources.find((r) => r.type === 'hcloud:index/server:Server');
  assert.ok(server, 'monitoring server must exist');
  assert.equal(server.inputs.serverType, 'cx23');
  assert.equal(server.inputs.location, 'nbg1');
  assert.equal(server.inputs.backups, true);
  assert.equal(server.inputs.deleteProtection, true);
  assert.equal(server.inputs.rebuildProtection, true);
  assert.deepEqual(b.options['lpst-server'].ignoreChanges, ['sshKeys', 'userData', 'publicNets']);
  const ip = resources.find((r) => r.type === 'hcloud:index/primaryIp:PrimaryIp');
  assert.ok(ip, 'monitoring primary IP must exist');
  assert.equal(ip.inputs.autoDelete, false);
  assert.equal(ip.inputs.deleteProtection, true);
  assert.equal(b.resources.filter((r) => r.type.includes('command:')).length, 0);
  const { userData } = server.inputs;
  assert.doesNotMatch(userData, /PRIVATE KEY|PASSWORD_SENTINEL|BOT_TOKEN_SENTINEL/u);
  const parsed: unknown = parse(userData);
  assert.ok(isCloudInit(parsed), 'monitoring cloud-init must include packages and ssh_pwauth');
  const cloud = parsed;
  assert.equal(cloud.ssh_pwauth, false);
  assert.ok(cloud.packages.includes('sqlite3'));
  assert.ok(cloud.packages.includes('age'));
  assert.match(JSON.stringify(cloud), /docker-compose-plugin/u);
  assert.doesNotMatch(userData, /\/opt\/lpst\/data\/postgres|awscli/u);
  assert.deepEqual(Object.keys(b.outputs.monitoring ?? {}).toSorted(), [
    'publicIpv4',
    'serverId',
    'url',
  ]);
});
