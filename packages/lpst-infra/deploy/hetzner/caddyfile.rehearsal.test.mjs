import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, chown, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { test } from 'vitest';

const runtime = import.meta.dirname;

const runbook = fileURLToPath(
  new URL('../../../../docs/operations/hetzner-migration.md', import.meta.url)
);

const publicRequest = (port, method, pathname) =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        headers: { Host: 'api.lepetitsaintthomas.com' },
        host: '127.0.0.1',
        method,
        path: pathname,
        port,
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      }
    );

    req.on('error', reject);
    req.setTimeout(1000, () =>
      req.destroy(new Error('Caddy request timed out'))
    );
    req.end();
  });

test('rehearsal Caddy blocks public writes while loopback backend reads remain available', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-rehearsal-'));
  const cleanupProcesses = { backend: null, caddy: null };
  t.onTestFinished(async () => {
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
  const source = await readFile(runbook, 'utf-8');

  const guard = source.match(
    /<<'JS_REHEARSAL'\n(?<script>[\s\S]*?)\nJS_REHEARSAL/u
  );

  if (guard?.groups) {
    // Execute the operator command, then exercise its real Caddy routing.
    const generated = spawnSync(
      process.execPath,
      ['--input-type=module', '-', `${runtime}/Caddyfile`, `${root}/Caddyfile`],
      { encoding: 'utf-8', input: guard.groups.script }
    );

    assert.equal(generated.status, 0, generated.stderr);
  } else {
    // The unguarded config workflow installs this file unchanged. This makes
    // the regression fail on a public write, rather than missing prose.
    await writeFile(
      `${root}/Caddyfile`,
      await readFile(`${runtime}/Caddyfile`)
    );
  }

  const adapted = spawnSync(
    'caddy',
    ['adapt', '--config', `${root}/Caddyfile`, '--adapter', 'caddyfile'],
    { encoding: 'utf-8' }
  );

  assert.equal(adapted.status, 0, adapted.stderr);
  const { servers } = JSON.parse(adapted.stdout).apps.http;

  const route = Object.values(servers)
    .flatMap((server) => server.routes)
    .find((candidate) =>
      candidate.match?.some((match) =>
        match.host?.includes('api.lepetitsaintthomas.com')
      )
    );

  assert.ok(route, 'API hostname route is required');
  let writes = 0;

  const backend = createServer((req, res) => {
    if (req.method === 'POST') {
      writes += 1;
    }

    res.writeHead(200);
    res.end('synthetic database read');
  });

  cleanupProcesses.backend = backend;
  await new Promise((resolve) => {
    backend.listen(0, '127.0.0.1', resolve);
  });
  const backendAddress = `127.0.0.1:${backend.address().port}`;

  // Caddy adapt returns raw JSON; descend only into objects before replacing backend dial addresses.
  const replaceBackend = (node) => {
    if (!node || typeof node !== 'object') {
      return;
    }

    if (node.handler === 'reverse_proxy') {
      node.upstreams = [{ dial: backendAddress }];
    }

    for (const value of Object.values(node)) {
      replaceBackend(value);
    }
  };

  replaceBackend(route);

  // Isolate the actual API route on a private ephemeral listener. No external
  // TLS, production ports, customer data or mocked Caddy are involved.
  const config = {
    admin: { disabled: true },
    apps: {
      http: {
        servers: {
          rehearsal: {
            automatic_https: { disable: true },
            listen: ['127.0.0.1:0'],
            routes: [route],
          },
        },
      },
    },
  };

  // Choose a free port so Node can address Caddy's otherwise anonymous listener.
  const reserve = createServer();
  await new Promise((resolve) => {
    reserve.listen(0, '127.0.0.1', resolve);
  });
  const { port } = reserve.address();
  await new Promise((resolve) => {
    reserve.close(resolve);
  });
  config.apps.http.servers.rehearsal.listen = [`127.0.0.1:${port}`];
  await writeFile(`${root}/caddy.json`, JSON.stringify(config), {
    mode: 0o644,
  });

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
      await publicRequest(port, 'GET', '/health');
      ready = true;
      break;
    } catch {
      assert.equal(caddy.exitCode, null, diagnostics);
      await delay(20);
    }
  }

  assert.ok(ready, diagnostics);
  const publicStatus = await publicRequest(port, 'POST', '/booking');
  assert.equal(
    publicStatus,
    503,
    `public rehearsal writes must stay in maintenance (backend writes: ${writes})`
  );
  assert.equal(writes, 0, 'public request must never reach the backend');

  const localRead = await fetch(`http://${backendAddress}/health`, {
    signal: AbortSignal.timeout(1000),
  });

  assert.equal(localRead.status, 200);
  assert.equal(await localRead.text(), 'synthetic database read');
});
