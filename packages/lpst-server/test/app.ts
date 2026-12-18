import { Database } from 'bun:sqlite';
// The server's routes on a real in-memory SQLite database behind the Cloudflare
// D1 binding adapter and the real R2 storage layer behind a local R2 shim,
// called as a browser would without a listening socket or Docker services.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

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
import { Mailer } from '#mail/mailer.ts';
import type { Outgoing } from '#mail/mailer.ts';
import { MenusLive } from '#menu/menus.ts';
import { D1Binding, DatabaseLive } from '#shared/database.ts';
import { createLocalD1Database } from '#shared/local-d1.ts';
import { applyLocalMigrations } from '#shared/migrations.ts';
import { createLocalR2Bucket } from '#storage/local-r2.ts';
import { R2Binding, StorageLive } from '#storage/storage.ts';
import { SubmissionLimit } from '#submissions/limit.ts';
import { TurnstileLive } from '#submissions/turnstile.ts';
import type { Turnstile } from '#submissions/turnstile.ts';

export const ADMIN = { cookie: 'test-admin=1' } as const;

export interface TestApp {
  /** Moves the submission budget's clock forward. */
  readonly advance: (milliseconds: number) => void;
  readonly bucket: Map<string, Uint8Array>;
  readonly clearMail: () => void;
  readonly dispose: () => Promise<void>;
  readonly request: (path: string, init?: RequestInit) => Promise<Response>;
  /** Empties every domain table, the in-memory R2 bucket, and captured mail. */
  readonly reset: () => Promise<void>;
  /** Outgoing emails captured by the test mailer, oldest first. */
  readonly sentMail: readonly Outgoing[];
}

const DRIZZLE_DIR = path.join(import.meta.dirname, '..', 'drizzle');

/** Reads the ordered Drizzle SQLite migration files from `packages/lpst-server/drizzle`. */
export const loadTestMigrations = (): readonly { readonly id: string; readonly sql: string }[] =>
  readdirSync(DRIZZLE_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .toSorted()
    .map((id) => ({
      id,
      sql: readFileSync(path.join(DRIZZLE_DIR, id, 'migration.sql'), 'utf-8'),
    }));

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

const TABLES = [
  'Booking',
  'NewsletterSubscription',
  'GiftCard',
  'GiftCardSequence',
  'Menu',
  'Announcement',
  'BlockedDate',
  'SubmissionBudget',
];

const DEFAULT_TEST_ENV = {
  ADMIN_CLIENT_URL: 'http://localhost:3001',
  BETTER_AUTH_SECRET: 'test-better-auth-secret-0123456789abcdef',
  GOOGLE_CLIENT_ID: 'test-google-client-id',
  GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
  LCST_CONTACT_EMAIL: 'clos@example.test',
  LPST_RESERVATION_EMAIL: 'restaurant@example.test',
  NODE_ENV: 'test',
  SERVER_URL: 'http://localhost:4000',
  STORAGE_PUBLIC_BASE_URL: 'https://assets.example.test',
} as const;

export interface AppOptions {
  /** Extra environment bindings overlaid onto test defaults for this app instance. */
  readonly env?: Readonly<Record<string, string>>;
  /** The bot check; by default the real one, off without TURNSTILE_SECRET_KEY. */
  readonly turnstile?: Layer.Layer<Turnstile, Config.ConfigError>;
}

/** A fresh app on an isolated in-memory D1 SQLite database. Dispose when done. */
export const startApp = async ({
  env,
  turnstile = TurnstileLive,
}: AppOptions = {}): Promise<TestApp> => {
  const sqlite = new Database(':memory:');
  const d1 = createLocalD1Database(sqlite);

  await applyLocalMigrations(d1, loadTestMigrations());

  const bucket = new Map<string, Uint8Array>();
  const r2 = createLocalR2Bucket(bucket);
  const sentMail: Outgoing[] = [];
  let clock = Date.parse('2026-11-25T09:00:00.000Z');

  const MailerTest = Layer.succeed(Mailer, {
    send: (mail) =>
      Effect.sync(() => {
        sentMail.push(mail);

        return `msg-${sentMail.length}`;
      }),
  });

  const Services = Layer.mergeAll(
    BookingsLive,
    MessagesLive,
    MenusLive,
    AnnouncementsLive,
    BlockedDatesLive,
    GiftCardsLive,
    SubmissionLimit.d1Layer({ now: () => clock })
  ).pipe(
    Layer.provideMerge(Layer.mergeAll(MailerTest, StorageLive, AuthTest)),
    Layer.provideMerge(DatabaseLive)
  );

  const appLayer = Layer.mergeAll(RoutesLive, EdgeLive).pipe(
    Layer.provide(Services),
    Layer.provide(turnstile),
    Layer.provide(Layer.succeed(D1Binding, d1)),
    Layer.provide(Layer.succeed(R2Binding, r2)),
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromEnvRecord({
          ...DEFAULT_TEST_ENV,
          ...env,
        })
      )
    )
  );

  const { dispose, handler } = HttpRouter.toWebHandler(appLayer, { disableLogger: true });

  const reset = async (): Promise<void> => {
    bucket.clear();
    sentMail.length = 0;

    for (const table of TABLES) {
      await d1.prepare(`DELETE FROM "${table}"`).run();
    }
  };

  return {
    advance: (milliseconds) => {
      clock += milliseconds;
    },
    bucket,
    clearMail: () => {
      sentMail.length = 0;
    },
    dispose: async () => {
      await dispose();
      sqlite.close();
    },
    request: (urlPath, init) =>
      handler(new Request(new URL(urlPath, 'http://api.test').href, init)),
    reset,
    sentMail,
  };
};

export const post = (body: JsonObject, headers: Record<string, string> = {}) => ({
  body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...headers },
  method: 'POST',
});
