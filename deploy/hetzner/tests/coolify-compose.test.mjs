import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, mkdtemp, writeFile, rm, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const directory = fileURLToPath(new URL('../coolify/', import.meta.url));
const artifactModule = new URL('../../../infra/src/coolify-artifacts.ts', import.meta.url);
const environment = 'APP_PORT=8000\nDB_USERNAME=coolify\nDB_PASSWORD=fixture-password\nDB_DATABASE=coolify\nREDIS_PASSWORD=fixture-redis\nPUSHER_APP_ID=fixture\nPUSHER_APP_KEY=fixture\nPUSHER_APP_SECRET=fixture\n';

test('Coolify publishes only private management ports with bounded isolated services', async t => {
  assert.ok(existsSync(path.join(directory, 'compose.override.yaml')), 'isolated Coolify override is required');
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-coolify-compose-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, '.env'), environment);
  const result = spawnSync('docker', ['compose', '-p', 'coolify', '--env-file', path.join(root, '.env'),
    '-f', path.join(directory, 'upstream/compose.yaml'), '-f', path.join(directory, 'upstream/compose.prod.yaml'),
    '-f', path.join(directory, 'compose.override.yaml'), 'config', '--format', 'json', '--no-env-resolution'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const config = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(config.services).sort(), ['coolify', 'postgres', 'redis', 'soketi']);
  assert.equal(config.networks.coolify.external, true);
  assert.equal(config.networks.coolify.name, 'coolify');
  const lock = JSON.parse(await readFile(path.join(directory, 'release-lock.json'), 'utf8'));
  assert.equal(lock.release, 'v4.3.23');
  const memory = { coolify: 768 * 1024 ** 2, postgres: 384 * 1024 ** 2, redis: 128 * 1024 ** 2, soketi: 256 * 1024 ** 2 };
  const ports = [];
  for (const [name, service] of Object.entries(config.services)) {
    assert.match(service.image, /@sha256:[a-f0-9]{64}$/);
    assert.equal(service.image, lock.images[name]);
    assert.equal(Number(service.mem_limit), memory[name]);
    assert.deepEqual(service.logging, { driver: 'json-file', options: { 'max-file': '3', 'max-size': '10m' } });
    for (const volume of service.volumes ?? []) assert.ok(!volume.source?.includes('docker.sock'));
    for (const port of service.ports ?? []) ports.push([port.host_ip, String(port.published), port.target]);
  }
  assert.deepEqual(ports.sort((a,b) => Number(a[1])-Number(b[1])), [
    ['127.0.0.1','6001',6001], ['127.0.0.1','6002',6002], ['127.0.0.1','8000',8080],
  ]);
  assert.equal(Object.values(memory).reduce((a,b) => a+b), 1.5 * 1024 ** 3);
});

test('public deployment artifacts reject tampering and missing image digests', async t => {
  assert.ok(existsSync(fileURLToPath(artifactModule)), 'artifact verifier is required');
  const { readCoolifyArtifacts } = await import(artifactModule);
  const accepted = readCoolifyArtifacts();
  assert.equal(accepted.release, 'v4.3.23');
  assert.match(accepted.payloadSha256, /^[a-f0-9]{64}$/);
  assert.equal(readCoolifyArtifacts().payloadSha256, accepted.payloadSha256);
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-coolify-artifact-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(directory, root, { recursive: true });
  const upstream = path.join(root, 'upstream/compose.yaml');
  await writeFile(upstream, 'services: {}\n');
  assert.throws(() => readCoolifyArtifacts(root), /upstream.*hash/i);
  await cp(path.join(directory, 'upstream/compose.yaml'), upstream);
  const lock = JSON.parse(await readFile(path.join(root, 'release-lock.json'), 'utf8'));
  lock.images.postgres = 'postgres:15-alpine';
  await writeFile(path.join(root, 'release-lock.json'), JSON.stringify(lock));
  assert.throws(() => readCoolifyArtifacts(root), /digest/i);
});
