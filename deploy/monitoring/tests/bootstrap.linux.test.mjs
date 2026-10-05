import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const { join } = nodePath;

const require = createRequire(
  new URL('../../../infra/package.json', import.meta.url)
);
const { parse } = require('yaml');
const route = () =>
  fetch('http://127.0.0.1/', { headers: { connection: 'close' } });
test('fresh socket-activated SSH bootstrap completes and replaces Caddy package default routing', async () => {
  assert.equal(process.env.LPST_MONITORING_LINUX_FIXTURE, '1');
  assert.equal(existsSync('/.dockerenv'), true);
  const dir = mkdtempSync(join(tmpdir(), 'kuma-bootstrap-'));
  const bin = join(dir, 'bin');
  const config = join(dir, 'Caddyfile');
  const initial = join(dir, 'initial.Caddyfile');
  mkdirSync(bin);
  spawnSync('ssh-keygen', ['-A']);
  rmSync('/run/sshd', { force: true, recursive: true });
  const missing = spawnSync('/usr/sbin/sshd', ['-t'], { encoding: 'utf-8' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /Missing privilege separation directory/u);
  writeFileSync(initial, ':80 {\n respond "package default" 200\n}\n');
  const caddy = spawn(
    'caddy',
    ['run', '--config', initial, '--adapter', 'caddyfile'],
    {
      env: { ...process.env, XDG_CONFIG_HOME: dir, XDG_DATA_HOME: dir },
      stdio: 'ignore',
    }
  );
  const closed = once(caddy, 'close');

  try {
    for (let n = 0; n < 50; n += 1) {
      try {
        const routeResponse1 = await route();
        if (routeResponse1.status === 200) {
          break;
        }
      } catch {
        // The fixture can be unavailable during startup; retry until the bounded deadline.
      }
      await delay(100);
    }
    const routeResponse2 = await route();
    assert.equal(routeResponse2.status, 200);
    const stubs = {
      'apt-get': '#!/bin/sh\nexit 0\n',
      curl: '#!/bin/bash\nwhile (( $# )); do if [[ $1 == -o ]]; then echo fixture > "$2"; exit 0; fi; shift; done\nexit 1\n',
      dpkg: '#!/bin/sh\necho amd64\n',
      gpg: '#!/bin/bash\nwhile (( $# )); do if [[ $1 == -o ]]; then echo fixture > "$2"; exit 0; fi; shift; done\nexit 1\n',
      systemctl:
        '#!/bin/bash\necho "$*" >> "$CALLS"\nif [[ $1 == reload && $2 == caddy ]]; then exec /usr/bin/caddy reload --config "$CONFIGFILE" --adapter caddyfile; fi\nexit 0\n',
      tee: '#!/bin/sh\ncat > "$FINGERPRINT"\ncat "$FINGERPRINT"\n',
    };
    for (const [name, body] of Object.entries(stubs)) {
      writeFileSync(join(bin, name), body, { mode: 0o755 });
    }
    const template = parse(
      readFileSync(
        new URL('../../../infra/monitoring-cloud-init.yaml', import.meta.url),
        'utf-8'
      )
    );
    const body = template.write_files
      .find((file) => file.path === '/usr/local/sbin/lpst-monitoring-bootstrap')
      .content.replaceAll('/etc/caddy/Caddyfile', config)
      .replaceAll('/opt/lpst-monitoring', join(dir, 'root'))
      .replaceAll('/var/lib/lpst-monitoring', join(dir, 'state'));
    const script = join(dir, 'bootstrap.sh');
    writeFileSync(script, body);
    const result = spawnSync('bash', [script], {
      encoding: 'utf-8',
      env: {
        ...process.env,
        CALLS: join(dir, 'calls'),
        CONFIGFILE: config,
        FINGERPRINT: join(dir, 'fingerprint'),
        PATH: `${bin}:${process.env.PATH}`,
      },
      timeout: 15_000,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(join(dir, 'state/bootstrap-complete')), true);
    assert.match(readFileSync(join(dir, 'fingerprint'), 'utf-8'), /SHA256:/u);
    const routeResponse3 = await route();
    assert.equal(routeResponse3.status, 503);
  } finally {
    caddy.kill();
    await closed;
    rmSync(dir, { force: true, recursive: true });
  }
});
