import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { startKumaFixture, stopKumaFixture, docker } from './runtime-fixture.mjs';
import { toolsImage, fixturePassword } from './protocol-fixture.mjs';
import { reconcileKuma } from '../scripts/configure.mjs';

const definitionsPath = new URL('../monitors.json', import.meta.url).pathname;
const definitions = JSON.parse(readFileSync(definitionsPath, 'utf8'));
function options(f) {
  return {
    url: f.url,
    definitions,
    manifestFile: join(f.root, 'managed.json'),
    credentials: {
      username: 'maxime', password: fixturePassword, productionIpv4: '203.0.113.10',
      telegram: { botToken: '123456:ISOLATED_TOKEN_SENTINEL', chatId: '999999' },
    },
  };
}
function ownerHash(f) {
  return docker('run', '--rm', '--network', 'none', '-v', f.dataVolume + ':/data:ro',
    toolsImage, 'sqlite3', '/data/kuma.db', 'select password from user where username="maxime";');
}
test('a killed configuration client releases its lock without changing managed identities', async () => {
  const f = await startKumaFixture();
  let worker, paused = false;
  try {
    const o = options(f);
    const initial = await reconcileKuma(o);
    const initialOwner = ownerHash(f);
    docker('pause', f.containerId);
    paused = true;
    worker = spawn(process.execPath, [new URL('../scripts/configure.mjs', import.meta.url).pathname,
      '--url', f.url, '--definitions', definitionsPath, '--manifest', o.manifestFile],
      { stdio: ['pipe', 'ignore', 'ignore'] });
    worker.stdin.on('error', () => {});
    worker.stdin.end(JSON.stringify(o.credentials));
    for (let n = 0; n < 100 && !existsSync(o.manifestFile + '.lock'); n++)
      await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(existsSync(o.manifestFile + '.lock'), true);
    await new Promise(resolve => setTimeout(resolve, 100));
    await assert.rejects(reconcileKuma(o), /locked|EEXIST/);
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
    if (worker?.exitCode === null && worker.signalCode === null) worker.kill('SIGKILL');
    if (paused) docker('unpause', f.containerId);
    await stopKumaFixture(f);
  }
});
test('same-ID managed changes invalidate the effective configuration fingerprint', async () => {
  const f = await startKumaFixture();
  try {
    const o = options(f);
    const initial = await reconcileKuma(o);
    const fingerprint = () => JSON.parse(readFileSync(o.manifestFile, 'utf8')).configurationSha256;
    const first = fingerprint();
    assert.match(first, /^[a-f0-9]{64}$/);
    await reconcileKuma(o);
    assert.equal(fingerprint(), first);
    const changed = await reconcileKuma({ ...o, definitions: definitions.map(d => d.key === 'restaurant'
      ? { ...d, url: 'http://offline-fixture/reconfigured', accepted_statuscodes: ['200'] } : d),
      credentials: { ...o.credentials, productionIpv4: '203.0.113.20' } });
    assert.deepEqual(changed.monitorIds, initial.monitorIds);
    const second = fingerprint();
    assert.notEqual(second, first);
    const rotated = await reconcileKuma({ ...o, credentials: { ...o.credentials,
      telegram: { botToken: '123456:ROTATED_TOKEN_SENTINEL', chatId: '888888' } } });
    assert.equal(rotated.notificationId, initial.notificationId);
    const third = fingerprint();
    assert.notEqual(third, first);
    const { telegram, ...withoutTelegram } = o.credentials;
    await reconcileKuma({ ...o, credentials: withoutTelegram });
    assert.equal(fingerprint(), third);
    assert.doesNotMatch(readFileSync(o.manifestFile, 'utf8'), /TOKEN_SENTINEL|Fixture-long|\/api\/push\//);
  } finally { await stopKumaFixture(f); }
});
