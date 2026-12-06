import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  cpSync,
  statSync,
} from 'node:fs';
import nodePath from 'node:path';

import { test } from 'vitest';

import {
  login,
  ack,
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

test('encrypted configured snapshot restores the owner and managed identities in isolation', async () => {
  const f = await startKumaFixture();
  let restored;
  let volume;

  // Root tools create private archives on Linux. Return only the scratch bind
  // mount to the runner's UID/GID; the live data volume is never mounted here.
  const reclaimScratchOwnership = () =>
    docker(
      'run',
      '--rm',
      '--network',
      'none',
      '-v',
      `${f.root}:/fixture`,
      toolsImage,
      'chown',
      '-Rh',
      `${process.getuid()}:${process.getgid()}`,
      '/fixture'
    );

  try {
    mkdirSync(join(f.root, 'state'));
    mkdirSync(join(f.root, 'runtime'));

    const definitions = JSON.parse(
      readFileSync(new URL('../monitors.json', import.meta.url), 'utf-8')
    );

    const original = await reconcileKuma({
      credentials: {
        password: fixturePassword,
        productionIpv4: '203.0.113.10',
        telegram: { botToken: '12345:ISOLATED_FIXTURE_TOKEN', chatId: '99999' },
        username: 'maxime',
      },
      definitions,
      manifestFile: join(f.root, 'state/managed.json'),
      url: f.url,
    });

    let session = await login(f);

    for (const id of Object.values(original.monitorIds)) {
      await ack(session.s, 'pauseMonitor', id);
    }

    session.s.disconnect();

    for (const name of ['scripts', 'release-lock.json', 'monitors.json']) {
      cpSync(
        new URL(`../${name}`, import.meta.url),
        join(f.root, 'runtime', name),
        {
          recursive: true,
        }
      );
    }

    cpSync(
      new URL('../compose.yaml', import.meta.url),
      join(f.root, 'compose.yaml')
    );
    writeFileSync(join(f.root, 'state/installation-id'), `${randomUUID()}\n`);
    writeFileSync(
      join(f.root, 'state/owner-ready.json'),
      '{"ownerReady":true}\n',
      { mode: 0o600 }
    );

    const identity = docker(
      'run',
      '--rm',
      '--network',
      'none',
      toolsImage,
      'age-keygen'
    );

    writeFileSync(join(f.root, 'identity'), identity, { mode: 0o600 });

    const base = [
      'run',
      '--rm',
      '--network',
      'none',
      '-v',
      `${f.root}:/opt/lpst-monitoring`,
      '-v',
      `${f.dataVolume}:/opt/lpst-monitoring/data:ro`,
      toolsImage,
    ];

    const recipient = docker(
      ...base,
      'age-keygen',
      '-y',
      '/opt/lpst-monitoring/identity'
    );

    const snapshot = docker(
      ...base,
      'bash',
      '/opt/lpst-monitoring/runtime/scripts/backup.sh',
      '/opt/lpst-monitoring/backups',
      recipient
    );

    reclaimScratchOwnership();
    const archive = join(f.root, 'backups', snapshot.split('/').pop());
    assert.equal(statSync(archive).mode & 0o777, 0o600);
    assert.ok(readFileSync(archive).length > 100);
    docker(
      ...base,
      'bash',
      '-euo',
      'pipefail',
      '-c',
      'mkdir /opt/lpst-monitoring/restore; age -d -i /opt/lpst-monitoring/identity "$1" | tar -C /opt/lpst-monitoring/restore -xf -',
      'bash',
      snapshot
    );
    reclaimScratchOwnership();
    assert.equal(
      statSync(join(f.root, 'restore/state/owner-ready.json')).mode & 0o777,
      0o600
    );
    assert.equal(
      docker(
        ...base,
        'sqlite3',
        '/opt/lpst-monitoring/restore/data/kuma.db',
        'pragma integrity_check;'
      ),
      'ok'
    );
    assert.deepEqual(
      JSON.parse(
        readFileSync(join(f.root, 'restore/state/managed.json'), 'utf-8')
      ).monitorIds,
      original.monitorIds
    );
    assert.equal(
      readFileSync(join(f.root, 'restore/runtime/release-lock.json'), 'utf-8'),
      readFileSync(new URL('../release-lock.json', import.meta.url), 'utf-8')
    );
    volume = docker('volume', 'create', `lpst-kuma-recovered-${randomUUID()}`);
    docker(
      'run',
      '--rm',
      '--network',
      'none',
      '-v',
      `${join(f.root, 'restore/data')}:/source:ro`,
      '-v',
      `${volume}:/target`,
      toolsImage,
      'cp',
      '-a',
      '/source/.',
      '/target/'
    );
    restored = await startKumaFixture({ volume });
    session = await login(restored);
    assert.deepEqual(
      Object.keys(session.monitors)
        .map(Number)
        .toSorted((a, b) => a - b),
      Object.values(original.monitorIds).toSorted((a, b) => a - b)
    );
    assert.equal(session.notifications[0].id, original.notificationId);

    for (const d of definitions) {
      const acknowledgment1 = await ack(
        session.s,
        'getMonitor',
        original.monitorIds[d.key]
      );

      const m = acknowledgment1.monitor;
      assert.equal(m.name, d.name);
      assert.equal(m.type, d.type);
      assert.equal(m.interval, d.type === 'push' ? 180 : 60);
      assert.equal(m.notificationIDList[original.notificationId], true);

      if (d.type === 'http') {
        assert.equal(m.url, d.url);
      }

      if (d.type === 'push') {
        assert.equal(original.pushUrl.endsWith(`/${m.pushToken}`), true);
      }
    }

    assert.equal(await ack(session.s, 'needSetup'), false);
    session.s.disconnect();

    const liveHash = () =>
      docker(...base, 'sha256sum', '/opt/lpst-monitoring/data/kuma.db').split(
        ' '
      )[0];

    const before = liveHash();
    writeFileSync(
      join(f.root, 'broken.age'),
      readFileSync(archive).subarray(0, 60)
    );
    assert.throws(() =>
      docker(
        ...base,
        'age',
        '-d',
        '-i',
        '/opt/lpst-monitoring/identity',
        '/opt/lpst-monitoring/broken.age'
      )
    );
    assert.equal(liveHash(), before);
    assert.match(
      createHash('sha256').update(readFileSync(archive)).digest('hex'),
      /^[a-f0-9]{64}$/u
    );
  } finally {
    if (restored) {
      await stopKumaFixture(restored);
    }

    if (volume) {
      docker('volume', 'rm', volume);
    }

    reclaimScratchOwnership();
    await stopKumaFixture(f);
  }
});
