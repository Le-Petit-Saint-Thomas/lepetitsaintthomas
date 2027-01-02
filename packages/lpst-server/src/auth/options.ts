// Better Auth, as the backoffice signs in with it: Google for the first
// sign-in, then passkeys the signed-in person registers. Nobody outside the
// restaurant's Google Workspace gets an account.
import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2';
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { SecureRandom } from 'effect/crypto';

import { isEmail } from '#shared/fields.ts';

/** Better Auth's routes live under this path of the API's origin. */
export const authBasePath = '/auth';

/**
 * Where Google sends the browser back. It is the address the previous server
 * registered in the Google Cloud console, kept so the OAuth client needs no
 * change; the router hands it to Better Auth's own callback route.
 */
export const legacyGoogleCallbackPath = '/auth/google/callback';

export const googleCallbackPath = `${authBasePath}/callback/google`;

/** The only mail domain allowed into the backoffice. */
export const staffDomain = 'lepetitsaintthomas.com';

export const isStaffEmail = (email: string): boolean => {
  const lower = email.toLowerCase();

  return isEmail(lower) && lower.endsWith(`@${staffDomain}`);
};

export interface AuthSettings {
  /** The backoffice's origin: the one browser origin allowed to sign in. */
  readonly adminUrl: string;
  readonly google: {
    readonly clientId: string;
    readonly clientSecret: string;
  };
  readonly production: boolean;
  readonly secret: string;
  /** This server's public origin, which Google and the cookies are bound to. */
  readonly serverUrl: string;
}

export interface AuthDatabase {
  readonly db: Parameters<typeof drizzleAdapter>[0];
  readonly tables: NonNullable<Parameters<typeof drizzleAdapter>[1]['schema']>;
}

// A passkey is bound to a registrable domain shared by the backoffice and
// the API (lepetitsaintthomas.com in production, localhost in development).
const relyingPartyOf = (adminUrl: string): string => {
  const { hostname } = new URL(adminUrl);
  const labels = hostname.split('.');

  return labels.length > 2 ? labels.slice(-2).join('.') : hostname;
};

export const makeAuth = (settings: AuthSettings, database: AuthDatabase) =>
  betterAuth({
    account: {
      accountLinking: { enabled: true, trustedProviders: ['google'] },
    },
    advanced: {
      // Stated, so the checks also run under test, where they default off.
      disableCSRFCheck: false,
      disableOriginCheck: false,
      database: { generateId: () => SecureRandom.uuidV4Unsafe() },
      ipAddress: {
        // Written by the router from the address it trusts (addressOf in
        // src/app/routes.ts), replacing anything the visitor sent.
        ipAddressHeaders: ['x-lpst-visitor'],
      },
      useSecureCookies: settings.production,
    },
    appName: 'Le Petit Saint Thomas',
    basePath: authBasePath,
    baseURL: settings.serverUrl,
    database: drizzleAdapter(database.db, {
      provider: 'sqlite',
      schema: database.tables,
      transaction: false,
    }),
    databaseHooks: {
      user: {
        create: {
          // The one gate on who may exist: a verified staff address. Google's
          // `hd` hint below only narrows the account chooser.
          before: async (user) => {
            await Promise.resolve();

            if (!isStaffEmail(user.email) || !user.emailVerified) {
              throw new APIError('FORBIDDEN', {
                message: 'This account is not allowed to sign in',
              });
            }

            return { data: user };
          },
        },
        update: {
          // Never allow an existing staff account to be switched to a non-staff
          // or unverified email address.
          before: async (user) => {
            await Promise.resolve();

            if (user.email !== undefined && !isStaffEmail(user.email)) {
              throw new APIError('FORBIDDEN', {
                message: 'This account is not allowed to sign in',
              });
            }

            if (user.emailVerified === false) {
              throw new APIError('FORBIDDEN', {
                message: 'This account must remain verified',
              });
            }

            return { data: user };
          },
        },
      },
    },
    emailAndPassword: { enabled: false },
    plugins: [
      passkey({
        origin: new URL(settings.adminUrl).origin,
        rpID: relyingPartyOf(settings.adminUrl),
        rpName: 'Le Petit Saint Thomas',
      }),
    ],
    rateLimit: { enabled: settings.production },
    secret: settings.secret,
    session: {
      // A week, renewed daily while the backoffice is in use.
      expiresIn: 60 * 60 * 24 * 7,
      // Registering a passkey asks for a fresh session: as long as the
      // session itself, so the button works whenever someone is signed in.
      freshAge: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    socialProviders: {
      google: {
        clientId: settings.google.clientId,
        clientSecret: settings.google.clientSecret,
        hd: staffDomain,
        prompt: 'select_account',
        redirectURI: new URL(legacyGoogleCallbackPath, settings.serverUrl).href,
      },
    },
    telemetry: { enabled: false },
    trustedOrigins: [new URL(settings.adminUrl).origin],
  });

export type Auth = ReturnType<typeof makeAuth>;
