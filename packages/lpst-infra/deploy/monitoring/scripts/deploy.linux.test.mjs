import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  cpSync,
  symlinkSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const { join } = nodePath;

const src = new URL('../', import.meta.url).pathname;
const hash = (b) => createHash('sha256').update(b).digest('hex');

const walk = (p, rel = '') =>
  readdirSync(p, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(p, e.name), `${rel + e.name}/`) : [rel + e.name]
  );

const digest = (path) =>
  hash(
    walk(path)
      .toSorted()
      .map((name) => `${name}\0${hash(readFileSync(join(path, name)))}\n`)
      .join('')
  );

test('payload rejection and failed updates preserve persistent data and current routing', async () => {
  mkdirSync('/etc/caddy', { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), 'kuma-deploy-'));
  const root = join(dir, 'root');
  const payload = join(dir, 'payload');
  const bin = join(dir, 'bin');

  for (const p of [root, payload, bin]) {
    mkdirSync(p);
  }

  for (const file of [
    'compose.yaml',
    'release-lock.json',
    'Caddyfile.template',
    'scripts',
  ]) {
    cpSync(join(src, file), join(payload, file), { recursive: true });
  }

  const record = join(dir, 'calls');
  writeFileSync(
    join(bin, 'docker'),
    '#!/bin/bash\necho "$*" >> "$RECORD"\nif [[ "$*" == *"$FAIL_OP"* && -n "$FAIL_OP" ]]; then exit 1; fi\n',
    { mode: 0o755 }
  );
  writeFileSync(join(bin, 'curl'), '#!/bin/bash\nexit "${FAIL_HEALTH:-0}"\n', {
    mode: 0o755,
  });
  writeFileSync(join(bin, 'sleep'), '#!/bin/bash\nexit 0\n', { mode: 0o755 });
  writeFileSync(
    join(bin, 'caddy'),
    '#!/bin/bash\nif [[ $1 == validate ]]; then exec /usr/bin/caddy "$@"; fi\nexit 0\n',
    { mode: 0o755 }
  );

  const env = {
    ...process.env,
    FAIL_OP: '',
    LPST_MONITORING_ROOT: root,
    PATH: `${bin}:${process.env.PATH}`,
    RECORD: record,
  };

  const run = (sha, mode = 'private', extra = {}) =>
    spawnSync('bash', [join(src, 'scripts/deploy.sh'), payload, sha, mode], {
      encoding: 'utf-8',
      env: { ...env, ...extra },
      timeout: 40_000,
    });

  try {
    assert.notEqual(run('0'.repeat(64)).status, 0);
    assert.throws(() => readFileSync(record));
    const sha = digest(payload);
    symlinkSync('/etc/passwd', join(payload, 'escape'));
    assert.notEqual(run(sha).status, 0);
    rmSync(join(payload, 'escape'));
    const first = run(sha);
    assert.equal(first.status, 0, first.stderr);
    const route = readFileSync('/etc/caddy/Caddyfile', 'utf-8');
    assert.match(route, /Monitoring is private/u);
    assert.notEqual(run(sha, 'published').status, 0);
    assert.equal(readFileSync('/etc/caddy/Caddyfile', 'utf-8'), route);
    const db = join(root, 'data/kuma.db');
    assert.equal(
      spawnSync('sqlite3', [
        db,
        'create table owner(name); insert into owner values ("maxime");',
      ]).status,
      0
    );
    const key = spawnSync('age-keygen', [], { encoding: 'utf-8' });
    const identity = join(dir, 'identity');
    writeFileSync(identity, key.stdout);

    const recipient = spawnSync('age-keygen', ['-y', identity], {
      encoding: 'utf-8',
    }).stdout.trim();

    writeFileSync(join(root, 'state/age-recipient'), recipient);
    const before = readFileSync(db);
    const release = readFileSync(join(root, 'runtime/release-lock.json'));
    const again = run(sha);
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(readFileSync(db), before);
    assert.notEqual(run(sha, 'private', { FAIL_OP: 'pull' }).status, 0);
    assert.deepEqual(readFileSync(db), before);
    assert.deepEqual(
      readFileSync(join(root, 'runtime/release-lock.json')),
      release
    );
    assert.notEqual(run(sha, 'private', { FAIL_OP: 'up -d' }).status, 0);
    assert.deepEqual(readFileSync(db), before);
    assert.equal(readFileSync('/etc/caddy/Caddyfile', 'utf-8'), route);
    assert.notEqual(run(sha, 'private', { FAIL_HEALTH: '1' }).status, 0);
    assert.deepEqual(readFileSync(db), before);
    assert.equal(readFileSync('/etc/caddy/Caddyfile', 'utf-8'), route);
    const calls = readFileSync(record, 'utf-8');

    const held = spawn('flock', [
      join(root, 'monitoring.lock'),
      'bash',
      '-c',
      'echo held; /usr/bin/sleep 35',
    ]);

    await once(held.stdout, 'data');
    const blocked = run(sha);
    assert.notEqual(blocked.status, 0);
    assert.equal(readFileSync(record, 'utf-8'), calls);
    held.kill();
    assert.ok(readdirSync(join(root, 'backups')).length >= 3);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
