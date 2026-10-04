import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
test('real Caddy access and upstream failures never expose a secret push path', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuma-proxy-'));
  const upstream = createServer((req, res) => res.end('{"ok":true}'));
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const upstreamPort = upstream.address().port;
  const reserve = createServer();
  await new Promise((resolve) => reserve.listen(0, '127.0.0.1', resolve));
  const port = reserve.address().port;
  await new Promise((resolve) => reserve.close(resolve));
  const access = join(dir, 'access.log');
  const text = readFileSync(
    new URL('../Caddyfile.template', import.meta.url),
    'utf8',
  )
    .replace(
      'monitoring.lepetitsaintthomas.com {',
      `http://127.0.0.1:${port} {\n  log {\n    output file ${access}\n  }`,
    )
    .replace('@@ROUTE@@', `reverse_proxy 127.0.0.1:${upstreamPort}`)
    .replace('{\n', '{\n  admin off\n');
  const file = join(dir, 'Caddyfile');
  writeFileSync(file, text);
  let diagnostics = '';
  const caddy = spawn(
    'caddy',
    ['run', '--config', file, '--adapter', 'caddyfile'],
    { env: { ...process.env, XDG_CONFIG_HOME: dir, XDG_DATA_HOME: dir } },
  );
  caddy.stdout.on('data', (b) => (diagnostics += b));
  caddy.stderr.on('data', (b) => (diagnostics += b));
  try {
    let ready = false;
    for (let n = 0; n < 50; n++) {
      try {
        if ((await fetch(`http://127.0.0.1:${port}/`)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, diagnostics);
    const url = `http://127.0.0.1:${port}/api/push/PUSH_TOKEN_SENTINEL01?status=up&msg=SECRET_QUERY_SENTINEL`;
    assert.equal((await fetch(url)).status, 200);
    await new Promise((resolve) => upstream.close(resolve));
    assert.equal((await fetch(url)).status, 502);
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.doesNotMatch(
      diagnostics + (existsSync(access) ? readFileSync(access, 'utf8') : ''),
      /PUSH_TOKEN_SENTINEL|SECRET_QUERY_SENTINEL/,
    );
  } finally {
    caddy.kill();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
