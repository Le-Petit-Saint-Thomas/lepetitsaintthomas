import { Database } from 'bun:sqlite';

import { HttpServerRequest } from 'effect/http';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { peerAddressOf } from '#app/routes.ts';
import { SERVER_MAX_REQUEST_BODY_BYTES } from '#app/server.ts';
import { createLocalD1Database } from '#shared/local-d1.ts';
import { applyLocalMigrations } from '#shared/migrations.ts';
import { createLocalR2Bucket } from '#storage/local-r2.ts';
import { loadTestMigrations } from '#test/app.ts';
import { createWorkerHandler, rewriteAssetsRequest } from '#worker.ts';
import type { WorkerEnv } from '#worker.ts';

const sqlite = new Database(':memory:');
const d1 = createLocalD1Database(sqlite);
const backing = new Map<string, Uint8Array>();
const r2 = createLocalR2Bucket(backing);
const worker = createWorkerHandler();

const env: WorkerEnv = {
  ADMIN_CLIENT_URL: 'https://admin.lepetitsaintthomas.com',
  BETTER_AUTH_SECRET: 'test-better-auth-secret-0123456789abcdef',
  DB: d1,
  GMAIL_SENDER_EMAIL: 'contact@lepetitsaintthomas.com',
  GMAIL_SERVICE_ACCOUNT_EMAIL: 'lpst-mailer@lpst-prod.iam.gserviceaccount.com',
  GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY: 'unused-in-read-tests',
  GOOGLE_CLIENT_ID: 'test-google-client-id',
  GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
  LCST_CONTACT_EMAIL: 'clos@example.test',
  LPST_RESERVATION_EMAIL: 'restaurant@example.test',
  MENUS_BUCKET: r2,
  NODE_ENV: 'production',
  SERVER_URL: 'https://api.lepetitsaintthomas.com',
  STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com',
};

const pdfBytes = new TextEncoder().encode('%PDF-1.7 Cloudflare Worker R2 menu');

beforeAll(async () => {
  await applyLocalMigrations(d1, loadTestMigrations());
  backing.set('menus/menu/1.pdf', pdfBytes);
});

afterAll(async () => {
  await worker.dispose(env);
  sqlite.close();
});

test('assets.lepetitsaintthomas.com serves /menus/* from R2 without cookies and blocks non-menu paths', async () => {
  const ok = await worker.fetch(
    new Request('https://assets.lepetitsaintthomas.com/menus/menu/1.pdf', {
      headers: {
        authorization: 'Bearer should-be-stripped',
        cookie: 'session=should-be-stripped',
        origin: 'https://lepetitsaintthomas.com',
      },
    }),
    env
  );

  expect(ok.status).toBe(200);
  expect(ok.headers.get('content-type')).toBe('application/pdf');
  expect(ok.headers.get('set-cookie')).toBeNull();
  expect(ok.headers.get('access-control-allow-origin')).toBe('https://lepetitsaintthomas.com');
  expect(new Uint8Array(await ok.arrayBuffer())).toEqual(pdfBytes);

  const partial = await worker.fetch(
    new Request('https://assets.lepetitsaintthomas.com/menus/menu/1.pdf', {
      headers: { range: 'bytes=0-3' },
    }),
    env
  );

  expect(partial.status).toBe(206);
  expect(partial.headers.get('content-range')).toBe(`bytes 0-3/${pdfBytes.byteLength}`);
  await expect(partial.text()).resolves.toBe('%PDF');

  const notModified = await worker.fetch(
    new Request('https://assets.lepetitsaintthomas.com/menus/menu/1.pdf', {
      headers: { 'if-none-match': ok.headers.get('etag') ?? '' },
    }),
    env
  );

  expect(notModified.status).toBe(304);

  const preflight = await worker.fetch(
    new Request('https://assets.lepetitsaintthomas.com/menus/menu/1.pdf', {
      headers: { origin: 'https://lepetitsaintthomas.com' },
      method: 'OPTIONS',
    }),
    env
  );

  expect(preflight.status).toBe(204);

  const blockedPath = await worker.fetch(
    new Request('https://assets.lepetitsaintthomas.com/health'),
    env
  );

  expect(blockedPath.status).toBe(404);

  const blockedMethod = await worker.fetch(
    new Request('https://assets.lepetitsaintthomas.com/menus/menu/1.pdf', { method: 'POST' }),
    env
  );

  expect(blockedMethod.status).toBe(405);
  expect(blockedMethod.headers.get('allow')).toBe('GET, HEAD, OPTIONS');

  const rewritten = rewriteAssetsRequest(
    new Request('https://assets.lepetitsaintthomas.com/menus/menu/1.pdf', {
      headers: { authorization: 'Bearer secret', cookie: 'sid=1' },
    })
  );

  expect(rewritten.kind).toBe('forward');

  if (rewritten.kind === 'forward') {
    expect(new URL(rewritten.request.url).pathname).toBe('/menu/files/menus/menu/1.pdf');
    expect(rewritten.request.headers.get('cookie')).toBeNull();
    expect(rewritten.request.headers.get('authorization')).toBeNull();
    expect(rewritten.stripSetCookie).toBe(true);
  }
});

test('api.lepetitsaintthomas.com answers /health and rejects Content-Length above 12 MiB with 413', async () => {
  const health = await worker.fetch(new Request('https://api.lepetitsaintthomas.com/health'), env);

  expect(health.status).toBe(200);
  await expect(health.text()).resolves.toBe('OK');
  expect(health.headers.get('x-frame-options')).toBe('DENY');
  expect(health.headers.get('vary')).toBe('Origin');

  // Production Worker must refuse localhost origins while allowing production origins.
  const localhostOrigin = await worker.fetch(
    new Request('https://api.lepetitsaintthomas.com/menu/public', {
      headers: { origin: 'http://localhost:3001' },
    }),
    env
  );

  expect(localhostOrigin.status).toBe(403);
  expect(localhostOrigin.headers.get('access-control-allow-origin')).toBeNull();

  const prodOrigin = await worker.fetch(
    new Request('https://api.lepetitsaintthomas.com/menu/public', {
      headers: { origin: 'https://admin.lepetitsaintthomas.com' },
    }),
    env
  );

  expect(prodOrigin.status).toBe(200);
  expect(prodOrigin.headers.get('access-control-allow-origin')).toBe(
    'https://admin.lepetitsaintthomas.com'
  );

  const oversized = await worker.fetch(
    new Request('https://api.lepetitsaintthomas.com/menu/menu', {
      headers: {
        'content-length': String(SERVER_MAX_REQUEST_BODY_BYTES + 1),
      },
      method: 'PUT',
    }),
    env
  );

  expect(oversized.status).toBe(413);
});

test('Cloudflare Worker edge mode trusts cf-connecting-ip authoritatively while standalone mode requires a loopback proxy', () => {
  const req = HttpServerRequest.fromWeb(
    new Request('https://api.lepetitsaintthomas.com/newsletterSubscription', {
      headers: {
        'cf-connecting-ip': '198.51.100.42',
        'x-forwarded-for': '203.0.113.7',
      },
    })
  );

  expect(peerAddressOf(req, true)).toBe('198.51.100.42');
  expect(peerAddressOf(req, false)).toBe('203.0.113.7');
});
