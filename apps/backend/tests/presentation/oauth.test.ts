import { IncomingHttpHeaders, request, Server } from 'http';
import { AddressInfo } from 'net';
import passport from 'passport';
import { IUserRepository } from '@application/interfaces';
import { User } from '@domain/entities';
import { buildApp } from '@presentation/app';
import { Dependencies } from '@presentation/container';

// PostgreSQL is the external session persistence boundary. Keep express-session,
// Passport, the Google strategy (including profile parsing) and app routes real.
jest.mock('connect-pg-simple', () => {
  const { MemoryStore } = jest.requireActual('express-session');
  return () => class IsolatedSessionStore extends MemoryStore {};
});
jest.mock('pg', () => ({
  Pool: class {
    connect() {
      throw new Error('Database access is forbidden in the OAuth fixture');
    }

    query() {
      throw new Error('Database access is forbidden in the OAuth fixture');
    }
  },
}));

interface HttpResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

interface GoogleTransport {
  getOAuthAccessToken: (
    code: string,
    params: { grant_type: string; redirect_uri: string },
    done: (error: Error | null, accessToken: string, refreshToken: string, params: object) => void,
  ) => void;
  get: (
    url: string,
    accessToken: string,
    done: (error: Error | null, body: string) => void,
  ) => void;
}

const originalEnv = { ...process.env };
const adminURL = 'https://admin.lepetitsaintthomas.com';
const callbackURL = 'https://api.lepetitsaintthomas.com/auth/google/callback';
const googleProfile = {
  sub: 'fixture-google-id',
  name: 'Fixture Admin',
  given_name: 'Fixture',
  family_name: 'Admin',
  picture: 'https://example.org/fixture-avatar.png',
  email: 'fixture@lepetitsaintthomas.com',
  email_verified: true,
  hd: 'lepetitsaintthomas.com',
  locale: 'fr',
};

describe('Google OAuth state (real application HTTP and Passport)', () => {
  let server: Server;
  let tokenExchanges: string[];
  let users: Map<string, User>;
  let profile: typeof googleProfile;

  beforeAll(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    process.env = {
      ...originalEnv,
      NODE_ENV: 'production',
      GOOGLE_CLIENT_ID: 'fixture-client',
      GOOGLE_CLIENT_SECRET: 'fixture-secret',
      SERVER_URL: 'https://api.lepetitsaintthomas.com',
      CLIENT_URL: 'https://lepetitsaintthomas.com',
      ADMIN_CLIENT_URL: adminURL,
      SESSION_KEY: 'isolated-oauth-session-fixture',
      DATABASE_URL: 'postgresql://invalid:invalid@127.0.0.1:1/invalid',
    };
    const userRepository: IUserRepository = {
      async findByGoogleId(id) {
        return [...users.values()].find((user) => user.googleId === id) ?? null;
      },
      async findByEmail(email) {
        return [...users.values()].find((user) => user.email === email) ?? null;
      },
      async findById(id) {
        return users.get(id) ?? null;
      },
      async create(input) {
        const user = {
          ...input,
          id: 'fixture-user-id',
          createdAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-01'),
        };
        users.set(user.id, user);
        return user;
      },
      async update(id, input) {
        const user = { ...users.get(id)!, ...input };
        users.set(id, user);
        return user;
      },
    };
    const dependencies = {
      userRepository,
      logger: { debug() {}, info() {}, warn() {}, error() {} },
    } as unknown as Dependencies;
    const app = buildApp(dependencies);
    const strategy = (
      passport as unknown as { _strategy(name: string): { _oauth2: GoogleTransport } }
    )._strategy('google');
    // Replace only Google HTTP transports. Reject unexpected fixture requests so
    // a broken token/profile request cannot silently satisfy a successful login.
    strategy._oauth2.getOAuthAccessToken = (code, params, done) => {
      tokenExchanges.push(code);
      expect(code).toMatch(/^fixture-code/);
      expect(params).toEqual({ grant_type: 'authorization_code', redirect_uri: callbackURL });
      done(null, 'fixture-access-token', 'fixture-refresh-token', { token_type: 'Bearer' });
    };
    strategy._oauth2.get = (url, token, done) => {
      expect(url).toBe('https://www.googleapis.com/oauth2/v3/userinfo');
      expect(token).toBe('fixture-access-token');
      done(null, JSON.stringify(profile));
    };
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
  });

  beforeEach(() => {
    users = new Map();
    tokenExchanges = [];
    profile = { ...googleProfile };
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  const browser = () => {
    let cookie: string | undefined;
    return {
      async get(path: string): Promise<HttpResponse> {
        return new Promise((resolve, reject) => {
          const req = request(
            {
              host: '127.0.0.1',
              port: (server.address() as AddressInfo).port,
              path,
              headers: {
                'X-Forwarded-Proto': 'https',
                ...(cookie ? { Cookie: cookie } : {}),
                Connection: 'close',
              },
            },
            (res) => {
              const chunks: Buffer[] = [];
              res.on('data', (chunk) => chunks.push(chunk));
              res.on('end', () => {
                const setCookie = res.headers['set-cookie']?.[0];
                if (setCookie) cookie = setCookie.split(';')[0];
                resolve({
                  status: res.statusCode!,
                  headers: res.headers,
                  body: Buffer.concat(chunks).toString(),
                });
              });
            },
          );
          req.on('error', reject);
          req.setTimeout(2000, () => req.destroy(new Error('OAuth fixture request timed out')));
          req.end();
        });
      },
    };
  };

  const begin = async (client: ReturnType<typeof browser>) => {
    const response = await client.get('/auth/google');
    return { response, state: new URL(response.headers.location!).searchParams.get('state')! };
  };

  const callback = (state?: string, code = 'fixture-code') =>
    `/auth/google/callback?code=${code}${
      state === undefined ? '' : `&state=${encodeURIComponent(state)}`
    }`;

  const expectUnauthenticated = async (client: ReturnType<typeof browser>) => {
    const status = await client.get('/auth/status');
    expect(status.status).toBe(200);
    expect(JSON.parse(status.body)).toEqual({ authenticated: false });
    expect((await client.get('/auth/me')).status).toBe(401);
  };

  it('rejects a missing-state callback from a browser that never initiated login', async () => {
    const client = browser();
    const response = await client.get(callback());
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(`${adminURL}?error=auth_failed`);
    await expectUnauthenticated(client);
    expect(tokenExchanges).toEqual([]);
    expect(users.size).toBe(0);
  });

  it('sends distinct random state and a secure pre-login session cookie on initiation', async () => {
    const first = await begin(browser());
    const second = await begin(browser());
    expect(first.response.status).toBe(302);
    const authorization = new URL(first.response.headers.location!);
    expect(authorization.origin).toBe('https://accounts.google.com');
    expect(authorization.searchParams.get('redirect_uri')).toBe(callbackURL);
    expect(authorization.searchParams.get('scope')).toBe('profile email');
    expect(authorization.searchParams.get('prompt')).toBe('select_account');
    expect(first.state).toEqual(expect.any(String));
    expect(first.state.length).toBeGreaterThanOrEqual(24);
    expect(second.state).toEqual(expect.any(String));
    expect(second.state).not.toBe(first.state);
    expect(first.response.headers['set-cookie']?.[0]).toMatch(/^connect\.sid=/);
    expect(first.response.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(first.response.headers['set-cookie']?.[0]).toContain('Secure');
    expect(first.response.headers['set-cookie']?.[0]).toContain('SameSite=Lax');
    expect(tokenExchanges).toEqual([]);
  });

  it('authenticates a valid same-session callback and preserves the admin response format', async () => {
    const client = browser();
    const { state } = await begin(client);
    const response = await client.get(callback(state));
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(adminURL);
    const expectedUser = {
      id: 'fixture-user-id',
      email: 'fixture@lepetitsaintthomas.com',
      displayName: 'Fixture Admin',
      firstName: 'Fixture',
      lastName: 'Admin',
      picture: 'https://example.org/fixture-avatar.png',
    };
    expect(JSON.parse((await client.get('/auth/status')).body)).toEqual({
      authenticated: true,
      user: expectedUser,
    });
    const me = await client.get('/auth/me');
    expect(me.status).toBe(200);
    expect(JSON.parse(me.body)).toEqual(expectedUser);
    expect(tokenExchanges).toEqual(['fixture-code']);
  });

  it.each(['missing', 'mismatched'])(
    'rejects %s state in the initiating session before token exchange',
    async (kind) => {
      const client = browser();
      await begin(client);
      const response = await client.get(callback(kind === 'missing' ? undefined : 'wrong-state'));
      expect(response.headers.location).toBe(`${adminURL}?error=auth_failed`);
      await expectUnauthenticated(client);
      expect(tokenExchanges).toEqual([]);
      expect(users.size).toBe(0);
    },
  );

  it("rejects another session's state without consuming the initiating session's login", async () => {
    const initiator = browser();
    const other = browser();
    const { state } = await begin(initiator);
    await begin(other);
    const response = await other.get(callback(state));
    expect(response.headers.location).toBe(`${adminURL}?error=auth_failed`);
    await expectUnauthenticated(other);
    expect(tokenExchanges).toEqual([]);
    expect((await initiator.get(callback(state))).headers.location).toBe(adminURL);
    expect(tokenExchanges).toEqual(['fixture-code']);
  });

  it('rejects replay of consumed state in the same session before token exchange', async () => {
    const client = browser();
    const { state } = await begin(client);
    // A valid state is consumed even if the app rejects the account's domain.
    // This keeps the caller unauthenticated and tests replay in the same session.
    profile = { ...googleProfile, email: 'fixture@example.org', hd: 'example.org' };
    expect((await client.get(callback(state))).headers.location).toBe(
      `${adminURL}?error=auth_failed`,
    );
    expect(tokenExchanges).toEqual(['fixture-code']);
    profile = { ...googleProfile };
    const response = await client.get(callback(state, 'fixture-code-replay'));
    expect(response.headers.location).toBe(`${adminURL}?error=auth_failed`);
    await expectUnauthenticated(client);
    expect(tokenExchanges).toEqual(['fixture-code']);
    expect(users.size).toBe(0);
  });
});
