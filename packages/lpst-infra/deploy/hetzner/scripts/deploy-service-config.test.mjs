import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  symlink,
  chmod,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

import {
  runtime,
  image,
  previous,
  fixture,
  stage,
} from '../test-support/runtime-fixture.mjs';

const upCalls = (calls) =>
  calls.filter((call) => call.command === 'docker' && call.args.includes('up'));

test('all website deployments work without backup credentials and never dump PostgreSQL', async (t) => {
  const f = await fixture(t);
  await rm(`${f.root}/env/backup.env`);

  for (const service of ['admin', 'restaurant', 'housing']) {
    const result = await f.run('deploy-service.sh', [
      service,
      image(service, 'a'),
    ]);

    assert.equal(result.code, 0, result.stderr);
  }

  const recordedCalls2 = await f.calls();
  assert.ok(
    recordedCalls2.every(
      (call) => call.command !== 'aws' && call.operation !== 'pg_dump'
    )
  );
});

test('loopback health checks use the four correct URLs and accept redirects without following them', async (t) => {
  const f = await fixture(t);

  for (const service of ['backend', 'restaurant', 'admin', 'housing']) {
    const runResult5 = await f.run('check-service.sh', [service], {
      FAKE_HTTP_STATUS: '307',
    });

    assert.equal(runResult5.code, 0);
  }

  const calls = await f.calls();
  assert.deepEqual(
    calls.map((call) => call.args.at(-1)),
    [
      'http://127.0.0.1:4000/health',
      'http://127.0.0.1:3000/',
      'http://127.0.0.1:3001/',
      'http://127.0.0.1:3002/',
    ]
  );
  assert.ok(
    calls.every(
      (call) => !call.args.includes('-L') && !call.args.includes('--location')
    )
  );
  const before = performance.now();

  const runResult6 = await f.run('check-service.sh', ['admin'], {
    FAKE_ALL_UNHEALTHY: '1',
    LPST_HEALTH_TIMEOUT_SECONDS: '1',
  });

  assert.notEqual(runResult6.code, 0);
  assert.ok(
    performance.now() - before < 3000,
    'one-second timeout must bound an unhealthy check'
  );

  const runResult7 = await f.run('check-service.sh', ['admin'], {
    LPST_HEALTH_TIMEOUT_SECONDS: '121',
  });

  assert.notEqual(runResult7.code, 0);
});

test('Caddy or Compose validation failure preserves all installed config and database files', async (t) => {
  const f = await fixture(t);

  for (const options of [
    { caddy: 'INVALID_CADDY\n' },
    { compose: 'INVALID_COMPOSE\n' },
  ]) {
    const runResult8 = await f.run('apply-config.sh', [
      await stage(f, options),
    ]);

    assert.notEqual(runResult8.code, 0);
    assert.equal(
      await readFile(`${f.root}/compose.yaml`, 'utf-8'),
      'old compose\n'
    );
    assert.equal(await readFile(`${f.root}/Caddyfile`, 'utf-8'), 'old Caddy\n');
    assert.equal(
      await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
      'old Caddy\n'
    );
    assert.deepEqual(await f.refs(), previous);
    assert.equal(
      await readFile(`${f.root}/data/postgres/sentinel`, 'utf-8'),
      'database must survive'
    );
  }

  assert.equal(upCalls(await f.calls()).length, 0);
  const recordedCalls3 = await f.calls();
  assert.ok(recordedCalls3.every((call) => call.command !== 'systemctl'));
});

test('config installation preserves live image refs, reloads Caddy and never starts containers', async (t) => {
  const f = await fixture(t);
  const directory = await stage(f);
  const result = await f.run('apply-config.sh', [directory]);
  assert.equal(result.code, 0, result.stderr);
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'new compose\n'
  );
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    'new Caddy\n'
  );
  assert.deepEqual(await f.refs(), previous);
  assert.equal(upCalls(await f.calls()).length, 0);
  const recordedCalls4 = await f.calls();
  assert.equal(
    recordedCalls4.filter((call) => call.command === 'systemctl').length,
    1
  );
  const runResult9 = await f.run('apply-config.sh', [directory]);
  assert.equal(runResult9.code, 0);
  const recordedCalls5 = await f.calls();
  assert.equal(
    recordedCalls5.filter((call) => call.command === 'systemctl').length,
    1,
    'unchanged Caddy config needs no reload'
  );
});

test('Caddy reload failure restores previous files and reloads the previous Caddy config', async (t) => {
  const f = await fixture(t);

  const result = await f.run('apply-config.sh', [await stage(f)], {
    FAKE_RELOAD_FAILURE: '1',
  });

  assert.notEqual(result.code, 0);
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'old compose\n'
  );
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    'old Caddy\n'
  );
  const recordedCalls6 = await f.calls();
  assert.equal(
    recordedCalls6.filter((call) => call.command === 'systemctl').length,
    2
  );
  assert.deepEqual(await f.refs(), previous);
});

test('failed rollback copying cannot replace a complete config with a partial file', async (t) => {
  const f = await fixture(t);

  const result = await f.run('apply-config.sh', [await stage(f)], {
    FAKE_RELOAD_FAILURE: '1',
    FAKE_ROLLBACK_COPY_FAILURE: '1',
  });

  assert.notEqual(result.code, 0);
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'new compose\n',
    'keep the complete installed file when recovery copying fails'
  );
  assert.match(result.stderr, /Configuration rollback failed/iu);
});

test('real Caddy validation cannot write to a protected file before the installer transaction', async (t) => {
  const f = await fixture(t);
  assert.ok(
    existsSync('/usr/bin/caddy'),
    'real Caddy is required; run test-deploy.sh'
  );
  await writeFile(
    `${f.root}/bin/caddy`,
    '#!/bin/bash\nexec /usr/bin/caddy "$@"\n',
    {
      mode: 0o755,
    }
  );
  await mkdir(`${f.root}/protected`, { mode: 0o700 });
  const sentinel = `${f.root}/protected/live`;
  await writeFile(sentinel, 'protected configuration\n', { mode: 0o600 });
  const caddy = `{\n log default {\n  output file ${sentinel}\n }\n}\nhttp://localhost {\n respond "ok"\n}\n`;
  const result = await f.run('apply-config.sh', [await stage(f, { caddy })]);
  assert.notEqual(
    result.code,
    0,
    'filesystem logging must be rejected before provisioning'
  );
  assert.equal(await readFile(sentinel, 'utf-8'), 'protected configuration\n');
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'old compose\n'
  );
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    'old Caddy\n'
  );
});

test('configuration validation rejects external Caddy imports', async (t) => {
  const f = await fixture(t);
  await writeFile(
    `${f.root}/bin/caddy`,
    '#!/bin/bash\nexec /usr/bin/caddy "$@"\n',
    {
      mode: 0o755,
    }
  );
  await writeFile(`${f.root}/external-snippet`, 'respond "external"\n');
  const caddy = `http://localhost {\n import ${f.root}/external-snippet\n}\n`;

  const runResult10 = await f.run('apply-config.sh', [
    await stage(f, { caddy }),
  ]);

  assert.notEqual(runResult10.code, 0);
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    'old Caddy\n'
  );
});

test('real shared Caddy configuration validates and installs with restricted privileges', async (t) => {
  const f = await fixture(t);
  const uids = `${f.root}/validation-uids`;
  await chmod(f.root, 0o755);
  await writeFile(uids, '', { mode: 0o666 });
  await chmod(uids, 0o666);
  await writeFile(
    `${f.root}/bin/caddy`,
    '#!/bin/bash\nid -u >> "$FAKE_CADDY_UIDS"\nexec /usr/bin/caddy "$@"\n',
    { mode: 0o755 }
  );

  const directory = await stage(f, {
    caddy: await readFile(`${runtime}/Caddyfile`, 'utf-8'),
  });

  const result = await f.run('apply-config.sh', [directory], {
    FAKE_CADDY_UIDS: uids,
  });

  assert.equal(result.code, 0, result.stderr);
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    await readFile(`${runtime}/Caddyfile`, 'utf-8')
  );
  const fileContents1 = await readFile(uids, 'utf-8');
  const recorded = fileContents1.trim().split('\n');
  assert.ok(
    recorded.length > 0 && recorded.every((uid) => uid !== '0'),
    'Caddy configuration must never be provisioned as root'
  );
});

test('first installation accepts bootstrap refs and leaves PostgreSQL-only startup to the operator', async (t) => {
  const f = await fixture(t);

  for (const filename of ['compose.yaml', 'Caddyfile', 'image-refs.env']) {
    await rm(`${f.root}/${filename}`);
  }

  const result = await f.run('apply-config.sh', [
    await stage(f, { refs: true }),
  ]);

  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await f.refs(), previous);
  assert.equal(
    upCalls(await f.calls()).length,
    0,
    'no backend before data restore'
  );
});

test('rejects unsafe staging paths, symlinked content, unknown files and bootstrap refs on an existing stack', async (t) => {
  const f = await fixture(t);
  const outside = await mkdtemp(path.join(tmpdir(), 'lpst-outside-'));
  t.onTestFinished(() => rm(outside, { force: true, recursive: true }));
  const runResult11 = await f.run('apply-config.sh', [outside]);
  assert.notEqual(runResult11.code, 0);
  const linked = `${f.root}/staging/config.linked`;
  await symlink(await stage(f), linked);
  const runResult12 = await f.run('apply-config.sh', [linked]);
  assert.notEqual(runResult12.code, 0);
  const linkedFile = await stage(f);
  await rm(`${linkedFile}/Caddyfile`);
  await symlink(`${f.root}/host-Caddyfile`, `${linkedFile}/Caddyfile`);
  const runResult13 = await f.run('apply-config.sh', [linkedFile]);
  assert.notEqual(runResult13.code, 0);
  const unexpected = await stage(f);
  await writeFile(
    `${unexpected}/scripts/run-as-root.sh`,
    '#!/bin/bash\ntouch /tmp/unwanted\n'
  );
  const runResult14 = await f.run('apply-config.sh', [unexpected]);
  assert.notEqual(runResult14.code, 0);

  const runResult15 = await f.run('apply-config.sh', [
    await stage(f, { refs: true }),
  ]);

  assert.notEqual(runResult15.code, 0);
  assert.deepEqual(await f.calls(), []);
  assert.deepEqual(await f.refs(), previous);
});

test('configuration installation and service deployment share one lock', async (t) => {
  const f = await fixture(t);
  const directory = await stage(f);

  const apply = f.start('apply-config.sh', [directory], {
    FAKE_CADDY_DELAY: '300',
  });

  // Begin the rollout while configuration validation holds the lock.
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const calls = await f.calls();

    if (calls.some((call) => call.command === 'caddy')) {
      break;
    }

    await delay(10);
  }

  const deploy = f.start('deploy-service.sh', ['admin', image('admin', 'a')]);
  const results = await Promise.all([apply.result, deploy.result]);
  assert.ok(
    results.every((result) => result.code === 0),
    JSON.stringify(results)
  );
  const calls = await f.calls();
  assert.ok(
    calls.findIndex((call) => call.command === 'systemctl') <
      calls.findIndex(
        (call) => call.command === 'docker' && call.args.includes('pull')
      )
  );
  assert.deepEqual(await f.refs(), {
    ...previous,
    ADMIN_IMAGE: image('admin', 'a'),
  });
});
