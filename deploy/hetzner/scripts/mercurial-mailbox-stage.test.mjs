import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  chownSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import path from 'node:path';

import { test } from 'vitest';

import {
  baseConfig,
  publicKey,
  runStack,
} from '../../../infra/test-support/stack.ts';

const fixture = (t) => {
  assert.equal(process.platform, 'linux');
  assert.equal(process.getuid(), 0);
  const resource = runStack({
    ...baseConfig,
    mercurialMailboxSchedule: { enabled: true, reconcileGeneration: 'initial' },
    mercurialRuntime: {
      enabled: true,
      reconcileGeneration: 'initial',
      sshHostKey: publicKey(4),
    },
    mercurialRuntimeEnv: 'GMAIL_CRON_SECRET=CRON_SECRET_SENTINEL\n',
    mercurialRuntimeSshPrivateKey: 'PRIVATE_KEY_SENTINEL',
  }).resources.find(
    (candidate) => candidate.name === 'lpst-mercurial-mailbox-schedule'
  );
  assert.ok(resource);
  const root = mkdtempSync('/var/lib/lpst-mailbox-fixture-');
  t.onTestFinished(() => rmSync(root, { force: true, recursive: true }));
  const parent = path.join(root, 'stage');
  mkdirSync(parent, { mode: 0o700 });
  const marker = path.join(root, 'executed');
  const operation = resource.inputs.create
    .replaceAll('/var/lib/lpst', parent)
    .replaceAll('/opt/lpst/state/', `${parent}/`);
  const run = (
    input = resource.inputs.stdin.value,
    execute = `touch '${marker}'`
  ) =>
    spawnSync(
      'bash',
      [
        '-c',
        operation.replace(
          /timeout --signal=TERM --kill-after=10 180 bash[^\n]+\n$/u,
          `${execute}\n`
        ),
      ],
      { encoding: 'utf-8', input, timeout: 5000 }
    );
  return { marker, parent, root, run, stdin: resource.inputs.stdin.value };
};

test('mailbox reconciliation rejects altered or unexpected artifacts before invoking its installer', (t) => {
  const f = fixture(t);
  const succeeded = f.run();
  assert.equal(succeeded.status, 0, succeeded.stderr);
  assert.equal(existsSync(f.marker), true);
  rmSync(f.marker);
  for (const altered of [false, true]) {
    const bundle = JSON.parse(f.stdin);
    if (altered) {
      bundle.files['unexpected.sh'] = 'unwanted';
    } else {
      bundle.files['systemd/lpst-mercurial-mailboxes.timer'] += '\ntampered\n';
    }
    const failed = f.run(JSON.stringify(bundle));
    assert.notEqual(failed.status, 0);
    assert.equal(existsSync(f.marker), false);
    assert.deepEqual(readdirSync(f.parent), []);
  }
});

for (const [name, corrupt] of [
  ['non-root directory owner', (f) => chownSync(f.parent, 65_534, 65_534)],
  ['writable ancestor', (f) => chmodSync(f.root, 0o777)],
  [
    'symlink ancestor',
    (f) => {
      rmSync(f.parent, { recursive: true });
      symlinkSync(f.root, f.parent);
    },
  ],
]) {
  test(`mailbox staging rejects a ${name} before accepting or executing artifacts`, (t) => {
    const f = fixture(t);
    corrupt(f);
    const failed = f.run();
    assert.notEqual(
      failed.status,
      0,
      'unsafe ancestor must fail before execution'
    );
    assert.match(failed.stderr, /unsafe staging ancestor/u);
    assert.equal(existsSync(f.marker), false);
  });
}

test('an unprivileged process cannot substitute the verified staging directory before installer execution', (t) => {
  const f = fixture(t);
  const result = f.run(
    f.stdin,
    `if runuser -u nobody -- mv -- "$work" "$work-replaced"; then exit 99; fi
touch '${f.marker}'`
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Permission denied/u);
  assert.equal(existsSync(f.marker), true);
  assert.deepEqual(readdirSync(f.parent), []);
});
