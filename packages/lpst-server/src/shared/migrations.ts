// Local SQLite/D1 migration runner for tests and `bun run dev`.
// In production, Alchemy's `Cloudflare.D1.Database({ migrations: '../lpst-server/drizzle' })`
// applies the exact same `drizzle/<timestamp>_<name>/migration.sql` files during deploy.
import type { D1Database } from '@cloudflare/workers-types';
import { Effect, Layer } from 'effect';

import { D1Binding } from '#shared/database.ts';
import { execSqlStatements } from '#shared/local-d1.ts';

/**
 * Splits a Drizzle SQLite migration file into executable SQL statements and
 * applies them idempotently to a local D1 database.
 */
export const applyLocalMigrations = async (
  d1: D1Database,
  migrationSqls: readonly { readonly id: string; readonly sql: string }[]
): Promise<void> => {
  await d1.exec(
    'CREATE TABLE IF NOT EXISTS "__lpst_local_migrations" ("id" text PRIMARY KEY, "applied_at" integer NOT NULL)'
  );

  const existing = await d1
    .prepare('SELECT "id" FROM "__lpst_local_migrations"')
    .all<{ readonly id: string }>();
  const applied = new Set(existing.results.map((row) => row.id));

  for (const migration of migrationSqls) {
    if (applied.has(migration.id)) {
      continue;
    }

    await execSqlStatements(d1, migration.sql);
    await d1
      .prepare('INSERT INTO "__lpst_local_migrations" ("id", "applied_at") VALUES (?, ?)')
      .bind(migration.id, Math.floor(performance.timeOrigin + performance.now()))
      .run();
  }
};

/** Layer applying an explicit ordered list of SQL migrations to the bound D1 database. */
export const makeMigrationsLayer = (
  migrationSqls: readonly { readonly id: string; readonly sql: string }[]
) =>
  Layer.effectDiscard(
    Effect.gen(function* runMigrations() {
      const d1 = yield* D1Binding;

      yield* Effect.promise(() => applyLocalMigrations(d1, migrationSqls));
    })
  );
