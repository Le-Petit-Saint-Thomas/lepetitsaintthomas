import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(
  new URL('../../../infra/package.json', import.meta.url),
);
const { parse } = require('yaml');
const root = new URL('../', import.meta.url);
test('private persistent runtime confines Kuma to its own data and loopback', () => {
  const config = parse(readFileSync(new URL('compose.yaml', root), 'utf8'));
  assert.deepEqual(Object.keys(config.services), ['kuma']);
  const kuma = config.services.kuma;
  assert.equal(
    kuma.image,
    'louislam/uptime-kuma@sha256:22f93b4ee7d963be1222cbe198e024cf3eb8898b397bd0339e2ff4988797329e',
  );
  assert.deepEqual(kuma.ports, ['127.0.0.1:3001:3001']);
  assert.deepEqual(kuma.volumes, ['./data:/app/data']);
  assert.deepEqual(kuma.logging.options, {
    'max-size': '10m',
    'max-file': '3',
  });
  assert.doesNotMatch(JSON.stringify(config), /docker.sock/);
  const r = spawnSync(
    'docker',
    [
      'compose',
      '-f',
      new URL('compose.yaml', root).pathname,
      'config',
      '--format',
      'json',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.equal(
    JSON.parse(r.stdout).services.kuma.ports[0].host_ip,
    '127.0.0.1',
  );
});
test('runtime scripts reject unknown invocation before mutation', () => {
  for (const name of ['deploy', 'backup', 'check']) {
    const r = spawnSync(
      'bash',
      [new URL('scripts/' + name + '.sh', root).pathname, '--invalid'],
      { encoding: 'utf8' },
    );
    assert.notEqual(r.status, 0);
    assert.doesNotMatch(r.stderr, /PRIVATE KEY|PASSWORD_SENTINEL/);
    assert.equal(
      spawnSync('bash', [
        '-n',
        new URL('scripts/' + name + '.sh', root).pathname,
      ]).status,
      0,
    );
  }
});
