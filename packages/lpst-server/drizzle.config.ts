import { defineConfig } from 'drizzle-kit';

// `bun run db:generate` reads the application's SQLite/D1 tables and the ones
// scripts/auth-schema.ts generates for Better Auth, and writes the SQLite
// migrations into ./drizzle. Alchemy's `Cloudflare.D1.Database` applies
// pending migrations automatically during `alchemy deploy`.
export default defineConfig({
  dialect: 'sqlite',
  out: './drizzle',
  schema: ['./src/shared/schema.ts', './src/auth/schema.generated.ts'],
});
