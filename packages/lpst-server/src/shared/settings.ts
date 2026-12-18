// The server's settings, each read once from the environment. A missing
// required one stops the server before it listens.
import { Config, Effect } from 'effect';

export const production = Config.String('NODE_ENV').pipe(
  Config.withDefault('development'),
  Config.map((value) => value === 'production')
);

// An origin has a development default; production must name its own, or
// sign-in would be bound to localhost.
const origin = (name: string, development: string) =>
  Effect.gen(function* origin() {
    const value = yield* Config.option(Config.String(name));

    if (value._tag === 'Some' && URL.canParse(value.value)) {
      return new URL(value.value).origin;
    }

    if (value._tag === 'Some' || (yield* production)) {
      return yield* Effect.die(new Error(`${name} must be set to this deployment's URL`));
    }

    return development;
  });

/** This server's public origin (https://api.lepetitsaintthomas.com). */
export const serverUrl = origin('SERVER_URL', 'http://localhost:4000');

/** The backoffice's origin (https://admin.lepetitsaintthomas.com). */
export const adminUrl = origin('ADMIN_CLIENT_URL', 'http://localhost:3001');

/** The browser origins allowed to call the API with credentials. */
export const allowedOrigins: ReadonlySet<string> = new Set([
  'http://localhost:3000',
  'https://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'https://lepetitsaintthomas.com',
  'https://www.lepetitsaintthomas.com',
  'https://admin.lepetitsaintthomas.com',
  'https://restaurant-petit-st-thomas.com',
  'https://www.restaurant-petit-st-thomas.com',
  'https://leclosdupetitsaintthomas.com',
  'https://www.leclosdupetitsaintthomas.com',
]);
