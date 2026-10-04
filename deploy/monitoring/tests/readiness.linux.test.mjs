import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, cpSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const hash = value => createHash('sha256').update(value).digest('hex');
function payloadHash(root) {
  function walk(path, relative = '') {
    return readdirSync(path, { withFileTypes: true }).flatMap(e => e.isDirectory()
      ? walk(join(path, e.name), relative + e.name + '/') : [relative + e.name]);
  }
  return hash(walk(root).sort().map(name => name + '\0' + hash(readFileSync(join(root, name))) + '\n').join(''));
}
test('publication requires recovery of current artifact bytes as well as managed settings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuma-readiness-'));
  const root = join(dir, 'root'), runtime = join(root, 'runtime'), state = join(root, 'state'), bin = join(dir, 'bin');
  for (const p of [runtime, state, bin]) mkdirSync(p, { recursive: true });
  cpSync(new URL('../scripts', import.meta.url), join(runtime, 'scripts'), { recursive: true });
  writeFileSync(join(runtime, 'release-lock.json'), '{"image":"pinned"}\n');
  writeFileSync(join(runtime, 'monitors.json'), '{"url":"http://initial"}\n');
  writeFileSync(join(state, 'installation-id'), 'installation\n');
  writeFileSync(join(state, 'owner-ready.json'), '{"ownerReady":true}\n', { mode: 0o600 });
  writeFileSync(join(state, 'managed.json'), JSON.stringify({ monitorIds: { restaurant: 1 }, configurationSha256: hash('configuration-one') }));
  writeFileSync(join(bin, 'curl'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const proof = {
    ownerReady: true, integrity: 'ok', installationId: 'installation', snapshotSha256: hash('snapshot'),
    releaseSha256: hash(readFileSync(join(runtime, 'release-lock.json'))),
    manifestSha256: hash(readFileSync(join(state, 'managed.json'))), payloadSha256: payloadHash(runtime),
  };
  const saveProof = () => writeFileSync(join(state, 'recovery-verified.json'), JSON.stringify(proof), { mode: 0o600 });
  const run = () => spawnSync('bash', [join(runtime, 'scripts/check.sh'), '--ready'], {
    encoding: 'utf8', env: { ...process.env, PATH: bin + ':' + process.env.PATH, LPST_MONITORING_ROOT: root },
  });
  try {
    saveProof();
    assert.equal(run().status, 0);
    assert.equal(run().status, 0);
    writeFileSync(join(runtime, 'monitors.json'), '{"url":"http://changed"}\n');
    assert.notEqual(run().status, 0, 'old recovery must not authorize changed artifact bytes');
    proof.payloadSha256 = payloadHash(runtime);
    saveProof();
    assert.equal(run().status, 0);
    writeFileSync(join(state, 'managed.json'), JSON.stringify({ monitorIds: { restaurant: 1 }, configurationSha256: hash('configuration-two') }));
    assert.notEqual(run().status, 0, 'same IDs with changed settings require new recovery');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
