import assert from 'node:assert/strict';
import test from 'node:test';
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
import { join } from 'node:path';
const pulse = new URL('../production/push-host-health.sh', import.meta.url)
  .pathname;
test(
  'real production health thresholds yield private DOWN pulses',
  { timeout: 90000 },
  () => {
    const root = mkdtempSync(join(tmpdir(), 'kuma-checker-'));
    chmodSync(root, 0o777);
    const bin = join(root, 'bin');
    mkdirSync(bin);
    mkdirSync(join(root, 'state'));
    mkdirSync(join(root, 'scripts'));
    cpSync(
      new URL('../../hetzner/scripts/check-host.sh', import.meta.url),
      join(root, 'scripts/check-host.sh'),
    );
    cpSync(
      new URL('../../hetzner/scripts/check-service.sh', import.meta.url),
      join(root, 'scripts/check-service.sh'),
    );
    const wrapper = join(root, 'checker');
    writeFileSync(
      wrapper,
      '#!/bin/bash\nif [[ ${SLOW_CHECK:-0} == 1 ]]; then sleep 65; fi\nexec bash "$LPST_ROOT/scripts/check-host.sh"\n',
      { mode: 0o755 },
    );
    writeFileSync(
      join(bin, 'df'),
      '#!/bin/bash\nprintf "Use%%\\n%s%%\\n" "${DISK_USAGE:-20}"\n',
      { mode: 0o755 },
    );
    writeFileSync(
      join(bin, 'curl'),
      '#!/bin/bash\nif [[ "$*" == *"--config -"* ]]; then cat > "$RECORD"; echo \'{"ok":true}\'; elif [[ "$*" == *"blocked-dates"* ]]; then printf "%s" "${DATABASE_STATUS:-200}"; elif [[ "$*" == *"/health"* ]]; then printf "%s" "${APP_STATUS:-200}"; else printf "200"; fi\n',
      { mode: 0o755 },
    );
    const env = {
      ...process.env,
      PATH: bin + ':' + process.env.PATH,
      LPST_ROOT: root,
      LPST_MONITORING_CHECKER: wrapper,
      RECORD: join(root, 'request'),
      LPST_MONITORING_PUSH_URL:
        'https://monitoring.lepetitsaintthomas.com/api/push/PUSH_TOKEN_SENTINEL01',
    };
    const marker = join(root, 'state/last-backup-success');
    const run = (extra = {}) =>
      spawnSync('runuser', ['-u', 'nobody', '--', 'bash', pulse], {
        env: { ...env, ...extra },
        encoding: 'utf8',
        timeout: 75000,
      });
    try {
      for (const [age, extra, status] of [
        [10, {}, 'up'],
        [5401, {}, 'down'],
        [-60, {}, 'down'],
        [10, { DISK_USAGE: '85' }, 'down'],
        [10, { DATABASE_STATUS: '500' }, 'down'],
        [10, { APP_STATUS: '503' }, 'down'],
        [10, { SLOW_CHECK: '1' }, 'down'],
      ]) {
        writeFileSync(marker, String(Math.floor(Date.now() / 1000) - age));
        const result = run(extra);
        assert.equal(result.status, 0, result.stderr);
        assert.match(
          readFileSync(env.RECORD, 'utf8'),
          new RegExp('status=' + status),
        );
        assert.doesNotMatch(
          result.stdout + result.stderr,
          /PUSH_TOKEN_SENTINEL/,
        );
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
