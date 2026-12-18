// Gift cards, issued by the Make scenario after a PayPal payment: each gets
// an id made of its payment day and that day's sequence (D03122025-1).
// Issuing is not idempotent: a replayed call issues another card.
import { and, desc, eq, gt, gte, lte, max, min, or, sql } from 'drizzle-orm';
import { Context, DateTime, Effect, Layer, Option, Schema } from 'effect';

import { invalid, isJsonString, ValidationFailed } from '#app/http.ts';
import type { Issue, JsonObject, JsonValue } from '#app/http.ts';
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

const MONTHS = new Map<string, number>([
  ['Apr', 3],
  ['Aug', 7],
  ['Dec', 11],
  ['Feb', 1],
  ['Jan', 0],
  ['Jul', 6],
  ['Jun', 5],
  ['Mar', 2],
  ['May', 4],
  ['Nov', 10],
  ['Oct', 9],
  ['Sep', 8],
]);

// Hours behind UTC.
const ZONES = new Map<string, number>([
  ['CDT', 5],
  ['CST', 6],
  ['EDT', 4],
  ['EST', 5],
  ['GMT', 0],
  ['MDT', 6],
  ['MST', 7],
  ['PDT', 7],
  ['PST', 8],
  ['UTC', 0],
]);

const PAYPAL_DATE =
  /^(?<hours>\d{2}):(?<minutes>\d{2}):(?<seconds>\d{2}) (?<month>[A-Za-z]{3}) (?<day>\d{2}), (?<year>\d{4}) (?<zone>[A-Z]{3})$/u;

const PayPalIpnSchema = Schema.Struct({
  item_name: Schema.optional(Schema.Json),
  item_name1: Schema.optional(Schema.Json),
  mc_gross: Schema.optional(Schema.Json),
  payment_date: Schema.optional(Schema.Json),
});

const decodePayPalIpn = Schema.decodeUnknownOption(Schema.fromJsonString(PayPalIpnSchema));

interface ParsedPayPalIpn {
  readonly itemName?: JsonValue | undefined;
  readonly mcGross?: JsonValue | undefined;
  readonly paymentDate?: JsonValue | undefined;
}

const parseIpnJson = (raw: string): ParsedPayPalIpn | undefined => {
  const text = raw.trim();

  if (!text.startsWith('{')) {
    return undefined;
  }

  const parsed = decodePayPalIpn(text);

  if (Option.isNone(parsed)) {
    return undefined;
  }

  return {
    itemName: parsed.value.item_name1 ?? parsed.value.item_name,
    mcGross: parsed.value.mc_gross,
    paymentDate: parsed.value.payment_date,
  };
};

/**
 * PayPal's date ("06:25:43 Dec 03, 2025 PST") as an instant. Make currently
 * sends the whole IPN as a JSON string instead: its `payment_date` is read.
 */
export const parsePayPalDate = (value: string): Date | undefined => {
  let text = value.trim();

  if (text.startsWith('{')) {
    const ipn = parseIpnJson(text);

    if (!isJsonString(ipn?.paymentDate)) {
      return undefined;
    }

    text = ipn.paymentDate.trim();
  }

  const parts = PAYPAL_DATE.exec(text)?.groups;

  if (parts === undefined) {
    return undefined;
  }

  const month = MONTHS.get(parts['month'] ?? '');
  const offset = ZONES.get(parts['zone'] ?? '');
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

  const civil = DateTime.toDate(
    DateTime.makeUnsafe(Date.UTC(year, month, day, hours, minutes, seconds))
  );

  if (
    civil.getUTCFullYear() !== year ||
    civil.getUTCMonth() !== month ||
    civil.getUTCDate() !== day
  ) {
    return undefined;
  }

  return DateTime.toDate(DateTime.makeUnsafe(civil.getTime() + offset * 60 * 60 * 1000));
};

/** PayPal's Latin-1 `%XX` name, decoded, with only its first letter capital. */
export const decodeName = (name: string): string => {
  const decoded = name.replaceAll(/%(?<hex>[0-9A-Fa-f]{2})/gu, (_match, hex: string) =>
    String.fromCodePoint(Number.parseInt(hex, 16))
  );

  return decoded.charAt(0).toUpperCase() + decoded.slice(1).toLowerCase();
};

const nameOf = (body: JsonObject, field: string, issues: Issue[]): string => {
  const raw = body[field];
  const trimmed = isJsonString(raw) ? raw.trim() : '';

  // A Latin-1 %XX name can be three times its decoded length.
  if (trimmed === '' || trimmed.length > 768) {
    issues.push({ message: 'Invalid customer name', path: [field] });

    return '';
  }

  const name = decodeName(trimmed);

  const control = Array.from(name).some((character) => {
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
  body: JsonObject,
  ipnFallback: ParsedPayPalIpn | undefined,
  issues: Issue[]
): number | null => {
  const raw = body['amount'];

  if (raw !== undefined && raw !== null && !(isJsonString(raw) && raw.trim() === '')) {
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
  body: JsonObject,
  ipnFallback: ParsedPayPalIpn | undefined,
  issues: Issue[]
): string | null => {
  const raw = body['coffretType'];

  if (raw !== undefined && raw !== null) {
    if (!isJsonString(raw)) {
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

  if (isJsonString(ipnFallback?.itemName) && ipnFallback.itemName.trim() !== '') {
    return normalizeCoffretType(ipnFallback.itemName.trim().slice(0, 120));
  }

  return null;
};

const optionalStatus = (
  body: JsonObject,
  amountCents: number | null,
  issues: Issue[]
): GiftCardStatus => {
  const raw = body['status'];

  if (raw === undefined || raw === null || raw === '') {
    return amountCents !== null && amountCents < 0 ? 'refunded' : 'valid';
  }

  if (!isJsonString(raw) || !isGiftCardStatus(raw)) {
    issues.push({
      message: 'Expected one of: valid, refunded, invalid, test',
      path: ['status'],
    });

    return 'valid';
  }

  return raw;
};

const optionalNotes = (body: JsonObject, issues: Issue[]): string | null => {
  const raw = body['notes'];

  if (raw === undefined || raw === null) {
    return null;
  }

  if (!isJsonString(raw)) {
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
  query: JsonObject,
  name: string,
  issues: Issue[]
): string | undefined => {
  const value = query[name];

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

const compareYearParam = (query: JsonObject, issues: Issue[]): number | undefined => {
  const value = query['compareYear'];

  if (value === undefined || value === '') {
    return undefined;
  }

  if (!isJsonString(value) || !/^\d{4}$/u.test(value)) {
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
    query: JsonObject
  ) => Effect.Effect<GiftCardAnalyticsResponse, ValidationFailed>;
  readonly issue: (
    body: JsonObject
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
            availableYears: yearRows.map((row) => row.year),
            maxDate:
              bounds?.maxDate === null || bounds?.maxDate === undefined
                ? null
                : toParisDay(DateTime.toDate(DateTime.makeUnsafe(bounds.maxDate))),
            minDate:
              bounds?.minDate === null || bounds?.minDate === undefined
                ? null
                : toParisDay(DateTime.toDate(DateTime.makeUnsafe(bounds.minDate))),
            totalValidCards: bounds?.total ?? 0,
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
          const rawDate = isJsonString(raw) && raw.length <= 65_536 ? raw : undefined;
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

          if (issues.length === 0 && Array.from(customerName).length > 255) {
            issues.push({
              message: 'Customer name exceeds the database limit',
              path: ['firstName'],
            });
          }

          if (issues.length > 0 || paidAt === undefined) {
            return yield* new ValidationFailed({ issues });
          }

          const paidUtc = DateTime.makeUnsafe(paidAt);
          const dayStart = DateTime.toDate(DateTime.startOf(paidUtc, 'day'));
          const dayEnd = DateTime.toDate(DateTime.endOf(paidUtc, 'day'));
          const lockKey = `lpst-server/gift-card/${DateTime.formatIsoDateUtc(paidUtc)}`;

          // Serialize same-day issuance via a transaction-scoped advisory lock
          // so concurrent PayPal IPNs never compute the same dailySequence and
          // collide on GiftCard_giftId_key.
          const giftId = yield* db
            .transaction((tx) =>
              Effect.gen(function* issueInTransaction() {
                yield* tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

                const [last] = yield* tx
                  .select({ sequence: giftCard.dailySequence })
                  .from(giftCard)
                  .where(
                    and(gte(giftCard.paymentDate, dayStart), lte(giftCard.paymentDate, dayEnd))
                  )
                  .orderBy(desc(giftCard.dailySequence))
                  .limit(1);

                const dailySequence = (last?.sequence ?? 0) + 1;
                const issuedGiftId = giftIdOf(paidAt, dailySequence);

                yield* tx.insert(giftCard).values({
                  amountCents,
                  coffretType,
                  customerName,
                  dailySequence,
                  giftId: issuedGiftId,
                  notes,
                  paymentDate: paidAt,
                  status,
                });

                return issuedGiftId;
              })
            )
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
