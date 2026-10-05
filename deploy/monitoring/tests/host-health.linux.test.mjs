import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';
import test from 'node:test';

const { join } = nodePath;

const script = new URL('../production/push-host-health.sh', import.meta.url)
  .pathname;
test('host pulse reports checker failures and hides its secret from argv and diagnostics', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuma-pulse-'));
  chmodSync(dir, 0o777);
  const bin = join(dir, 'bin');
  mkdirSync(bin, { mode: 0o755 });
  const record = join(dir, 'calls');
  writeFileSync(
    join(bin, 'curl'),
    '#!/bin/bash\necho "$*" > "$RECORD.argv"\ncat > "$RECORD.stdin"\nif [[ $DELIVERY_FAIL == 1 ]]; then echo "upstream error PUSH_TOKEN_SENTINEL" >&2; exit 22; fi\nprintf "{\\"ok\\":true}"\n',
    { mode: 0o755 }
  );
  writeFileSync(
    join(dir, 'check'),
    '#!/bin/bash\necho "private diagnostic PUSH_TOKEN_SENTINEL" >&2\nexit "${CHECK_STATUS:-0}"\n',
    { mode: 0o755 }
  );
  const env = {
    ...process.env,
    LPST_MONITORING_CHECKER: join(dir, 'check'),
    LPST_MONITORING_PUSH_URL:
      'https://monitoring.lepetitsaintthomas.com/api/push/PUSH_TOKEN_SENTINEL01',
    PATH: `${bin}:${process.env.PATH}`,
    RECORD: record,
  };
  const run = (extra) =>
    spawnSync('runuser', ['-u', 'nobody', '--', 'bash', script], {
      encoding: 'utf-8',
      env: { ...env, ...extra },
    });
  try {
    const up = run({});
    assert.equal(up.status, 0, up.stderr);
    assert.match(readFileSync(`${record}.stdin`, 'utf-8'), /status=up/u);
    assert.doesNotMatch(
      readFileSync(record + '.argv', 'utf-8') + up.stderr + up.stdout,
      /PUSH_TOKEN_SENTINEL/u
    );
    const down = run({ CHECK_STATUS: '1' });
    assert.equal(down.status, 0, down.stderr);
    assert.match(readFileSync(`${record}.stdin`, 'utf-8'), /status=down/u);
    const failed = run({ DELIVERY_FAIL: '1' });
    assert.notEqual(failed.status, 0);
    assert.doesNotMatch(failed.stderr + failed.stdout, /PUSH_TOKEN_SENTINEL/u);
    const invalid = run({
      LPST_MONITORING_PUSH_URL: 'http://evil.invalid/api/push/SECRET',
    });
    assert.notEqual(invalid.status, 0);
    assert.doesNotMatch(invalid.stderr + invalid.stdout, /SECRET/u);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
