import { defineConfig } from 'drizzle-kit';

// `bun run db:generate` reads the application's tables and the ones
// scripts/auth-schema.ts generates for Better Auth, and writes the SQL that
// changes the database to match into ./drizzle. The server applies the
// pending migrations when it starts (src/shared/migrations.ts).
export default defineConfig({
  dialect: 'postgresql',
  out: './drizzle',
  schema: ['./src/shared/schema.ts', './src/auth/schema.generated.ts'],
});
