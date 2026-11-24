import { defineConfig } from 'vitest/config';

// Integration tests: a real Postgres and a real SMTP catcher (Mailpit),
// from `docker compose -f packages/lpst-infra/docker/compose.dev.yaml up`
// locally and CI's service containers. Storage and sign-in are stand-ins
// (test/app.ts); Better Auth itself is exercised in test/auth.test.ts.
const env = {
  BETTER_AUTH_SECRET: 'test-only-secret-0123456789abcdef0123456789',
  DATABASE_URL: process.env['DATABASE_URL'] ?? 'postgres://lpst:lpst@localhost:54329/lpst',
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  LCST_CONTACT_EMAIL: 'clos@example.test',
  LPST_RESERVATION_EMAIL: 'restaurant@example.test',
  MAILPIT_URL: process.env['MAILPIT_URL'] ?? 'http://localhost:28025',
  MAIL_FROM: 'no-reply@example.test',
  MAIL_HOST: process.env['MAIL_HOST'] ?? 'localhost',
  MAIL_PORT: process.env['MAIL_PORT'] ?? '21025',
  MAIL_REQUIRE_TLS: 'false',
  MAIL_SECURE: 'false',
};

export default defineConfig({
  test: {
    env,
    // One database for the run: files take turns.
    fileParallelism: false,
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
  },
});
