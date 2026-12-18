// One admission budget shared by the public forms (booking, contact,
// newsletter): per visitor address, per recipient, per identical submission
// and overall. It is kept in memory, so it resets when the server restarts
// and is not shared between instances; the server runs as one.
import { Context, Effect, Layer } from 'effect';

import { isJsonBoolean, isJsonNumber, isJsonString, refuse } from '#app/http.ts';
import type { JsonObject, Refused } from '#app/http.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DUPLICATE_WINDOW = 15 * MINUTE;

export interface LimitOptions {
  readonly maxKeys?: number;
  readonly now?: () => number;
}

interface Entry {
  readonly lifetime: number;
  readonly timestamps: readonly number[];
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

const digest = (value: string): string =>
  new Bun.CryptoHasher('sha256').update(value).digest('hex');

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

const fingerprint = (form: Form, body: JsonObject, recipient: string): string => {
  const hash = new Bun.CryptoHasher('sha256');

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

    hash.update(`${name.length}:${name}\0${tag}\0${encoded.length}:${encoded}\0`);
  }

  return hash.digest('hex');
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

/**
 * The budget itself: `admit` answers 0 and reserves a place, or the number
 * of seconds to wait and reserves nothing.
 */
export const makeLimit = ({ maxKeys = 10_000, now = Date.now }: LimitOptions = {}) => {
  if (!Number.isInteger(maxKeys) || maxKeys < 3 || maxKeys > 10_000) {
    throw new Error('Public email key capacity must be between 3 and 10000');
  }

  const entries = new Map<string, Entry>();
  let global: number[] = [];

  return (form: Form, body: JsonObject, address: string) => {
    const time = now();

    for (const [key, entry] of entries) {
      const timestamps = entry.timestamps.filter((timestamp) => timestamp > time - entry.lifetime);

      if (timestamps.length === 0) {
        entries.delete(key);
      } else {
        entries.set(key, { ...entry, timestamps });
      }
    }

    global = global.filter((timestamp) => timestamp > time - HOUR);

    const emailField = body['email'];
    const recipient = isJsonString(emailField) ? emailField.trim().toLowerCase() : '';

    const ipKey = `ip:${digest(address)}`;
    const recipientKey = `recipient:${digest(recipient)}`;
    const duplicateKey = `duplicate:${digest(`${form}:${fingerprint(form, body, recipient)}`)}`;
    const keys = [ipKey, recipientKey, duplicateKey];
    const ip = entries.get(ipKey);
    const email = entries.get(recipientKey);
    const duplicate = entries.get(duplicateKey);
    const duplicateSince = duplicate?.timestamps[0];

    let release = Math.max(
      quotaRelease(ip?.timestamps ?? [], IP_QUOTAS, time),
      quotaRelease(email?.timestamps ?? [], RECIPIENT_QUOTAS, time),
      quotaRelease(global, GLOBAL_QUOTAS, time),
      duplicateSince === undefined ? time : duplicateSince + DUPLICATE_WINDOW
    );

    const missing = keys.filter((key) => !entries.has(key)).length;
    const overflow = entries.size + missing - maxKeys;

    if (overflow > 0) {
      // The requested keys must stay; only other keys expiring makes room.
      const expirations: number[] = [];

      for (const [key, entry] of entries) {
        const last = entry.timestamps.at(-1);

        if (!keys.includes(key) && last !== undefined) {
          expirations.push(last + entry.lifetime);
        }
      }

      expirations.sort((a, b) => a - b);
      release = Math.max(release, expirations[overflow - 1] ?? Infinity);
    }

    if (release > time) {
      return Math.max(1, Math.ceil((release - time) / 1000));
    }

    // Reserved before any validation or mail starts: an admitted request
    // counts even when it then fails.
    entries.set(ipKey, {
      lifetime: DAY,
      timestamps: [...(ip?.timestamps ?? []), time],
    });
    entries.set(recipientKey, {
      lifetime: DAY,
      timestamps: [...(email?.timestamps ?? []), time],
    });
    entries.set(duplicateKey, { lifetime: DUPLICATE_WINDOW, timestamps: [time] });
    global.push(time);

    return 0;
  };
};

export interface SubmissionLimitService {
  /** Lets the submission through, or refuses it with 429 and Retry-After. */
  readonly admit: (form: Form, body: JsonObject, address: string) => Effect.Effect<void, Refused>;
}

export class SubmissionLimit extends Context.Service<SubmissionLimit, SubmissionLimitService>()(
  'lpst-server/submissions/SubmissionLimit'
) {
  static readonly layer = (options?: LimitOptions) =>
    Layer.sync(SubmissionLimit, () => {
      const limit = makeLimit(options);

      return {
        admit: (form, body, address) =>
          Effect.suspend(() => {
            const wait = limit(form, body, address);

            return wait === 0
              ? Effect.void
              : Effect.fail(
                  refuse(
                    429,
                    { status: 429, title: 'Too many public submissions' },
                    { 'retry-after': String(wait) }
                  )
                );
          }),
      };
    });
}
