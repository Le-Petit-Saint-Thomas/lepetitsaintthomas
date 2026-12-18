// Gift cards, issued by the Make scenario after a PayPal payment: each gets
// an id made of its payment day and that day's sequence (D03122025-1).
// Issuing is not idempotent: a replayed call issues another card.
import { and, desc, gte, lte, sql } from 'drizzle-orm';
import { Context, DateTime, Effect, Layer, Option, Schema } from 'effect';

import { isJsonString, ValidationFailed } from '#app/http.ts';
import type { Issue, JsonObject } from '#app/http.ts';
import { Drizzle } from '#shared/database.ts';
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
  payment_date: Schema.String,
});

const decodePayPalIpn = Schema.decodeUnknownOption(Schema.fromJsonString(PayPalIpnSchema));

/**
 * PayPal's date ("06:25:43 Dec 03, 2025 PST") as an instant. Make currently
 * sends the whole IPN as a JSON string instead: its `payment_date` is read,
 * and nothing else of it.
 */
export const parsePayPalDate = (value: string): Date | undefined => {
  let text = value.trim();

  if (text.startsWith('{')) {
    const ipn = decodePayPalIpn(text);

    if (Option.isNone(ipn)) {
      return undefined;
    }

    text = ipn.value.payment_date.trim();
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

export interface GiftCardsService {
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
      issue: (body) =>
        Effect.gen(function* issue() {
          const issues: Issue[] = [];
          const firstName = nameOf(body, 'firstName', issues);
          const lastName = nameOf(body, 'lastName', issues);
          const raw = body['paymentDate'];

          // 64 KiB holds the observed IPN and bounds what is parsed.
          const paidAt =
            isJsonString(raw) && raw.length <= 65_536 ? parsePayPalDate(raw) : undefined;

          if (paidAt === undefined) {
            issues.push({
              message: 'Invalid PayPal payment date',
              path: ['paymentDate'],
            });
          }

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
                  customerName,
                  dailySequence,
                  giftId: issuedGiftId,
                  paymentDate: paidAt,
                });

                return issuedGiftId;
              })
            )
            .pipe(Effect.orDie);

          yield* Effect.logInfo('Gift card created', { customerName, giftId });

          return { giftId };
        }),
    };
  })
);
