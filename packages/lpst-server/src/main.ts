// Local development entrypoint (`bun run dev`): runs the exact same Effect
// Worker router backed by a local SQLite database (`data/local.sqlite`) behind
// the D1 binding adapter and an in-memory R2 bucket shim.
import { Database } from 'bun:sqlite';

import { Config, Effect, Layer } from 'effect';
import { FetchHttpClient, HttpRouter } from 'effect/http';

import { AppLive, SERVER_MAX_REQUEST_BODY_BYTES } from '#app/server.ts';
import { D1Binding } from '#shared/database.ts';
import { createLocalD1Database } from '#shared/local-d1.ts';
import { applyLocalMigrations } from '#shared/migrations.ts';
import { createLocalR2Bucket } from '#storage/local-r2.ts';
import { R2Binding } from '#storage/storage.ts';

const loadMigrations = async (): Promise<
  readonly { readonly id: string; readonly sql: string }[]
> => {
  const drizzleDir = new URL('../drizzle', import.meta.url).pathname;
  const glob = new Bun.Glob('*/migration.sql');
  const paths: string[] = [];

  for await (const relative of glob.scan({ cwd: drizzleDir })) {
    paths.push(relative);
  }

  paths.sort();

  const loaded: { readonly id: string; readonly sql: string }[] = [];

  for (const relative of paths) {
    const id = relative.split('/')[0] ?? relative;
    const sql = await Bun.file(`${drizzleDir}/${relative}`).text();

    loaded.push({ id, sql });
  }

  return loaded;
};

const start = Effect.gen(function* startLocalServer() {
  const port = yield* Config.Port('PORT').pipe(Config.withDefault(4000));
  const dbPath = yield* Config.String('LOCAL_SQLITE_PATH').pipe(
    Config.withDefault(new URL('../data/local.sqlite', import.meta.url).pathname)
  );

  const sqlite = new Database(dbPath, { create: true });
  const d1 = createLocalD1Database(sqlite);
  const migrations = yield* Effect.promise(loadMigrations);

  yield* Effect.promise(() => applyLocalMigrations(d1, migrations));

  const layer = AppLive.pipe(
    Layer.provide(Layer.succeed(D1Binding, d1)),
    Layer.provide(Layer.succeed(R2Binding, createLocalR2Bucket())),
    Layer.provide(FetchHttpClient.layer)
  );

  const { handler } = HttpRouter.toWebHandler(layer);

  Bun.serve({
    fetch: (request) => handler(request),
    maxRequestBodySize: SERVER_MAX_REQUEST_BODY_BYTES,
    port,
  });

  yield* Effect.logInfo(`LPST local API server listening on http://localhost:${port}`);
});

void Effect.runPromise(start);
