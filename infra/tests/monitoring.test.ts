import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from 'yaml';
import { baseConfig, publicKey, run, runStack } from './fixtures/stack.js';
import { renderMonitoringBootstrap } from '../src/monitoring-bootstrap.js';
test('bootstrap publishes only its public SSH fingerprint to the authenticated console', () => {
  const text = renderMonitoringBootstrap(publicKey(2));
  assert.match(text, /ssh-keygen -lf \/etc\/ssh\/ssh_host_ed25519_key.pub/);
  assert.match(text, /tee \/dev\/tty1 \/dev\/ttyS0/);
  assert.doesNotMatch(text, /PRIVATE KEY/);
});
const enabled = {
  ...baseConfig,
  serverImportId: '501',
  primaryIpImportId: '601',
  monitoring: { enabled: true, sshPublicKey: publicKey(2) },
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
    a.resources,
  );
  const resources = b.resources.filter((r) => r.name.startsWith('lpst-kuma'));
  assert.equal(resources.length, 4);
  for (const r of resources) assert.equal(b.options[r.name].protect, true);
  const server = resources.find((r) => r.name === 'lpst-kuma-server')!;
  assert.ok(server, 'monitoring server must exist');
  assert.equal(server.inputs.serverType, 'cx23');
  assert.equal(server.inputs.location, 'nbg1');
  assert.equal(server.inputs.backups, true);
  assert.equal(server.inputs.deleteProtection, true);
  assert.equal(server.inputs.rebuildProtection, true);
  assert.deepEqual(b.options['lpst-server'].ignoreChanges, [
    'sshKeys',
    'userData',
    'publicNets',
  ]);
  const ip = resources.find((r) => r.name === 'lpst-kuma-ipv4')!;
  assert.equal(ip.inputs.autoDelete, false);
  assert.equal(ip.inputs.deleteProtection, true);
  assert.equal(
    b.resources.filter((r) => r.type.includes('command:')).length,
    0,
  );
  const userData = server.inputs.userData;
  assert.doesNotMatch(
    userData,
    /PRIVATE KEY|PASSWORD_SENTINEL|BOT_TOKEN_SENTINEL/,
  );
  const cloud = parse(userData);
  assert.equal(cloud.ssh_pwauth, false);
  assert.ok(cloud.packages.includes('sqlite3'));
  assert.ok(cloud.packages.includes('age'));
  assert.match(JSON.stringify(cloud), /docker-compose-plugin/);
  assert.doesNotMatch(userData, /\/opt\/lpst\/data\/postgres|awscli/);
  assert.deepEqual(Object.keys(b.outputs.monitoring as object).sort(), [
    'publicIpv4',
    'serverId',
    'url',
  ]);
});
test('invalid monitoring input fails before resource registration', async (t) => {
  const cases = [
    { enabled: true, sshPublicKey: 'PRIVATE KEY' },
    { enabled: true, sshPublicKey: publicKey(2), serverType: 'cpx22' },
    { enabled: true, sshPublicKey: publicKey(2), location: 'fsn1' },
    { enabled: true, sshPublicKey: publicKey(2), runtimeEnabled: true },
    { enabled: 'yes' },
    {
      enabled: true,
      sshPublicKey: publicKey(2),
      sshHostKey: 'ssh-ed25519 AAAA',
    },
  ];
  for (const monitoring of cases)
    await t.test(JSON.stringify(Object.keys(monitoring)), () => {
      const r = run({ ...base, monitoring });
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /Invalid monitoring/);
    });
});

test('runtime configuration requires verified keys, complete secrets and paired Telegram', async (t) => {
  const monitoring = {
    ...enabled.monitoring,
    runtimeEnabled: true,
    sshHostKey: publicKey(4),
    productionSshHostKey: publicKey(5),
    ageRecipient: 'age1' + 'q'.repeat(58),
    reconcileGeneration: 'initial',
  };
  const secrets = {
    monitoringSshPrivateKey: 'PRIVATE_KEY_SENTINEL',
    productionMonitoringSshPrivateKey: 'PRODUCTION_KEY_SENTINEL',
    monitoringAdminPassword: 'PASSWORD_SENTINEL',
  };
  for (const name of Object.keys(secrets))
    await t.test('missing ' + name, () => {
      const config: Record<string, unknown> = {
        ...base,
        ...secrets,
        monitoring,
      };
      delete config[name];
      const result = run(config);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Invalid monitoring/);
    });
  const result = run({
    ...base,
    ...secrets,
    monitoring,
    monitoringTelegramBotToken: 'BOT_TOKEN_SENTINEL',
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /telegram pair/);
});
