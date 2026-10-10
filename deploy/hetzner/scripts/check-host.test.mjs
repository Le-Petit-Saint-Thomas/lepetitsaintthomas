import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  chmodSync,
  readFileSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const { join, resolve } = nodePath;

const script = resolve(import.meta.dirname, './check-host.sh');
const executable = (name, source) => {
  writeFileSync(name, `#!/bin/bash\n${source}\n`);
  chmodSync(name, 0o755);
};
const fixture = (t, marker = '1999994600\n') => {
  assert.ok(existsSync(script), 'host monitoring command is required');
  const root = mkdtempSync(join(tmpdir(), 'lpst-host-health-'));
  t.onTestFinished(() => rmSync(root, { force: true, recursive: true }));
  for (const name of ['state', 'scripts', 'bin']) {
    mkdirSync(join(root, name));
  }
  if (marker !== null) {
    writeFileSync(join(root, 'state/last-backup-success'), marker);
  }

  executable(join(root, 'bin/date'), 'printf "2000000000\\n"');
  executable(
    join(root, 'bin/df'),
    'printf "Use%%\\n%s%%\\n" "${DISK_USAGE:-84}"'
  );
  executable(
    join(root, 'bin/free'),
    'printf "Mem: available fixture\\nSwap: fixture\\n"'
  );
  executable(
    join(root, 'bin/curl'),
    'printf "%s\\n" "$*" > "$LPST_ROOT/db-check"; [[ ${DATABASE_HTTP_STATUS:-200} != unavailable ]] || exit 28; printf "%s" "${DATABASE_HTTP_STATUS:-200}"'
  );
  executable(
    join(root, 'scripts/check-service.sh'),
    'echo "$1" >> "$LPST_ROOT/checks"; [[ $1 != "${FAILED_SERVICE:-none}" ]]'
  );
  return {
    root,
    run: (overrides) =>
      spawnSync('bash', [script], {
        encoding: 'utf-8',
        env: {
          ...process.env,
          LPST_ROOT: root,
          PATH: `${root}/bin:${process.env.PATH}`,
          ...overrides,
        },
        timeout: 5000,
      }),
  };
};

test('healthy host accepts a backup exactly 90 minutes old and reports memory and swap', (t) => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /5400/u);
  assert.match(result.stdout, /84/u);
  assert.match(result.stdout, /Mem:/u);
  assert.match(result.stdout, /Swap:/u);
  assert.deepEqual(
    readFileSync(join(f.root, 'checks'), 'utf-8').trim().split('\n').toSorted(),
    ['admin', 'backend', 'housing', 'restaurant']
  );
});

for (const [name, marker] of [
  ['missing', null],
  ['stale', '1999994599\n'],
  ['future', '2000000001\n'],
  ['malformed', 'not-a-timestamp\n'],
  ['multiline', '2000000000\n1999999999\n'],
]) {
  test(`${name} backup marker fails monitoring`, (t) => {
    const result = fixture(t, marker).run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /backup/iu);
  });
}

test('filesystem at 85 percent fails monitoring', (t) => {
  const result = fixture(t).run({ DISK_USAGE: '85' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /filesystem/iu);
});

test('unreadable filesystem measurement fails closed', (t) => {
  const result = fixture(t).run({ DISK_USAGE: 'unknown' });
  assert.notEqual(result.status, 0);
});

test('an unavailable service fails monitoring while the other services are still checked', (t) => {
  const f = fixture(t);
  const result = f.run({ FAILED_SERVICE: 'admin' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /admin/iu);
  assert.deepEqual(
    readFileSync(join(f.root, 'checks'), 'utf-8').trim().split('\n').toSorted(),
    ['admin', 'backend', 'housing', 'restaurant']
  );
});

test('fresh backup and healthy liveness cannot conceal a database failure', (t) => {
  for (const status of ['500', '302', 'unavailable']) {
    const f = fixture(t, '2000000000\n');
    const result = f.run({ DATABASE_HTTP_STATUS: status });
    assert.notEqual(result.status, 0, 'database failure must fail the monitor');
    assert.match(result.stderr, /database/iu);
    assert.deepEqual(
      readFileSync(join(f.root, 'checks'), 'utf-8')
        .trim()
        .split('\n')
        .toSorted(),
      ['admin', 'backend', 'housing', 'restaurant']
    );
  }
});

test('monitor reads the database through a bounded anonymous application query', (t) => {
  const f = fixture(t, '2000000000\n');
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.ok(
    existsSync(join(f.root, 'db-check')),
    'a database-backed query is required'
  );
  const request = readFileSync(join(f.root, 'db-check'), 'utf-8');
  assert.match(
    request,
    /http:\/\/127\.0\.0\.1:4000\/blocked-dates\?from=2000-01-01&to=2000-01-01/u
  );
  assert.match(request, /--connect-timeout 5 --max-time 10/u);
  assert.match(request, /--output \/dev\/null/u);
  assert.doesNotMatch(
    request,
    /--location|--data|--request (?:POST|PUT|DELETE)/u
  );
});

test('configured Mercurial joins host checks and its auth failure does not skip original services', (t) => {
  const f = fixture(t);
  writeFileSync(
    join(f.root, 'image-refs.env'),
    `MERCURIAL_IMAGE=lepetitsaintthomas/mercurial@sha256:${'a'.repeat(64)}\n`
  );
  const result = f.run({ FAILED_SERVICE: 'mercurial' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /mercurial.*authentication/u);
  assert.deepEqual(
    readFileSync(join(f.root, 'checks'), 'utf-8').trim().split('\n').toSorted(),
    ['admin', 'backend', 'housing', 'mercurial', 'restaurant']
  );
});

test('enabled Codex monitoring reports stale or suspended jobs without exposing private worker output', (t) => {
  const f = fixture(t);
  const protectedRoot = join(f.root, 'codex');
  mkdirSync(protectedRoot);
  mkdirSync(join(protectedRoot, 'status'));
  writeFileSync(join(protectedRoot, 'status/schedule-enabled'), 'true\n');
  for (const receipt of [
    { completedAt: 2_000_000_000, exitCode: 3 },
    { completedAt: 1_999_909_999, exitCode: 0 },
  ]) {
    writeFileSync(
      join(protectedRoot, 'status/last-run.json'),
      JSON.stringify(receipt)
    );
    const result = f.run({ LPST_CODEX_ROOT: protectedRoot });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Codex/u);
  }
  writeFileSync(
    join(protectedRoot, 'status/last-run.json'),
    JSON.stringify({ completedAt: 2_000_000_000, exitCode: 0 })
  );
  assert.equal(f.run({ LPST_CODEX_ROOT: protectedRoot }).status, 0);
  writeFileSync(join(protectedRoot, 'status/schedule-enabled'), 'false\n');
  rmSync(join(protectedRoot, 'status/last-run.json'));
  assert.equal(f.run({ LPST_CODEX_ROOT: protectedRoot }).status, 0);
});
