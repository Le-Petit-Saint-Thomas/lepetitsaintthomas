import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

import { test } from 'vitest';

const launcher = path.resolve(import.meta.dirname, 'run-mercurial-codex.sh');
const fixture = (t) => {
  const root = mkdtempSync('/opt/lpst-codex-launch-');
  chmodSync(root, 0o755);
  for (const directory of ['runtime', 'control', 'status', 'shared', 'bin']) {
    mkdirSync(path.join(root, directory), { mode: 0o755 });
  }
  writeFileSync(
    path.join(root, 'runtime/config.json'),
    JSON.stringify({
      bindings: Array.from({ length: 2 }, () => ({
        establishmentId: 'existing-tenant',
        ownerUserId: 'existing-owner',
      })),
    }),
    { mode: 0o440 }
  );
  writeFileSync(
    path.join(root, 'runtime/compose.yaml'),
    'QUALIFIED_FIXED_COMPOSE'
  );
  const idleCheck = path.resolve(
    import.meta.dirname,
    'verify-mercurial-codex-idle.sh'
  );
  if (existsSync(idleCheck)) {
    copyFileSync(
      idleCheck,
      path.join(root, 'runtime/verify-mercurial-codex-idle.sh')
    );
    chmodSync(path.join(root, 'runtime/verify-mercurial-codex-idle.sh'), 0o755);
  }
  writeFileSync(
    path.join(root, 'shared/image-refs.env'),
    `MERCURIAL_IMAGE=lepetitsaintthomas/mercurial@sha256:${'a'.repeat(64)}\n`
  );
  writeFileSync(path.join(root, 'shared/compose.yaml'), 'fixture');
  writeFileSync(
    path.join(root, 'bin/docker'),
    `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$*" >> "$LPST_CODEX_ROOT/calls"
if [[ $1 == compose ]]; then
  trap 'exit 143' TERM
  if [[ \${BLOCK_BEFORE_CREATE:-} == true ]]; then printf 'started\\n'; while :; do /bin/sleep .1; done; fi
  touch "$LPST_CODEX_ROOT/worker-running"
  printf 'started\\n'
  [[ \${BLOCK_JOB:-} != true ]] || while :; do /bin/sleep .1; done
  rm -f "$LPST_CODEX_ROOT/worker-running"
  exit "\${EXIT_CODE:-0}"
elif [[ $1 == stop ]]; then
  [[ \${STOP_FAIL:-} != true ]] || exit 1
  rm -f "$LPST_CODEX_ROOT/worker-running"
  touch "$LPST_CODEX_ROOT/worker-stopped"
  printf 'stopped\\n'
elif [[ $1 == container ]]; then
  [[ \${STATE_FAIL:-} != true || ! -e $LPST_CODEX_ROOT/worker-running && ! -e $LPST_CODEX_ROOT/worker-stopped ]] || exit 1
  if [[ -f $LPST_CODEX_ROOT/worker-running ]]; then printf 'lpst-mercurial-codex-daily running\\n';
  elif [[ -f $LPST_CODEX_ROOT/worker-stopped ]]; then printf 'lpst-mercurial-codex-daily exited\\n'; fi
fi
`,
    { mode: 0o755 }
  );
  t.onTestFinished(() => rmSync(root, { force: true, recursive: true }));
  const env = {
    ...process.env,
    LPST_CODEX_ROOT: root,
    LPST_ROOT: path.join(root, 'shared'),
    PATH: `${root}/bin:${process.env.PATH}`,
  };
  const run = (overrides) =>
    spawn('bash', [launcher], { env: { ...env, ...overrides } });
  return { root, run };
};
test('fixed worker invocation uses only the installed image and bounds, without taking the deployment lock', async (t) => {
  const f = fixture(t);
  const process = f.run();
  let error = '';
  process.stderr.on('data', (v) => {
    error += v;
  });
  const [code] = await once(process, 'close');
  assert.equal(code, 0, error);
  const calls = readFileSync(path.join(f.root, 'calls'), 'utf-8');
  assert.match(calls, /--name lpst-mercurial-codex-daily/u);
  assert.match(
    calls,
    /daily --user existing-owner --establishment existing-tenant --downloads 50 --attempts 6 --seconds 7200/u
  );
  assert.doesNotMatch(calls, /auth.json|link_|OPENAI|deploy.lock/u);
});
test('subscription denial persists only a safe status for existing host monitoring', async (t) => {
  const f = fixture(t);
  const child = f.run({ EXIT_CODE: '3' });
  const [code] = await once(child, 'close');
  assert.equal(code, 3);
  const status = JSON.parse(
    readFileSync(path.join(f.root, 'status/last-run.json'), 'utf-8')
  );
  assert.equal(status.exitCode, 3);
  assert.ok(Number.isSafeInteger(status.completedAt));
  assert.deepEqual(Object.keys(status).toSorted(), ['completedAt', 'exitCode']);
});
test('termination stops the active container and releases the import lock before another run can begin', async (t) => {
  const f = fixture(t);
  const first = f.run({ BLOCK_JOB: 'true' });
  let error = '';
  first.stderr.on('data', (v) => {
    error += v;
  });
  const closed = once(first, 'close');
  try {
    const [ready] = await Promise.race([
      once(first.stdout, 'data'),
      closed.then(() => {
        throw new Error(error || 'worker did not start');
      }),
    ]);
    assert.match(ready.toString(), /started/u);
    first.kill('SIGTERM');
    const [code] = await closed;
    assert.equal(code, 143, error);
    assert.match(
      readFileSync(path.join(f.root, 'calls'), 'utf-8'),
      /stop --time 180 lpst-mercurial-codex-daily/u
    );
    const second = f.run();
    const [secondCode] = await once(second, 'close');
    assert.equal(secondCode, 0);
  } finally {
    first.kill('SIGKILL');
  }
});
for (const [label, overrides] of [
  [
    'failed stop with surviving worker',
    { BLOCK_JOB: 'true', STOP_FAIL: 'true' },
  ],
  ['unknown Docker state', { BLOCK_JOB: 'true', STATE_FAIL: 'true' }],
  [
    'cancellation during startup',
    { BLOCK_BEFORE_CREATE: 'true', STOP_FAIL: 'true' },
  ],
]) {
  test(`${label} retains a drain fence after the launcher exits`, async (t) => {
    const f = fixture(t);
    const first = f.run(overrides);
    const closed = once(first, 'close');
    try {
      await Promise.race([
        once(first.stdout, 'data'),
        closed.then(() => {
          throw new Error('worker did not reach controlled startup');
        }),
      ]);
      first.kill('SIGTERM');
      const [code] = await closed;
      assert.notEqual(code, 0);
      assert.ok(
        existsSync(path.join(f.root, 'control/drain-required')),
        'Unknown or running worker must retain the deployment fence'
      );
      const second = f.run();
      const [next] = await once(second, 'close');
      assert.notEqual(next, 0);
      assert.equal(
        readFileSync(path.join(f.root, 'calls'), 'utf-8')
          .split('\n')
          .filter((line) => line.startsWith('compose ')).length,
        1
      );
    } finally {
      first.kill('SIGKILL');
    }
  });
}
