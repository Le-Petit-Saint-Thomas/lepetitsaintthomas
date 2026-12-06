import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import nodePath from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

import {
  toolsImage,
  fixturePassword,
} from '../test-support/protocol-fixture.mjs';
import {
  startKumaFixture,
  stopKumaFixture,
  docker,
} from '../test-support/runtime-fixture.mjs';
import { reconcileKuma } from './configure.mjs';

const { join } = nodePath;

const definitionsPath = new URL('../monitors.json', import.meta.url).pathname;
const definitions = JSON.parse(readFileSync(definitionsPath, 'utf-8'));

const options = (f) => ({
  credentials: {
    password: fixturePassword,
    productionIpv4: '203.0.113.10',
    telegram: {
      botToken: '123456:ISOLATED_TOKEN_SENTINEL',
      chatId: '999999',
    },
    username: 'maxime',
  },
  definitions,
  manifestFile: join(f.root, 'managed.json'),
  url: f.url,
});

const ownerHash = (f) =>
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
    'select password from user where username="maxime";'
  );

const gatewayConnections = (f) =>
  docker('logs', f.gatewayId)
    .split('\n')
    .filter((line) => line === 'client-connected').length;

const waitForWorkerConnection = async (worker, f, previousConnections) => {
  const deadline = Date.now() + 10_000;

  while (Date.now() < deadline) {
    assert.equal(
      worker.exitCode,
      null,
      'Configuration client exited before connecting'
    );
    assert.equal(
      worker.signalCode,
      null,
      'Configuration client was killed before connecting'
    );

    if (gatewayConnections(f) > previousConnections) {
      return;
    }

    await delay(20);
  }

  assert.fail('Configuration client did not reach the fixture gateway');
};

test('a killed configuration client releases its lock without changing managed identities', async () => {
  const f = await startKumaFixture();
  let paused = false;
  let worker;

  try {
    const o = options(f);
    const initial = await reconcileKuma(o);
    const initialOwner = ownerHash(f);
    docker('pause', f.containerId);
    paused = true;
    const connectionsBefore = gatewayConnections(f);

    // Make slow client startup reproducible instead of relying on CI scheduling.
    const delayedStartup = `data:text/javascript,${encodeURIComponent(
      'await new Promise(resolve => setTimeout(resolve, 500));'
    )}`;

    worker = spawn(
      process.execPath,
      [
        '--import',
        delayedStartup,
        new URL('configure.mjs', import.meta.url).pathname,
        '--url',
        f.url,
        '--definitions',
        definitionsPath,
        '--manifest',
        o.manifestFile,
      ],
      { stdio: ['pipe', 'ignore', 'ignore'] }
    );
    worker.stdin.on('error', () => {
      // Ignore EPIPE when the worker exits before stdin closes.
    });
    worker.stdin.end(JSON.stringify(o.credentials));
    // reconcileKuma acquires the kernel lock before opening this connection.
    await waitForWorkerConnection(worker, f, connectionsBefore);
    await assert.rejects(reconcileKuma(o), /locked|EEXIST/u);
    assert.equal(worker.exitCode, null);
    const exited = once(worker, 'exit');
    worker.kill('SIGKILL');
    await exited;
    docker('unpause', f.containerId);
    paused = false;
    const retried = await reconcileKuma(o);
    assert.deepEqual(retried.monitorIds, initial.monitorIds);
    assert.equal(retried.notificationId, initial.notificationId);
    assert.equal(ownerHash(f), initialOwner);
  } finally {
    if (worker?.exitCode === null && worker.signalCode === null) {
      worker.kill('SIGKILL');
    }

    if (paused) {
      docker('unpause', f.containerId);
    }

    await stopKumaFixture(f);
  }
});

test('same-ID managed changes invalidate the effective configuration fingerprint', async () => {
  const f = await startKumaFixture();

  try {
    const o = options(f);
    const initial = await reconcileKuma(o);

    const fingerprint = () =>
      JSON.parse(readFileSync(o.manifestFile, 'utf-8')).configurationSha256;

    const first = fingerprint();
    assert.match(first, /^[a-f0-9]{64}$/u);
    await reconcileKuma(o);
    assert.equal(fingerprint(), first);

    const changed = await reconcileKuma({
      ...o,
      credentials: { ...o.credentials, productionIpv4: '203.0.113.20' },
      definitions: definitions.map((d) =>
        d.key === 'restaurant'
          ? {
              ...d,
              accepted_statuscodes: ['200'],
              url: 'http://offline-fixture/reconfigured',
            }
          : d
      ),
    });

    assert.deepEqual(changed.monitorIds, initial.monitorIds);
    const second = fingerprint();
    assert.notEqual(second, first);

    const rotated = await reconcileKuma({
      ...o,
      credentials: {
        ...o.credentials,
        telegram: {
          botToken: '123456:ROTATED_TOKEN_SENTINEL',
          chatId: '888888',
        },
      },
    });

    assert.equal(rotated.notificationId, initial.notificationId);
    const third = fingerprint();
    assert.notEqual(third, first);

    const withoutTelegram = Object.fromEntries(
      Object.entries(o.credentials).filter(([name]) => name !== 'telegram')
    );

    await reconcileKuma({ ...o, credentials: withoutTelegram });
    assert.equal(fingerprint(), third);
    assert.doesNotMatch(
      readFileSync(o.manifestFile, 'utf-8'),
      /TOKEN_SENTINEL|Fixture-long|\/api\/push\//u
    );
  } finally {
    await stopKumaFixture(f);
  }
});
