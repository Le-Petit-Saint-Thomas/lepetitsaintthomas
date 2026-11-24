import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const { join } = nodePath;

export const image =
  'louislam/uptime-kuma@sha256:22f93b4ee7d963be1222cbe198e024cf3eb8898b397bd0339e2ff4988797329e';

export const docker = (...args) => {
  const r = spawnSync('docker', args, {
    encoding: 'utf-8',
    maxBuffer: 4 * 1024 * 1024,
    timeout: 120_000,
  });

  if (r.status !== 0) {
    throw new Error(`Docker fixture failed: ${r.stderr}`);
  }

  return r.stdout.trim();
};

export const startKumaFixture = async ({ volume } = {}) => {
  const id = `lpst-kuma-test-${randomUUID()}`;
  const root = mkdtempSync(join(tmpdir(), 'lpst-kuma-test-'));
  const network = docker('network', 'create', '--internal', id);
  const dataVolume = volume || docker('volume', 'create', id);

  try {
    const containerId = docker(
      'run',
      '-d',
      '--platform',
      'linux/amd64',
      '--network',
      network,
      '--name',
      id,
      '-e',
      'UPTIME_KUMA_DB_TYPE=sqlite',
      '-v',
      `${dataVolume}:/app/data`,
      image
    );

    const gatewayId = docker(
      'run',
      '-d',
      '--platform',
      'linux/amd64',
      '--name',
      `${id}-gateway`,
      // The inherited Kuma self-probe would be mistaken for a test client connection.
      '--no-healthcheck',
      '--entrypoint',
      'node',
      '-p',
      '127.0.0.1::3001',
      image,
      '-e',
      `const net=require('net');net.createServer(client=>{console.log('client-connected');const upstream=net.connect(3001,'${id}');client.pipe(upstream).pipe(client);upstream.on('error',()=>client.destroy());client.on('error',()=>upstream.destroy());}).listen(3001,'0.0.0.0')`
    );

    docker('network', 'connect', network, gatewayId);
    const [inspect] = JSON.parse(docker('inspect', gatewayId));
    const url = `http://127.0.0.1:${inspect.NetworkSettings.Ports['3001/tcp'][0].HostPort}`;

    for (let n = 0; n < 100; n += 1) {
      try {
        const r = await fetch(`${url}/api/entry-page`, {
          signal: AbortSignal.timeout(1000),
        });

        if (r.ok) {
          return {
            containerId,
            dataVolume,
            gatewayId,
            network,
            ownsVolume: !volume,
            root,
            url,
          };
        }
      } catch {
        // The fixture can be unavailable during startup; retry until the bounded deadline.
      }

      await delay(500);
    }

    throw new Error('Kuma fixture did not become ready');
  } catch (error) {
    docker('rm', '-f', `${id}-gateway`, id);
    docker('network', 'rm', network);

    if (!volume) {
      docker('volume', 'rm', dataVolume);
    }

    rmSync(root, { force: true, recursive: true });
    throw error;
  }
};

export const stopKumaFixture = (f) => {
  docker('rm', '-f', f.gatewayId, f.containerId);
  docker('network', 'rm', f.network);

  if (f.ownsVolume) {
    docker('volume', 'rm', f.dataVolume);
  }

  rmSync(f.root, { force: true, recursive: true });
};
