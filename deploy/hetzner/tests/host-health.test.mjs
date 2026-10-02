import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, chmodSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const script = resolve(import.meta.dirname, '../scripts/check-host.sh');
function fixture(t, marker = '1999994600\n') {
  assert.ok(existsSync(script), 'host monitoring command is required');
  const root = mkdtempSync(join(tmpdir(), 'lpst-host-health-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const name of ['state', 'scripts', 'bin']) mkdirSync(join(root, name));
  if (marker !== null) writeFileSync(join(root, 'state/last-backup-success'), marker);
  const executable = (name, source) => { writeFileSync(name, `#!/bin/bash\n${source}\n`); chmodSync(name, 0o755); };
  executable(join(root, 'bin/date'), 'printf "2000000000\\n"');
  executable(join(root, 'bin/df'), 'printf "Use%%\\n%s%%\\n" "${DISK_USAGE:-84}"');
  executable(join(root, 'bin/free'), 'printf "Mem: available fixture\\nSwap: fixture\\n"');
  executable(join(root, 'scripts/check-service.sh'), 'echo "$1" >> "$LPST_ROOT/checks"; [[ $1 != "${FAILED_SERVICE:-none}" ]]');
  return {
    root,
    run: overrides => spawnSync('bash', [script], {
      encoding: 'utf8', env: { ...process.env, LPST_ROOT: root, PATH: `${root}/bin:${process.env.PATH}`, ...overrides }, timeout: 5000,
    }),
  };
}

test('healthy host accepts a backup exactly 90 minutes old and reports memory and swap', t => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /5400/);
  assert.match(result.stdout, /84/);
  assert.match(result.stdout, /Mem:/);
  assert.match(result.stdout, /Swap:/);
  assert.deepEqual(readFileSync(join(f.root, 'checks'), 'utf8').trim().split('\n').sort(), ['admin', 'backend', 'housing', 'restaurant']);
});

for (const [name, marker] of [['missing', null], ['stale', '1999994599\n'], ['future', '2000000001\n'], ['malformed', 'not-a-timestamp\n'], ['multiline', '2000000000\n1999999999\n']]) {
  test(`${name} backup marker fails monitoring`, t => {
    const result = fixture(t, marker).run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /backup/i);
  });
}

test('filesystem at 85 percent fails monitoring', t => {
  const result = fixture(t).run({ DISK_USAGE: '85' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /filesystem/i);
});

test('unreadable filesystem measurement fails closed', t => {
  const result = fixture(t).run({ DISK_USAGE: 'unknown' });
  assert.notEqual(result.status, 0);
});

test('an unavailable service fails monitoring while the other services are still checked', t => {
  const f = fixture(t);
  const result = f.run({ FAILED_SERVICE: 'admin' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /admin/i);
  assert.deepEqual(readFileSync(join(f.root, 'checks'), 'utf8').trim().split('\n').sort(), ['admin', 'backend', 'housing', 'restaurant']);
});
