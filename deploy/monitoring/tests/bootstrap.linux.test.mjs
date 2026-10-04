import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const require = createRequire(new URL('../../../infra/package.json', import.meta.url));
const { parse } = require('yaml');
test('fresh socket-activated SSH bootstrap completes and replaces Caddy package default routing', async () => {
  assert.equal(process.env.LPST_MONITORING_LINUX_FIXTURE, '1');
  assert.equal(existsSync('/.dockerenv'), true);
  const dir = mkdtempSync(join(tmpdir(), 'kuma-bootstrap-'));
  const bin = join(dir, 'bin'), config = join(dir, 'Caddyfile'), initial = join(dir, 'initial.Caddyfile');
  mkdirSync(bin);
  spawnSync('ssh-keygen', ['-A']);
  rmSync('/run/sshd', { recursive: true, force: true });
  const missing = spawnSync('/usr/sbin/sshd', ['-t'], { encoding: 'utf8' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /Missing privilege separation directory/);
  writeFileSync(initial, ':80 {\n respond "package default" 200\n}\n');
  const caddy = spawn('caddy', ['run', '--config', initial, '--adapter', 'caddyfile'], {
    stdio: 'ignore', env: { ...process.env, XDG_DATA_HOME: dir, XDG_CONFIG_HOME: dir },
  });
  const closed = once(caddy, 'close');
  const route = () => fetch('http://127.0.0.1/', { headers: { connection: 'close' } });
  try {
    for (let n = 0; n < 50; n++) {
      try { if ((await route()).status === 200) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal((await route()).status, 200);
    const stubs = {
      dpkg: '#!/bin/sh\necho amd64\n',
      curl: '#!/bin/bash\nwhile (( $# )); do if [[ $1 == -o ]]; then echo fixture > "$2"; exit 0; fi; shift; done\nexit 1\n',
      gpg: '#!/bin/bash\nwhile (( $# )); do if [[ $1 == -o ]]; then echo fixture > "$2"; exit 0; fi; shift; done\nexit 1\n',
      'apt-get': '#!/bin/sh\nexit 0\n',
      tee: '#!/bin/sh\ncat > "$FINGERPRINT"\ncat "$FINGERPRINT"\n',
      systemctl: '#!/bin/bash\necho "$*" >> "$CALLS"\nif [[ $1 == reload && $2 == caddy ]]; then exec /usr/bin/caddy reload --config "$CONFIGFILE" --adapter caddyfile; fi\nexit 0\n',
    };
    for (const [name, body] of Object.entries(stubs)) writeFileSync(join(bin, name), body, { mode: 0o755 });
    const template = parse(readFileSync(new URL('../../../infra/monitoring-cloud-init.yaml', import.meta.url), 'utf8'));
    const body = template.write_files.find(file => file.path === '/usr/local/sbin/lpst-monitoring-bootstrap').content
      .replaceAll('/etc/caddy/Caddyfile', config)
      .replaceAll('/opt/lpst-monitoring', join(dir, 'root'))
      .replaceAll('/var/lib/lpst-monitoring', join(dir, 'state'));
    const script = join(dir, 'bootstrap.sh');
    writeFileSync(script, body);
    const result = spawnSync('bash', [script], { encoding: 'utf8', timeout: 15000, env: {
      ...process.env, PATH: bin + ':' + process.env.PATH, CONFIGFILE: config,
      CALLS: join(dir, 'calls'), FINGERPRINT: join(dir, 'fingerprint'),
    } });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(join(dir, 'state/bootstrap-complete')), true);
    assert.match(readFileSync(join(dir, 'fingerprint'), 'utf8'), /SHA256:/);
    assert.equal((await route()).status, 503);
  } finally { caddy.kill(); await closed; rmSync(dir, { recursive: true, force: true }); }
});
