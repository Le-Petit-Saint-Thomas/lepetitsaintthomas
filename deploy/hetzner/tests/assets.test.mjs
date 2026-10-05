import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { chown, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const runtime = fileURLToPath(new URL('../', import.meta.url));
// The protocol and process APIs expose callbacks; Promise bridges preserve their completion and error events.
const assetRequest = (port, pathname, method = 'GET', headers = {}) =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        headers: {
          Connection: 'close',
          Host: 'assets.lepetitsaintthomas.com',
          ...headers,
        },
        host: '127.0.0.1',
        method,
        path: pathname,
        port,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () =>
          resolve({
            body: Buffer.concat(chunks).toString(),
            headers: res.headers,
            status: res.statusCode,
          })
        );
      }
    );
    req.on('error', reject);
    req.setTimeout(1500, () =>
      req.destroy(new Error('Asset request timed out'))
    );
    req.end();
  });

test('real Caddy exposes only read-only menu files and strips session headers on assets', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-assets-'));
  const cleanupProcesses = { backend: null, caddy: null };
  t.after(async () => {
    if (cleanupProcesses.caddy && cleanupProcesses.caddy.exitCode === null) {
      const closed = once(cleanupProcesses.caddy, 'close');
      cleanupProcesses.caddy.kill();
      await closed;
    }
    if (cleanupProcesses.backend) {
      await new Promise((resolve) => {
        cleanupProcesses.backend.close(resolve);
      });
    }
    await rm(root, { force: true, recursive: true });
  });
  const uid = Number(
    spawnSync('id', ['-u', 'caddy'], { encoding: 'utf-8' }).stdout.trim()
  );
  const gid = Number(
    spawnSync('id', ['-g', 'caddy'], { encoding: 'utf-8' }).stdout.trim()
  );
  assert.ok(Number.isInteger(uid) && uid > 0, 'run in the Linux Caddy fixture');
  await chown(root, uid, gid);
  const adapted = spawnSync(
    'caddy',
    ['adapt', '--config', `${runtime}/Caddyfile`, '--adapter', 'caddyfile'],
    { encoding: 'utf-8' }
  );
  assert.equal(adapted.status, 0, adapted.stderr);
  const route = Object.values(JSON.parse(adapted.stdout).apps.http.servers)
    .flatMap((server) => server.routes)
    .find((candidate) =>
      candidate.match?.some((match) =>
        match.host?.includes('assets.lepetitsaintthomas.com')
      )
    );
  assert.ok(route, 'asset hostname must have a real Caddy route');
  const forwarded = [];
  const backend = createServer((req, res) => {
    forwarded.push({
      authorization: req.headers.authorization,
      cookie: req.headers.cookie,
      method: req.method,
      url: req.url,
    });
    res.setHeader('Set-Cookie', 'fixture-session=true');
    res.end(req.url);
  });
  cleanupProcesses.backend = backend;
  await new Promise((resolve) => {
    backend.listen(0, '127.0.0.1', resolve);
  });
  // Caddy adapt returns raw JSON; descend only into objects before replacing backend dial addresses.
  const replaceBackend = (node) => {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (node.handler === 'reverse_proxy') {
      node.upstreams = [{ dial: `127.0.0.1:${backend.address().port}` }];
    }
    for (const value of Object.values(node)) {
      replaceBackend(value);
    }
  };
  replaceBackend(route);
  const reserve = createServer();
  await new Promise((resolve) => {
    reserve.listen(0, '127.0.0.1', resolve);
  });
  const { port } = reserve.address();
  await new Promise((resolve) => {
    reserve.close(resolve);
  });
  await writeFile(
    `${root}/caddy.json`,
    JSON.stringify({
      admin: { disabled: true },
      apps: {
        http: {
          servers: {
            assets: {
              automatic_https: { disable: true },
              listen: [`127.0.0.1:${port}`],
              routes: [route],
            },
          },
        },
      },
    })
  );
  const caddy = spawn('caddy', ['run', '--config', `${root}/caddy.json`], {
    env: {
      ...process.env,
      HOME: root,
      XDG_CONFIG_HOME: root,
      XDG_DATA_HOME: root,
    },
    gid,
    stdio: ['ignore', 'ignore', 'pipe'],
    uid,
  });
  cleanupProcesses.caddy = caddy;
  let diagnostics = '';
  caddy.stderr.on('data', (data) => (diagnostics += data));
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      await assetRequest(port, '/');
      ready = true;
      break;
    } catch {
      assert.equal(caddy.exitCode, null, diagnostics);
      await delay(20);
    }
  }
  assert.ok(ready, diagnostics);
  const encoded = '/menus/menu%20%C3%A9t%C3%A9%2520.pdf?download=1';
  const result = await assetRequest(port, encoded, 'GET', {
    Authorization: 'Bearer fixture',
    Cookie: 'fixture=private',
  });
  assert.equal(result.status, 200);
  assert.equal(
    result.body,
    '/menu/files/menus/menu%20%C3%A9t%C3%A9%2520.pdf?download=1'
  );
  assert.equal(result.headers['set-cookie'], undefined);
  assert.deepEqual(forwarded[0], {
    authorization: undefined,
    cookie: undefined,
    method: 'GET',
    url: '/menu/files/menus/menu%20%C3%A9t%C3%A9%2520.pdf?download=1',
  });
  for (const method of ['HEAD', 'OPTIONS']) {
    const assetResponse1 = await assetRequest(port, '/menus/menu.pdf', method);
    assert.equal(assetResponse1.status, 200);
    assert.equal(forwarded.at(-1).method, method);
  }
  const reads = forwarded.length;
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const assetResponse2 = await assetRequest(port, '/menus/menu.pdf', method);
    assert.equal(assetResponse2.status, 404);
  }
  for (const pathname of [
    '/auth',
    '/menu',
    '/booking',
    '/backups/database.dump.age',
  ]) {
    const assetResponse3 = await assetRequest(port, pathname);
    assert.equal(assetResponse3.status, 404);
  }
  assert.equal(
    forwarded.length,
    reads,
    'no rejected request may reach the backend'
  );
});
