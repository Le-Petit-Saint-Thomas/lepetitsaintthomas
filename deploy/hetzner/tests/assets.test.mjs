import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { chown, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runtime = fileURLToPath(new URL('../', import.meta.url));
const assetRequest = (port, pathname, method = 'GET', headers = {}) => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path: pathname, method,
    headers: { Host: 'assets.lepetitsaintthomas.com', Connection: 'close', ...headers } }, res => {
    const chunks = [];
    res.on('data', chunk => chunks.push(chunk));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
  });
  req.on('error', reject);
  req.setTimeout(1500, () => req.destroy(new Error('Asset request timed out')));
  req.end();
});

test('real Caddy exposes only read-only menu files and strips session headers on assets', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-assets-'));
  let backend, caddy;
  t.after(async () => {
    if (caddy && caddy.exitCode === null) {
      const closed = once(caddy, 'close'); caddy.kill(); await closed;
    }
    if (backend) await new Promise(resolve => backend.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  const uid = Number(spawnSync('id', ['-u', 'caddy'], { encoding: 'utf8' }).stdout.trim());
  const gid = Number(spawnSync('id', ['-g', 'caddy'], { encoding: 'utf8' }).stdout.trim());
  assert.ok(Number.isInteger(uid) && uid > 0, 'run in the Linux Caddy fixture');
  await chown(root, uid, gid);
  const adapted = spawnSync('caddy', ['adapt', '--config', `${runtime}/Caddyfile`, '--adapter', 'caddyfile'], { encoding: 'utf8' });
  assert.equal(adapted.status, 0, adapted.stderr);
  const route = Object.values(JSON.parse(adapted.stdout).apps.http.servers)
    .flatMap(server => server.routes)
    .find(candidate => candidate.match?.some(match => match.host?.includes('assets.lepetitsaintthomas.com')));
  assert.ok(route, 'asset hostname must have a real Caddy route');
  const forwarded = [];
  backend = createServer((req, res) => {
    forwarded.push({ method: req.method, url: req.url, cookie: req.headers.cookie, authorization: req.headers.authorization });
    res.setHeader('Set-Cookie', 'fixture-session=true');
    res.end(req.url);
  });
  await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
  const replaceBackend = node => {
    if (!node || typeof node !== 'object') return;
    if (node.handler === 'reverse_proxy') node.upstreams = [{ dial: `127.0.0.1:${backend.address().port}` }];
    for (const value of Object.values(node)) replaceBackend(value);
  };
  replaceBackend(route);
  const reserve = createServer();
  await new Promise(resolve => reserve.listen(0, '127.0.0.1', resolve));
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  await writeFile(`${root}/caddy.json`, JSON.stringify({ admin: { disabled: true }, apps: { http: { servers: {
    assets: { listen: [`127.0.0.1:${port}`], routes: [route], automatic_https: { disable: true } },
  } } } }));
  caddy = spawn('caddy', ['run', '--config', `${root}/caddy.json`], {
    uid, gid, env: { ...process.env, HOME: root, XDG_DATA_HOME: root, XDG_CONFIG_HOME: root },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let diagnostics = '';
  caddy.stderr.on('data', data => diagnostics += data);
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    try { await assetRequest(port, '/'); ready = true; break; }
    catch { assert.equal(caddy.exitCode, null, diagnostics); await new Promise(resolve => setTimeout(resolve, 20)); }
  }
  assert.ok(ready, diagnostics);
  const encoded = '/menus/menu%20%C3%A9t%C3%A9%2520.pdf?download=1';
  const result = await assetRequest(port, encoded, 'GET', { Cookie: 'fixture=private', Authorization: 'Bearer fixture' });
  assert.equal(result.status, 200);
  assert.equal(result.body, '/menu/files/menus/menu%20%C3%A9t%C3%A9%2520.pdf?download=1');
  assert.equal(result.headers['set-cookie'], undefined);
  assert.deepEqual(forwarded[0], {
    method: 'GET', url: '/menu/files/menus/menu%20%C3%A9t%C3%A9%2520.pdf?download=1',
    cookie: undefined, authorization: undefined,
  });
  for (const method of ['HEAD', 'OPTIONS']) {
    assert.equal((await assetRequest(port, '/menus/menu.pdf', method)).status, 200);
    assert.equal(forwarded.at(-1).method, method);
  }
  const reads = forwarded.length;
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal((await assetRequest(port, '/menus/menu.pdf', method)).status, 404);
  }
  for (const pathname of ['/auth', '/menu', '/booking', '/backups/database.dump.age']) {
    assert.equal((await assetRequest(port, pathname)).status, 404);
  }
  assert.equal(forwarded.length, reads, 'no rejected request may reach the backend');
});
