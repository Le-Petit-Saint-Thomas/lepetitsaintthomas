import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  cpSync,
  rmSync,
  chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const { join } = nodePath;

const pulse = new URL('push-host-health.sh', import.meta.url).pathname;

test(
  'real production health thresholds yield private DOWN pulses',
  { timeout: 90_000 },
  () => {
    const root = mkdtempSync(join(tmpdir(), 'kuma-checker-'));
    chmodSync(root, 0o777);
    const bin = join(root, 'bin');
    mkdirSync(bin);
    mkdirSync(join(root, 'state'));
    mkdirSync(join(root, 'scripts'));
    cpSync(
      new URL('../../hetzner/scripts/check-host.sh', import.meta.url),
      join(root, 'scripts/check-host.sh')
    );
    cpSync(
      new URL('../../hetzner/scripts/check-service.sh', import.meta.url),
      join(root, 'scripts/check-service.sh')
    );
    const wrapper = join(root, 'checker');
    writeFileSync(
      wrapper,
      '#!/bin/bash\nif [[ ${SLOW_CHECK:-0} == 1 ]]; then sleep 65; fi\nexec bash "$LPST_ROOT/scripts/check-host.sh"\n',
      { mode: 0o755 }
    );
    writeFileSync(
      join(bin, 'df'),
      '#!/bin/bash\nprintf "Use%%\\n%s%%\\n" "${DISK_USAGE:-20}"\n',
      {
        mode: 0o755,
      }
    );
    writeFileSync(
      join(bin, 'curl'),
      '#!/bin/bash\nif [[ "$*" == *"--config -"* ]]; then cat > "$RECORD"; echo \'{"ok":true}\'; elif [[ "$*" == *"blocked-dates"* ]]; then printf "%s" "${DATABASE_STATUS:-200}"; elif [[ "$*" == *"/health"* ]]; then printf "%s" "${APP_STATUS:-200}"; else printf "200"; fi\n',
      { mode: 0o755 }
    );

    const env = {
      ...process.env,
      LPST_MONITORING_CHECKER: wrapper,
      LPST_MONITORING_PUSH_URL:
        'https://monitoring.lepetitsaintthomas.com/api/push/PUSH_TOKEN_SENTINEL01',
      LPST_ROOT: root,
      PATH: `${bin}:${process.env.PATH}`,
      RECORD: join(root, 'request'),
    };

    const marker = join(root, 'state/last-backup-success');

    const run = (extra = {}) =>
      spawnSync('runuser', ['-u', 'nobody', '--', 'bash', pulse], {
        encoding: 'utf-8',
        env: { ...env, ...extra },
        timeout: 75_000,
      });

    try {
      for (const { age, extra, status } of [
        { age: 10, extra: {}, status: 'up' },
        { age: 5401, extra: {}, status: 'down' },
        { age: -60, extra: {}, status: 'down' },
        { age: 10, extra: { DISK_USAGE: '85' }, status: 'down' },
        { age: 10, extra: { DATABASE_STATUS: '500' }, status: 'down' },
        { age: 10, extra: { APP_STATUS: '503' }, status: 'down' },
        { age: 10, extra: { SLOW_CHECK: '1' }, status: 'down' },
      ]) {
        writeFileSync(marker, String(Math.floor(Date.now() / 1000) - age));
        const result = run(extra);
        assert.equal(result.status, 0, result.stderr);
        assert.match(
          readFileSync(env.RECORD, 'utf-8'),
          new RegExp(`status=${status}`, 'u')
        );
        assert.doesNotMatch(
          result.stdout + result.stderr,
          /PUSH_TOKEN_SENTINEL/u
        );
      }
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  }
);
