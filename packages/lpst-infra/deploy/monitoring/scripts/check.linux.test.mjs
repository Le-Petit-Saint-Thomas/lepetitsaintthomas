import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  cpSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const { join } = nodePath;

const hash = (value) => createHash('sha256').update(value).digest('hex');

const walk = (path, relative = '') =>
  readdirSync(path, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? walk(join(path, e.name), `${relative + e.name}/`)
      : [relative + e.name]
  );

const payloadHash = (root) =>
  hash(
    walk(root)
      .toSorted()
      .map((name) => `${name}\0${hash(readFileSync(join(root, name)))}\n`)
      .join('')
  );

test('publication requires recovery of current artifact bytes as well as managed settings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuma-readiness-'));
  const root = join(dir, 'root');
  const runtime = join(root, 'runtime');
  const state = join(root, 'state');
  const bin = join(dir, 'bin');

  for (const p of [runtime, state, bin]) {
    mkdirSync(p, { recursive: true });
  }

  cpSync(new URL('.', import.meta.url), join(runtime, 'scripts'), {
    recursive: true,
  });
  writeFileSync(join(runtime, 'release-lock.json'), '{"image":"pinned"}\n');
  writeFileSync(join(runtime, 'monitors.json'), '{"url":"http://initial"}\n');
  writeFileSync(join(state, 'installation-id'), 'installation\n');
  writeFileSync(join(state, 'owner-ready.json'), '{"ownerReady":true}\n', {
    mode: 0o600,
  });
  writeFileSync(
    join(state, 'managed.json'),
    JSON.stringify({
      configurationSha256: hash('configuration-one'),
      monitorIds: { restaurant: 1 },
    })
  );
  writeFileSync(join(bin, 'curl'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });

  const proof = {
    installationId: 'installation',
    integrity: 'ok',
    manifestSha256: hash(readFileSync(join(state, 'managed.json'))),
    ownerReady: true,
    payloadSha256: payloadHash(runtime),
    releaseSha256: hash(readFileSync(join(runtime, 'release-lock.json'))),
    snapshotSha256: hash('snapshot'),
  };

  const saveProof = () =>
    writeFileSync(
      join(state, 'recovery-verified.json'),
      JSON.stringify(proof),
      { mode: 0o600 }
    );

  const run = () =>
    spawnSync('bash', [join(runtime, 'scripts/check.sh'), '--ready'], {
      encoding: 'utf-8',
      env: {
        ...process.env,
        LPST_MONITORING_ROOT: root,
        PATH: `${bin}:${process.env.PATH}`,
      },
    });

  try {
    saveProof();
    assert.equal(run().status, 0);
    assert.equal(run().status, 0);
    writeFileSync(join(runtime, 'monitors.json'), '{"url":"http://changed"}\n');
    assert.notEqual(
      run().status,
      0,
      'old recovery must not authorize changed artifact bytes'
    );
    proof.payloadSha256 = payloadHash(runtime);
    saveProof();
    assert.equal(run().status, 0);
    writeFileSync(
      join(state, 'managed.json'),
      JSON.stringify({
        configurationSha256: hash('configuration-two'),
        monitorIds: { restaurant: 1 },
      })
    );
    assert.notEqual(
      run().status,
      0,
      'same IDs with changed settings require new recovery'
    );
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
