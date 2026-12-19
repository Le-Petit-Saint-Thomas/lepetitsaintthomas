// Gift cards, issued by the Make scenario after a PayPal payment: each gets
// an id made of its payment day and that day's sequence (D03122025-1).
// Issuing is not idempotent: a replayed call issues another card.
import { and, desc, eq, gt, gte, lte, max, min, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';

import { invalid, ValidationFailed } from '#app/http.ts';
import type { Issue } from '#app/http.ts';
import {
  computeGiftCardAnalytics,
  isGiftCardStatus,
  MAX_ANALYTICS_DAYS,
  normalizeCoffretType,
  parseAmountToCents,
  resolveAnalyticsWindow,
  toParisDay,
} from '#gift-card/analytics.ts';
import type { GiftCardAnalyticsResponse, GiftCardStatus } from '#gift-card/analytics.ts';
import { Drizzle } from '#shared/database.ts';
import { isCalendarDate } from '#shared/fields.ts';
import { giftCard } from '#shared/schema.ts';

const MONTHS: Readonly<Record<string, number>> = {
  Apr: 3,
  Aug: 7,
  Dec: 11,
  Feb: 1,
  Jan: 0,
  Jul: 6,
  Jun: 5,
  Mar: 2,
  May: 4,
  Nov: 10,
  Oct: 9,
  Sep: 8,
};

// Hours behind UTC.
const ZONES: Readonly<Record<string, number>> = {
  CDT: 5,
  CST: 6,
  EDT: 4,
  EST: 5,
  GMT: 0,
  MDT: 6,
  MST: 7,
  PDT: 7,
  PST: 8,
  UTC: 0,
};

const PAYPAL_DATE =
  /^(?<hours>\d{2}):(?<minutes>\d{2}):(?<seconds>\d{2}) (?<month>[A-Za-z]{3}) (?<day>\d{2}), (?<year>\d{4}) (?<zone>[A-Z]{3})$/u;

interface ParsedPayPalIpn {
  readonly itemName?: unknown;
  readonly mcGross?: unknown;
  readonly paymentDate?: unknown;
}

const parseIpnJson = (raw: string): ParsedPayPalIpn | undefined => {
  const text = raw.trim();

  if (!text.startsWith('{')) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(text) as Record<string, unknown> | null;

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return undefined;
    }

    return {
      itemName: parsed['item_name1'] ?? parsed['item_name'],
      mcGross: parsed['mc_gross'],
      paymentDate: parsed['payment_date'],
    };
  } catch {
    return undefined;
  }
};

/**
 * PayPal's date ("06:25:43 Dec 03, 2025 PST") as an instant. Make currently
 * sends the whole IPN as a JSON string instead: its `payment_date` is read.
 */
export const parsePayPalDate = (value: string): Date | undefined => {
  let text = value.trim();

  if (text.startsWith('{')) {
    const ipn = parseIpnJson(text);

    if (typeof ipn?.paymentDate !== 'string') {
      return undefined;
    }

    text = ipn.paymentDate.trim();
  }

  const parts = PAYPAL_DATE.exec(text)?.groups;

  if (parts === undefined) {
    return undefined;
  }

  const month = MONTHS[parts['month'] ?? ''];
  const offset = ZONES[parts['zone'] ?? ''];
  const year = Number(parts['year']);
  const day = Number(parts['day']);
  const hours = Number(parts['hours']);
  const minutes = Number(parts['minutes']);
  const seconds = Number(parts['seconds']);

  if (
    month === undefined ||
    offset === undefined ||
    year < 1000 ||
    hours > 23 ||
    minutes > 59 ||
    seconds > 59
  ) {
    return undefined;
  }

  const civil = new Date(Date.UTC(year, month, day, hours, minutes, seconds));

  if (
    civil.getUTCFullYear() !== year ||
    civil.getUTCMonth() !== month ||
    civil.getUTCDate() !== day
  ) {
    return undefined;
  }

  return new Date(civil.getTime() + offset * 60 * 60 * 1000);
};

/** PayPal's Latin-1 `%XX` name, decoded, with only its first letter capital. */
export const decodeName = (name: string): string => {
  const decoded = name.replaceAll(/%(?<hex>[0-9A-Fa-f]{2})/gu, (_match, hex) =>
    String.fromCodePoint(Number.parseInt(hex as string, 16))
  );

  return decoded.charAt(0).toUpperCase() + decoded.slice(1).toLowerCase();
};

const nameOf = (body: Record<string, unknown>, field: string, issues: Issue[]): string => {
  const raw = body[field];
  const trimmed = typeof raw === 'string' ? raw.trim() : '';

  // A Latin-1 %XX name can be three times its decoded length.
  if (trimmed === '' || trimmed.length > 768) {
    issues.push({ message: 'Invalid customer name', path: [field] });

    return '';
  }

  const name = decodeName(trimmed);

  const control = [...name].some((character) => {
    const code = character.codePointAt(0) ?? 0;

    return code < 32 || code === 127;
  });

  if (name.length > 256 || name.trim() === '' || control) {
    issues.push({ message: 'Invalid customer name', path: [field] });
  }

  return name;
};

const giftIdOf = (date: Date, sequence: number): string => {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');

  return `D${day}${month}${date.getUTCFullYear()}-${sequence}`;
};

const optionalAmountCents = (
  body: Record<string, unknown>,
  ipnFallback: ParsedPayPalIpn | undefined,
  issues: Issue[]
): number | null => {
  const raw = body['amount'];

  if (raw !== undefined && raw !== null && !(typeof raw === 'string' && raw.trim() === '')) {
    const parsed = parseAmountToCents(raw);

    if (parsed === undefined) {
      issues.push({ message: 'Invalid gift card amount', path: ['amount'] });

      return null;
    }

    return parsed;
  }

  if (ipnFallback?.mcGross !== undefined) {
    return parseAmountToCents(ipnFallback.mcGross) ?? null;
  }

  return null;
};

const optionalCoffretType = (
  body: Record<string, unknown>,
  ipnFallback: ParsedPayPalIpn | undefined,
  issues: Issue[]
): string | null => {
  const raw = body['coffretType'];

  if (raw !== undefined && raw !== null) {
    if (typeof raw !== 'string') {
      issues.push({ message: 'Expected a string', path: ['coffretType'] });

      return null;
    }

    const trimmed = raw.trim();

    if (trimmed === '') {
      return null;
    }

    if (trimmed.length > 120) {
      issues.push({ message: 'Must be at most 120 characters', path: ['coffretType'] });

      return null;
    }

    return normalizeCoffretType(trimmed);
  }

  if (typeof ipnFallback?.itemName === 'string' && ipnFallback.itemName.trim() !== '') {
    return normalizeCoffretType(ipnFallback.itemName.trim().slice(0, 120));
  }

  return null;
};

const optionalStatus = (
  body: Record<string, unknown>,
  amountCents: number | null,
  issues: Issue[]
): GiftCardStatus => {
  const raw = body['status'];

  if (raw === undefined || raw === null || raw === '') {
    return amountCents !== null && amountCents < 0 ? 'refunded' : 'valid';
  }

  if (typeof raw !== 'string' || !isGiftCardStatus(raw)) {
    issues.push({
      message: 'Expected one of: valid, refunded, invalid, test',
      path: ['status'],
    });

    return 'valid';
  }

  return raw;
};

const optionalNotes = (body: Record<string, unknown>, issues: Issue[]): string | null => {
  const raw = body['notes'];

  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string') {
    issues.push({ message: 'Expected a string', path: ['notes'] });

    return null;
  }

  const trimmed = raw.trim();

  if (trimmed.length > 2000) {
    issues.push({ message: 'Must be at most 2000 characters', path: ['notes'] });

    return null;
  }

  return trimmed === '' ? null : trimmed;
};

const calendarQueryParam = (
  query: Record<string, unknown>,
  name: string,
  issues: Issue[]
): string | undefined => {
  const value = query[name];

  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    issues.push({ message: 'Date must be in YYYY-MM-DD format', path: [name] });

    return undefined;
  }

  if (!isCalendarDate(value)) {
    issues.push({ message: 'Invalid calendar date', path: [name] });

    return undefined;
  }

  return value;
};

const compareYearParam = (query: Record<string, unknown>, issues: Issue[]): number | undefined => {
  const value = query['compareYear'];

  if (value === undefined || value === '') {
    return undefined;
  }

  if (typeof value !== 'string' || !/^\d{4}$/u.test(value)) {
    issues.push({ message: 'Expected a 4-digit year', path: ['compareYear'] });

    return undefined;
  }

  const year = Number(value);

  if (year < 2000 || year > 2100) {
    issues.push({ message: 'Year must be between 2000 and 2100', path: ['compareYear'] });

    return undefined;
  }

  return year;
};

export interface GiftCardsService {
  readonly analytics: (
    query: Record<string, unknown>
  ) => Effect.Effect<GiftCardAnalyticsResponse, ValidationFailed>;
  readonly issue: (
    body: Record<string, unknown>
  ) => Effect.Effect<{ readonly giftId: string }, ValidationFailed>;
}

export class GiftCards extends Context.Service<GiftCards, GiftCardsService>()(
  'lpst-server/gift-card/GiftCards'
) {}

export const GiftCardsLive = Layer.effect(
  GiftCards,
  Effect.gen(function* GiftCardsLive() {
    const db = yield* Drizzle;

    return {
      analytics: (query) =>
        Effect.gen(function* analytics() {
          const issues: Issue[] = [];
          const from = calendarQueryParam(query, 'from', issues);
          const to = calendarQueryParam(query, 'to', issues);
          const compareYear = compareYearParam(query, issues);

          if (issues.length > 0 || from === undefined || to === undefined) {
            return yield* new ValidationFailed({ issues });
          }

          if (from > to) {
            return yield* invalid('from must be on or before to', ['from']);
          }

          const window = resolveAnalyticsWindow(from, to, compareYear);

          if (window.daysCount > MAX_ANALYTICS_DAYS) {
            return yield* invalid(`Range is too large (max ${MAX_ANALYTICS_DAYS} days)`, ['to']);
          }

          const validPricedFilter = and(eq(giftCard.status, 'valid'), gt(giftCard.amountCents, 0));

          const yearExpr = sql<number>`EXTRACT(YEAR FROM ${giftCard.paymentDate} AT TIME ZONE 'Europe/Paris')::int`;

          const [rows, boundsRows, yearRows] = yield* Effect.all(
            [
              db
                .select({
                  amountCents: giftCard.amountCents,
                  coffretType: giftCard.coffretType,
                  paymentDate: giftCard.paymentDate,
                  status: giftCard.status,
                })
                .from(giftCard)
                .where(
                  or(
                    and(
                      gte(giftCard.paymentDate, window.currentUtcStart),
                      lte(giftCard.paymentDate, window.currentUtcEnd)
                    ),
                    and(
                      gte(giftCard.paymentDate, window.compareUtcStart),
                      lte(giftCard.paymentDate, window.compareUtcEnd)
                    )
                  )
                )
                .pipe(Effect.orDie),
              db
                .select({
                  maxDate: max(giftCard.paymentDate),
                  minDate: min(giftCard.paymentDate),
                  total: sql<number>`count(*)::int`,
                })
                .from(giftCard)
                .where(validPricedFilter)
                .pipe(Effect.orDie),
              db
                .selectDistinct({ year: yearExpr })
                .from(giftCard)
                .where(validPricedFilter)
                .orderBy(yearExpr)
                .pipe(Effect.orDie),
            ],
            { concurrency: 3 }
          );

          const [bounds] = boundsRows;

          const globalMeta = {
            availableYears: yearRows.map((row) => Number(row.year)),
            maxDate: bounds?.maxDate ? toParisDay(new Date(bounds.maxDate)) : null,
            minDate: bounds?.minDate ? toParisDay(new Date(bounds.minDate)) : null,
            totalValidCards: Number(bounds?.total ?? 0),
          };

          return computeGiftCardAnalytics(rows, window, globalMeta);
        }),

      issue: (body) =>
        Effect.gen(function* issue() {
          const issues: Issue[] = [];
          const firstName = nameOf(body, 'firstName', issues);
          const lastName = nameOf(body, 'lastName', issues);
          const raw = body['paymentDate'];

          // 64 KiB holds the observed IPN and bounds what is parsed.
          const rawDate = typeof raw === 'string' && raw.length <= 65_536 ? raw : undefined;
          const paidAt = rawDate === undefined ? undefined : parsePayPalDate(rawDate);
          const ipnFallback = rawDate === undefined ? undefined : parseIpnJson(rawDate);

          if (paidAt === undefined) {
            issues.push({
              message: 'Invalid PayPal payment date',
              path: ['paymentDate'],
            });
          }

          const amountCents = optionalAmountCents(body, ipnFallback, issues);
          const coffretType = optionalCoffretType(body, ipnFallback, issues);
          const status = optionalStatus(body, amountCents, issues);
          const notes = optionalNotes(body, issues);

          const customerName = `${firstName} ${lastName}`.trim();

          if (issues.length === 0 && [...customerName].length > 255) {
            issues.push({
              message: 'Customer name exceeds the database limit',
              path: ['firstName'],
            });
          }

          if (issues.length > 0 || paidAt === undefined) {
            return yield* new ValidationFailed({ issues });
          }

          const dayStart = new Date(paidAt);

          dayStart.setUTCHours(0, 0, 0, 0);

          const dayEnd = new Date(paidAt);

          dayEnd.setUTCHours(23, 59, 59, 999);

          const [last] = yield* db
            .select({ sequence: giftCard.dailySequence })
            .from(giftCard)
            .where(and(gte(giftCard.paymentDate, dayStart), lte(giftCard.paymentDate, dayEnd)))
            .orderBy(desc(giftCard.dailySequence))
            .limit(1)
            .pipe(Effect.orDie);

          const dailySequence = (last?.sequence ?? 0) + 1;
          const giftId = giftIdOf(paidAt, dailySequence);

          yield* db
            .insert(giftCard)
            .values({
              amountCents,
              coffretType,
              customerName,
              dailySequence,
              giftId,
              notes,
              paymentDate: paidAt,
              status,
            })
            .pipe(Effect.orDie);

          yield* Effect.logInfo('Gift card created', {
            amountCents,
            coffretType,
            customerName,
            giftId,
          });

          return { giftId };
        }),
    };
  })
);
