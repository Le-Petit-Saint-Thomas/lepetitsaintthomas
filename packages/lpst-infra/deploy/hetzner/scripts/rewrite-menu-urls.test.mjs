import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, chown, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

const scripts = import.meta.dirname;
const oldBase = 'https://lpst-menus.s3.eu-west-2.amazonaws.com/';
const newBase = 'https://assets.lepetitsaintthomas.com/';

// Real PostgreSQL 15, private Unix sockets, synthetic records only. The SQL and
// custom-format dump/restore are the same operations used by the runbook.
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

const database = async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-migration-'));

  const uid = Number(
    spawnSync('id', ['-u', 'postgres'], { encoding: 'utf-8' }).stdout.trim()
  );

  const gid = Number(
    spawnSync('id', ['-g', 'postgres'], { encoding: 'utf-8' }).stdout.trim()
  );

  assert.ok(
    Number.isInteger(uid) && uid > 0,
    'run in the PostgreSQL 15 Linux fixture'
  );
  await chown(root, uid, gid);

  for (const name of ['data', 'socket']) {
    await mkdir(`${root}/${name}`, { mode: 0o700 });
    await chown(`${root}/${name}`, uid, gid);
  }

  let started = false;
  t.onTestFinished(async () => {
    if (started) {
      pg('pg_ctl', ['-D', `${root}/data`, '-m', 'immediate', '-w', 'stop']);
    }

    await rm(root, { force: true, recursive: true });
  });
  pg('initdb', [
    '-D',
    `${root}/data`,
    '--auth=trust',
    '--no-locale',
    '--encoding=UTF8',
  ]);
  pg('pg_ctl', [
    '-D',
    `${root}/data`,
    '-l',
    `${root}/data/server.log`,
    '-o',
    `-k ${root}/socket -c listen_addresses='' -c fsync=off`,
    '-w',
    'start',
  ]);
  started = true;

  const args = (db, user = 'postgres') => [
    '-h',
    `${root}/socket`,
    '-U',
    user,
    '-d',
    db,
  ];

  const queryResult = (db, sql, user) =>
    spawnSync(
      'psql',
      ['-X', ...args(db, user), '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', sql],
      {
        encoding: 'utf-8',
      }
    );

  // Child-process completion is a callback API; keep error and close events on this Promise bridge.
  const startWriter = (db, user) => {
    const child = spawn(
      'psql',
      [
        '-X',
        ...args(db, user),
        '-v',
        'ON_ERROR_STOP=1',
        '-c',
        `SELECT pg_sleep(30); INSERT INTO "Booking" (note) VALUES ('connected stale writer')`,
      ],
      { stdio: 'ignore' }
    );

    t.onTestFinished(() => child.kill());

    return new Promise((resolve) => {
      child.on('close', resolve);
    });
  };

  const sql = (db, query, user) => {
    const result = queryResult(db, query, user);
    assert.equal(result.status, 0, result.stderr);

    return result.stdout.trim();
  };

  const runFile = (db, name, variables = {}) =>
    spawnSync(
      'psql',
      [
        '-X',
        ...args(db),
        '-qAt',
        '-v',
        'ON_ERROR_STOP=1',
        ...Object.entries(variables).flatMap(([key, value]) => [
          '-v',
          `${key}=${value}`,
        ]),
        '-f',
        `${scripts}/${name}`,
      ],
      { encoding: 'utf-8' }
    );

  const rewrite = (db, old = oldBase, next = newBase) => {
    const result = runFile(db, 'rewrite-menu-urls.sql', {
      new_base: next,
      old_base: old,
    });

    assert.equal(result.status, 0, result.stderr);

    return JSON.parse(result.stdout.trim());
  };

  const verify = (db) => {
    const result = runFile(db, 'verify-database.sql', { old_base: oldBase });
    assert.equal(result.status, 0, result.stderr);

    return result.stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
  };

  const dump = (db) => {
    const result = spawnSync('pg_dump', [...args(db), '--format=custom'], {
      maxBuffer: 10 * 1024 * 1024,
    });

    assert.equal(result.status, 0, result.stderr.toString());

    return result.stdout;
  };

  const restoreExisting = (db, archive, role) => {
    const result = spawnSync(
      'pg_restore',
      [
        ...args(db),
        ...(role ? [`--role=${role}`] : []),
        '--no-owner',
        '--no-acl',
        '--exit-on-error',
        '--single-transaction',
      ],
      { input: archive }
    );

    assert.equal(result.status, 0, result.stderr.toString());
  };

  const restore = (db, archive) => {
    sql('postgres', `CREATE DATABASE ${db} TEMPLATE template0`);
    restoreExisting(db, archive);
  };

  const seed = (db) => {
    sql('postgres', `CREATE DATABASE ${db} TEMPLATE template0`);
    sql(
      db,
      `
      CREATE TABLE "Menu" (id text PRIMARY KEY, "pdfUrl" text);
      INSERT INTO "Menu" VALUES
        ('legacy', '${oldBase}menus/test.pdf'),
        ('already', '${newBase}menus/already.pdf'),
        ('foreign', 'https://other.example/test.pdf'), ('empty', NULL),
        ('nearby', 'https://lpst-menus.s3.eu-west-2.amazonaws.com.evil.test/menus/test.pdf'),
        ('encoded', '${oldBase}menus/a%20b%2520%2F.pdf');
      CREATE TABLE "Booking" (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, note text);
      INSERT INTO "Booking" (note) VALUES ('synthetic-private-booking');
      CREATE TABLE session (sid text PRIMARY KEY, sess json NOT NULL, expire timestamp NOT NULL);
      INSERT INTO session VALUES ('synthetic-private-session', '{"secret":"synthetic-private-value"}', '2030-01-01');
      CREATE TABLE _prisma_migrations (id text PRIMARY KEY, migration_name text NOT NULL,
        finished_at timestamptz, rolled_back_at timestamptz);
      INSERT INTO _prisma_migrations VALUES ('fixture', 'synthetic-private-migration', now(), NULL);
      CREATE TABLE "Odd""_% Table" (id integer); INSERT INTO "Odd""_% Table" VALUES (1), (2);
      CREATE TABLE empty_table (id integer);
      CREATE SCHEMA reporting; CREATE TABLE reporting.checks (id integer);
      INSERT INTO reporting.checks VALUES (7);
      CREATE VIEW reporting.booking_ids AS SELECT id FROM public."Booking";
    `
    );
  };

  assert.match(sql('postgres', 'SHOW server_version'), /^15\./u);

  return {
    dump,
    queryResult,
    restore,
    restoreExisting,
    rewrite,
    runFile,
    seed,
    sql,
    startWriter,
    verify,
  };
};

// A broad replace, LIKE pattern, double decoding or missing scope breaks this.
test('menu rewrite is scoped and idempotent', async (t) => {
  const f = await database(t);
  f.seed('source');
  assert.deepEqual(f.rewrite('source'), { changed_rows: 2 });

  const urls = JSON.parse(
    f.sql('source', 'SELECT json_object_agg(id, "pdfUrl") FROM "Menu"')
  );

  assert.equal(
    urls.legacy,
    'https://assets.lepetitsaintthomas.com/menus/test.pdf'
  );
  assert.equal(
    urls.already,
    'https://assets.lepetitsaintthomas.com/menus/already.pdf'
  );
  assert.equal(urls.foreign, 'https://other.example/test.pdf');
  assert.equal(urls.empty, null);
  assert.equal(
    urls.nearby,
    'https://lpst-menus.s3.eu-west-2.amazonaws.com.evil.test/menus/test.pdf'
  );
  assert.equal(
    urls.encoded,
    'https://assets.lepetitsaintthomas.com/menus/a%20b%2520%2F.pdf'
  );
  assert.equal(f.rewrite('source').changed_rows, 0);
});

test('prefixes are literal data including percent, underscore and SQL quotes', async (t) => {
  const f = await database(t);
  f.seed('source');
  f.sql(
    'source',
    `INSERT INTO "Menu" VALUES
    ('literal', 'https://old.example/menus_100%/test.pdf'),
    ('wildcard', 'https://old.example/menusX100other/test.pdf')`
  );
  assert.equal(
    f.rewrite(
      'source',
      'https://old.example/menus_100%/',
      "https://new.example/owner's/"
    ).changed_rows,
    1
  );
  assert.equal(
    f.sql('source', `SELECT "pdfUrl" FROM "Menu" WHERE id='literal'`),
    "https://new.example/owner's/test.pdf"
  );
  assert.equal(
    f.sql('source', `SELECT "pdfUrl" FROM "Menu" WHERE id='wildcard'`),
    'https://old.example/menusX100other/test.pdf'
  );
});

test('missing or unsafe prefix inputs fail before changing any menu', async (t) => {
  const f = await database(t);
  f.seed('source');
  assert.equal(
    f.rewrite('source', 'https://absent.example/', newBase).changed_rows,
    0
  );

  const before = f.sql(
    'source',
    'SELECT json_object_agg(id, "pdfUrl" ORDER BY id) FROM "Menu"'
  );

  for (const variables of [
    {},
    { old_base: oldBase },
    { new_base: newBase },
    ...[
      '',
      'http://old.example/',
      'https://old.example',
      'https://user@old.example/',
      'https://old.example/path?query=/',
      'https://old.example/\'; DROP TABLE public."Menu"; --/',
    ].flatMap((value) => [
      { new_base: newBase, old_base: value },
      { new_base: value, old_base: oldBase },
    ]),
    { new_base: oldBase, old_base: oldBase },
    { new_base: `${oldBase}nested/`, old_base: oldBase },
    { new_base: newBase, old_base: `${newBase}nested/` },
  ]) {
    assert.notEqual(
      f.runFile('source', 'rewrite-menu-urls.sql', variables).status,
      0
    );
    assert.equal(
      f.sql(
        'source',
        'SELECT json_object_agg(id, "pdfUrl" ORDER BY id) FROM "Menu"'
      ),
      before
    );
  }
});

test('a failing menu update rolls back the complete rewrite', async (t) => {
  const f = await database(t);
  f.seed('source');
  assert.equal(
    f.rewrite('source', 'https://absent.example/', newBase).changed_rows,
    0
  );
  f.sql(
    'source',
    `CREATE FUNCTION reject_encoded() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.id = 'encoded' THEN RAISE EXCEPTION 'synthetic failure'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER reject_encoded BEFORE UPDATE ON "Menu" FOR EACH ROW EXECUTE FUNCTION reject_encoded();`
  );

  const before = f.sql(
    'source',
    'SELECT json_object_agg(id, "pdfUrl" ORDER BY id) FROM "Menu"'
  );

  assert.notEqual(
    f.runFile('source', 'rewrite-menu-urls.sql', {
      new_base: newBase,
      old_base: oldBase,
    }).status,
    0
  );
  assert.equal(
    f.sql(
      'source',
      'SELECT json_object_agg(id, "pdfUrl" ORDER BY id) FROM "Menu"'
    ),
    before
  );
});

test('verification reports actual counts and schema coverage without printing private records', async (t) => {
  const f = await database(t);
  f.seed('source');
  // Statistics deliberately disagree with reality; estimates must not be used.
  f.sql(
    'source',
    'ANALYZE "Booking"; INSERT INTO "Booking" (note) VALUES (\'synthetic second booking\')'
  );
  const rows = f.verify('source');

  const counts = Object.fromEntries(
    rows
      .filter((row) => row.kind === 'table')
      .map((row) => [`${row.schema}.${row.table}`, row.rows])
  );

  assert.deepEqual(counts, {
    'public.Booking': 2,
    'public.Menu': 6,
    'public.Odd"_% Table': 2,
    'public._prisma_migrations': 1,
    'public.empty_table': 0,
    'public.session': 1,
    'reporting.checks': 1,
  });
  assert.deepEqual(
    rows.find((row) => row.kind === 'coverage'),
    { kind: 'coverage', prisma_migrations: true, session: true }
  );
  assert.equal(rows.find((row) => row.kind === 'menu_urls').legacy_rows, 2);
  assert.deepEqual(
    rows.find((row) => row.kind === 'migrations'),
    { applied: 1, kind: 'migrations', rolled_back: 0, unfinished: 0 }
  );
  assert.doesNotMatch(
    JSON.stringify(rows),
    /synthetic-private|synthetic second/u
  );
  assert.equal(f.sql('source', 'SELECT count(*) FROM "Menu"'), '6');
  f.rewrite('source');
  assert.equal(
    f.verify('source').find((row) => row.kind === 'menu_urls').legacy_rows,
    0
  );
});

test('verification refuses missing session or migration coverage', async (t) => {
  const f = await database(t);
  f.seed('source');
  f.verify('source');
  f.sql('source', 'ALTER TABLE session RENAME TO missing_session');
  assert.notEqual(
    f.runFile('source', 'verify-database.sql', { old_base: oldBase }).status,
    0
  );
  f.sql(
    'source',
    'ALTER TABLE missing_session RENAME TO session; DROP TABLE _prisma_migrations'
  );
  assert.notEqual(
    f.runFile('source', 'verify-database.sql', { old_base: oldBase }).status,
    0
  );
});

test('whole database dump and restore retain sessions, migration history and other schemas', async (t) => {
  const f = await database(t);
  f.seed('source');
  const before = f.verify('source');
  f.restore('target', f.dump('source'));
  assert.deepEqual(f.verify('target'), before);
  assert.equal(
    f.sql('target', `SELECT sess->>'secret' FROM session`),
    'synthetic-private-value'
  );
  assert.equal(
    f.sql('target', 'SELECT count(*) FROM reporting.booking_ids'),
    '1'
  );
  f.rewrite('target');
  assert.equal(
    f.verify('source').find((row) => row.kind === 'menu_urls').legacy_rows,
    2
  );
});

test('stopped-target restore retains the previous database and maps ownership to a frozen app role', async (t) => {
  const f = await database(t);
  f.seed('source');
  f.seed('target');
  f.sql(
    'target',
    `INSERT INTO "Booking" (note) VALUES ('retained rehearsal row')`
  );
  // psql stdin sends these individually in the runbook. CREATE DATABASE must
  // not share one -c request's implicit transaction with other statements.
  f.sql('postgres', 'CREATE ROLE target_app NOLOGIN');
  f.sql('postgres', 'ALTER DATABASE target RENAME TO retained_target');
  f.sql(
    'postgres',
    'CREATE DATABASE target OWNER target_app TEMPLATE template0'
  );
  f.restoreExisting('target', f.dump('source'), 'target_app');
  assert.deepEqual(f.verify('target'), f.verify('source'));
  assert.equal(
    f.sql(
      'target',
      `SELECT tableowner FROM pg_tables WHERE schemaname='public' AND tablename='Menu'`
    ),
    'target_app'
  );
  assert.equal(
    f.sql(
      'postgres',
      `SELECT rolcanlogin FROM pg_roles WHERE rolname='target_app'`
    ),
    'f'
  );
  assert.notEqual(f.queryResult('target', 'SELECT 1', 'target_app').status, 0);
  assert.equal(f.sql('retained_target', 'SELECT count(*) FROM "Booking"'), '2');
  assert.equal(
    f.sql(
      'retained_target',
      `SELECT count(*) FROM "Booking" WHERE note='retained rehearsal row'`
    ),
    '1'
  );
});

test('freezing old and new writers preserves pre-freeze and post-switch rows through reverse recovery', async (t) => {
  const f = await database(t);
  f.seed('source');
  f.sql(
    'postgres',
    'CREATE ROLE old_writer LOGIN; CREATE ROLE new_writer NOLOGIN'
  );

  const grant = (db, user) =>
    f.sql(
      db,
      `GRANT USAGE ON SCHEMA public TO ${user};
    GRANT SELECT, INSERT ON "Booking", session TO ${user}; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${user}`
    );

  grant('source', 'old_writer');
  f.sql(
    'source',
    `INSERT INTO "Booking" (note) VALUES ('pre-freeze')`,
    'old_writer'
  );
  const connectedWriter = f.startWriter('source', 'old_writer');
  let connected = false;

  for (let attempt = 0; attempt < 100; attempt += 1) {
    connected =
      f.sql(
        'postgres',
        `SELECT count(*) FROM pg_stat_activity WHERE usename='old_writer'`
      ) === '1';

    if (connected) {
      break;
    }

    await delay(10);
  }

  assert.ok(connected, 'exercise a connection established before the freeze');
  f.sql('postgres', 'ALTER ROLE old_writer NOLOGIN');
  assert.equal(
    f.sql(
      'postgres',
      `SELECT coalesce(bool_and(pg_terminate_backend(pid, 5000)), true)
    FROM pg_stat_activity WHERE usename='old_writer'`
    ),
    't'
  );
  assert.notEqual(
    await connectedWriter,
    0,
    'NOLOGIN must be paired with terminating existing writers'
  );
  assert.notEqual(
    f.queryResult(
      'source',
      `INSERT INTO "Booking" (note) VALUES ('stale DNS write')`,
      'old_writer'
    ).status,
    0
  );
  f.restore('target', f.dump('source'));
  f.rewrite('target');
  assert.equal(f.sql('target', 'SELECT count(*) FROM "Booking"'), '2');
  grant('target', 'new_writer');
  assert.notEqual(
    f.queryResult(
      'target',
      `INSERT INTO "Booking" (note) VALUES ('premature')`,
      'new_writer'
    ).status,
    0
  );
  f.sql('postgres', 'ALTER ROLE new_writer LOGIN');
  f.sql(
    'target',
    `INSERT INTO "Booking" (note) VALUES ('post-switch');
    INSERT INTO session VALUES ('post-switch-session', '{"fixture":true}', '2030-01-01')`,
    'new_writer'
  );
  f.sql('postgres', 'ALTER ROLE new_writer NOLOGIN');
  assert.notEqual(
    f.queryResult(
      'target',
      `INSERT INTO "Booking" (note) VALUES ('late target write')`,
      'new_writer'
    ).status,
    0
  );
  f.restore('reverse_target', f.dump('target'));
  assert.equal(f.rewrite('reverse_target', newBase, oldBase).changed_rows, 3);
  grant('reverse_target', 'old_writer');
  // Both writers remain frozen until reverse verification and object transfer.
  assert.notEqual(
    f.queryResult('reverse_target', 'SELECT 1', 'old_writer').status,
    0
  );
  assert.equal(f.sql('reverse_target', 'SELECT count(*) FROM "Booking"'), '3');
  assert.equal(f.sql('reverse_target', 'SELECT count(*) FROM session'), '2');
  assert.equal(
    f.sql('reverse_target', 'SELECT count(*) FROM _prisma_migrations'),
    '1'
  );
  assert.equal(
    f.sql(
      'reverse_target',
      `SELECT count(*) FROM "Booking" WHERE note='post-switch'`
    ),
    '1'
  );
  assert.equal(
    f.sql(
      'reverse_target',
      `INSERT INTO "Booking" (note) VALUES ('sequence check') RETURNING id`
    ),
    '4'
  );
  assert.equal(
    f.sql('source', 'SELECT count(*) FROM "Booking"'),
    '2',
    'the stale source is retained, not resumed'
  );
  f.sql('postgres', 'ALTER ROLE old_writer LOGIN');
  f.sql(
    'reverse_target',
    `INSERT INTO "Booking" (note) VALUES ('resumed sole writer')`,
    'old_writer'
  );
});
