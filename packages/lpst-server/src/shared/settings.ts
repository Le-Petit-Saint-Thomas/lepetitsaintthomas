// The server's settings, each read once from the environment. A missing
// required one stops the server before it listens.
import { Config } from 'effect';

/** This server's public origin (https://api.lepetitsaintthomas.com). */
export const serverUrl = Config.String('SERVER_URL').pipe(
  Config.withDefault('http://localhost:4000')
);

/** The backoffice's origin (https://admin.lepetitsaintthomas.com). */
export const adminUrl = Config.String('ADMIN_CLIENT_URL').pipe(
  Config.withDefault('http://localhost:3001')
);

export const production = Config.String('NODE_ENV').pipe(
  Config.withDefault('development'),
  Config.map((value) => value === 'production')
);

/** The browser origins allowed to call the API with credentials. */
export const allowedOrigins: ReadonlySet<string> = new Set([
  'http://localhost:3000',
  'https://localhost:3000',
  'http://localhost:3001',
  'https://lepetitsaintthomas.com',
  'https://www.lepetitsaintthomas.com',
  'https://admin.lepetitsaintthomas.com',
  'https://restaurant-petit-st-thomas.com',
  'https://www.restaurant-petit-st-thomas.com',
  'https://leclosdupetitsaintthomas.com',
  'https://www.leclosdupetitsaintthomas.com',
]);
