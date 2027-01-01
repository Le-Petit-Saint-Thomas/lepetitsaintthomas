// The application's tables in Cloudflare D1 (SQLite): quoted PascalCase
// names, camelCase columns, UUID text ids, millisecond epoch timestamps.
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { DateTime } from 'effect';
import { SecureRandom } from 'effect/crypto';

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => SecureRandom.uuidV4Unsafe());

const moment = () => integer({ mode: 'timestamp_ms' });

const nowDate = () => DateTime.toDate(DateTime.nowUnsafe());

const stamps = {
  createdAt: moment().notNull().$defaultFn(nowDate),
  updatedAt: moment().notNull().$defaultFn(nowDate).$onUpdateFn(nowDate),
};

export const CATEGORIES = ['RESTAURANT', 'WINEBAR', 'CATERING'] as const;

export const MENU_TYPES_ENUM = [
  'takeaway',
  'menu',
  'valentine_day',
  'christmas',
  'new_year_eve',
] as const;

export const booking = sqliteTable('Booking', {
  id: id(),
  firstName: text().notNull(),
  lastName: text().notNull(),
  email: text().notNull(),
  phone: text().notNull(),
  seats: integer(),
  arrivalDate: moment(),
  comment: text(),
  category: text({ enum: CATEGORIES }).notNull(),
  ...stamps,
  eventLocation: text(),
});

export const newsletterSubscription = sqliteTable('NewsletterSubscription', {
  id: id(),
  email: text().notNull(),
  ...stamps,
});

export const giftCard = sqliteTable(
  'GiftCard',
  {
    id: id(),
    giftId: text().notNull(),
    paymentDate: moment().notNull(),
    customerName: text().notNull(),
    dailySequence: integer().notNull(),
    amountCents: integer('amount_cents'),
    coffretType: text('coffret_type'),
    status: text('status').notNull().default('valid'),
    notes: text('notes'),
    used: integer('used', { mode: 'boolean' }).notNull().default(false),
    paperCardDone: integer('paper_card_done', { mode: 'boolean' }).notNull().default(false),
    ...stamps,
  },
  (table) => [
    uniqueIndex('GiftCard_giftId_key').on(table.giftId),
    index('GiftCard_paymentDate_idx').on(table.paymentDate),
  ]
);

/**
 * Atomic per-UTC-day sequence counter for gift cards (replaces Postgres
 * advisory locks on D1/SQLite via `INSERT ... ON CONFLICT DO UPDATE RETURNING`).
 */
export const giftCardSequence = sqliteTable('GiftCardSequence', {
  day: text().primaryKey(),
  sequence: integer().notNull(),
});

export const menu = sqliteTable(
  'Menu',
  {
    id: id(),
    type: text({ enum: MENU_TYPES_ENUM }).notNull(),
    name: text().notNull(),
    isActive: integer({ mode: 'boolean' }).notNull().default(false),
    pdfUrl: text(),
    ...stamps,
  },
  (table) => [uniqueIndex('Menu_type_key').on(table.type)]
);

export const announcement = sqliteTable('Announcement', {
  id: id(),
  title: text().notNull(),
  content: text().notNull(),
  isActive: integer({ mode: 'boolean' }).notNull().default(false),
  ...stamps,
});

export const blockedDate = sqliteTable(
  'BlockedDate',
  {
    id: id(),
    // A calendar day, read and written as `YYYY-MM-DD`.
    date: text().notNull(),
    reason: text(),
    ...stamps,
  },
  (table) => [
    uniqueIndex('BlockedDate_date_key').on(table.date),
    index('BlockedDate_date_idx').on(table.date),
  ]
);

/**
 * Persistent sliding-window admission budget shared across all Worker isolates
 * for public form submissions (per IP, per recipient, per duplicate, and global).
 */
export const submissionBudget = sqliteTable(
  'SubmissionBudget',
  {
    id: integer().primaryKey({ autoIncrement: true }),
    bucketKey: text().notNull(),
    recordedAt: integer().notNull(),
    expiresAt: integer().notNull(),
  },
  (table) => [
    index('SubmissionBudget_bucketKey_recordedAt_idx').on(table.bucketKey, table.recordedAt),
    index('SubmissionBudget_expiresAt_idx').on(table.expiresAt),
  ]
);
