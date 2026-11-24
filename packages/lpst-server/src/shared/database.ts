import { PgClient } from '@effect/sql-pg';
import * as PgDrizzle from 'drizzle-orm/effect-postgres';
import { Config, Context, Layer } from 'effect';

// The Postgres pool, read from DATABASE_URL. Connections open on first use,
// so the layer builds while the database is down and queries fail instead.
export const SqlLive = PgClient.layerConfig({
  applicationName: Config.succeed('lpst-server'),
  url: Config.Redacted('DATABASE_URL'),
});

/** Drizzle, running its queries through the pool above. */
export class Drizzle extends Context.Service<Drizzle, PgDrizzle.EffectPgDatabase>()(
  'lpst-server/shared/Drizzle'
) {
  static readonly layer = Layer.effect(Drizzle, PgDrizzle.makeWithDefaults());
}

/** PgClient, SqlClient and Drizzle, sharing one pool. */
export const DatabaseLive = Drizzle.layer.pipe(Layer.provideMerge(SqlLive));
