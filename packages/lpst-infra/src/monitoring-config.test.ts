import assert from 'node:assert/strict';

import { describe, test } from 'vitest';

import { baseConfig, publicKey, run } from '../test-support/stack.js';

const enabled = {
  ...baseConfig,
  monitoring: { enabled: true, sshPublicKey: publicKey(2) },
  primaryIpImportId: '601',
  serverImportId: '501',
};

const base = { ...enabled, monitoring: undefined };

describe('invalid monitoring input fails before resource registration', () => {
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
    test(`${JSON.stringify(Object.keys(monitoring))}`, () => {
      const r = run({ ...base, monitoring });
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /Invalid monitoring/u);
    });
  }
});

describe('runtime configuration requires verified keys, complete secrets and paired Telegram', () => {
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
    test(`missing ${name}`, () => {
      const remainingSecrets = Object.fromEntries(
        Object.entries(secrets).filter(([key]) => key !== name)
      );

      const config = { ...base, ...remainingSecrets, monitoring };
      const result = run(config);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Invalid monitoring/u);
    });
  }

  test('rejects an incomplete Telegram pair', () => {
    const result = run({
      ...base,
      ...secrets,
      monitoring,
      monitoringTelegramBotToken: 'BOT_TOKEN_SENTINEL',
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /telegram pair/u);
  });
});
