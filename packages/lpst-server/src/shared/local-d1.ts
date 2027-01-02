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

/** Cloudflare D1 rejects prepared statements with more than 100 bound parameters. */
export const D1_MAX_BOUND_PARAMETERS = 100;

const runAllSync = <T = SqliteRow>(
  sqlite: SqliteDatabase,
  sqlText: string,
  params: readonly SQLQueryBindings[]
): D1Result<T> => {
  if (params.length > D1_MAX_BOUND_PARAMETERS) {
    throw new Error(
      `D1_ERROR: too many SQL variables (${params.length} > ${D1_MAX_BOUND_PARAMETERS})`
    );
  }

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

const rejectAsync = <T>(fn: () => T): Promise<T> => Promise.resolve().then(fn);

const makePreparedStatement = (
  sqlite: SqliteDatabase,
  sqlText: string,
  params: readonly SQLQueryBindings[],
  registry: WeakMap<D1PreparedStatement, BoundStatement>
): D1PreparedStatement => {
  function first<T = SQLQueryBindings>(colName: string): Promise<T | null>;
  function first<T = SqliteRow>(): Promise<T | null>;
  function first<T>(colName?: string): Promise<T | null> {
    return rejectAsync(() => {
      if (params.length > D1_MAX_BOUND_PARAMETERS) {
        throw new Error(
          `D1_ERROR: too many SQL variables (${params.length} > ${D1_MAX_BOUND_PARAMETERS})`
        );
      }

      if (colName !== undefined) {
        const row = sqlite.query<Record<string, T>, SQLQueryBindings[]>(sqlText).get(...params);

        return row === null ? null : (row[colName] ?? null);
      }

      return sqlite.query<T, SQLQueryBindings[]>(sqlText).get(...params);
    });
  }

  function raw<T = SQLQueryBindings[]>(options: {
    readonly columnNames: true;
  }): Promise<[string[], ...T[]]>;
  function raw<T = SQLQueryBindings[]>(options?: { readonly columnNames?: false }): Promise<T[]>;
  function raw(options?: {
    readonly columnNames?: boolean;
  }): Promise<readonly (readonly unknown[])[]> {
    return rejectAsync(() => {
      if (params.length > D1_MAX_BOUND_PARAMETERS) {
        throw new Error(
          `D1_ERROR: too many SQL variables (${params.length} > ${D1_MAX_BOUND_PARAMETERS})`
        );
      }

      const stmt = sqlite.query<SqliteRow, SQLQueryBindings[]>(sqlText);
      const rows = stmt.values(...params);

      return options?.columnNames === true ? [stmt.columnNames, ...rows] : rows;
    });
  }

  const statement: D1PreparedStatement = {
    all: <T = SqliteRow>() => rejectAsync(() => runAllSync<T>(sqlite, sqlText, params)),
    bind: (...values: unknown[]) =>
      makePreparedStatement(sqlite, sqlText, bindAll(values), registry),
    first,
    raw,
    run: <T = SqliteRow>() => rejectAsync(() => runAllSync<T>(sqlite, sqlText, params)),
  };

  registry.set(statement, { params, sql: sqlText });

  return statement;
};

/** Wraps a `bun:sqlite` database in Cloudflare's `D1Database` interface. */
export const createLocalD1Database = (sqlite: SqliteDatabase): D1Database => {
  // Cloudflare D1 enforces foreign-key constraints by default.
  sqlite.run('PRAGMA foreign_keys = ON');

  const registry = new WeakMap<D1PreparedStatement, BoundStatement>();

  const database: D1Database = {
    batch: <T = SqliteRow>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> =>
      rejectAsync(() => {
        const execBatch = sqlite.transaction(() =>
          statements.map((stmt) => {
            const entry = registry.get(stmt);

            if (entry === undefined) {
              throw new Error('Unknown D1PreparedStatement passed to local D1 batch');
            }

            return runAllSync<T>(sqlite, entry.sql, entry.params);
          })
        );

        return execBatch();
      }),
    dump: () =>
      rejectAsync(() => {
        const serialized = sqlite.serialize();
        const copy = new Uint8Array(serialized.byteLength);

        copy.set(serialized);

        return copy.buffer;
      }),
    exec: (query: string): Promise<D1ExecResult> =>
      rejectAsync(() => {
        sqlite.run(query);

        return { count: 1, duration: 0 };
      }),
    prepare: (query: string) => makePreparedStatement(sqlite, query, [], registry),
    withSession: (): D1DatabaseSession => ({
      batch: (statements) => database.batch(statements),
      getBookmark: () => null,
      prepare: (query) => database.prepare(query),
    }),
  };

  return database;
};

/**
 * Splits a SQLite script into individual executable statements while ignoring
 * `--` / `/* *\/` comments and respecting single/double-quoted literals so
 * semicolons inside text values or leading comment lines never drop or corrupt
 * statements.
 */
export const splitSqlStatements = (sqlText: string): string[] => {
  const statements: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  const pushCurrent = () => {
    const trimmed = current.trim();

    if (trimmed.length > 0) {
      statements.push(trimmed);
    }

    current = '';
  };

  for (let i = 0; i < sqlText.length; i += 1) {
    const ch = sqlText[i] ?? '';
    const next = sqlText[i + 1] ?? '';

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        current += '\n';
      }

      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }

      continue;
    }

    if (inSingle) {
      current += ch;

      if (ch === "'") {
        if (next === "'") {
          current += next;
          i += 1;
        } else {
          inSingle = false;
        }
      }

      continue;
    }

    if (inDouble) {
      current += ch;

      if (ch === '"') {
        if (next === '"') {
          current += next;
          i += 1;
        } else {
          inDouble = false;
        }
      }

      continue;
    }

    if (inBacktick) {
      current += ch;

      if (ch === '`') {
        if (next === '`') {
          current += next;
          i += 1;
        } else {
          inBacktick = false;
        }
      }

      continue;
    }

    if (ch === '-' && next === '-') {
      inLineComment = true;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      current += ch;
      continue;
    }

    if (ch === '"') {
      inDouble = true;
      current += ch;
      continue;
    }

    if (ch === '`') {
      inBacktick = true;
      current += ch;
      continue;
    }

    if (ch === ';') {
      pushCurrent();
      continue;
    }

    current += ch;
  }

  pushCurrent();

  return statements;
};

/** Applies one or more semicolon-separated SQLite statements to a D1 database. */
export const execSqlStatements = async (
  d1: D1Database,
  sqlText: string
): Promise<{ readonly statements: number }> => {
  const statements = splitSqlStatements(sqlText);

  if (statements.length === 0) {
    return { statements: 0 };
  }

  await d1.batch(statements.map((statement) => d1.prepare(statement)));

  return { statements: statements.length };
};
