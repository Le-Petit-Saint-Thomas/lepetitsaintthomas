import assert from 'node:assert/strict';
import test from 'node:test';

import { parse } from 'yaml';

import { renderMonitoringBootstrap } from '../src/monitoring-bootstrap.js';
import { baseConfig, publicKey, run, runStack } from './fixtures/stack.js';

test('bootstrap publishes only its public SSH fingerprint to the authenticated console', () => {
  const text = renderMonitoringBootstrap(publicKey(2));
  assert.match(text, /ssh-keygen -lf \/etc\/ssh\/ssh_host_ed25519_key.pub/u);
  assert.match(text, /tee \/dev\/tty1 \/dev\/ttyS0/u);
  assert.doesNotMatch(text, /PRIVATE KEY/u);
});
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
  const cloud = parse(userData);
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
test('invalid monitoring input fails before resource registration', async (t) => {
  const cases = [
    { enabled: true, sshPublicKey: 'PRIVATE KEY' },
    { enabled: true, serverType: 'cpx22', sshPublicKey: publicKey(2) },
    { enabled: true, location: 'fsn1', sshPublicKey: publicKey(2) },
    { enabled: true, runtimeEnabled: true, sshPublicKey: publicKey(2) },
    { enabled: 'yes' },
    {
      enabled: true,
      sshHostKey: 'ssh-ed25519 AAAA',
      sshPublicKey: publicKey(2),
    },
  ];
  for (const monitoring of cases) {
    await t.test(JSON.stringify(Object.keys(monitoring)), () => {
      const r = run({ ...base, monitoring });
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /Invalid monitoring/u);
    });
  }
});

test('runtime configuration requires verified keys, complete secrets and paired Telegram', async (t) => {
  const monitoring = {
    ...enabled.monitoring,
    ageRecipient: `age1${'q'.repeat(58)}`,
    productionSshHostKey: publicKey(5),
    reconcileGeneration: 'initial',
    runtimeEnabled: true,
    sshHostKey: publicKey(4),
  };
  const secrets = {
    monitoringAdminPassword: 'PASSWORD_SENTINEL',
    monitoringSshPrivateKey: 'PRIVATE_KEY_SENTINEL',
    productionMonitoringSshPrivateKey: 'PRODUCTION_KEY_SENTINEL',
  };
  for (const name of Object.keys(secrets)) {
    await t.test(`missing ${name}`, () => {
      const remainingSecrets = Object.fromEntries(
        Object.entries(secrets).filter(([key]) => key !== name)
      );
      const config = { ...base, ...remainingSecrets, monitoring };
      const result = run(config);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Invalid monitoring/u);
    });
  }
  const result = run({
    ...base,
    ...secrets,
    monitoring,
    monitoringTelegramBotToken: 'BOT_TOKEN_SENTINEL',
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /telegram pair/u);
});
