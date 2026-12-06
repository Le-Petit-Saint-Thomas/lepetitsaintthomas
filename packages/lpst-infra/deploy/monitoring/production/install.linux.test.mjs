import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  cpSync,
  chownSync,
  chmodSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const { join } = nodePath;

const source = new URL('./', import.meta.url).pathname;

test(
  'scoped root installation preserves existing helpers, obeys lock and verifies units',
  { timeout: 50_000 },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuma-installer-'));
    const stage = join(dir, 'stage');
    mkdirSync(stage, { mode: 0o700 });
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    const checkout = join(dir, 'checkout');
    mkdirSync(checkout, { mode: 0o700 });

    const files = [
      ['push-host-health.sh', `${source}push-host-health.sh`],
      [
        'lpst-monitoring-health.service',
        `${source}lpst-monitoring-health.service`,
      ],
      ['lpst-monitoring-health.timer', `${source}lpst-monitoring-health.timer`],
      [
        'check-host.sh',
        new URL('../../hetzner/scripts/check-host.sh', import.meta.url),
      ],
    ];

    for (const [name, original] of files) {
      const from = join(checkout, name);
      const to = join(stage, name);
      cpSync(original, from);
      // Reproduce a Linux checkout owned by the non-root runner. Node cpSync
      // preserves that UID and its mode, even when the copying process is root.
      chownSync(from, 1001, 1001);
      chmodSync(from, 0o664);
      cpSync(from, to);
      // Model the trusted remote payload writer, preserving the bytes while
      // giving its allowlisted copies secure ownership and permissions.
      chownSync(to, 0, 0);
      chmodSync(to, 0o644);
    }

    const input = join(dir, 'push.json');
    writeFileSync(
      input,
      JSON.stringify({
        pushUrl:
          'https://monitoring.lepetitsaintthomas.com/api/push/PUSH_TOKEN_SENTINEL01',
      }),
      { mode: 0o600 }
    );
    mkdirSync('/opt/lpst/scripts', { recursive: true });
    mkdirSync('/etc/systemd/system', { recursive: true });

    const existing = [
      '/opt/lpst/scripts/deploy-service.sh',
      '/opt/lpst/scripts/install-config.sh',
      '/etc/systemd/system/lpst-backup.timer',
    ];

    for (const path of existing) {
      writeFileSync(path, 'existing privileged content\n');
    }

    const original = existing.map((path) => readFileSync(path, 'utf-8'));
    writeFileSync(
      join(bin, 'systemctl'),
      '#!/bin/bash\necho "$*" >> "$RECORD"\nif [[ "$*" == "start lpst-monitoring-health.service" && ${PULSE_FAIL:-0} == 1 ]]; then exit 1; fi\n',
      { mode: 0o755 }
    );

    const env = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      RECORD: join(dir, 'systemctl'),
    };

    const run = (path = stage, mode = 'inactive', extra = {}) =>
      spawnSync('bash', [`${source}install.sh`, path, input, mode], {
        encoding: 'utf-8',
        env: { ...env, ...extra },
        timeout: 40_000,
      });

    try {
      symlinkSync(stage, join(dir, 'unsafe'));
      assert.notEqual(run(join(dir, 'unsafe')).status, 0);
      const checker = join(stage, 'check-host.sh');
      chownSync(checker, 1001, 1001);
      assert.notEqual(run().status, 0, 'foreign-owned input must be refused');
      chownSync(checker, 0, 0);
      chmodSync(checker, 0o664);
      assert.notEqual(run().status, 0, 'group-writable input must be refused');
      chmodSync(checker, 0o644);
      const first = run();
      assert.equal(first.status, 0, first.stderr);
      assert.equal(
        readFileSync('/usr/local/lib/lpst-monitoring/check-host.sh', 'utf-8'),
        readFileSync(
          new URL('../../hetzner/scripts/check-host.sh', import.meta.url),
          'utf-8'
        )
      );
      // Production installs a copy of the existing CI-streamed checker for the timer.
      cpSync(
        new URL('../../hetzner/scripts/check-service.sh', import.meta.url),
        '/opt/lpst/scripts/check-service.sh'
      );
      mkdirSync('/opt/lpst/state', { recursive: true });
      writeFileSync(
        '/opt/lpst/state/last-backup-success',
        String(Math.floor(Date.now() / 1000))
      );
      writeFileSync(
        join(bin, 'df'),
        '#!/bin/bash\nprintf "Use%%\\n20%%\\n"\n',
        { mode: 0o755 }
      );
      writeFileSync(
        join(bin, 'curl'),
        '#!/bin/bash\nif [[ "$*" == *"--config -"* ]]; then cat > "$PULSE_RECORD"; echo \'{"ok":true}\'; else printf 200; fi\n',
        { mode: 0o755 }
      );

      const pulse = spawnSync(
        'bash',
        ['/usr/local/lib/lpst-monitoring/push-host-health.sh'],
        {
          encoding: 'utf-8',
          env: {
            ...env,
            LPST_MONITORING_PUSH_URL: JSON.parse(readFileSync(input, 'utf-8'))
              .pushUrl,
            PULSE_RECORD: join(dir, 'pulse'),
          },
        }
      );

      assert.equal(pulse.status, 0, pulse.stderr);
      assert.match(readFileSync(join(dir, 'pulse'), 'utf-8'), /status=up/u);
      assert.deepEqual(
        existing.map((path) => readFileSync(path, 'utf-8')),
        original
      );
      assert.equal(
        statSync('/etc/lpst-monitoring/health.env').mode & 0o777,
        0o600
      );
      assert.doesNotMatch(
        first.stdout + first.stderr + readFileSync(env.RECORD, 'utf-8'),
        /PUSH_TOKEN_SENTINEL|compose/u
      );

      const units = spawnSync(
        'systemd-analyze',
        [
          'verify',
          '/etc/systemd/system/lpst-monitoring-health.service',
          '/etc/systemd/system/lpst-monitoring-health.timer',
        ],
        { encoding: 'utf-8' }
      );

      assert.equal(units.status, 0, units.stderr);
      writeFileSync(env.RECORD, '');
      assert.notEqual(run(stage, 'active', { PULSE_FAIL: '1' }).status, 0);
      assert.doesNotMatch(readFileSync(env.RECORD, 'utf-8'), /enable/u);

      const held = spawn('flock', [
        '/opt/lpst/deploy.lock',
        'bash',
        '-c',
        'echo locked; sleep 35',
      ]);

      await once(held.stdout, 'data');
      const blocked = run();
      assert.notEqual(blocked.status, 0);
      assert.match(blocked.stderr, /lock unavailable/u);
      held.kill();
      assert.deepEqual(
        existing.map((path) => readFileSync(path, 'utf-8')),
        original
      );
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  }
);
