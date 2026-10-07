import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { test } from 'vitest';

const script = path.join(import.meta.dirname, 'sync-mercurial-mailboxes.py');
const secret = `CRON_SENTINEL_${'s'.repeat(40)}`;
const idle = {
  attempted: 1,
  completed: 1,
  continued: 0,
  deferred: 0,
  failed: 0,
  ok: true,
  private: 'private-response',
  progressed: 0,
};
const continued = {
  ...idle,
  completed: 0,
  continued: 1,
  progressed: 25,
};
const unitFields = (name) =>
  Object.fromEntries(
    readFileSync(path.join(import.meta.dirname, '../systemd', name), 'utf-8')
      .split('\n')
      .filter((line) => /^[A-Za-z]+=/u.test(line))
      .map((line) => [
        line.slice(0, line.indexOf('=')),
        line.slice(line.indexOf('=') + 1),
      ])
  );
const durationSeconds = (value = '') => {
  const match = /^(?<amount>\d+)(?<unit>s|min|m|h)?$/u.exec(value);
  assert.ok(match, `unrecognized bounded unit duration: ${value}`);
  return (
    Number(match.groups.amount) *
    ({ h: 3600, m: 60, min: 60, s: 1 }[match.groups.unit] ?? 1)
  );
};

const fixture = (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'mercurial-host-cron-'));
  t.onTestFinished(() => rmSync(directory, { force: true, recursive: true }));
  const environment = path.join(directory, 'runtime.env');
  const args = path.join(directory, 'args.json');
  const stdin = path.join(directory, 'stdin');
  writeFileSync(
    environment,
    `IGNORED_VALUE=private-unrelated\nGMAIL_CRON_SECRET=${secret}\n`,
    { mode: 0o600 }
  );
  writeFileSync(
    path.join(directory, 'curl'),
    `#!/usr/bin/env python3
import json,os,sys
from pathlib import Path
history=Path(os.environ['FIXTURE_ARGS'])
calls=json.loads(history.read_text()) if history.exists() else []
calls.append(sys.argv[1:])
history.write_text(json.dumps(calls))
Path(os.environ['FIXTURE_STDIN']).write_text(sys.stdin.read())
arguments=sys.argv[1:]
response=Path(arguments[arguments.index('--output')+1])
responses=json.loads(os.environ.get('FAKE_RESPONSES','[]'))
value=json.dumps(responses[min(len(calls)-1,len(responses)-1)]) if responses else os.environ.get('FAKE_RESPONSE','${JSON.stringify(idle)}')
response.write_text(value)
sys.stderr.write('private-transport-error')
print(os.environ.get('FAKE_STATUS','200'),end='')
sys.exit(int(os.environ.get('FAKE_EXIT','0')))
`,
    { mode: 0o755 }
  );
  const run = (overrides = {}) =>
    spawnSync('python3', [script, environment], {
      encoding: 'utf-8',
      env: {
        ...process.env,
        FIXTURE_ARGS: args,
        FIXTURE_STDIN: stdin,
        PATH: `${directory}:${process.env.PATH}`,
        TMPDIR: directory,
        ...overrides,
      },
      timeout: 5000,
    });
  const calls = () => JSON.parse(readFileSync(args, 'utf-8'));
  return { args, calls, directory, environment, run, stdin };
};

test('host sync reads the runtime credential as data and sends it only through curl stdin', (t) => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(
    result.stdout + result.stderr,
    /CRON_SENTINEL|private-response|private-transport-error|private-unrelated/u
  );
  const [args] = f.calls();
  assert.equal(args[0], '--disable');
  assert.ok(args.includes('--fail'));
  assert.equal(args[args.indexOf('--connect-timeout') + 1], '10');
  assert.equal(args[args.indexOf('--max-time') + 1], '510');
  assert.equal(args[args.indexOf('--max-filesize') + 1], '1048576');
  assert.ok(!args.includes('--location') && !args.includes('--retry'));
  assert.doesNotMatch(
    JSON.stringify(args),
    /CRON_SENTINEL|Authorization|https:/u
  );
  const config = readFileSync(f.stdin, 'utf-8');
  assert.match(
    config,
    /url = "https:\/\/mercurial\.lepetitsaintthomas\.com\/api\/cron\/mailboxes"/u
  );
  assert.ok(config.includes(`header = "Authorization: Bearer ${secret}"`));
  assert.deepEqual(readdirSync(f.directory).toSorted(), [
    'args.json',
    'curl',
    'runtime.env',
    'stdin',
  ]);
});

test('host sync follows durable progress until a later batch is quiescent', (t) => {
  const f = fixture(t);
  const result = f.run({
    FAKE_RESPONSES: JSON.stringify([
      continued,
      { ...continued, progressed: 5 },
      { ...idle, progressed: 2 },
    ]),
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.calls().length, 3);
  assert.match(result.stdout, /completed/u);
  assert.doesNotMatch(result.stdout + result.stderr, /CRON_SENTINEL|private-/u);
});

test('host sync continues to a deferred mailbox after an earlier mailbox makes progress', (t) => {
  const f = fixture(t);
  const result = f.run({
    FAKE_RESPONSES: JSON.stringify([
      { ...idle, deferred: 1, progressed: 2 },
      idle,
    ]),
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.calls().length, 2);
});

test('successful continuations stop at three host calls and leave catch-up to the timer', (t) => {
  const f = fixture(t);
  const result = f.run({ FAKE_RESPONSES: JSON.stringify([continued]) });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.calls().length, 3);
  assert.match(result.stdout, /continue on the timer/u);
});

test('the service startup deadline covers its lock wait and every bounded continuation', (t) => {
  const f = fixture(t);
  const result = f.run({ FAKE_RESPONSES: JSON.stringify([continued]) });
  assert.equal(result.status, 0, result.stderr);
  const service = unitFields('lpst-mercurial-mailboxes.service');
  const lockSeconds = Number(
    /--timeout (?<seconds>\d+)/u.exec(service.ExecStart)?.groups.seconds
  );
  assert.ok(Number.isFinite(lockSeconds) && lockSeconds > 0);
  const requestSeconds = f
    .calls()
    .reduce(
      (total, args) =>
        total + Number(args[args.indexOf('--max-time') + 1]) + 20,
      0
    );
  assert.ok(
    durationSeconds(service.TimeoutStartSec) > lockSeconds + requestSeconds,
    'service must leave time for all three curl subprocesses after acquiring the shared lock'
  );
});

test('one repeatable service resumes within five minutes after deactivation', () => {
  const timer = unitFields('lpst-mercurial-mailboxes.timer');
  const service = unitFields('lpst-mercurial-mailboxes.service');
  assert.equal(timer.Unit, 'lpst-mercurial-mailboxes.service');
  const resumptionSeconds = durationSeconds(timer.OnUnitInactiveSec);
  assert.ok(resumptionSeconds > 0 && resumptionSeconds <= 300);
  const bootSeconds = durationSeconds(timer.OnBootSec);
  assert.ok(bootSeconds > 0 && bootSeconds <= 300);
  assert.equal(service.Type, 'oneshot');
  assert.ok(!service.RemainAfterExit || service.RemainAfterExit === 'false');
  assert.equal(timer.Persistent, 'true');
});

for (const [name, response] of [
  ['provider suspension', { ...continued, progressed: 0 }],
  ['leased or backed-off tasks', { ...continued, progressed: 0 }],
  ['deferred mailboxes', { ...idle, attempted: 0, completed: 0, deferred: 1 }],
  [
    'older cron without progress counts',
    { ...continued, progressed: undefined },
  ],
]) {
  test(`${name} stops immediate continuation without declaring quiescence`, (t) => {
    const f = fixture(t);
    const result = f.run({ FAKE_RESPONSES: JSON.stringify([response]) });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(f.calls().length, 1);
    assert.match(result.stdout, /waiting for the next timer run/u);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /CRON_SENTINEL|private-/u
    );
  });
}

test('a failure in a later continuation fails the service without further calls or private output', (t) => {
  const f = fixture(t);
  const result = f.run({
    FAKE_RESPONSES: JSON.stringify([
      continued,
      { ...idle, completed: 0, failed: 1, ok: false },
      idle,
    ]),
  });
  assert.equal(result.status, 1);
  assert.equal(f.calls().length, 2);
  assert.doesNotMatch(result.stdout + result.stderr, /CRON_SENTINEL|private-/u);
});

for (const [name, overrides] of [
  [
    'partial synchronization',
    { FAKE_RESPONSE: '{"ok":false,"private":"private-response"}' },
  ],
  ['truthy non-boolean success', { FAKE_RESPONSE: '{"ok":"true"}' }],
  ['malformed JSON', { FAKE_RESPONSE: 'private-response' }],
  ['non-object JSON', { FAKE_RESPONSE: '[]' }],
  ['HTTP redirect', { FAKE_STATUS: '307' }],
  ['transport failure', { FAKE_EXIT: '22' }],
  [
    'failure inconsistent with success',
    { FAKE_RESPONSE: JSON.stringify({ ...idle, completed: 0, failed: 1 }) },
  ],
  [
    'negative continuation count',
    { FAKE_RESPONSE: JSON.stringify({ ...idle, continued: -1 }) },
  ],
  [
    'boolean deferred count',
    { FAKE_RESPONSE: JSON.stringify({ ...idle, deferred: true }) },
  ],
  [
    'fractional progress count',
    { FAKE_RESPONSE: JSON.stringify({ ...continued, progressed: 0.5 }) },
  ],
  [
    'missing continuation count',
    { FAKE_RESPONSE: JSON.stringify({ ...idle, continued: undefined }) },
  ],
  [
    'inconsistent mailbox totals',
    { FAKE_RESPONSE: JSON.stringify({ ...idle, completed: 0 }) },
  ],
]) {
  test(`${name} fails host sync without printing private transport data`, (t) => {
    const f = fixture(t);
    const result = f.run(overrides);
    assert.equal(result.status, 1);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /CRON_SENTINEL|private-response|private-transport-error/u
    );
    assert.deepEqual(readdirSync(f.directory).toSorted(), [
      'args.json',
      'curl',
      'runtime.env',
      'stdin',
    ]);
  });
}

for (const [name, value] of [
  ['missing', 'IGNORED_VALUE=private-unrelated\n'],
  ['too short', 'GMAIL_CRON_SECRET=short\n'],
  ['injected', 'GMAIL_CRON_SECRET=invalid"header\n'],
  ['duplicate', `GMAIL_CRON_SECRET=${secret}\nGMAIL_CRON_SECRET=${secret}\n`],
]) {
  test(`${name} cron credential fails before transport`, (t) => {
    const f = fixture(t);
    writeFileSync(f.environment, value);
    const result = f.run();
    assert.equal(result.status, 1);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /CRON_SENTINEL|private-unrelated|invalid"header/u
    );
    assert.deepEqual(readdirSync(f.directory).toSorted(), [
      'curl',
      'runtime.env',
    ]);
  });
}
