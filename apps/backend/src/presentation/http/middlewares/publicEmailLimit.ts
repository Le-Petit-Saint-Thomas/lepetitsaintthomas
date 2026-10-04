import { createHash } from 'crypto';
import { RequestHandler } from 'express';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DUPLICATE_WINDOW = 15 * MINUTE;

export type PublicEmailLimitOptions = {
  now?: () => number;
  maxKeys?: number;
};

type Entry = { timestamps: number[]; lifetime: number };
type Quota = { window: number; limit: number };
const IP_QUOTAS: Quota[] = [
  { window: DUPLICATE_WINDOW, limit: 10 },
  { window: DAY, limit: 100 },
];
const RECIPIENT_QUOTAS: Quota[] = [
  { window: HOUR, limit: 3 },
  { window: DAY, limit: 10 },
];

const digest = (value: string): string => createHash('sha256').update(value).digest('hex');

// The public commands have flat schemas. Hash only consumed fields in a fixed
// order: ignored extras cannot evade suppression or introduce JSON recursion.
const COMMAND_FIELDS: Record<string, string[]> = {
  '/contact': ['firstName', 'lastName', 'email', 'phone', 'message'],
  '/booking': [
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
  '/newslettersubscription': ['email'],
};

const fingerprint = (route: string, body: unknown, recipient: string): string => {
  const hash = createHash('sha256');
  const fields = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  (COMMAND_FIELDS[route] ?? []).forEach((name) => {
    const value: unknown = name === 'email' ? recipient : fields[name];
    const primitive = value === null || ['string', 'number', 'boolean'].includes(typeof value);
    // Invalid complex field values cannot reach mail/repositories; hash a type
    // marker without walking them. Large primitive values are never retained.
    hash.update(JSON.stringify([name, typeof value, primitive ? value : null]));
  });
  return hash.digest('hex');
};

const quotaRelease = (timestamps: number[], quotas: Quota[], time: number): number =>
  quotas.reduce((release, { window, limit }) => {
    const active = timestamps.filter((timestamp) => timestamp > time - window);
    return active.length >= limit
      ? Math.max(release, active[active.length - limit] + window)
      : release;
  }, time);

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
    entries.forEach((entry, key) => {
      const timestamps = entry.timestamps.filter((timestamp) => timestamp > time - entry.lifetime);
      if (timestamps.length === 0) entries.delete(key);
      else entries.set(key, { ...entry, timestamps });
    });
    global = global.filter((timestamp) => timestamp > time - HOUR);

    const recipient =
      typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const ipKey = `ip:${digest(request.ip ?? 'unknown')}`;
    const recipientKey = `recipient:${digest(recipient)}`;
    // Inside the mounted router, path is just '/' (or a slash alias). Use the
    // mounted endpoint as canonical identity for consumed fields and retries.
    const route = request.baseUrl.toLowerCase().replace(/\/+$/, '');
    const duplicateKey = `duplicate:${digest(
      `${route}:${fingerprint(route, request.body, recipient)}`,
    )}`;
    const keys = [ipKey, recipientKey, duplicateKey];
    const ip = entries.get(ipKey);
    const email = entries.get(recipientKey);
    const duplicate = entries.get(duplicateKey);

    let release = Math.max(
      quotaRelease(ip?.timestamps ?? [], IP_QUOTAS, time),
      quotaRelease(email?.timestamps ?? [], RECIPIENT_QUOTAS, time),
      quotaRelease(global, [{ window: HOUR, limit: 200 }], time),
      duplicate ? duplicate.timestamps[0] + DUPLICATE_WINDOW : time,
    );

    const missing = keys.filter((key) => !entries.has(key)).length;
    const overflow = entries.size + missing - maxKeys;
    if (overflow > 0) {
      // Requested keys must remain present at admission; only expiry of other
      // keys creates capacity. Pick the first time enough slots become free.
      const expirations: number[] = [];
      entries.forEach((entry, key) => {
        if (!keys.includes(key)) {
          expirations.push(entry.timestamps[entry.timestamps.length - 1] + entry.lifetime);
        }
      });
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
    entries.set(ipKey, { timestamps: [...(ip?.timestamps ?? []), time], lifetime: DAY });
    entries.set(recipientKey, { timestamps: [...(email?.timestamps ?? []), time], lifetime: DAY });
    entries.set(duplicateKey, { timestamps: [time], lifetime: DUPLICATE_WINDOW });
    global.push(time);
    next();
  };
};
