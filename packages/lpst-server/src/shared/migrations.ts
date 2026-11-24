import path from 'node:path';

import { migrate as migrateDrizzle } from 'drizzle-orm/effect-postgres/migrator';
import type { MigrationConfig } from 'drizzle-orm/migrator';
import { Effect, Layer } from 'effect';
import { SqlClient } from 'effect/sql';

import { Drizzle } from '#shared/database.ts';

/** Where the migrations live: packages/lpst-server/drizzle. */
export const migrationsFolder = path.join(import.meta.dirname, '..', '..', 'drizzle');

// Applies the pending migrations in one transaction that holds an advisory
// lock, so two servers starting together take turns and each migration runs
// once. Drizzle records them in drizzle.__drizzle_migrations.
export const migrate = Effect.fn('Database.migrate')(function* migrate(config: MigrationConfig) {
  const sql = yield* SqlClient.SqlClient;
  const db = yield* Drizzle;

  yield* sql.withTransaction(
    Effect.gen(function* migrateLocked() {
      yield* sql`SELECT pg_advisory_xact_lock(hashtext('lpst-server/migrations'))`;
      yield* migrateDrizzle(db, config);
    })
  );
});

/** Brings the database up to date when the server starts. */
export const MigrationsLive = Layer.effectDiscard(migrate({ migrationsFolder }));
