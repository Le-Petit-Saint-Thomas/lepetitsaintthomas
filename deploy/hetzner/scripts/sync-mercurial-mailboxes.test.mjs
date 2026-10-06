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
Path(os.environ['FIXTURE_ARGS']).write_text(json.dumps(sys.argv[1:]))
Path(os.environ['FIXTURE_STDIN']).write_text(sys.stdin.read())
arguments=sys.argv[1:]
response=Path(arguments[arguments.index('--output')+1])
response.write_text(os.environ.get('FAKE_RESPONSE','{"ok":true,"private":"private-response"}'))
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
  return { args, directory, environment, run, stdin };
};

test('host sync reads the runtime credential as data and sends it only through curl stdin', (t) => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(
    result.stdout + result.stderr,
    /CRON_SENTINEL|private-response|private-transport-error|private-unrelated/u
  );
  const args = JSON.parse(readFileSync(f.args, 'utf-8'));
  assert.equal(args[0], '--disable');
  assert.ok(args.includes('--fail'));
  assert.equal(args[args.indexOf('--connect-timeout') + 1], '10');
  assert.equal(args[args.indexOf('--max-time') + 1], '270');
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
