import { drizzle } from 'drizzle-orm/d1';
import { Config, Context, Effect, Layer, Redacted } from 'effect';
import type { HttpServerRequest } from 'effect/http';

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
import { D1Binding } from '#shared/database.ts';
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

// Better Auth awaits each query directly through Drizzle's Cloudflare D1
// driver, sharing the same D1 binding (`env.DB`) as the Effect domain layer.
export const AuthLive = Layer.effect(
  Auth,
  Effect.gen(function* AuthLive() {
    const d1 = yield* D1Binding;
    const configuredAdminUrl = yield* adminUrl;
    const googleClientId = yield* Config.String('GOOGLE_CLIENT_ID');
    const googleClientSecret = yield* Config.Redacted('GOOGLE_CLIENT_SECRET');
    const isProduction = yield* production;
    const betterAuthSecret = yield* Config.Redacted('BETTER_AUTH_SECRET');
    const configuredServerUrl = yield* serverUrl;

    const auth = makeAuth(
      {
        adminUrl: configuredAdminUrl,
        google: {
          clientId: googleClientId,
          clientSecret: Redacted.value(googleClientSecret),
        },
        production: isProduction,
        secret: Redacted.value(betterAuthSecret),
        serverUrl: configuredServerUrl,
      },
      {
        db: drizzle(d1, { relations: authRelations }),
        tables: { account, passkey, session, user, verification },
      }
    );

    return {
      admin: (request) =>
        Effect.tryPromise({
          catch: () => unauthenticated,
          try: () => {
            const headers = new Headers();

            for (const [name, value] of Object.entries(request.headers)) {
              headers.set(name, value);
            }

            return auth.api.getSession({ headers });
          },
        }).pipe(
          Effect.flatMap((found) =>
            // The domain and verification state are checked on every request
            // too, so an account moved out of the Workspace or unverified stops
            // working at once.
            found === null || !found.user.emailVerified || !isStaffEmail(found.user.email)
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
