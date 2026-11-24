import { createHash } from 'node:crypto';

import type { RequestHandler } from 'express';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DUPLICATE_WINDOW = 15 * MINUTE;

export interface PublicEmailLimitOptions {
  now?: () => number;
  maxKeys?: number;
}

interface Entry {
  timestamps: number[];
  lifetime: number;
}
interface Quota {
  window: number;
  limit: number;
}
const IP_QUOTAS: Quota[] = [
  { limit: 10, window: DUPLICATE_WINDOW },
  { limit: 100, window: DAY },
];
const RECIPIENT_QUOTAS: Quota[] = [
  { limit: 3, window: HOUR },
  { limit: 10, window: DAY },
];

const digest = (value: string): string => createHash('sha256').update(value).digest('hex');

// The public commands have flat schemas. Hash only consumed fields in a fixed
// order: ignored extras cannot evade suppression or introduce JSON recursion.
interface PublicSubmissionBody {
  arrivalDate?: unknown;
  category?: unknown;
  comment?: unknown;
  email?: unknown;
  eventLocation?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  message?: unknown;
  phone?: unknown;
  seats?: unknown;
}

const COMMAND_FIELDS = new Map<string, readonly (keyof PublicSubmissionBody)[]>([
  [
    '/booking',
    [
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
  ],
  ['/contact', ['firstName', 'lastName', 'email', 'phone', 'message']],
  ['/newslettersubscription', ['email']],
]);

const isSubmissionBody = (value: unknown): value is PublicSubmissionBody =>
  value !== null && typeof value === 'object';
const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number';
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

const fingerprint = (route: string, body: PublicSubmissionBody, recipient: string): string => {
  const hash = createHash('sha256');
  for (const name of COMMAND_FIELDS.get(route) ?? []) {
    const value = name === 'email' ? recipient : body[name];
    // JSON bodies contain only primitives, arrays and objects. Invalid complex
    // fields receive a marker without walking or retaining their contents.
    let tag = 'object';
    let primitive: string | number | boolean | null = null;
    if (isString(value)) {
      tag = 'string';
      primitive = value;
    } else if (isNumber(value)) {
      tag = 'number';
      primitive = value;
    } else if (isBoolean(value)) {
      tag = 'boolean';
      primitive = value;
    } else if (value === undefined) {
      tag = 'undefined';
    }
    hash.update(JSON.stringify([name, tag, primitive]));
  }
  return hash.digest('hex');
};

const quotaRelease = (timestamps: number[], quotas: Quota[], time: number): number => {
  let release = time;
  for (const { window, limit } of quotas) {
    const active = timestamps.filter((timestamp) => timestamp > time - window);
    if (active.length >= limit) {
      release = Math.max(release, active[active.length - limit] + window);
    }
  }
  return release;
};

export const buildPublicEmailLimit = ({
  now = Date.now,
  maxKeys = 10_000,
}: PublicEmailLimitOptions = {}): RequestHandler => {
  if (!Number.isInteger(maxKeys) || maxKeys < 3 || maxKeys > 10_000) {
    throw new Error('Public email key capacity must be between 3 and 10000');
  }
  const entries = new Map<string, Entry>();
  let global: number[] = [];

  return (request, response, next) => {
    const time = now();
    // Cleanup is bounded by maxKeys and includes fingerprint keys. Timestamps
    // are bounded by admitted quotas (100/IP, 10/recipient, 200 globally).
    for (const [key, entry] of entries) {
      const timestamps = entry.timestamps.filter((timestamp) => timestamp > time - entry.lifetime);
      if (timestamps.length === 0) {
        entries.delete(key);
      } else {
        entries.set(key, { ...entry, timestamps });
      }
    }
    global = global.filter((timestamp) => timestamp > time - HOUR);

    const body = isSubmissionBody(request.body) ? request.body : {};
    const recipient = isString(body.email) ? body.email.trim().toLowerCase() : '';
    const ipKey = `ip:${digest(request.ip ?? 'unknown')}`;
    const recipientKey = `recipient:${digest(recipient)}`;
    // Inside the mounted router, path is just '/' (or a slash alias). Use the
    // mounted endpoint as canonical identity for consumed fields and retries.
    const route = request.baseUrl.toLowerCase().replace(/\/+$/u, '');
    const duplicateKey = `duplicate:${digest(`${route}:${fingerprint(route, body, recipient)}`)}`;
    const keys = [ipKey, recipientKey, duplicateKey];
    const ip = entries.get(ipKey);
    const email = entries.get(recipientKey);
    const duplicate = entries.get(duplicateKey);

    let release = Math.max(
      quotaRelease(ip?.timestamps ?? [], IP_QUOTAS, time),
      quotaRelease(email?.timestamps ?? [], RECIPIENT_QUOTAS, time),
      quotaRelease(global, [{ limit: 200, window: HOUR }], time),
      duplicate ? duplicate.timestamps[0] + DUPLICATE_WINDOW : time
    );

    const missing = keys.filter((key) => !entries.has(key)).length;
    const overflow = entries.size + missing - maxKeys;
    if (overflow > 0) {
      // Requested keys must remain present at admission; only expiry of other
      // keys creates capacity. Pick the first time enough slots become free.
      const expirations: number[] = [];
      for (const [key, entry] of entries) {
        if (!keys.includes(key)) {
          const last = entry.timestamps.at(-1);
          if (last !== undefined) {
            expirations.push(last + entry.lifetime);
          }
        }
      }
      expirations.sort((a, b) => a - b);
      release = Math.max(release, expirations[overflow - 1]);
    }

    if (release > time) {
      response.setHeader('Retry-After', Math.max(1, Math.ceil((release - time) / 1000)));
      response.status(429).json({ status: 429, title: 'Too many public submissions' });
      return;
    }

    // Reserve synchronously before next() starts any async validation or mail.
    // Rejections add nothing; admitted requests count even if commands fail.
    entries.set(ipKey, { lifetime: DAY, timestamps: [...(ip?.timestamps ?? []), time] });
    entries.set(recipientKey, { lifetime: DAY, timestamps: [...(email?.timestamps ?? []), time] });
    entries.set(duplicateKey, { lifetime: DUPLICATE_WINDOW, timestamps: [time] });
    global.push(time);
    next();
  };
};
