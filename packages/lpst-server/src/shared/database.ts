import { PgClient } from '@effect/sql-pg';
import * as PgDrizzle from 'drizzle-orm/effect-postgres';
import { Config, Context, Duration, Layer } from 'effect';

// The Postgres pool, read from DATABASE_URL. Connections open on first use,
// so the layer builds while the database is down and queries fail instead.
// Explicit pool, lock, and statement timeouts keep a degraded Postgres from
// exhausting sockets or hanging Worker subrequests indefinitely.
export const SqlLive = PgClient.layerConfig({
  acquireTimeout: Config.succeed(Duration.seconds(5)),
  applicationName: Config.succeed('lpst-server'),
  connectTimeout: Config.succeed(Duration.seconds(5)),
  idleTimeout: Config.succeed(Duration.seconds(30)),
  maxConnections: Config.succeed(10),
  startupParameters: Config.succeed({
    lock_timeout: '5000',
    statement_timeout: '10000',
  }),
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
