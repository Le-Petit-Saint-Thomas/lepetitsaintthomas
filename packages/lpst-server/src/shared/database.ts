import type { D1Database } from '@cloudflare/workers-types';
import { D1Client } from '@effect/sql-d1';
import * as D1Drizzle from 'drizzle-orm/effect-d1';
import { Context, Effect, Layer } from 'effect';

/** The Cloudflare D1 binding (`env.DB` in Workers, or a `bun:sqlite` shim in tests/dev). */
export class D1Binding extends Context.Service<D1Binding, D1Database>()(
  'lpst-server/shared/D1Binding'
) {}

/** Effect SQL D1Client + SqlClient backed by the bound D1 database. */
export const SqlLive = Layer.unwrap(
  Effect.gen(function* SqlLive() {
    const db = yield* D1Binding;

    return D1Client.layer({ db });
  })
);

/** Drizzle, running its queries through the D1 client above. */
export class Drizzle extends Context.Service<Drizzle, D1Drizzle.EffectSQLiteD1Database>()(
  'lpst-server/shared/Drizzle'
) {
  static readonly layer = Layer.effect(Drizzle, D1Drizzle.makeWithDefaults({}));
}

/** D1Client, SqlClient, and Drizzle sharing one Cloudflare D1 binding. */
export const DatabaseLive = Drizzle.layer.pipe(Layer.provideMerge(SqlLive));
