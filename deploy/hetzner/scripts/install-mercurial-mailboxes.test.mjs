import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  chownSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

const runtime = path.resolve(import.meta.dirname, '..');
const files = [
  'scripts/sync-mercurial-mailboxes.py',
  'systemd/lpst-mercurial-mailboxes.service',
  'systemd/lpst-mercurial-mailboxes.timer',
];

const fixture = (t, runner = 'http') => {
  assert.equal(process.platform, 'linux');
  assert.equal(process.getuid(), 0);
  const root = mkdtempSync(path.join(tmpdir(), 'mailbox-install-'));
  t.onTestFinished(() => rmSync(root, { force: true, recursive: true }));
  const payload = path.join(root, 'payload');
  const units = path.join(root, 'units');
  const protectedRoot = mkdtempSync('/opt/lpst-codex-schedule-');
  chmodSync(protectedRoot, 0o755);
  t.onTestFinished(() =>
    rmSync(protectedRoot, { force: true, recursive: true })
  );
  mkdirSync(path.join(protectedRoot, 'runtime'), { mode: 0o755 });
  mkdirSync(path.join(protectedRoot, 'control'), { mode: 0o700 });
  copyFileSync(
    path.join(runtime, 'scripts/verify-mercurial-codex-idle.sh'),
    path.join(protectedRoot, 'runtime/verify-mercurial-codex-idle.sh')
  );
  chmodSync(
    path.join(protectedRoot, 'runtime/verify-mercurial-codex-idle.sh'),
    0o755
  );
  for (const name of [
    'scripts',
    'state',
    'env',
    'bin',
    'payload/scripts',
    'payload/systemd',
    'units',
  ]) {
    mkdirSync(path.join(root, name), { recursive: true });
  }
  for (const name of files) {
    const source =
      runner === 'codex' && name.startsWith('systemd/')
        ? name.replace('mailboxes.', 'mailboxes-codex.')
        : name;
    copyFileSync(path.join(runtime, source), path.join(payload, name));
    chownSync(path.join(payload, name), 0, 0);
    chmodSync(path.join(payload, name), 0o600);
  }
  if (runner === 'codex') {
    writeFileSync(
      path.join(protectedRoot, 'runtime/config.json'),
      JSON.stringify({
        bindings: [{ establishmentId: 'tenant', ownerUserId: 'owner' }],
      }),
      { mode: 0o440 }
    );
    writeFileSync(
      path.join(protectedRoot, 'runtime/run-mercurial-codex.sh'),
      'QUALIFIED_FIXED_LAUNCHER',
      { mode: 0o755 }
    );
    writeFileSync(
      path.join(units, 'lpst-mercurial-codex-runner.service'),
      'INSTALLED_RUNNER'
    );
    writeFileSync(
      path.join(units, 'lpst-mercurial-mailboxes.service'),
      'OLD_HTTP_SERVICE'
    );
    writeFileSync(
      path.join(units, 'lpst-mercurial-mailboxes.timer'),
      'OLD_HTTP_TIMER'
    );
  }
  writeFileSync(
    path.join(root, 'env/mercurial.env'),
    'GMAIL_CRON_SECRET=PRIVATE_SENTINEL\n',
    { mode: 0o600 }
  );
  writeFileSync(path.join(root, 'image-refs.env'), 'UNCHANGED_IMAGE_REFS\n');
  writeFileSync(
    path.join(units, 'lpst-db-backup.timer'),
    'UNCHANGED_BACKUP_UNIT\n'
  );
  for (const command of ['systemctl', 'systemd-analyze', 'docker']) {
    writeFileSync(
      path.join(root, 'bin', command),
      `#!/usr/bin/env bash
set -eu
printf '%s %s\\n' '${command}' "$*" >> "$LPST_ROOT/calls"
[[ \${FAIL_COMMAND:-} != '${command}' ]]
`,
      { mode: 0o755 }
    );
  }
  writeFileSync(
    path.join(root, 'bin/flock'),
    '#!/usr/bin/env bash\nprintf "flock\\n" >> "$LPST_ROOT/calls"\nexec /usr/bin/flock "$@"\n',
    { mode: 0o755 }
  );
  const env = {
    ...process.env,
    LPST_CODEX_ROOT: protectedRoot,
    LPST_ROOT: root,
    LPST_SYSTEMD_DIR: units,
    PATH: `${root}/bin:${process.env.PATH}`,
  };
  const run = (enabled = 'true', overrides = {}) =>
    spawnSync(
      'bash',
      [
        path.join(runtime, 'scripts/install-mercurial-mailboxes.sh'),
        payload,
        enabled,
        runner,
      ],
      {
        encoding: 'utf-8',
        env: { ...env, ...overrides },
        timeout: 5000,
      }
    );
  return { env, payload, protectedRoot, root, run, units };
};

test('trusted mailbox installation is idempotent and preserves runtime secrets, images and unrelated units', (t) => {
  const f = fixture(t);
  const first = f.run();
  assert.equal(first.status, 0, first.stderr);
  const destinations = [
    path.join(f.root, files[0]),
    ...files.slice(1).map((name) => path.join(f.units, path.basename(name))),
  ];
  const inodes = destinations.map((name) => statSync(name).ino);
  const repeated = f.run();
  assert.equal(repeated.status, 0, repeated.stderr);
  assert.deepEqual(
    destinations.map((name) => statSync(name).ino),
    inodes
  );
  for (const [index, name] of destinations.entries()) {
    assert.equal(
      readFileSync(name, 'utf-8'),
      readFileSync(path.join(f.payload, files[index]), 'utf-8')
    );
    assert.equal(statSync(name).uid, 0);
    assert.equal(statSync(name).mode % 0o1000, 0o644);
  }
  assert.equal(
    readFileSync(path.join(f.root, 'env/mercurial.env'), 'utf-8'),
    'GMAIL_CRON_SECRET=PRIVATE_SENTINEL\n'
  );
  assert.equal(
    readFileSync(path.join(f.root, 'image-refs.env'), 'utf-8'),
    'UNCHANGED_IMAGE_REFS\n'
  );
  assert.equal(
    readFileSync(path.join(f.units, 'lpst-db-backup.timer'), 'utf-8'),
    'UNCHANGED_BACKUP_UNIT\n'
  );
  assert.match(
    readFileSync(path.join(f.root, 'calls'), 'utf-8'),
    /systemctl enable --now lpst-mercurial-mailboxes.timer/u
  );
  assert.doesNotMatch(
    first.stdout + first.stderr + repeated.stdout + repeated.stderr,
    /PRIVATE_SENTINEL/u
  );
});

test('explicit scheduler disable retains its artifacts and stops automatic work', (t) => {
  const f = fixture(t);
  assert.equal(f.run().status, 0);
  const stopped = f.run('false');
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.equal(
    existsSync(path.join(f.units, 'lpst-mercurial-mailboxes.timer')),
    true
  );
  const calls = readFileSync(path.join(f.root, 'calls'), 'utf-8');
  assert.match(
    calls,
    /systemctl disable --now lpst-mercurial-mailboxes.timer/u
  );
  assert.match(calls, /systemctl stop lpst-mercurial-mailboxes.service/u);
});

test('Codex reconciliation drains the current service before acquiring its stable import lock or changing units', (t) => {
  const f = fixture(t, 'codex');
  const result = f.run('false');
  assert.equal(result.status, 0, result.stderr);
  const calls = readFileSync(path.join(f.root, 'calls'), 'utf-8');
  const stop = calls.indexOf('systemctl stop lpst-mercurial-mailboxes.service');
  const reload = calls.indexOf('systemctl daemon-reload');
  const locks = [...calls.matchAll(/flock/gu)].map((match) => match.index);
  assert.equal(locks.length, 2);
  assert.ok(locks[0] < stop && stop < locks[1] && locks[1] < reload, calls);
  assert.doesNotMatch(calls, /systemctl enable/u);
  const service = readFileSync(
    path.join(f.units, 'lpst-mercurial-mailboxes.service'),
    'utf-8'
  );
  const timer = readFileSync(
    path.join(f.units, 'lpst-mercurial-mailboxes.timer'),
    'utf-8'
  );
  assert.match(service, /TimeoutStartSec=7500/u);
  assert.doesNotMatch(service, /deploy.lock/u);
  assert.doesNotMatch(timer, /OnBootSec|OnUnitInactiveSec/u);
});

test('Codex activation refuses an absent installed runner before enabling a timer', (t) => {
  const f = fixture(t, 'codex');
  rmSync(path.join(f.units, 'lpst-mercurial-codex-runner.service'));
  const result = f.run();
  assert.notEqual(result.status, 0);
  const calls = existsSync(path.join(f.root, 'calls'))
    ? readFileSync(path.join(f.root, 'calls'), 'utf-8')
    : '';
  assert.doesNotMatch(calls, /systemctl enable/u);
});

for (const [name, corrupt] of [
  [
    'writable artifact',
    (f) => chmodSync(path.join(f.payload, files[0]), 0o666),
  ],
  [
    'linked unit destination',
    (f) =>
      symlinkSync(
        path.join(f.root, 'image-refs.env'),
        path.join(f.units, 'lpst-mercurial-mailboxes.timer')
      ),
  ],
]) {
  test(`${name} is rejected before installation`, (t) => {
    const f = fixture(t);
    corrupt(f);
    const failed = f.run();
    assert.notEqual(failed.status, 0);
    assert.equal(existsSync(path.join(f.root, files[0])), false);
    assert.equal(
      readFileSync(path.join(f.root, 'image-refs.env'), 'utf-8'),
      'UNCHANGED_IMAGE_REFS\n'
    );
  });
}

test('unit validation failure leaves the installed runtime and units untouched', (t) => {
  const f = fixture(t);
  const failed = f.run('true', { FAIL_COMMAND: 'systemd-analyze' });
  assert.notEqual(failed.status, 0);
  assert.equal(existsSync(path.join(f.root, files[0])), false);
  assert.equal(
    existsSync(path.join(f.units, 'lpst-mercurial-mailboxes.timer')),
    false
  );
  assert.equal(
    readFileSync(path.join(f.units, 'lpst-db-backup.timer'), 'utf-8'),
    'UNCHANGED_BACKUP_UNIT\n'
  );
});

test('mailbox reconciliation waits for the existing deployment lock before changing installed files', async (t) => {
  const f = fixture(t);
  const holder = spawn(
    'bash',
    ['-c', 'exec 9>"$LOCK"; /usr/bin/flock -x 9; printf "locked\\n"; read -r'],
    { env: { ...process.env, LOCK: path.join(f.root, 'deploy.lock') } }
  );
  await once(holder.stdout, 'data');
  const installer = spawn(
    'bash',
    [
      path.join(runtime, 'scripts/install-mercurial-mailboxes.sh'),
      f.payload,
      'true',
    ],
    { env: f.env }
  );
  let stderr = '';
  installer.stderr.on('data', (data) => {
    stderr += data;
  });
  const finished = once(installer, 'close');
  try {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (
        existsSync(path.join(f.root, 'calls')) &&
        readFileSync(path.join(f.root, 'calls'), 'utf-8').includes('flock')
      ) {
        break;
      }
      await delay(10);
    }
    assert.match(readFileSync(path.join(f.root, 'calls'), 'utf-8'), /flock/u);
    assert.equal(existsSync(path.join(f.root, files[0])), false);
  } finally {
    holder.stdin.end('\n');
  }
  const [code] = await finished;
  assert.equal(code, 0, stderr);
  assert.equal(existsSync(path.join(f.root, files[0])), true);
});
