import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  lstatSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

const { join } = nodePath;

const scripts = new URL('./', import.meta.url).pathname;

const run = (cmd, args = [], options = {}) =>
  spawnSync(cmd, args, { encoding: 'utf-8', ...options });

test('WAL snapshot decrypts with committed records and plaintext is cleaned', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kuma-wal-'));

  try {
    for (const name of ['data', 'runtime', 'state', 'backups']) {
      mkdirSync(join(root, name));
    }

    writeFileSync(join(root, 'runtime', 'release-lock.json'), '{}');
    writeFileSync(join(root, 'compose.yaml'), 'services: {}');
    const key = run('age-keygen', [], { input: '' });
    assert.equal(key.status, 0, key.stderr);
    const identity = join(root, 'identity');
    writeFileSync(identity, key.stdout, { mode: 0o600 });
    const recipient = run('age-keygen', ['-y', identity]).stdout.trim();

    const py =
      "import sqlite3,sys,time;db=sqlite3.connect(sys.argv[1]);db.execute('pragma journal_mode=wal');db.execute('create table sample(value text)');db.execute(\"insert into sample values ('committed-in-wal')\");db.commit();print('ready',flush=True);time.sleep(30)";

    // Keep WAL writer open while the real backup CLI snapshots it.
    const writer = spawn('python3', ['-c', py, join(root, 'data/kuma.db')]);
    await once(writer.stdout, 'data');
    assert.ok(lstatSync(join(root, 'data/kuma.db-wal')).size > 0);

    const result = run(
      'bash',
      [`${scripts}backup.sh`, join(root, 'backups'), recipient],
      {
        env: { ...process.env, LPST_MONITORING_ROOT: root },
      }
    );

    assert.equal(result.status, 0, result.stderr);
    const archive = result.stdout.trim();
    assert.ok(lstatSync(archive).size > 0);
    writer.kill();

    const decrypted = run('age', ['-d', '-i', identity, archive], {
      encoding: null,
    });

    assert.equal(decrypted.status, 0);
    const restore = join(root, 'restore');
    mkdirSync(restore);
    assert.equal(
      run('tar', ['-C', restore, '-xf', '-'], {
        encoding: null,
        input: decrypted.stdout,
      }).status,
      0
    );

    const sql = run('sqlite3', [
      join(restore, 'data/kuma.db'),
      'pragma integrity_check; select value from sample;',
    ]);

    assert.equal(sql.stdout.trim(), 'ok\ncommitted-in-wal');
    assert.equal(
      readdirSync(join(root, 'state')).some((name) =>
        name.startsWith('snapshot.')
      ),
      false
    );
    assert.equal(readdirSync(join(root, 'backups')).length, 1);
    const before = readFileSync(join(root, 'data/kuma.db'));
    writeFileSync(
      join(root, 'broken.age'),
      readFileSync(archive).subarray(0, 60)
    );
    assert.notEqual(
      run('age', ['-d', '-i', identity, join(root, 'broken.age')]).status,
      0
    );
    assert.deepEqual(readFileSync(join(root, 'data/kuma.db')), before);
    const bin = join(root, 'bin');
    mkdirSync(bin);
    const signal = join(root, 'ready');
    writeFileSync(
      join(bin, 'age'),
      '#!/bin/bash\ncat >/dev/null\nprintf partial\ntouch "$READY"\nsleep 60\n',
      { mode: 0o755 }
    );

    const interrupted = spawn(
      'bash',
      [`${scripts}backup.sh`, join(root, 'backups'), recipient],
      {
        detached: true,
        env: {
          ...process.env,
          LPST_MONITORING_ROOT: root,
          PATH: `${bin}:${process.env.PATH}`,
          READY: signal,
        },
        stdio: 'ignore',
      }
    );

    for (let n = 0; n < 100; n += 1) {
      try {
        lstatSync(signal);
        break;
      } catch {
        // The fixture can be unavailable during startup; retry until the bounded deadline.
      }

      await delay(50);
    }

    assert.ok(lstatSync(signal));
    const exited = once(interrupted, 'exit');
    process.kill(-interrupted.pid, 'SIGTERM');
    await exited;
    assert.equal(
      readdirSync(join(root, 'state')).some((name) =>
        name.startsWith('snapshot.')
      ),
      false
    );
    assert.equal(
      readdirSync(join(root, 'backups')).some((name) =>
        name.startsWith('.snapshot.')
      ),
      false
    );
    assert.equal(readdirSync(join(root, 'backups')).length, 1);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
