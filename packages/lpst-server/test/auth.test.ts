// Better Auth itself, on the real database: what a browser can do before
// Google is involved, and that nothing is reachable without a session.
import { Effect, Layer, ManagedRuntime } from 'effect';
import { HttpServerRequest } from 'effect/http';
import { afterAll, expect, test } from 'vitest';

import { Auth, AuthLive } from '#auth/auth.ts';
import { isStaffEmail } from '#auth/options.ts';
import { DatabaseLive } from '#shared/database.ts';
import { MigrationsLive } from '#shared/migrations.ts';

const runtime = ManagedRuntime.make(
  AuthLive.pipe(Layer.provideMerge(MigrationsLive), Layer.provideMerge(DatabaseLive))
);

afterAll(async () => {
  await runtime.dispose();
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
});
