// Runs the server integration suite against a fresh throwaway Postgres database
// created for this process/shard and dropped when the run finishes.
import { randomBytes } from 'node:crypto';
import path from 'node:path';

import { Client } from 'pg';

const serverRoot = path.join(import.meta.dirname, '..');

const baseUrl = new URL(process.env['DATABASE_URL'] ?? 'postgres://lpst:lpst@localhost:54329/lpst');
const shardSlug = (process.env['LPST_TEST_SHARD'] ?? 'all').replaceAll(/[^a-zA-Z0-9]+/gu, '_');
const throwawayDb = `lpst_test_${shardSlug}_${process.pid}_${randomBytes(4).toString('hex')}`;

const adminUrl = new URL(baseUrl.href);

adminUrl.pathname = '/postgres';

const targetUrl = new URL(baseUrl.href);

targetUrl.pathname = `/${throwawayDb}`;

const admin = new Client({ connectionString: adminUrl.href });

await admin.connect();

let exitCode = 1;

try {
  await admin.query(`CREATE DATABASE "${throwawayDb}"`);

  const env = {
    ...process.env,
    BETTER_AUTH_SECRET:
      process.env['BETTER_AUTH_SECRET'] ?? 'test-only-secret-0123456789abcdef0123456789',
    DATABASE_URL: targetUrl.href,
    GOOGLE_CLIENT_ID: process.env['GOOGLE_CLIENT_ID'] ?? 'test-client-id',
    GOOGLE_CLIENT_SECRET: process.env['GOOGLE_CLIENT_SECRET'] ?? 'test-client-secret',
    LCST_CONTACT_EMAIL: process.env['LCST_CONTACT_EMAIL'] ?? 'clos@example.test',
    LPST_RESERVATION_EMAIL: process.env['LPST_RESERVATION_EMAIL'] ?? 'restaurant@example.test',
    MAIL_FROM: process.env['MAIL_FROM'] ?? 'no-reply@example.test',
    MAIL_HOST: process.env['MAIL_HOST'] ?? 'localhost',
    MAIL_PORT: process.env['MAIL_PORT'] ?? '21025',
    MAIL_REQUIRE_TLS: process.env['MAIL_REQUIRE_TLS'] ?? 'false',
    MAIL_SECURE: process.env['MAIL_SECURE'] ?? 'false',
    MAILPIT_URL: process.env['MAILPIT_URL'] ?? 'http://localhost:28025',
  };

  const extraArgs = process.argv.slice(2);

  const child = Bun.spawnSync(
    [process.execPath, 'test', '--isolate', '--randomize', '--timeout=30000', ...extraArgs, 'test'],
    {
      cwd: serverRoot,
      env,
      stderr: 'inherit',
      stdout: 'inherit',
    }
  );

  exitCode = child.exitCode ?? 1;
} finally {
  await admin.query(
    'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
    [throwawayDb]
  );
  await admin.query(`DROP DATABASE IF EXISTS "${throwawayDb}"`);
  await admin.end();
}

process.exit(exitCode);
