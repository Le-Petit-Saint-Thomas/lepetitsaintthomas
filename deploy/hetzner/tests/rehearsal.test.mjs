import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, chown, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runtime = fileURLToPath(new URL('../', import.meta.url));
const runbook = fileURLToPath(new URL('../../../docs/operations/hetzner-migration.md', import.meta.url));

const publicRequest = (port, method, pathname) => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path: pathname, method,
    headers: { Host: 'api.lepetitsaintthomas.com' } }, res => {
    res.resume();
    res.on('end', () => resolve(res.statusCode));
  });
  req.on('error', reject);
  req.setTimeout(1000, () => req.destroy(new Error('Caddy request timed out')));
  req.end();
});

test('rehearsal Caddy blocks public writes while loopback backend reads remain available', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-rehearsal-'));
  let backend, caddy;
  t.after(async () => {
    if (caddy && caddy.exitCode === null) {
      const closed = once(caddy, 'close');
      caddy.kill();
      await closed;
    }
    if (backend) await new Promise(resolve => backend.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  const uid = Number(spawnSync('id', ['-u', 'caddy'], { encoding: 'utf8' }).stdout.trim());
  const gid = Number(spawnSync('id', ['-g', 'caddy'], { encoding: 'utf8' }).stdout.trim());
  assert.ok(Number.isInteger(uid) && uid > 0, 'run in the Linux Caddy fixture');
  await chown(root, uid, gid);
  const source = await readFile(runbook, 'utf8');
  const guard = source.match(/<<'JS_REHEARSAL'\n([\s\S]*?)\nJS_REHEARSAL/);
  if (guard) {
    // Execute the operator command, then exercise its real Caddy routing.
    const generated = spawnSync(process.execPath, ['--input-type=module', '-',
      `${runtime}/Caddyfile`, `${root}/Caddyfile`], { input: guard[1], encoding: 'utf8' });
    assert.equal(generated.status, 0, generated.stderr);
  } else {
    // The unguarded config workflow installs this file unchanged. This makes
    // the regression fail on a public write, rather than missing prose.
    await writeFile(`${root}/Caddyfile`, await readFile(`${runtime}/Caddyfile`));
  }
  const adapted = spawnSync('caddy', ['adapt', '--config', `${root}/Caddyfile`,
    '--adapter', 'caddyfile'], { encoding: 'utf8' });
  assert.equal(adapted.status, 0, adapted.stderr);
  const servers = JSON.parse(adapted.stdout).apps.http.servers;
  const route = Object.values(servers).flatMap(server => server.routes)
    .find(candidate => candidate.match?.some(match => match.host?.includes('api.lepetitsaintthomas.com')));
  assert.ok(route, 'API hostname route is required');
  let writes = 0;
  backend = createServer((req, res) => {
    if (req.method === 'POST') writes++;
    res.writeHead(200);
    res.end('synthetic database read');
  });
  await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
  const backendAddress = `127.0.0.1:${backend.address().port}`;
  const replaceBackend = node => {
    if (!node || typeof node !== 'object') return;
    if (node.handler === 'reverse_proxy') node.upstreams = [{ dial: backendAddress }];
    for (const value of Object.values(node)) replaceBackend(value);
  };
  replaceBackend(route);
  // Isolate the actual API route on a private ephemeral listener. No external
  // TLS, production ports, customer data or mocked Caddy are involved.
  const config = { admin: { disabled: true }, apps: { http: { servers: {
    rehearsal: { listen: ['127.0.0.1:0'], routes: [route], automatic_https: { disable: true } },
  } } } };
  // Choose a free port so Node can address Caddy's otherwise anonymous listener.
  const reserve = createServer();
  await new Promise(resolve => reserve.listen(0, '127.0.0.1', resolve));
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  config.apps.http.servers.rehearsal.listen = [`127.0.0.1:${port}`];
  await writeFile(`${root}/caddy.json`, JSON.stringify(config), { mode: 0o644 });
  caddy = spawn('caddy', ['run', '--config', `${root}/caddy.json`], {
    uid, gid, env: { ...process.env, HOME: root, XDG_DATA_HOME: root, XDG_CONFIG_HOME: root },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let diagnostics = '';
  caddy.stderr.on('data', data => diagnostics += data);
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      await publicRequest(port, 'GET', '/health');
      ready = true;
      break;
    } catch {
      assert.equal(caddy.exitCode, null, diagnostics);
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  assert.ok(ready, diagnostics);
  const publicStatus = await publicRequest(port, 'POST', '/booking');
  assert.equal(publicStatus, 503, `public rehearsal writes must stay in maintenance (backend writes: ${writes})`);
  assert.equal(writes, 0, 'public request must never reach the backend');
  const localRead = await fetch(`http://${backendAddress}/health`, { signal: AbortSignal.timeout(1000) });
  assert.equal(localRead.status, 200);
  assert.equal(await localRead.text(), 'synthetic database read');
});
