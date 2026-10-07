import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const root = nodePath.resolve(import.meta.dirname, '../..');
const { parse } = createRequire(nodePath.join(root, 'infra/package.json'))(
  'yaml'
);
const workflow = parse(
  readFileSync(
    nodePath.join(root, '.github/workflows/mercurial-mailboxes.yml'),
    'utf-8'
  )
);
const job = workflow.jobs.synchronize;
const [step] = job.steps;

test('mailbox schedule and manual runs require the explicit cutover guard on main', () => {
  assert.deepEqual(workflow.on.schedule, [{ cron: '0 3 * * *' }]);
  assert.ok(Object.hasOwn(workflow.on, 'workflow_dispatch'));
  assert.equal(workflow.on.push, undefined);
  assert.match(job.if, /github\.ref == 'refs\/heads\/main'/u);
  assert.match(job.if, /vars\.MERCURIAL_CRON_ENABLED == 'true'/u);
  assert.equal(job.environment, 'mercurial');
  assert.equal(job['timeout-minutes'], 10);
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.equal(
    step.env.MERCURIAL_CRON_SECRET,
    '${{ secrets.MERCURIAL_CRON_SECRET }}'
  );
  assert.match(step.run, /--config -/u);
  // Allow the application's 480-second automatic batch to finish and respond.
  assert.match(step.run, /--max-time 510/u);
  assert.doesNotMatch(step.run, /--location|--retry|set -x|\/api\/v2/u);
});

const fixture = (t) => {
  const directory = mkdtempSync(
    nodePath.join(tmpdir(), 'mercurial-cron-workflow-')
  );
  t.onTestFinished(() => rmSync(directory, { force: true, recursive: true }));
  const args = nodePath.join(directory, 'args');
  const stdin = nodePath.join(directory, 'stdin');
  writeFileSync(
    nodePath.join(directory, 'curl'),
    `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$@" > "$FIXTURE_ARGS"
cat > "$FIXTURE_STDIN"
[[ \${FAKE_CURL_FAILURE:-0} == 0 ]] || exit 22
response=
previous=
for arg in "$@"; do
  if [[ $previous == --output ]]; then response=$arg; fi
  previous=$arg
done
printf '{"ok":%s}' "\${FAKE_CRON_OK:-true}" > "$response"
printf '%s' "\${FAKE_CRON_STATUS:-200}"
`,
    { mode: 0o755 }
  );
  const run = (overrides = {}) =>
    spawnSync('bash', ['-e', '-o', 'pipefail', '-c', step.run], {
      encoding: 'utf-8',
      env: {
        ...process.env,
        FIXTURE_ARGS: args,
        FIXTURE_STDIN: stdin,
        MERCURIAL_CRON_SECRET: `CRON_SENTINEL_${'s'.repeat(40)}`,
        PATH: `${directory}:${process.env.PATH}`,
        ...overrides,
      },
      timeout: 5000,
    });
  return { args, run, stdin };
};

test('cron passes the bearer only through stdin, discards private response output and fails on partial work', (t) => {
  const f = fixture(t);
  const succeeded = f.run();
  assert.equal(succeeded.status, 0, succeeded.stderr);
  assert.doesNotMatch(succeeded.stdout + succeeded.stderr, /CRON_SENTINEL/u);
  assert.doesNotMatch(
    readFileSync(f.args, 'utf-8'),
    /CRON_SENTINEL|Authorization|https:/u
  );
  const args = readFileSync(f.args, 'utf-8').trim().split('\n');
  assert.equal(args[args.indexOf('--max-time') + 1], '510');
  assert.ok(
    Number(args[args.indexOf('--max-time') + 1]) < job['timeout-minutes'] * 60
  );
  assert.match(
    readFileSync(f.stdin, 'utf-8'),
    /url = "https:\/\/mercurial\.lepetitsaintthomas\.com\/api\/cron\/mailboxes"/u
  );
  assert.match(
    readFileSync(f.stdin, 'utf-8'),
    /header = "Authorization: Bearer CRON_SENTINEL_/u
  );
  for (const overrides of [
    { FAKE_CRON_OK: 'false' },
    { FAKE_CRON_STATUS: '307' },
    { FAKE_CURL_FAILURE: '1' },
    { MERCURIAL_CRON_SECRET: 'invalid"\nheader = "x"' },
  ]) {
    const failed = f.run(overrides);
    assert.notEqual(failed.status, 0);
    assert.doesNotMatch(failed.stdout + failed.stderr, /CRON_SENTINEL/u);
  }
});
