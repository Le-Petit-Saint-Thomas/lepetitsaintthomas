// The application's tables, as the previous server (Prisma) created them:
// quoted PascalCase names, camelCase columns, text ids. The baseline
// migration in ./drizzle creates them only where they do not exist, so the
// production database is adopted as it is.
import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { DateTime } from 'effect';
import { SecureRandom } from 'effect/crypto';

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => SecureRandom.uuidV4Unsafe());

const moment = () => timestamp({ precision: 3, withTimezone: true });

const stamps = {
  createdAt: moment().notNull().defaultNow(),
  updatedAt: moment()
    .notNull()
    .$defaultFn(() => DateTime.toDate(DateTime.nowUnsafe()))
    .$onUpdateFn(() => DateTime.toDate(DateTime.nowUnsafe())),
};

export const category = pgEnum('Category', ['RESTAURANT', 'WINEBAR', 'CATERING']);

export const menuType = pgEnum('MenuType', [
  'takeaway',
  'menu',
  'valentine_day',
  'christmas',
  'new_year_eve',
]);

export const booking = pgTable('Booking', {
  id: id(),
  firstName: varchar({ length: 255 }).notNull(),
  lastName: varchar({ length: 255 }).notNull(),
  email: text().notNull(),
  phone: varchar({ length: 15 }).notNull(),
  seats: smallint(),
  arrivalDate: moment(),
  comment: text(),
  category: category().notNull(),
  ...stamps,
  eventLocation: text(),
});

export const newsletterSubscription = pgTable('NewsletterSubscription', {
  id: id(),
  email: text().notNull(),
  ...stamps,
});

export const giftCard = pgTable(
  'GiftCard',
  {
    id: id(),
    giftId: text().notNull(),
    paymentDate: moment().notNull(),
    customerName: varchar({ length: 255 }).notNull(),
    dailySequence: smallint().notNull(),
    amountCents: integer('amount_cents'),
    coffretType: varchar('coffret_type', { length: 120 }),
    status: varchar('status', { length: 32 }).notNull().default('valid'),
    notes: text('notes'),
    used: boolean('used').notNull().default(false),
    paperCardDone: boolean('paper_card_done').notNull().default(false),
    ...stamps,
  },
  (table) => [
    uniqueIndex('GiftCard_giftId_key').on(table.giftId),
    index('GiftCard_paymentDate_idx').on(table.paymentDate),
  ]
);

export const menu = pgTable(
  'Menu',
  {
    id: id(),
    type: menuType().notNull(),
    name: varchar({ length: 255 }).notNull(),
    isActive: boolean().notNull().default(false),
    pdfUrl: text(),
    ...stamps,
  },
  (table) => [uniqueIndex('Menu_type_key').on(table.type)]
);

export const announcement = pgTable('Announcement', {
  id: id(),
  title: varchar({ length: 255 }).notNull(),
  content: text().notNull(),
  isActive: boolean().notNull().default(false),
  ...stamps,
});

export const blockedDate = pgTable(
  'BlockedDate',
  {
    id: id(),
    // A calendar day, read and written as `YYYY-MM-DD`.
    date: date({ mode: 'string' }).notNull(),
    reason: varchar({ length: 255 }),
    ...stamps,
  },
  (table) => [
    uniqueIndex('BlockedDate_date_key').on(table.date),
    index('BlockedDate_date_idx').on(table.date),
  ]
);
