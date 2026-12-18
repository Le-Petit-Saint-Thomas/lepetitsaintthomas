import type { Database as SqliteDatabase, SQLQueryBindings } from 'bun:sqlite';

// Minimal Cloudflare `D1Database` adapter backed by `bun:sqlite` so local dev
// and automated tests exercise the exact same `@effect/sql-d1`,
// `drizzle-orm/effect-d1`, and `drizzle-orm/d1` code paths as production
// Cloudflare Workers without requiring Docker or Postgres.
import type {
  D1Database,
  D1DatabaseSession,
  D1ExecResult,
  D1Meta,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';

type SqliteRow = Record<string, SQLQueryBindings>;

const EMPTY_META: D1Meta = {
  changed_db: false,
  changes: 0,
  duration: 0,
  last_row_id: 0,
  rows_read: 0,
  rows_written: 0,
  size_after: 0,
};

const isDirectSqliteBinding = (value: unknown): value is SQLQueryBindings =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean' ||
  typeof value === 'bigint' ||
  value instanceof Uint8Array;

const bindAll = (values: readonly unknown[]): SQLQueryBindings[] =>
  values.map((value) => {
    if (isDirectSqliteBinding(value)) {
      return value;
    }

    return value === undefined ? null : String(value);
  });

interface BoundStatement {
  readonly params: readonly SQLQueryBindings[];
  readonly sql: string;
}

const runAllSync = <T = SqliteRow>(
  sqlite: SqliteDatabase,
  sqlText: string,
  params: readonly SQLQueryBindings[]
): D1Result<T> => {
  const stmt = sqlite.query<T, SQLQueryBindings[]>(sqlText);
  const returnsRows = stmt.columnNames.length > 0;

  if (returnsRows) {
    const results = stmt.all(...params);

    return {
      meta: { ...EMPTY_META, rows_read: results.length },
      results,
      success: true,
    };
  }

  const info = stmt.run(...params);

  return {
    meta: {
      ...EMPTY_META,
      changed_db: info.changes > 0,
      changes: info.changes,
      last_row_id: Number(info.lastInsertRowid),
      rows_written: info.changes,
    },
    results: [],
    success: true,
  };
};

const makePreparedStatement = (
  sqlite: SqliteDatabase,
  sqlText: string,
  params: readonly SQLQueryBindings[],
  registry: WeakMap<D1PreparedStatement, BoundStatement>
): D1PreparedStatement => {
  function first<T = SQLQueryBindings>(colName: string): Promise<T | null>;
  function first<T = SqliteRow>(): Promise<T | null>;
  function first<T>(colName?: string): Promise<T | null> {
    if (colName !== undefined) {
      const row = sqlite.query<Record<string, T>, SQLQueryBindings[]>(sqlText).get(...params);

      return Promise.resolve(row === null ? null : (row[colName] ?? null));
    }

    return Promise.resolve(sqlite.query<T, SQLQueryBindings[]>(sqlText).get(...params));
  }

  function raw<T = SQLQueryBindings[]>(options: {
    readonly columnNames: true;
  }): Promise<[string[], ...T[]]>;
  function raw<T = SQLQueryBindings[]>(options?: { readonly columnNames?: false }): Promise<T[]>;
  function raw(options?: {
    readonly columnNames?: boolean;
  }): Promise<readonly (readonly unknown[])[]> {
    const stmt = sqlite.query<SqliteRow, SQLQueryBindings[]>(sqlText);
    const rows = stmt.values(...params);

    return Promise.resolve(options?.columnNames === true ? [stmt.columnNames, ...rows] : rows);
  }

  const statement: D1PreparedStatement = {
    all: <T = SqliteRow>() => Promise.resolve(runAllSync<T>(sqlite, sqlText, params)),
    bind: (...values: unknown[]) =>
      makePreparedStatement(sqlite, sqlText, bindAll(values), registry),
    first,
    raw,
    run: <T = SqliteRow>() => Promise.resolve(runAllSync<T>(sqlite, sqlText, params)),
  };

  registry.set(statement, { params, sql: sqlText });

  return statement;
};

/** Wraps a `bun:sqlite` database in Cloudflare's `D1Database` interface. */
export const createLocalD1Database = (sqlite: SqliteDatabase): D1Database => {
  const registry = new WeakMap<D1PreparedStatement, BoundStatement>();

  const database: D1Database = {
    batch: <T = SqliteRow>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> => {
      const execBatch = sqlite.transaction(() =>
        statements.map((stmt) => {
          const entry = registry.get(stmt);

          if (entry === undefined) {
            throw new Error('Unknown D1PreparedStatement passed to local D1 batch');
          }

          return runAllSync<T>(sqlite, entry.sql, entry.params);
        })
      );

      return Promise.resolve(execBatch());
    },
    dump: () => {
      const serialized = sqlite.serialize();
      const copy = new Uint8Array(serialized.byteLength);

      copy.set(serialized);

      return Promise.resolve(copy.buffer);
    },
    exec: (query: string): Promise<D1ExecResult> => {
      sqlite.run(query);

      return Promise.resolve({ count: 1, duration: 0 });
    },
    prepare: (query: string) => makePreparedStatement(sqlite, query, [], registry),
    withSession: (): D1DatabaseSession => ({
      batch: (statements) => database.batch(statements),
      getBookmark: () => null,
      prepare: (query) => database.prepare(query),
    }),
  };

  return database;
};

/** Applies one or more semicolon-separated SQLite statements to a D1 database. */
export const execSqlStatements = async (
  d1: D1Database,
  sqlText: string
): Promise<{ readonly statements: number }> => {
  const statements = sqlText
    .split(/--> statement-breakpoint/gu)
    .flatMap((chunk) => chunk.split(/;\s*(?:\r?\n|$)/gu))
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !part.startsWith('--'));

  if (statements.length === 0) {
    return { statements: 0 };
  }

  await d1.batch(statements.map((statement) => d1.prepare(statement)));

  return { statements: statements.length };
};
