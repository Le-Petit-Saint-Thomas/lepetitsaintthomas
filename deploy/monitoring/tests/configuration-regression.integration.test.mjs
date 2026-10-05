import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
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
async function waitForWorkerLock(worker, lockFile) {
  const command = process.platform === 'linux'
    ? ['flock', ['-n', '-E', '73', lockFile, 'true']]
    : ['python3', ['-c', [
      'import fcntl,sys',
      'with open(sys.argv[1], "r") as lock:',
      '    try: fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)',
      '    except BlockingIOError: sys.exit(73)',
    ].join('\n'), lockFile]];
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    assert.equal(worker.exitCode, null, 'Configuration client exited before acquiring its lock');
    assert.equal(worker.signalCode, null, 'Configuration client was killed before acquiring its lock');
    const probe = spawnSync(...command, { encoding: 'utf8', timeout: 1000 });
    assert.ifError(probe.error);
    assert.ok(probe.status === 0 || probe.status === 73, probe.stderr);
    if (probe.status === 73) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail('Configuration client did not acquire its lock');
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
    // Make slow client startup reproducible instead of relying on CI scheduling.
    const delayedStartup = 'data:text/javascript,' + encodeURIComponent(
      'await new Promise(resolve => setTimeout(resolve, 500));');
    worker = spawn(process.execPath, ['--import', delayedStartup,
      new URL('../scripts/configure.mjs', import.meta.url).pathname,
      '--url', f.url, '--definitions', definitionsPath, '--manifest', o.manifestFile],
      { stdio: ['pipe', 'ignore', 'ignore'] });
    worker.stdin.on('error', () => {});
    worker.stdin.end(JSON.stringify(o.credentials));
    // The first reconciliation leaves this file behind; only the kernel lock proves readiness.
    await waitForWorkerLock(worker, o.manifestFile + '.lock');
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
