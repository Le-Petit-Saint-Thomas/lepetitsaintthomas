import type { IncomingHttpHeaders, Server } from 'node:http';

import type { IUserRepository } from '@application/interfaces/i-user-repository';
import type { User } from '@domain/entities/user';
import { buildApp } from '@presentation/app';
import { MemoryStore } from 'express-session';
import passport from 'passport';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildTestDependencies } from '../../../test-support/dependencies';
import { sendHttpRequest, startHttpServer, stopHttpServer } from '../../../test-support/http';

interface GooglePassport extends passport.PassportStatic {
  _strategy: (name: string) => { _oauth2: GoogleTransport };
}

const hasStrategyAccess = (value: unknown): value is GooglePassport =>
  value !== null &&
  typeof value === 'object' &&
  '_strategy' in value &&
  typeof value._strategy === 'function';

const oauthCallbackPath = (state?: string, code = 'fixture-code') =>
  `/auth/google/callback?code=${code}${
    state === undefined ? '' : `&state=${encodeURIComponent(state)}`
  }`;

interface HttpResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

interface OAuthTokenMetadata {
  token_type: string;
}

interface GoogleTransport {
  getOAuthAccessToken: (
    code: string,
    params: { grant_type: string; redirect_uri: string },
    done: (
      error: Error | null,
      accessToken: string,
      refreshToken: string,
      params: OAuthTokenMetadata
    ) => void
  ) => void;
  get: (
    url: string,
    accessToken: string,
    done: (error: Error | null, body: string) => void
  ) => void;
}

const originalEnv = { ...process.env };
const adminURL = 'https://admin.lepetitsaintthomas.com';
const callbackURL = 'https://api.lepetitsaintthomas.com/auth/google/callback';
const googleProfile = {
  email: 'fixture@lepetitsaintthomas.com',
  email_verified: true,
  family_name: 'Admin',
  given_name: 'Fixture',
  hd: 'lepetitsaintthomas.com',
  locale: 'fr',
  name: 'Fixture Admin',
  picture: 'https://example.org/fixture-avatar.png',
  sub: 'fixture-google-id',
};

describe('google OAuth state (real application HTTP and Passport)', () => {
  let server: Server;
  let tokenExchanges: string[];
  let users: Map<string, User>;
  let profile: typeof googleProfile;

  beforeAll(async () => {
    vi.spyOn(console, 'log').mockReturnValue();
    process.env = {
      ...originalEnv,
      ADMIN_CLIENT_URL: adminURL,
      CLIENT_URL: 'https://lepetitsaintthomas.com',
      DATABASE_URL: 'postgresql://invalid:invalid@127.0.0.1:1/invalid',
      GOOGLE_CLIENT_ID: 'fixture-client',
      GOOGLE_CLIENT_SECRET: 'fixture-secret',
      NODE_ENV: 'production',
      SERVER_URL: 'https://api.lepetitsaintthomas.com',
      SESSION_KEY: 'isolated-oauth-session-fixture',
    };
    const userRepository: IUserRepository = {
      create(input) {
        const user = {
          ...input,
          createdAt: new Date('2026-01-01'),
          id: 'fixture-user-id',
          updatedAt: new Date('2026-01-01'),
        };
        users.set(user.id, user);
        return Promise.resolve(user);
      },
      findByEmail(email) {
        return Promise.resolve([...users.values()].find((user) => user.email === email) ?? null);
      },
      findByGoogleId(id) {
        return Promise.resolve([...users.values()].find((user) => user.googleId === id) ?? null);
      },
      findById(id) {
        return Promise.resolve(users.get(id) ?? null);
      },
      update(id, input) {
        const existing = users.get(id);
        if (!existing) {
          throw new Error(`Unknown fixture user ${id}`);
        }
        const user = { ...existing, ...input };
        users.set(id, user);
        return Promise.resolve(user);
      },
    };
    const dependencies = buildTestDependencies({
      logger: { debug() {}, error() {}, info() {}, warn() {} },
      userRepository,
    });
    const app = buildApp(dependencies, { sessionStore: new MemoryStore() });

    if (!hasStrategyAccess(passport)) {
      throw new Error('Passport did not expose the registered Google strategy');
    }
    const strategy = passport._strategy('google');
    // Replace only Google HTTP transports. Reject unexpected fixture requests so
    // a broken token/profile request cannot silently satisfy a successful login.
    strategy._oauth2.getOAuthAccessToken = (code, params, done) => {
      tokenExchanges.push(code);
      if (
        !code.startsWith('fixture-code') ||
        params.grant_type !== 'authorization_code' ||
        params.redirect_uri !== callbackURL
      ) {
        throw new Error('Unexpected Google token exchange');
      }
      return done(null, 'fixture-access-token', 'fixture-refresh-token', { token_type: 'Bearer' });
    };
    strategy._oauth2.get = (url, token, done) => {
      if (
        url !== 'https://www.googleapis.com/oauth2/v3/userinfo' ||
        token !== 'fixture-access-token'
      ) {
        throw new Error('Unexpected Google profile request');
      }
      return done(null, JSON.stringify(profile));
    };
    server = await startHttpServer(app);
  });

  beforeEach(() => {
    users = new Map();
    tokenExchanges = [];
    profile = { ...googleProfile };
  });

  afterAll(async () => {
    await stopHttpServer(server);
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  const browser = () => {
    let cookie: string | undefined;
    return {
      async get(path: string): Promise<HttpResponse> {
        const response = await sendHttpRequest(server, {
          headers: { 'X-Forwarded-Proto': 'https', ...(cookie && { Cookie: cookie }) },
          path,
          timeout: 2000,
        });
        const setCookie = response.headers['set-cookie']?.[0];
        if (setCookie) {
          [cookie] = setCookie.split(';');
        }
        return { ...response, body: response.body.toString() };
      },
    };
  };

  const begin = async (client: ReturnType<typeof browser>) => {
    const response = await client.get('/auth/google');
    const { location } = response.headers;
    if (!location) {
      throw new Error('OAuth initiation did not redirect');
    }
    const state = new URL(location).searchParams.get('state');
    if (!state) {
      throw new Error('OAuth initiation did not provide state');
    }
    return { location, response, state };
  };

  const expectUnauthenticated = async (client: ReturnType<typeof browser>) => {
    const status = await client.get('/auth/status');
    expect(status.status).toBe(200);
    expect(JSON.parse(status.body)).toStrictEqual({ authenticated: false });
    const awaitedResult1 = await client.get('/auth/me');
    expect(awaitedResult1.status).toBe(401);
  };

  it('rejects a missing-state callback from a browser that never initiated login', async () => {
    const client = browser();
    const response = await client.get(oauthCallbackPath());
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(`${adminURL}?error=auth_failed`);
    await expectUnauthenticated(client);
    expect(tokenExchanges).toStrictEqual([]);
    expect(users.size).toBe(0);
  });

  it('sends distinct random state and a secure pre-login session cookie on initiation', async () => {
    const first = await begin(browser());
    const second = await begin(browser());
    expect(first.response.status).toBe(302);
    const authorization = new URL(first.location);
    expect(authorization.origin).toBe('https://accounts.google.com');
    expect(authorization.searchParams.get('redirect_uri')).toBe(callbackURL);
    expect(authorization.searchParams.get('scope')).toBe('profile email');
    expect(authorization.searchParams.get('prompt')).toBe('select_account');
    expect(first.state).toStrictEqual(expect.any(String));
    expect(first.state.length).toBeGreaterThanOrEqual(24);
    expect(second.state).toStrictEqual(expect.any(String));
    expect(second.state).not.toBe(first.state);
    expect(first.response.headers['set-cookie']?.[0]).toMatch(/^connect\.sid=/u);
    expect(first.response.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(first.response.headers['set-cookie']?.[0]).toContain('Secure');
    expect(first.response.headers['set-cookie']?.[0]).toContain('SameSite=Lax');
    expect(tokenExchanges).toStrictEqual([]);
  });

  it('authenticates a valid same-session callback and preserves the admin response format', async () => {
    const client = browser();
    const { state } = await begin(client);
    const response = await client.get(oauthCallbackPath(state));
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(adminURL);
    const expectedUser = {
      displayName: 'Fixture Admin',
      email: 'fixture@lepetitsaintthomas.com',
      firstName: 'Fixture',
      id: 'fixture-user-id',
      lastName: 'Admin',
      picture: 'https://example.org/fixture-avatar.png',
    };
    const awaitedResult2 = await client.get('/auth/status');
    expect(JSON.parse(awaitedResult2.body)).toStrictEqual({
      authenticated: true,
      user: expectedUser,
    });
    const me = await client.get('/auth/me');
    expect(me.status).toBe(200);
    expect(JSON.parse(me.body)).toStrictEqual(expectedUser);
    expect(tokenExchanges).toStrictEqual(['fixture-code']);
  });

  it.each(['missing', 'mismatched'])(
    'rejects %s state in the initiating session before token exchange',
    async (kind) => {
      const client = browser();
      await begin(client);
      const response = await client.get(
        oauthCallbackPath(kind === 'missing' ? undefined : 'wrong-state')
      );
      expect(response.headers.location).toBe(`${adminURL}?error=auth_failed`);
      await expectUnauthenticated(client);
      expect(tokenExchanges).toStrictEqual([]);
      expect(users.size).toBe(0);
    }
  );

  it("rejects another session's state without consuming the initiating session's login", async () => {
    const initiator = browser();
    const other = browser();
    const { state } = await begin(initiator);
    await begin(other);
    const response = await other.get(oauthCallbackPath(state));
    expect(response.headers.location).toBe(`${adminURL}?error=auth_failed`);
    await expectUnauthenticated(other);
    expect(tokenExchanges).toStrictEqual([]);
    const awaitedResult3 = await initiator.get(oauthCallbackPath(state));
    expect(awaitedResult3.headers.location).toBe(adminURL);
    expect(tokenExchanges).toStrictEqual(['fixture-code']);
  });

  it('rejects replay of consumed state in the same session before token exchange', async () => {
    const client = browser();
    const { state } = await begin(client);
    // A valid state is consumed even if the app rejects the account's domain.
    // This keeps the caller unauthenticated and tests replay in the same session.
    profile = { ...googleProfile, email: 'fixture@example.org', hd: 'example.org' };
    const awaitedResult4 = await client.get(oauthCallbackPath(state));
    expect(awaitedResult4.headers.location).toBe(`${adminURL}?error=auth_failed`);
    expect(tokenExchanges).toStrictEqual(['fixture-code']);
    profile = { ...googleProfile };
    const response = await client.get(oauthCallbackPath(state, 'fixture-code-replay'));
    expect(response.headers.location).toBe(`${adminURL}?error=auth_failed`);
    await expectUnauthenticated(client);
    expect(tokenExchanges).toStrictEqual(['fixture-code']);
    expect(users.size).toBe(0);
  });
});
