import { z } from 'zod';

// Maximum span (in days, inclusive) a single block-range request may expand into.
// Guards against a typo (e.g. from=2025, to=2035) creating tens of thousands of rows.
export const MAX_RANGE_DAYS = 366;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Parse a `YYYY-MM-DD` string into a Date at UTC midnight (matching the Prisma DATE column). */
export const toUtcDate = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

/** Format a Date back into a `YYYY-MM-DD` string (UTC), for calendar consumption. */
export const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

/** Zod schema for a well-formed ISO calendar date (`YYYY-MM-DD`), rejecting nonsense like 2025-02-30. */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/u, 'Date must be in YYYY-MM-DD format')
  .refine((value) => {
    const parsed = toUtcDate(value);
    // Reject non-existent calendar dates (e.g. 2025-02-30, 2025-13-01), which parse
    // to Invalid Date or roll over to a different day.
    return !Number.isNaN(parsed.getTime()) && formatDate(parsed) === value;
  }, 'Invalid calendar date');

/** Expand an inclusive `[from, to]` range into a list of `YYYY-MM-DD` strings. */
export const expandRange = (from: string, to: string): string[] => {
  const start = toUtcDate(from).getTime();
  const end = toUtcDate(to).getTime();
  const days: string[] = [];
  for (let t = start; t <= end; t += MS_PER_DAY) {
    days.push(formatDate(new Date(t)));
  }
  return days;
};
