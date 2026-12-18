import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  readFile,
  writeFile,
  readdir,
  stat,
  chmod,
  mkdir,
  chown,
  rm,
  symlink,
} from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

import { fixture, image, stage } from '../test-support/runtime-fixture.mjs';

const marker = (f) => `${f.root}/state/last-backup-success`;
const seedMarker = (f) => writeFile(marker(f), '1700000000\n', { mode: 0o600 });

const pgCalls = (calls) =>
  calls.filter((call) => call.command === 'docker' && call.operation);

const waitFor = async (f, predicate) => {
  for (let i = 0; i < 200; i += 1) {
    if (predicate(await f.calls())) {
      return;
    }

    await delay(10);
  }

  assert.fail('fixture operation did not start');
};

test('scheduled backups work without home-directory Docker credentials under ProtectHome', async (t) => {
  const f = await fixture(t);

  const result = await f.run('backup-db.sh', [], {
    DOCKER_CONFIG: '/home/deploy/.docker',
    FAKE_REQUIRE_PRIVATE_DOCKER_CONFIG: '1',
  });

  assert.equal(result.code, 0, result.stderr);
  assert.equal(pgCalls(await f.calls())[0].privateDockerConfig, true);
  assert.deepEqual(await readdir(`${f.root}/state`), ['last-backup-success']);
});

// Each case catches a lost pipefail/error check or premature success publication.
for (const [name, override] of [
  ['dump', 'FAKE_DUMP_FAILURE'],
  ['encryption', 'FAKE_AGE_FAILURE'],
  ['upload', 'FAKE_UPLOAD_FAILURE'],
]) {
  test(`${name} failure never advances the success marker or leaves a plaintext archive`, async (t) => {
    const f = await fixture(t);
    await seedMarker(f);
    const result = await f.run('backup-db.sh', [], { [override]: '1' });
    assert.notEqual(result.code, 0);
    assert.equal(await readFile(marker(f), 'utf-8'), '1700000000\n');
    assert.deepEqual(await readdir(`${f.root}/state`), ['last-backup-success']);
    assert.equal(existsSync(`${f.root}/uploaded.age`), false);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /fixture-customer-details|backup-fixture-secret/u
    );

    if (name !== 'upload') {
      const recordedCalls1 = await f.calls();
      assert.ok(
        recordedCalls1.every((call) => call.command !== 'aws'),
        'upstream failure cannot publish a truncated archive'
      );
    }
  });
}

test('successful backups upload only ciphertext with unique UTC keys, explicit EU credentials and an atomic private marker', async (t) => {
  const f = await fixture(t);

  for (let i = 0; i < 2; i += 1) {
    const started = Math.floor(Date.now() / 1000);

    const result = await f.run('backup-db.sh', [], {
      AWS_ACCESS_KEY_ID: 'unrelated-id',
      AWS_PROFILE: 'unrelated-menu-profile',
      AWS_SESSION_TOKEN: 'unrelated-token',
    });

    assert.equal(result.code, 0, result.stderr);
    assert.match(
      await readFile(`${f.root}/uploaded.age`, 'utf-8'),
      /^age-encryption.org\/v1/u
    );
    const timestamp = await readFile(marker(f), 'utf-8');
    assert.match(timestamp, /^\d+\n$/u);
    assert.ok(
      Number(timestamp.trim()) >= started &&
        Number(timestamp.trim()) <= Math.floor(Date.now() / 1000)
    );
    const fileStats1 = await stat(marker(f));
    assert.equal(fileStats1.mode & 0o777, 0o600);
    assert.deepEqual(await readdir(`${f.root}/state`), ['last-backup-success']);
  }

  const calls = await f.calls();
  const uploads = calls.filter((call) => call.command === 'aws');
  assert.equal(uploads.length, 2);

  const destinations = uploads.map(
    (call) => call.args[call.args.indexOf('cp') + 2]
  );

  assert.notEqual(destinations[0], destinations[1]);

  for (const call of uploads) {
    assert.match(
      call.args[call.args.indexOf('cp') + 2],
      /^s3:\/\/lpst-db-backups\/postgres\/\d{4}-\d{2}-\d{2}\/\d{8}T\d{6}Z-[A-Za-z0-9]+\.dump\.age$/u
    );
    assert.equal(
      call.args[call.args.indexOf('--endpoint-url') + 1],
      'https://0123456789abcdef0123456789abcdef.eu.r2.cloudflarestorage.com'
    );
    assert.equal(call.args[call.args.indexOf('--region') + 1], 'auto');
    assert.equal(call.backupCredentials, true);
    assert.equal(call.inheritedProfile, '');
  }

  for (const call of pgCalls(calls)) {
    assert.match(call.args.join(' '), /pg_dump.*--format=custom/u);
    assert.doesNotMatch(
      call.args.join(' '),
      /--schema[= ]|--table[= ]|--data-only|--exclude/u
    );
  }
});

test('missing, public, non-EU, incomplete or executable backup configuration is refused before a dump', async (t) => {
  const f = await fixture(t);
  const filename = `${f.root}/env/backup.env`;
  const original = await readFile(filename, 'utf-8');

  for (const content of [
    original.replace('.eu.r2.', '.r2.'),
    original.replace('lpst-db-backups', 'lpst-menus'),
    original.replace('BACKUP_REGION=auto', 'BACKUP_REGION=eu-west-2'),
    original.replace(/BACKUP_SECRET_ACCESS_KEY=.*\n/u, ''),
    `${original}BACKUP_REGION=auto\n`,
    `${original}EXTRA=$(touch ${f.root}/executed)\n`,
  ]) {
    await writeFile(filename, content);
    const runResult1 = await f.run('backup-db.sh');
    assert.notEqual(runResult1.code, 0);
  }

  await writeFile(filename, original);
  await chmod(filename, 0o644);
  const runResult2 = await f.run('backup-db.sh');
  assert.notEqual(runResult2.code, 0);
  await rm(filename);
  const runResult3 = await f.run('backup-db.sh');
  assert.notEqual(runResult3.code, 0);
  assert.equal(existsSync(`${f.root}/executed`), false);
  assert.deepEqual(await f.calls(), []);
});

test('handled interruption during encryption or upload preserves the old marker', async (t) => {
  for (const [override, predicate] of [
    [
      'FAKE_DUMP_DELAY',
      (calls) => calls.some((call) => call.operation === 'pg_dump'),
    ],
    [
      'FAKE_UPLOAD_DELAY',
      (calls) => calls.some((call) => call.command === 'aws'),
    ],
  ]) {
    const f = await fixture(t);
    await seedMarker(f);
    const running = f.start('backup-db.sh', [], { [override]: '5000' });
    await waitFor(f, predicate);
    process.kill(-running.child.pid, 'SIGTERM');
    const result = await running.result;
    assert.notEqual(result.code, 0);
    assert.equal(await readFile(marker(f), 'utf-8'), '1700000000\n');
    assert.deepEqual(await readdir(`${f.root}/state`), ['last-backup-success']);
  }
});

test('backups serialize with deployments and configuration through the shared lock', async (t) => {
  const f = await fixture(t);
  const backup = f.start('backup-db.sh', [], { FAKE_UPLOAD_DELAY: '600' });
  await waitFor(f, (calls) => calls.some((call) => call.command === 'aws'));
  assert.notEqual(
    spawnSync('flock', ['-n', `${f.root}/deploy.lock`, 'true']).status,
    0
  );
  const deploy = f.start('deploy-service.sh', [
    'backend',
    image('backend', 'a'),
  ]);
  const config = f.start('apply-config.sh', [await stage(f)]);

  const results = await Promise.all([
    backup.result,
    deploy.result,
    config.result,
  ]);

  assert.ok(
    results.every((result) => result.code === 0),
    JSON.stringify(results)
  );
  const calls = await f.calls();

  const completed = calls.findIndex(
    (call) => call.command === 'upload-complete'
  );

  assert.ok(completed !== -1);
  assert.ok(calls.findIndex((call) => call.command === 'caddy') > completed);
  assert.ok(
    calls.findIndex(
      (call) => call.command === 'docker' && call.args.includes('pull')
    ) > completed
  );
});

test('the inherited-lock option refuses a caller without the shared lock descriptor', async (t) => {
  const f = await fixture(t);
  const result = await f.run('backup-db.sh', ['--lock-held']);
  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.calls(), []);
});

test('an unsafe marker destination is rejected before publishing a backup', async (t) => {
  const f = await fixture(t);
  await mkdir(marker(f));
  const runResult4 = await f.run('backup-db.sh');
  assert.notEqual(runResult4.code, 0);
  assert.deepEqual(await readdir(marker(f)), []);
  assert.deepEqual(await f.calls(), []);
  await rm(marker(f), { recursive: true });
  await writeFile(`${f.root}/protected-marker`, 'untouched');
  await symlink(`${f.root}/protected-marker`, marker(f));
  const runResult5 = await f.run('backup-db.sh');
  assert.notEqual(runResult5.code, 0);
  assert.equal(
    await readFile(`${f.root}/protected-marker`, 'utf-8'),
    'untouched'
  );
});

test('restore refuses live, maintenance and unsafe database names before creating or restoring anything', async (t) => {
  const f = await fixture(t);
  await writeFile(`${f.root}/archive.age`, 'fixture archive');

  for (const target of [
    'live_fixture',
    'postgres',
    'template0',
    'template1',
    'postgresql://localhost/live_fixture',
    '-live_fixture',
    'a'.repeat(64),
    'restore; DROP DATABASE live_fixture',
  ]) {
    const result = await f.run(
      'restore-db.sh',
      [`${f.root}/archive.age`, target],
      {
        AGE_BACKUP_IDENTITY_FILE: `${f.root}/identity`,
      }
    );

    assert.notEqual(result.code, 0, target);
  }

  assert.ok(
    pgCalls(await f.calls()).every((call) => call.operation === 'live-db')
  );
  const recordedCalls2 = await f.calls();
  assert.ok(recordedCalls2.every((call) => call.command !== 'age'));
});

test('restore requires a separate private identity and never overwrites an existing database', async (t) => {
  const f = await fixture(t);
  await writeFile(`${f.root}/archive.age`, 'fixture archive');

  const runResult6 = await f.run('restore-db.sh', [
    `${f.root}/archive.age`,
    'isolated_fixture',
  ]);

  assert.notEqual(runResult6.code, 0);
  await chmod(`${f.root}/identity`, 0o644);

  const runResult7 = await f.run(
    'restore-db.sh',
    [`${f.root}/archive.age`, 'isolated_fixture'],
    {
      AGE_BACKUP_IDENTITY_FILE: `${f.root}/identity`,
    }
  );

  assert.notEqual(runResult7.code, 0);
  await chmod(`${f.root}/identity`, 0o600);

  const result = await f.run(
    'restore-db.sh',
    [`${f.root}/archive.age`, 'isolated_fixture'],
    {
      AGE_BACKUP_IDENTITY_FILE: `${f.root}/identity`,
      FAKE_CREATE_FAILURE: '1',
    }
  );

  assert.notEqual(result.code, 0);
  assert.ok(
    pgCalls(await f.calls()).every(
      (call) => !['pg_restore', 'dropdb'].includes(call.operation)
    )
  );
});

for (const [name, override] of [
  ['decryption', 'FAKE_AGE_FAILURE'],
  ['restore', 'FAKE_RESTORE_FAILURE'],
]) {
  test(`${name} failure reports failure, removes only the new isolated database and hides row contents`, async (t) => {
    const f = await fixture(t);
    await writeFile(`${f.root}/archive.age`, 'fixture archive');

    const result = await f.run(
      'restore-db.sh',
      [`${f.root}/archive.age`, 'isolated_fixture'],
      {
        AGE_BACKUP_IDENTITY_FILE: `${f.root}/identity`,
        [override]: '1',
      }
    );

    assert.notEqual(result.code, 0);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /fixture-customer-details/u
    );
    const calls = pgCalls(await f.calls());
    assert.ok(
      calls.some(
        (call) =>
          call.operation === 'dropdb' && call.args.at(-1) === 'isolated_fixture'
      )
    );
    assert.ok(
      calls
        .filter((call) => call.operation === 'pg_restore')
        .every(
          (call) =>
            /--exit-on-error/u.test(call.args.join(' ')) &&
            /--single-transaction/u.test(call.args.join(' '))
        )
    );
    assert.deepEqual(await readdir(`${f.root}/state`), []);
  });
}

// Real PostgreSQL 15 and age; only Docker transport and off-server upload are
// replaced. No source data or private identity leaves this disposable fixture.
const pg = (command, args) => {
  const result = spawnSync(
    'runuser',
    ['-u', 'postgres', '--', command, ...args],
    {
      encoding: 'utf-8',
    }
  );

  assert.equal(result.status, 0, result.stderr);

  return result.stdout;
};

test('encrypted whole-database recovery preserves real schemas, rows, sessions and migration history', async (t) => {
  const f = await fixture(t);

  const postgresUid = Number(
    spawnSync('id', ['-u', 'postgres'], { encoding: 'utf-8' }).stdout.trim()
  );

  const postgresGid = Number(
    spawnSync('id', ['-g', 'postgres'], { encoding: 'utf-8' }).stdout.trim()
  );

  assert.ok(
    Number.isInteger(postgresUid) && postgresUid > 0,
    'fixture image requires PostgreSQL 15'
  );

  for (const folder of ['pg-data', 'pg-socket']) {
    await mkdir(`${f.root}/${folder}`, { mode: 0o700 });
    await chown(`${f.root}/${folder}`, postgresUid, postgresGid);
  }

  pg('initdb', [
    '-D',
    `${f.root}/pg-data`,
    '--auth=trust',
    '--no-locale',
    '--encoding=UTF8',
  ]);
  pg('pg_ctl', [
    '-D',
    `${f.root}/pg-data`,
    '-l',
    `${f.root}/pg-data/server.log`,
    '-o',
    `-k ${f.root}/pg-socket -c listen_addresses='' -c fsync=off`,
    '-w',
    'start',
  ]);
  f.beforeCleanup(() =>
    spawnSync('runuser', [
      '-u',
      'postgres',
      '--',
      'pg_ctl',
      '-D',
      `${f.root}/pg-data`,
      '-m',
      'immediate',
      '-w',
      'stop',
    ])
  );

  const sql = (db, query) => {
    const result = spawnSync(
      'psql',
      [
        '-X',
        '-h',
        `${f.root}/pg-socket`,
        '-U',
        'postgres',
        '-d',
        db,
        '-At',
        '-v',
        'ON_ERROR_STOP=1',
        '-c',
        query,
      ],
      { encoding: 'utf-8' }
    );

    assert.equal(result.status, 0, result.stderr);

    return result.stdout.trim();
  };

  sql('postgres', 'CREATE DATABASE live_fixture');
  sql(
    'live_fixture',
    `CREATE TABLE "Booking" (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, note text NOT NULL); INSERT INTO "Booking" (note) VALUES ('fixture booking'); CREATE TABLE session (sid text PRIMARY KEY, sess json NOT NULL, expire timestamp NOT NULL); INSERT INTO session VALUES ('fixture-session', '{"fixture":true}', '2030-01-01'); CREATE TABLE _prisma_migrations (id text PRIMARY KEY, migration_name text NOT NULL); INSERT INTO _prisma_migrations VALUES ('fixture-migration', 'fixture_schema'); CREATE SCHEMA reporting; CREATE TABLE reporting.checks (id integer PRIMARY KEY); INSERT INTO reporting.checks VALUES (7); CREATE VIEW reporting.booking_ids AS SELECT id FROM public."Booking";`
  );
  assert.match(sql('live_fixture', 'SHOW server_version'), /^15\./u);

  const generated = spawnSync(
    '/usr/bin/age-keygen',
    ['-o', `${f.root}/real-identity`],
    {
      encoding: 'utf-8',
    }
  );

  assert.equal(generated.status, 0, generated.stderr);

  const recipient = spawnSync(
    '/usr/bin/age-keygen',
    ['-y', `${f.root}/real-identity`],
    {
      encoding: 'utf-8',
    }
  ).stdout.trim();

  await chmod(`${f.root}/real-identity`, 0o600);
  const fileContents1 = await readFile(`${f.root}/env/backup.env`, 'utf-8');
  await writeFile(
    `${f.root}/env/backup.env`,
    fileContents1.replace('age1fixture-only', recipient)
  );
  await writeFile(
    `${f.root}/bin/age`,
    '#!/bin/bash\nexec /usr/bin/age "$@"\n',
    { mode: 0o755 }
  );

  const env = {
    AGE_BACKUP_IDENTITY_FILE: `${f.root}/real-identity`,
    FAKE_PG_SOCKET: `${f.root}/pg-socket`,
  };

  const before = performance.now();
  const runResult8 = await f.run('backup-db.sh', [], env);
  assert.equal(runResult8.code, 0);
  const ciphertext = await readFile(`${f.root}/uploaded.age`);
  assert.equal(
    ciphertext.subarray(0, 22).toString(),
    'age-encryption.org/v1\n'
  );
  assert.equal(ciphertext.indexOf(Buffer.from('fixture booking')), -1);

  const result = await f.run(
    'restore-db.sh',
    [`${f.root}/uploaded.age`, 'recovered_fixture'],
    env
  );

  assert.equal(result.code, 0, result.stderr);
  await t.annotate(
    `PostgreSQL 15 encrypted backup and isolated recovery: ${Math.round(performance.now() - before)} ms`
  );
  const objects = `SELECT n.nspname || '.' || c.relname || ':' || c.relkind::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','reporting') ORDER BY 1`;
  assert.equal(sql('recovered_fixture', objects), sql('live_fixture', objects));
  const columns = `SELECT table_schema || '.' || table_name || '.' || column_name || ':' || data_type || ':' || is_nullable FROM information_schema.columns WHERE table_schema IN ('public','reporting') ORDER BY 1`;
  assert.equal(sql('recovered_fixture', columns), sql('live_fixture', columns));

  for (const table of [
    'public."Booking"',
    'public.session',
    'public._prisma_migrations',
    'reporting.checks',
    'reporting.booking_ids',
  ]) {
    assert.equal(
      sql('recovered_fixture', `SELECT count(*) FROM ${table}`),
      '1'
    );
    assert.equal(sql('live_fixture', `SELECT count(*) FROM ${table}`), '1');
  }

  assert.equal(
    sql('recovered_fixture', 'SELECT note FROM "Booking"'),
    'fixture booking'
  );
  assert.equal(
    sql('recovered_fixture', `SELECT sess->>'fixture' FROM session`),
    'true'
  );
  assert.equal(
    sql(
      'recovered_fixture',
      `INSERT INTO "Booking" (note) VALUES ('next fixture') RETURNING id`
    ),
    '2\nINSERT 0 1'
  );

  const runResult9 = await f.run(
    'restore-db.sh',
    [`${f.root}/uploaded.age`, 'live_fixture'],
    env
  );

  assert.notEqual(runResult9.code, 0);

  const runResult10 = await f.run(
    'restore-db.sh',
    [`${f.root}/uploaded.age`, 'recovered_fixture'],
    env
  );

  assert.notEqual(runResult10.code, 0);
  const corrupted = Buffer.from(ciphertext);
  corrupted[corrupted.length - 1] ^= 1;
  await writeFile(`${f.root}/corrupt.age`, corrupted);

  const runResult11 = await f.run(
    'restore-db.sh',
    [`${f.root}/corrupt.age`, 'corrupt_fixture'],
    env
  );

  assert.notEqual(runResult11.code, 0);
  assert.equal(
    sql(
      'postgres',
      `SELECT count(*) FROM pg_database WHERE datname='corrupt_fixture'`
    ),
    '0'
  );
  assert.equal(sql('live_fixture', 'SELECT count(*) FROM "Booking"'), '1');
  assert.deepEqual(await readdir(`${f.root}/state`), ['last-backup-success']);
});
