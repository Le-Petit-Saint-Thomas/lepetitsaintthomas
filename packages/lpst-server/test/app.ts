// The server's routes on the real database and mail transport, called as a
// browser would, without a listening socket. Storage is an in-memory
// bucket and sign-in is a header, so tests need neither R2 nor Google.
import { sql } from 'drizzle-orm';
import { ConfigProvider, Effect, Layer } from 'effect';
import type { Config } from 'effect';
import { HttpRouter } from 'effect/http';

import { AnnouncementsLive } from '#announcement/announcements.ts';
import { refuse } from '#app/http.ts';
import type { JsonObject } from '#app/http.ts';
import { RoutesLive } from '#app/routes.ts';
import { EdgeLive } from '#app/server.ts';
import { Auth } from '#auth/auth.ts';
import { BlockedDatesLive } from '#blocked-dates/blocked-dates.ts';
import { BookingsLive } from '#booking/bookings.ts';
import { MessagesLive } from '#contact/messages.ts';
import { GiftCardsLive } from '#gift-card/gift-cards.ts';
import { MailerLive } from '#mail/mailer.ts';
import { MenusLive } from '#menu/menus.ts';
import { DatabaseLive, Drizzle } from '#shared/database.ts';
import { MigrationsLive } from '#shared/migrations.ts';
import { Storage, StorageFailed } from '#storage/storage.ts';
import { SubmissionLimit } from '#submissions/limit.ts';
import { TurnstileLive } from '#submissions/turnstile.ts';
import type { Turnstile } from '#submissions/turnstile.ts';

export const ADMIN = { cookie: 'test-admin=1' } as const;

export interface TestApp {
  readonly bucket: Map<string, Uint8Array>;
  /** Moves the submission budget's clock forward. */
  readonly advance: (milliseconds: number) => void;
  readonly dispose: () => Promise<void>;
  readonly request: (path: string, init?: RequestInit) => Promise<Response>;
  /** Truncates every domain table and empties the in-memory bucket between tests. */
  readonly reset: () => Promise<void>;
}

const AuthTest = Layer.succeed(Auth, {
  admin: (request) =>
    request.headers['cookie'] === ADMIN.cookie
      ? Effect.succeed({
          email: 'chef@lepetitsaintthomas.com',
          id: 'test-admin',
          image: null,
          name: 'Chef',
        })
      : Effect.fail(refuse(401, { error: 'Not authenticated' })),
  handle: () => Promise.resolve(new Response(null, { status: 404 })),
});

const storageOf = (bucket: Map<string, Uint8Array>) =>
  Layer.succeed(Storage, {
    delete: (key) =>
      Effect.sync(() => {
        bucket.delete(key);
      }),
    get: (key, { head, range }) =>
      Effect.suspend(() => {
        const stored = bucket.get(key);

        if (stored === undefined) {
          return Effect.fail(new StorageFailed({ cause: 'NoSuchKey', status: 404 }));
        }

        const bounds = /^bytes=(?<from>\d+)-(?<to>\d+)$/u.exec(range ?? '')?.groups;

        const from = Number(bounds?.['from'] ?? 0);
        const to = Number(bounds?.['to'] ?? stored.byteLength - 1);

        if (from >= stored.byteLength) {
          return Effect.fail(new StorageFailed({ cause: 'InvalidRange', status: 416 }));
        }

        const part = stored.slice(from, to + 1);

        return Effect.succeed({
          body: head ? undefined : (new Response(part).body ?? undefined),
          contentLength: head ? stored.byteLength : part.byteLength,
          contentRange:
            bounds === undefined ? undefined : `bytes ${from}-${to}/${stored.byteLength}`,
          etag: `"${key}-${stored.byteLength}"`,
          lastModified: new Date('2026-11-01T10:00:00.000Z'),
        });
      }),
    publicBaseUrl: 'https://assets.example.test',
    upload: (key, body) =>
      Effect.sync(() => {
        bucket.set(key, body);

        return `https://assets.example.test/${key}`;
      }),
  });

const TABLES = [
  'Booking',
  'NewsletterSubscription',
  'GiftCard',
  'Menu',
  'Announcement',
  'BlockedDate',
];

export interface AppOptions {
  /** Extra environment bindings overlaid onto `process.env` for this test app instance. */
  readonly env?: Readonly<Record<string, string>>;
  /** The bot check; by default the real one, off without TURNSTILE_SECRET_KEY. */
  readonly turnstile?: Layer.Layer<Turnstile, Config.ConfigError>;
}

const isStringEnvEntry = (
  entry: readonly [string, string | undefined]
): entry is [string, string] => typeof entry[1] === 'string';

/** A fresh app on emptied tables. Dispose it when the file is done. */
export const startApp = ({ env, turnstile = TurnstileLive }: AppOptions = {}): TestApp => {
  const bucket = new Map<string, Uint8Array>();
  let clock = Date.parse('2026-11-25T09:00:00.000Z');

  const truncate = Effect.gen(function* emptied() {
    const db = yield* Drizzle;

    yield* db.execute(sql.raw(`TRUNCATE ${TABLES.map((name) => `"${name}"`).join(', ')}`));
  });

  const Emptied = Layer.effectDiscard(truncate);

  const Services = Layer.mergeAll(
    BookingsLive,
    MessagesLive,
    MenusLive,
    AnnouncementsLive,
    BlockedDatesLive,
    GiftCardsLive
  ).pipe(
    Layer.provideMerge(Layer.mergeAll(MailerLive, storageOf(bucket), AuthTest)),
    Layer.provideMerge(Emptied),
    Layer.provideMerge(MigrationsLive),
    Layer.provideMerge(DatabaseLive)
  );

  const baseAppLayer = Layer.mergeAll(RoutesLive, EdgeLive).pipe(
    Layer.provide(Services),
    Layer.provide(SubmissionLimit.layer({ now: () => clock })),
    Layer.provide(turnstile)
  );

  const appLayer =
    env === undefined
      ? baseAppLayer
      : baseAppLayer.pipe(
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnvRecord({
                ...Object.fromEntries(Object.entries(process.env).filter(isStringEnvEntry)),
                ...env,
              })
            )
          )
        );

  const { dispose, handler } = HttpRouter.toWebHandler(appLayer, { disableLogger: true });

  const reset = async (): Promise<void> => {
    bucket.clear();
    await Effect.runPromise(
      truncate.pipe(Effect.provide(MigrationsLive), Effect.provide(DatabaseLive))
    );
  };

  return {
    advance: (milliseconds) => {
      clock += milliseconds;
    },
    bucket,
    dispose,
    request: (path, init) => handler(new Request(new URL(path, 'http://api.test').href, init)),
    reset,
  };
};

export const post = (body: JsonObject, headers: Record<string, string> = {}) => ({
  body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...headers },
  method: 'POST',
});

interface CaughtMail {
  readonly ReplyTo: readonly { readonly Address: string }[];
  readonly Subject: string;
  readonly To: readonly { readonly Address: string }[];
}

const isMailpitResponse = (value: unknown): value is { readonly messages: readonly CaughtMail[] } =>
  typeof value === 'object' &&
  value !== null &&
  'messages' in value &&
  Array.isArray(value.messages);

const mailpit = process.env['MAILPIT_URL'] ?? '';

/** What Mailpit caught, newest first. */
export const caughtMail = async (): Promise<readonly CaughtMail[]> => {
  const answer = await fetch(`${mailpit}/api/v1/messages`);
  const parsed: unknown = await answer.json();

  if (!isMailpitResponse(parsed)) {
    throw new Error('Unexpected Mailpit response payload');
  }

  return parsed.messages;
};

export const clearMail = async (): Promise<void> => {
  await fetch(`${mailpit}/api/v1/messages`, { method: 'DELETE' });
};
