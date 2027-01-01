// One admission budget shared by the public forms (booking, contact,
// newsletter): per visitor address, per recipient, per identical submission
// and overall. Persisted in Cloudflare D1 (`SubmissionBudget`) so limits hold
// across all Worker isolates and deploys.
import { and, asc, gt, inArray, lte, sql } from 'drizzle-orm';
import { Clock, Context, Effect, Layer } from 'effect';

import { isJsonBoolean, isJsonNumber, isJsonString, refuse } from '#app/http.ts';
import type { JsonObject, Refused } from '#app/http.ts';
import { Drizzle } from '#shared/database.ts';
import { submissionBudget } from '#shared/schema.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DUPLICATE_WINDOW = 15 * MINUTE;
const GLOBAL_KEY = 'global';

export interface LimitOptions {
  readonly maxKeys?: number;
  readonly now?: () => number;
}

interface Quota {
  readonly limit: number;
  readonly window: number;
}

const IP_QUOTAS: readonly Quota[] = [
  { limit: 10, window: DUPLICATE_WINDOW },
  { limit: 100, window: DAY },
];

const RECIPIENT_QUOTAS: readonly Quota[] = [
  { limit: 3, window: HOUR },
  { limit: 10, window: DAY },
];

const GLOBAL_QUOTAS: readonly Quota[] = [{ limit: 200, window: HOUR }];

const textEncoder = new TextEncoder();

const sha256Hex = (value: string): Effect.Effect<string> =>
  Effect.promise(async () => {
    const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));

    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
      ''
    );
  });

export type Form = 'booking' | 'contact' | 'newsletter';

// The forms have flat bodies. Only the fields each one consumes are hashed,
// in a fixed order: ignored extras cannot evade the duplicate check. Update
// these lists when a form's fields change.
const FORM_FIELDS: Record<Form, readonly string[]> = {
  booking: [
    'firstName',
    'lastName',
    'email',
    'phone',
    'seats',
    'arrivalDate',
    'eventLocation',
    'comment',
    'category',
  ],
  contact: ['firstName', 'lastName', 'email', 'phone', 'message'],
  newsletter: ['email'],
};

const serializeFingerprintInput = (form: Form, body: JsonObject, recipient: string): string => {
  const parts: string[] = [];

  for (const name of FORM_FIELDS[form]) {
    const value = name === 'email' ? recipient : body[name];
    // Invalid complex fields get a marker, without walking their contents.
    let tag = 'object';
    let primitive: string | number | boolean | null = null;

    if (isJsonString(value)) {
      tag = 'string';
      primitive = value;
    } else if (isJsonNumber(value)) {
      tag = 'number';
      primitive = value;
    } else if (isJsonBoolean(value)) {
      tag = 'boolean';
      primitive = value;
    } else if (value === undefined) {
      tag = 'undefined';
    }

    const encoded = primitive === null ? '' : String(primitive);

    parts.push(`${name.length}:${name}\0${tag}\0${encoded.length}:${encoded}\0`);
  }

  return parts.join('');
};

const quotaRelease = (
  timestamps: readonly number[],
  quotas: readonly Quota[],
  time: number
): number => {
  let release = time;

  for (const { limit, window } of quotas) {
    const active = timestamps.filter((timestamp) => timestamp > time - window);
    const oldestCounted = active[active.length - limit];

    if (oldestCounted !== undefined) {
      release = Math.max(release, oldestCounted + window);
    }
  }

  return release;
};

export interface SubmissionLimitService {
  /** Lets the submission through, or refuses it with 429 and Retry-After. */
  readonly admit: (form: Form, body: JsonObject, address: string) => Effect.Effect<void, Refused>;
}

export class SubmissionLimit extends Context.Service<SubmissionLimit, SubmissionLimitService>()(
  'lpst-server/submissions/SubmissionLimit'
) {
  /**
   * Persistent D1-backed sliding-window admission budget shared across all
   * Worker isolates.
   */
  static readonly d1Layer = ({ maxKeys = 10_000, now }: LimitOptions = {}) =>
    Layer.effect(
      SubmissionLimit,
      Effect.gen(function* d1Limit() {
        if (!Number.isInteger(maxKeys) || maxKeys < 3 || maxKeys > 10_000) {
          return yield* Effect.die(
            new Error('Public email key capacity must be between 3 and 10000')
          );
        }

        const db = yield* Drizzle;

        const currentTime = now === undefined ? Clock.currentTimeMillis : Effect.sync(() => now());

        return {
          admit: (form, body, address) =>
            Effect.gen(function* admit() {
              const time = yield* currentTime;

              // Prune expired rows first so counts and key-cardinality stay accurate.
              yield* db
                .delete(submissionBudget)
                .where(lte(submissionBudget.expiresAt, time))
                .pipe(Effect.orDie);

              const emailField = body['email'];
              const recipient = isJsonString(emailField) ? emailField.trim().toLowerCase() : '';
              const fingerprintInput = serializeFingerprintInput(form, body, recipient);

              const [addressHash, recipientHash, fingerprintHash] = yield* Effect.all(
                [sha256Hex(address), sha256Hex(recipient), sha256Hex(fingerprintInput)],
                { concurrency: 3 }
              );

              const duplicateHash = yield* sha256Hex(`${form}:${fingerprintHash}`);
              const ipKey = `ip:${addressHash}`;
              const recipientKey = `recipient:${recipientHash}`;
              const duplicateKey = `duplicate:${duplicateHash}`;
              const lookupKeys = [ipKey, recipientKey, duplicateKey, GLOBAL_KEY];

              const rows = yield* db
                .select({
                  bucketKey: submissionBudget.bucketKey,
                  recordedAt: submissionBudget.recordedAt,
                })
                .from(submissionBudget)
                .where(
                  and(
                    inArray(submissionBudget.bucketKey, lookupKeys),
                    gt(submissionBudget.expiresAt, time)
                  )
                )
                .orderBy(asc(submissionBudget.recordedAt))
                .pipe(Effect.orDie);

              const ipTimestamps: number[] = [];
              const recipientTimestamps: number[] = [];
              const duplicateTimestamps: number[] = [];
              const globalTimestamps: number[] = [];

              for (const row of rows) {
                if (row.bucketKey === ipKey) {
                  ipTimestamps.push(row.recordedAt);
                } else if (row.bucketKey === recipientKey) {
                  recipientTimestamps.push(row.recordedAt);
                } else if (row.bucketKey === duplicateKey) {
                  duplicateTimestamps.push(row.recordedAt);
                } else if (row.bucketKey === GLOBAL_KEY) {
                  globalTimestamps.push(row.recordedAt);
                }
              }

              const duplicateSince = duplicateTimestamps[0];

              let release = Math.max(
                quotaRelease(ipTimestamps, IP_QUOTAS, time),
                quotaRelease(recipientTimestamps, RECIPIENT_QUOTAS, time),
                quotaRelease(globalTimestamps, GLOBAL_QUOTAS, time),
                duplicateSince === undefined ? time : duplicateSince + DUPLICATE_WINDOW
              );

              const missing =
                (ipTimestamps.length === 0 ? 1 : 0) +
                (recipientTimestamps.length === 0 ? 1 : 0) +
                (duplicateTimestamps.length === 0 ? 1 : 0);

              if (missing > 0) {
                const [distinctCount] = yield* db
                  .select({
                    total: sql<number>`COUNT(DISTINCT ${submissionBudget.bucketKey})`,
                  })
                  .from(submissionBudget)
                  .where(
                    and(
                      gt(submissionBudget.expiresAt, time),
                      sql`${submissionBudget.bucketKey} != ${GLOBAL_KEY}`
                    )
                  )
                  .pipe(Effect.orDie);

                const activeKeys = distinctCount?.total ?? 0;
                const overflow = activeKeys + missing - maxKeys;

                if (overflow > 0) {
                  const expiringRows = yield* db
                    .select({
                      latestExpiry: sql<number>`MAX(${submissionBudget.expiresAt})`,
                    })
                    .from(submissionBudget)
                    .where(
                      and(
                        gt(submissionBudget.expiresAt, time),
                        sql`${submissionBudget.bucketKey} NOT IN (${ipKey}, ${recipientKey}, ${duplicateKey}, ${GLOBAL_KEY})`
                      )
                    )
                    .groupBy(submissionBudget.bucketKey)
                    .orderBy(sql`MAX(${submissionBudget.expiresAt}) ASC`)
                    .limit(overflow)
                    .pipe(Effect.orDie);

                  const needed = expiringRows[overflow - 1]?.latestExpiry;

                  release = Math.max(release, needed ?? Number.POSITIVE_INFINITY);
                }
              }

              if (release > time) {
                const wait = Number.isFinite(release)
                  ? Math.max(1, Math.ceil((release - time) / 1000))
                  : 60;

                return yield* refuse(
                  429,
                  { status: 429, title: 'Too many public submissions' },
                  { 'retry-after': String(wait) }
                );
              }

              // Reserved before any validation or mail starts: an admitted request
              // counts even when it then fails.
              yield* db
                .insert(submissionBudget)
                .values([
                  { bucketKey: ipKey, expiresAt: time + DAY, recordedAt: time },
                  { bucketKey: recipientKey, expiresAt: time + DAY, recordedAt: time },
                  { bucketKey: duplicateKey, expiresAt: time + DUPLICATE_WINDOW, recordedAt: time },
                  { bucketKey: GLOBAL_KEY, expiresAt: time + HOUR, recordedAt: time },
                ])
                .pipe(Effect.orDie);
            }),
        };
      })
    );
}
