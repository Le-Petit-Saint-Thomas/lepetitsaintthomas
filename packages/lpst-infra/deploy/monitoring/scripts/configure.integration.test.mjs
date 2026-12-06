import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import nodePath from 'node:path';

import { test } from 'vitest';

import { toolsImage } from '../test-support/protocol-fixture.mjs';
import {
  startKumaFixture,
  stopKumaFixture,
  docker,
} from '../test-support/runtime-fixture.mjs';

const { join } = nodePath;

const require = createRequire(
  new URL('../../../package.json', import.meta.url)
);

const { io } = require('socket.io-client');
const definitionsUrl = new URL('../monitors.json', import.meta.url);

const login = async (f, password = 'Fixture-long-unique-Password-384!') => {
  const s = io(f.url, {
    autoConnect: false,
    reconnection: false,
    transports: ['websocket'],
  });

  const event = (name) =>
    new Promise((resolve) => {
      s.once(name, resolve);
    });

  const monitors = event('monitorList');
  const notifications = event('notificationList');
  const connected = event('connect');
  const ready = event('loginRequired');
  s.connect();
  await connected;
  await ready;

  const result = await new Promise((resolve) => {
    s.emit('login', { password, username: 'maxime' }, resolve);
  });

  assert.equal(result.ok, true);

  return { monitors: await monitors, notifications: await notifications, s };
};

// The protocol and process APIs expose callbacks; Promise bridges preserve their completion and error events.
const ack = (s, name, ...args) =>
  new Promise((resolve) => {
    s.timeout(10_000).emit(name, ...args, (error, result) => {
      if (error) {
        throw error;
      }

      resolve(result);
    });
  });

test('stable managed identities preserve owner and unrelated monitors across reconciliation', async () => {
  const { reconcileKuma } = await import('./configure.mjs');
  const definitions = JSON.parse(readFileSync(definitionsUrl, 'utf-8'));
  assert.deepEqual(
    definitions.map((x) => x.key),
    ['restaurant', 'admin', 'housing', 'api', 'database', 'ssh', 'host-health']
  );
  assert.deepEqual(
    definitions.slice(0, 5).map((x) => x.url),
    [
      'https://lepetitsaintthomas.com/',
      'https://admin.lepetitsaintthomas.com/',
      'https://leclosdupetitsaintthomas.com/',
      'https://api.lepetitsaintthomas.com/health',
      'https://api.lepetitsaintthomas.com/blocked-dates?from=2000-01-01&to=2000-01-01',
    ]
  );
  const f = await startKumaFixture();

  try {
    const options = {
      credentials: {
        password: 'Fixture-long-unique-Password-384!',
        productionIpv4: '203.0.113.10',
        username: 'maxime',
      },
      definitions,
      manifestFile: join(f.root, 'managed.json'),
      url: f.url,
    };

    const first = await reconcileKuma(options);
    assert.equal(first.ownerReady, true);
    assert.equal(Object.keys(first.monitorIds).length, 7);

    const sql = (query) =>
      docker(
        'run',
        '--rm',
        '--network',
        'none',
        '-v',
        `${f.dataVolume}:/data:ro`,
        toolsImage,
        'sqlite3',
        '/data/kuma.db',
        query
      );

    const ownerHash = sql('select password from user where username="maxime";');
    assert.ok(ownerHash);
    assert.equal(
      docker(
        'exec',
        f.containerId,
        'node',
        '-e',
        "const net=require('net');let s=net.connect(443,'1.1.1.1');s.on('connect',()=>process.exit(1));s.on('error',()=>process.exit(0));setTimeout(()=>process.exit(0),2000)"
      ),
      ''
    );
    let session = await login(f);

    for (const d of definitions) {
      const m = session.monitors[first.monitorIds[d.key]];
      assert.equal(m.interval, d.key === 'host-health' ? 180 : 60);
      assert.equal(m.maxretries, d.key === 'host-health' ? 0 : 2);
      assert.equal(m.saveResponse, false);
      assert.equal(m.saveErrorResponse, false);

      if (d.type === 'http') {
        assert.equal(m.timeout, 10);
        assert.deepEqual(
          m.accepted_statuscodes,
          d.key === 'api' || d.key === 'database'
            ? ['200']
            : ['200-299', '300-399']
        );
      }
    }

    const unmanaged = await ack(session.s, 'add', {
      accepted_statuscodes: ['200-299'],
      conditions: [],
      interval: 60,
      kafkaProducerBrokers: [],
      kafkaProducerSaslOptions: {},
      maxretries: 2,
      name: 'Owner custom check',
      notificationIDList: {},
      rabbitmqNodes: [],
      retryInterval: 60,
      type: 'http',
      url: 'http://offline-fixture/',
    });

    assert.equal(unmanaged.ok, true);

    const rename = await ack(session.s, 'editMonitor', {
      ...session.monitors[first.monitorIds.restaurant],
      name: 'Renamed by owner',
    });

    assert.equal(rename.ok, true);
    session.s.disconnect();
    const second = await reconcileKuma(options);
    assert.deepEqual(second.monitorIds, first.monitorIds);
    assert.equal(
      sql('select password from user where username="maxime";'),
      ownerHash
    );
    session = await login(f);
    assert.ok(session.monitors[unmanaged.monitorID]);
    assert.equal(
      session.monitors[first.monitorIds.restaurant].name,
      '[LPST] Restaurant'
    );
    session.s.disconnect();
    rmSync(options.manifestFile);
    const recovered = await reconcileKuma(options);
    assert.deepEqual(recovered.monitorIds, first.monitorIds);
    await assert.rejects(
      reconcileKuma({
        ...options,
        credentials: {
          ...options.credentials,
          password: 'WRONG_PASSWORD_SENTINEL',
        },
      }),
      (error) =>
        !error.message.includes('WRONG_PASSWORD_SENTINEL') &&
        /authentication/iu.test(error.message)
    );
    session = await login(f);
    assert.equal(Object.keys(session.monitors).length, 8);
    session.s.disconnect();

    const telegram = {
      botToken: '123456:FIXTURE_BOT_TOKEN_SENTINEL',
      chatId: '999999',
    };

    const configured = await reconcileKuma({
      ...options,
      credentials: { ...options.credentials, telegram },
    });

    const updated = await reconcileKuma({
      ...options,
      credentials: {
        ...options.credentials,
        telegram: { ...telegram, botToken: '123456:ROTATED_FIXTURE_TOKEN' },
      },
    });

    assert.equal(updated.notificationId, configured.notificationId);
    const omitted = await reconcileKuma(options);
    assert.equal(omitted.notificationId, configured.notificationId);
    session = await login(f);
    assert.equal(
      session.notifications.filter((n) => n.name === '[LPST] Telegram').length,
      1
    );

    for (const id of Object.values(first.monitorIds)) {
      assert.equal(
        session.monitors[id].notificationIDList[configured.notificationId],
        true
      );
    }

    // Two indistinguishable reserved names must not be adopted after an interrupted add.
    const acknowledgment1 = await ack(
      session.s,
      'getMonitor',
      first.monitorIds.restaurant
    );

    const existing = acknowledgment1.monitor;

    const duplicate = {
      accepted_statuscodes: ['200-299'],
      conditions: [],
      interval: 60,
      kafkaProducerBrokers: [],
      kafkaProducerSaslOptions: {},
      maxretries: 2,
      name: existing.name,
      notificationIDList: {},
      rabbitmqNodes: [],
      retryInterval: 60,
      type: 'http',
      url: 'http://offline-fixture/',
    };

    const dupe = await ack(session.s, 'add', duplicate);
    assert.equal(dupe.ok, true);
    session.s.disconnect();
    const ambiguous = join(f.root, 'ambiguous.json');
    await assert.rejects(
      reconcileKuma({ ...options, manifestFile: ambiguous }),
      /Ambiguous managed monitor/u
    );
    session = await login(f);
    await ack(session.s, 'deleteMonitor', dupe.monitorID);

    const prepare = await ack(
      session.s,
      'prepare2FA',
      options.credentials.password
    );

    assert.equal(prepare.ok, true);
    const encoded = new URL(prepare.uri).searchParams.get('secret');

    const acknowledgment2 = await ack(
      session.s,
      'save2FA',
      options.credentials.password
    );

    assert.equal(acknowledgment2.ok, true);
    session.s.disconnect();
    await assert.rejects(reconcileKuma(options), /requires current MFA/u);

    const totp = docker(
      'exec',
      f.containerId,
      'node',
      '-e',
      `process.stdout.write(require('notp').totp.gen(require('thirty-two').decode(${JSON.stringify(encoded)})))`
    );

    const withMfa = await reconcileKuma({
      ...options,
      credentials: { ...options.credentials, totp },
    });

    assert.deepEqual(withMfa.monitorIds, first.monitorIds);
    assert.equal(
      sql('select password from user where username="maxime";'),
      ownerHash
    );
  } finally {
    await stopKumaFixture(f);
  }
});
