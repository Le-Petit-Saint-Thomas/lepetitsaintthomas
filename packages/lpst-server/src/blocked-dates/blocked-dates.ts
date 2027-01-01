// The days the restaurant takes no booking (holidays): one row per day,
// written and read as `YYYY-MM-DD`. The weekly closures are not rows here
// but the service table in src/booking/service-hours.ts.
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { Context, DateTime, Effect, Layer } from 'effect';

import { invalid, isJsonArray, isJsonString, ValidationFailed } from '#app/http.ts';
import type { Issue, JsonObject } from '#app/http.ts';
import { Drizzle } from '#shared/database.ts';
import { isCalendarDate } from '#shared/fields.ts';
import { blockedDate } from '#shared/schema.ts';

/** A range may not expand past a year: a typo must not write decades. */
export const MAX_RANGE_DAYS = 366;

// Cloudflare D1 caps bound parameters at 100 per statement; each BlockedDate
// row binds 5 columns (id, date, reason, createdAt, updatedAt), so 15 rows = 75.
const D1_INSERT_CHUNK_SIZE = 15;

const chunkDays = (days: readonly string[]): readonly (readonly string[])[] => {
  const chunks: (readonly string[])[] = [];

  for (let offset = 0; offset < days.length; offset += D1_INSERT_CHUNK_SIZE) {
    chunks.push(days.slice(offset, offset + D1_INSERT_CHUNK_SIZE));
  }

  return chunks;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const expandRange = (from: string, to: string): string[] => {
  const end = Date.parse(`${to}T00:00:00.000Z`);
  const days: string[] = [];

  for (let day = Date.parse(`${from}T00:00:00.000Z`); day <= end; day += MS_PER_DAY) {
    days.push(DateTime.formatIsoDateUtc(DateTime.makeUnsafe(day)));
  }

  return days;
};

const dateOf = (body: JsonObject, name: string, issues: Issue[]): string | undefined => {
  const value = body[name];

  if (value === undefined) {
    return undefined;
  }

  if (!isJsonString(value) || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    issues.push({ message: 'Date must be in YYYY-MM-DD format', path: [name] });

    return undefined;
  }

  if (!isCalendarDate(value)) {
    issues.push({ message: 'Invalid calendar date', path: [name] });

    return undefined;
  }

  return value;
};

const checked = (issues: readonly Issue[]) =>
  issues.length === 0 ? Effect.void : Effect.fail(new ValidationFailed({ issues }));

export interface BlockedDatesService {
  /** Blocks one day, a list of days or a range; days already blocked stay. */
  readonly block: (body: JsonObject) => Effect.Effect<
    {
      readonly blocked: number;
      readonly dates: readonly string[];
      readonly requested: number;
    },
    ValidationFailed
  >;
  readonly list: (range: JsonObject) => Effect.Effect<
    {
      readonly blockedDates: readonly {
        readonly date: string;
        readonly reason: string | null;
      }[];
    },
    ValidationFailed
  >;
  readonly unblock: (
    date: string
  ) => Effect.Effect<{ readonly date: string; readonly removed: boolean }, ValidationFailed>;
}

export class BlockedDates extends Context.Service<BlockedDates, BlockedDatesService>()(
  'lpst-server/blocked-dates/BlockedDates'
) {}

export const BlockedDatesLive = Layer.effect(
  BlockedDates,
  Effect.gen(function* BlockedDatesLive() {
    const db = yield* Drizzle;

    return {
      block: (body) =>
        Effect.gen(function* block() {
          const issues: Issue[] = [];
          const date = dateOf(body, 'date', issues);
          const from = dateOf(body, 'from', issues);
          const to = dateOf(body, 'to', issues);
          const listed = body['dates'];
          const dates: string[] = [];

          if (listed !== undefined) {
            if (!isJsonArray(listed) || listed.length === 0) {
              issues.push({
                message: 'Expected at least one date',
                path: ['dates'],
              });
            } else if (listed.length > MAX_RANGE_DAYS) {
              issues.push({
                message: `Too many dates (max ${MAX_RANGE_DAYS})`,
                path: ['dates'],
              });
            } else {
              for (const [position, value] of listed.entries()) {
                if (isJsonString(value) && isCalendarDate(value)) {
                  dates.push(value);
                } else {
                  issues.push({
                    message: 'Invalid calendar date',
                    path: ['dates', position],
                  });
                }
              }
            }
          }

          const { reason } = body;

          if (reason !== undefined && (!isJsonString(reason) || reason.trim().length > 255)) {
            issues.push({
              message: 'Expected at most 255 characters',
              path: ['reason'],
            });
          }

          yield* checked(issues);

          const hasRange = body['from'] !== undefined || body['to'] !== undefined;

          if (date === undefined && listed === undefined && !hasRange) {
            return yield* invalid('Provide one of: date, dates[], or a from/to range');
          }

          if (hasRange && (from === undefined || to === undefined)) {
            return yield* invalid('A range requires both from and to', [
              from === undefined ? 'from' : 'to',
            ]);
          }

          const requested = new Set<string>(dates);

          if (date !== undefined) {
            requested.add(date);
          }

          if (from !== undefined && to !== undefined) {
            if (from > to) {
              return yield* invalid('from must be on or before to', ['from']);
            }

            const range = expandRange(from, to);

            if (range.length > MAX_RANGE_DAYS) {
              return yield* invalid(`Range is too large (max ${MAX_RANGE_DAYS} days)`, ['to']);
            }

            for (const day of range) {
              requested.add(day);
            }
          }

          if (requested.size > MAX_RANGE_DAYS) {
            return yield* invalid(`Too many dates (max ${MAX_RANGE_DAYS})`, ['dates']);
          }

          const days = [...requested].toSorted();
          const trimmed = isJsonString(reason) ? reason.trim() : '';

          const insertedChunks = yield* Effect.forEach(
            chunkDays(days),
            (batch) =>
              db
                .insert(blockedDate)
                .values(
                  batch.map((day) => ({
                    date: day,
                    reason: trimmed === '' ? null : trimmed,
                  }))
                )
                .onConflictDoNothing()
                .returning({ id: blockedDate.id })
                .pipe(Effect.orDie),
            { concurrency: 1 }
          );

          const created = insertedChunks.reduce((sum, rows) => sum + rows.length, 0);

          yield* Effect.logInfo('Blocked dates', {
            created,
            requested: days.length,
          });

          return {
            blocked: created,
            dates: days,
            requested: days.length,
          };
        }),

      list: (range) =>
        Effect.gen(function* list() {
          const issues: Issue[] = [];
          const from = dateOf(range, 'from', issues);
          const to = dateOf(range, 'to', issues);

          yield* checked(issues);

          if (from !== undefined && to !== undefined && from > to) {
            return yield* invalid('from must be on or before to', ['from']);
          }

          const rows = yield* db
            .select({ date: blockedDate.date, reason: blockedDate.reason })
            .from(blockedDate)
            .where(
              and(
                from === undefined ? undefined : gte(blockedDate.date, from),
                to === undefined ? undefined : lte(blockedDate.date, to)
              )
            )
            .orderBy(asc(blockedDate.date))
            .pipe(Effect.orDie);

          return { blockedDates: rows };
        }),

      unblock: (date) =>
        Effect.gen(function* unblock() {
          const issues: Issue[] = [];
          const day = dateOf({ date }, 'date', issues);

          yield* checked(issues);

          const removed = yield* db
            .delete(blockedDate)
            .where(eq(blockedDate.date, day ?? ''))
            .returning({ id: blockedDate.id })
            .pipe(Effect.orDie);

          yield* Effect.logInfo('Unblocked date', {
            date,
            removed: removed.length > 0,
          });

          return { date, removed: removed.length > 0 };
        }),
    };
  })
);
