// Better Auth itself, on the real Drizzle SQLite/D1 schema: what a browser
// can do before Google is involved, and that nothing is reachable without a
// session.
import { Database } from 'bun:sqlite';

import { ConfigProvider, Effect, Layer, ManagedRuntime } from 'effect';
import { HttpServerRequest } from 'effect/http';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { Auth, AuthLive } from '#auth/auth.ts';
import { isStaffEmail } from '#auth/options.ts';
import { D1Binding } from '#shared/database.ts';
import { createLocalD1Database } from '#shared/local-d1.ts';
import { applyLocalMigrations } from '#shared/migrations.ts';
import { loadTestMigrations } from '#test/app.ts';

const sqlite = new Database(':memory:');
const d1 = createLocalD1Database(sqlite);

const runtime = ManagedRuntime.make(
  AuthLive.pipe(
    Layer.provide(Layer.succeed(D1Binding, d1)),
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromEnvRecord({
          ADMIN_CLIENT_URL: 'http://localhost:3001',
          BETTER_AUTH_SECRET: 'test-better-auth-secret-0123456789abcdef',
          GOOGLE_CLIENT_ID: 'test-google-client-id',
          GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
          NODE_ENV: 'test',
          SERVER_URL: 'http://localhost:4000',
        })
      )
    )
  )
);

beforeAll(async () => {
  await applyLocalMigrations(d1, loadTestMigrations());
});

afterAll(async () => {
  await runtime.dispose();
  sqlite.close();
});

const hasUrl = (value: unknown): value is { readonly url: string } =>
  typeof value === 'object' && value !== null && 'url' in value && typeof value.url === 'string';

const call = (path: string, init?: RequestInit) =>
  runtime.runPromise(
    Effect.gen(function* callAuth() {
      const auth = yield* Auth;

      return yield* Effect.promise(() =>
        auth.handle(new Request(`http://localhost:4000${path}`, init))
      );
    })
  );

test('nobody is signed in without a session cookie', async () => {
  const session = await call('/auth/get-session');

  expect(session.status).toBe(200);
  expect(await session.json()).toBeNull();

  const refusal = await runtime.runPromise(
    Effect.gen(function* refusal() {
      const auth = yield* Auth;

      return yield* Effect.flip(
        auth.admin(HttpServerRequest.fromWeb(new Request('http://localhost:4000/menu')))
      );
    })
  );

  expect(refusal.status).toBe(401);
});

test('sign-in sends the browser to Google, narrowed to the staff domain', async () => {
  const answer = await call('/auth/sign-in/social', {
    body: JSON.stringify({
      callbackURL: 'http://localhost:3001/',
      provider: 'google',
    }),
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3001',
    },
    method: 'POST',
  });

  expect(answer.status).toBe(200);

  const payload: unknown = await answer.json();

  if (!hasUrl(payload)) {
    throw new Error('Expected redirect url in sign-in response');
  }

  const google = new URL(payload.url);

  expect(google.hostname).toBe('accounts.google.com');
  expect(google.searchParams.get('hd')).toBe('lepetitsaintthomas.com');
  // The address already registered in the Google Cloud console.
  expect(google.searchParams.get('redirect_uri')).toBe(
    'http://localhost:4000/auth/google/callback'
  );
});

test('a sign-in started from another origin is refused', async () => {
  const answer = await call('/auth/sign-in/social', {
    body: JSON.stringify({
      callbackURL: 'https://evil.example/',
      provider: 'google',
    }),
    headers: {
      'content-type': 'application/json',
      origin: 'https://evil.example',
    },
    method: 'POST',
  });

  expect(answer.status).toBe(403);
});

test('passwords are off: there is no way in but Google and passkeys', async () => {
  const answer = await call('/auth/sign-in/email', {
    body: JSON.stringify({ email: 'chef@lepetitsaintthomas.com', password: 'x' }),
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3001',
    },
    method: 'POST',
  });

  expect(answer.ok).toBe(false);
});

test('only the restaurant’s own addresses count as staff', () => {
  expect(isStaffEmail('Chef@LePetitSaintThomas.com')).toBe(true);
  expect(isStaffEmail('chef@gmail.com')).toBe(false);
  expect(isStaffEmail('chef@lepetitsaintthomas.com.evil.example')).toBe(false);
  expect(isStaffEmail('chef@notlepetitsaintthomas.com')).toBe(false);
  expect(isStaffEmail('@lepetitsaintthomas.com')).toBe(false);
  expect(isStaffEmail('attacker@evil.example@lepetitsaintthomas.com')).toBe(false);
  expect(isStaffEmail(' @lepetitsaintthomas.com')).toBe(false);
});

const signBetterAuthCookie = async (token: string, secret: string): Promise<string> => {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { hash: 'SHA-256', name: 'HMAC' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(token)));
  let binary = '';

  for (const byte of sig) {
    binary += String.fromCodePoint(byte);
  }

  return encodeURIComponent(`${token}.${btoa(binary)}`);
};

test('a valid signed session succeeds only when the staff user is verified', async () => {
  const now = Date.now();
  const secret = 'test-better-auth-secret-0123456789abcdef';

  await d1
    .prepare(
      'INSERT INTO "user" ("id", "name", "email", "email_verified", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind('verified-user', 'Chef', 'chef@lepetitsaintthomas.com', 1, now, now)
    .run();

  await d1
    .prepare(
      'INSERT INTO "session" ("id", "expires_at", "token", "created_at", "updated_at", "user_id") VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind('verified-session', now + 3_600_000, 'verified-token-value', now, now, 'verified-user')
    .run();

  const verifiedCookie = await signBetterAuthCookie('verified-token-value', secret);

  const admin = await runtime.runPromise(
    Effect.gen(function* checkVerified() {
      const auth = yield* Auth;

      return yield* auth.admin(
        HttpServerRequest.fromWeb(
          new Request('http://localhost:4000/menu', {
            headers: { cookie: `better-auth.session_token=${verifiedCookie}` },
          })
        )
      );
    })
  );

  expect(admin.email).toBe('chef@lepetitsaintthomas.com');

  // Flip email_verified to 0: the exact same valid signed session must now be refused with 401.
  await d1
    .prepare('UPDATE "user" SET "email_verified" = 0 WHERE "id" = ?')
    .bind('verified-user')
    .run();

  const refusal = await runtime.runPromise(
    Effect.gen(function* checkUnverified() {
      const auth = yield* Auth;

      return yield* Effect.flip(
        auth.admin(
          HttpServerRequest.fromWeb(
            new Request('http://localhost:4000/menu', {
              headers: { cookie: `better-auth.session_token=${verifiedCookie}` },
            })
          )
        )
      );
    })
  );

  expect(refusal.status).toBe(401);
});
