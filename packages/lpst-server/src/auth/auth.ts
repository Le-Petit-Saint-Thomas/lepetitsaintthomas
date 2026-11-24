import { drizzle } from 'drizzle-orm/node-postgres';
import { Config, Context, Effect, Layer, Redacted } from 'effect';
import type { HttpServerRequest } from 'effect/http';
import { Pool } from 'pg';

import { refuse } from '#app/http.ts';
import type { Refused } from '#app/http.ts';
import { isStaffEmail, makeAuth } from '#auth/options.ts';
import {
  account,
  authRelations,
  passkey,
  session,
  user,
  verification,
} from '#auth/schema.generated.ts';
import { adminUrl, production, serverUrl } from '#shared/settings.ts';

export interface Admin {
  readonly email: string;
  readonly id: string;
  readonly image: string | null;
  readonly name: string;
}

export interface AuthService {
  /** The signed-in member of staff, or a 401. */
  readonly admin: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<Admin, Refused>;
  /** Better Auth's own routes: sign-in, callbacks, passkeys, sign-out. */
  readonly handle: (request: Request) => Promise<Response>;
}

/** Who is signed in to the backoffice, and Better Auth's routes. */
export class Auth extends Context.Service<Auth, AuthService>()('lpst-server/auth/Auth') {}

const unauthenticated = refuse(401, { error: 'Not authenticated' });

// Better Auth awaits each query, which the Effect driver the rest of the
// server uses does not support: it gets a small node-postgres pool of its own.
export const AuthLive = Layer.effect(
  Auth,
  Effect.gen(function* AuthLive() {
    const url = yield* Config.Redacted('DATABASE_URL');

    const pool = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new Pool({
            application_name: 'lpst-server/better-auth',
            connectionString: Redacted.value(url),
            max: 4,
          })
      ),
      (opened) =>
        Effect.promise(async () => {
          await opened.end();
        })
    );

    // An idle connection that breaks, as when Postgres restarts, is reported
    // on the pool; unhandled, it would crash the process. The pool replaces it.
    const logLost = Effect.runForkWith(yield* Effect.context());

    pool.on('error', (error) => {
      logLost(Effect.logWarning('Better Auth lost a database connection', error));
    });

    const auth = makeAuth(
      {
        adminUrl: yield* adminUrl,
        google: {
          clientId: yield* Config.String('GOOGLE_CLIENT_ID'),
          clientSecret: Redacted.value(yield* Config.Redacted('GOOGLE_CLIENT_SECRET')),
        },
        production: yield* production,
        secret: Redacted.value(yield* Config.Redacted('BETTER_AUTH_SECRET')),
        serverUrl: yield* serverUrl,
      },
      {
        db: drizzle({ client: pool, relations: authRelations }),
        tables: { account, passkey, session, user, verification },
      }
    );

    return {
      admin: (request) =>
        Effect.tryPromise({
          catch: () => unauthenticated,
          try: () =>
            auth.api.getSession({
              headers: new Headers(request.headers as Record<string, string>),
            }),
        }).pipe(
          Effect.flatMap((found) =>
            // The domain is checked on every request too, so an account
            // moved out of the Workspace stops working at once.
            found === null || !isStaffEmail(found.user.email)
              ? Effect.fail(unauthenticated)
              : Effect.succeed({
                  email: found.user.email,
                  id: found.user.id,
                  image: found.user.image ?? null,
                  name: found.user.name,
                })
          )
        ),
      handle: (request) => auth.handler(request),
    };
  })
);
