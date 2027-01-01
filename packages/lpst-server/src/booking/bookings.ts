import { count, desc, eq } from 'drizzle-orm';
import { Context, DateTime, Effect, Layer, Schema } from 'effect';
import { SqlClient, SqlSchema } from 'effect/sql';
import { bookingNoticeEmail, bookingReceivedEmail } from 'lpst-emails';
import validator from 'validator';

import { invalid } from '#app/http.ts';
import type { JsonObject, ValidationFailed } from '#app/http.ts';
import { formatArrival, isWithinServiceHours } from '#booking/service-hours.ts';
import { toParisDay } from '#gift-card/analytics.ts';
import { Mailer, reservationInbox } from '#mail/mailer.ts';
import { Drizzle } from '#shared/database.ts';
import { Fields, isEmail, isInstant } from '#shared/fields.ts';
import { blockedDate, booking } from '#shared/schema.ts';

const capitalized = (name: string): string =>
  name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();

interface Request {
  readonly arrivalDate: Date | undefined;
  readonly category: 'RESTAURANT' | 'CATERING';
  readonly comment: string | undefined;
  readonly email: string;
  readonly eventLocation: string | undefined;
  readonly firstName: string;
  readonly lastName: string;
  readonly phone: string;
  readonly seats: number | undefined;
}

// A table needs a party and an arrival within a service; a catering quote
// needs neither, the event being elsewhere and its details still open.
const read = (body: JsonObject): Effect.Effect<Request, ValidationFailed> =>
  Effect.gen(function* read() {
    const { category } = body;

    if (category !== 'RESTAURANT' && category !== 'CATERING') {
      return yield* invalid('Expected RESTAURANT or CATERING', ['category']);
    }

    const table = category === 'RESTAURANT';
    const fields = new Fields(body);
    const firstName = fields.text('firstName', { max: 255, min: 1, singleLine: true });
    const lastName = fields.text('lastName', { max: 255, min: 1, singleLine: true });
    const email = fields.matching('email', isEmail, 'Invalid email');

    const phone = fields.matching(
      'phone',
      (value) => value.length <= 15 && validator.isMobilePhone(value),
      'Invalid mobile phone number'
    );

    const seats = fields.positiveInteger('seats', { max: 500, optional: !table });
    const comment = fields.text('comment', { max: 5000, optional: true });

    const eventLocation = table
      ? undefined
      : fields.text('eventLocation', { max: 2048, optional: true, singleLine: true });

    const arrival = fields.matching(
      'arrivalDate',
      isInstant,
      'Expected an ISO 8601 UTC date and time',
      { optional: !table }
    );

    const arrivalDate =
      arrival === undefined ? undefined : DateTime.toDate(DateTime.makeUnsafe(arrival));

    if (table && arrivalDate !== undefined && !isWithinServiceHours(arrivalDate)) {
      fields.issue('arrivalDate', 'arrivalDate is outside the restaurant service hours');
    }

    yield* fields.checked;

    return {
      arrivalDate,
      category,
      comment,
      email: email ?? '',
      eventLocation,
      firstName: firstName ?? '',
      lastName: lastName ?? '',
      phone: phone ?? '',
      seats,
    };
  });

const toCsvCell = (value: string): string => {
  // A leading formula trigger, even after whitespace or controls and in its
  // full-width form, is neutralized: spreadsheets would run it.
  const unsafeStart = /^[\s\p{Cc}]*[=+\-@＝＋－＠\t\r\n]/u;
  const text = unsafeStart.test(value) ? `'${value}` : value;

  return `"${text.replaceAll('"', '""')}"`;
};

type BookingRow = typeof booking.$inferSelect;

export type BookingSummary = Omit<
  BookingRow,
  'arrivalDate' | 'comment' | 'eventLocation' | 'seats'
> & {
  readonly arrivalDate: Date | undefined;
  readonly comment: string | undefined;
  readonly seats: number | undefined;
};

export type BookingPage = {
  readonly bookings: readonly BookingSummary[];
  readonly count: number;
  readonly hasNextPage: boolean;
  readonly hasPreviousPage: boolean;
  readonly pageNumber: number;
  readonly pageSize: number;
  readonly totalPages: number;
};

export interface BookingsService {
  /** The distinct guests' addresses as CSV, for the newsletter tool. */
  readonly exportEmails: Effect.Effect<string>;
  /** A page of requests, newest first. */
  readonly list: (page: {
    readonly pageNumber: number;
    readonly pageSize: number;
  }) => Effect.Effect<BookingPage, ValidationFailed>;
  /** Records a request and emails the guest and the restaurant. */
  readonly request: (body: JsonObject) => Effect.Effect<{ readonly id: string }, ValidationFailed>;
}

export class Bookings extends Context.Service<Bookings, BookingsService>()(
  'lpst-server/booking/Bookings'
) {}

const ExportedGuest = Schema.Struct({
  email: Schema.String,
  firstName: Schema.String,
  lastName: Schema.String,
});

export const BookingsLive = Layer.effect(
  Bookings,
  Effect.gen(function* BookingsLive() {
    const db = yield* Drizzle;
    const sqlClient = yield* SqlClient.SqlClient;
    const mailer = yield* Mailer;
    const inbox = yield* reservationInbox;

    const findDistinctGuests = SqlSchema.findAll({
      Request: Schema.Void,
      Result: ExportedGuest,
      execute: () => sqlClient`
        SELECT email, firstName, lastName
        FROM (
          SELECT
            email,
            firstName,
            lastName,
            ROW_NUMBER() OVER (PARTITION BY email ORDER BY createdAt DESC, rowid DESC) AS rn
          FROM "Booking"
        )
        WHERE rn = 1
        ORDER BY email ASC
      `,
    });

    return {
      exportEmails: findDistinctGuests(undefined).pipe(
        Effect.orDie,
        Effect.map((guests) =>
          [
            'email,firstName,lastName',
            ...guests.map(({ email, firstName, lastName }) =>
              [email, firstName, lastName].map(toCsvCell).join(',')
            ),
          ].join('\n')
        )
      ),

      list: ({ pageNumber, pageSize }) =>
        Effect.gen(function* list() {
          if (!Number.isInteger(pageNumber) || pageNumber < 1) {
            return yield* invalid('Expected a page from 1', ['pageNumber']);
          }

          if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
            return yield* invalid('Expected between 1 and 50', ['pageSize']);
          }

          const [total] = yield* db.select({ value: count() }).from(booking).pipe(Effect.orDie);

          const rows = yield* db
            .select()
            .from(booking)
            .orderBy(desc(booking.createdAt))
            .limit(pageSize)
            .offset((pageNumber - 1) * pageSize)
            .pipe(Effect.orDie);

          const all = total?.value ?? 0;
          const totalPages = Math.ceil(all / pageSize);

          return {
            bookings: rows.map(({ eventLocation: _, ...row }) => ({
              ...row,
              arrivalDate: row.arrivalDate ?? undefined,
              comment: row.comment ?? undefined,
              seats: row.seats ?? undefined,
            })),
            count: all,
            hasNextPage: pageNumber < totalPages,
            hasPreviousPage: pageNumber > 1,
            pageNumber,
            pageSize,
            totalPages,
          };
        }),

      request: (body) =>
        Effect.gen(function* request() {
          const asked = yield* read(body);

          if (asked.category === 'RESTAURANT' && asked.arrivalDate !== undefined) {
            const parisDay = toParisDay(asked.arrivalDate);
            const [blocked] = yield* db
              .select({ id: blockedDate.id })
              .from(blockedDate)
              .where(eq(blockedDate.date, parisDay))
              .limit(1)
              .pipe(Effect.orDie);

            if (blocked !== undefined) {
              return yield* invalid('arrivalDate is on a blocked date', ['arrivalDate']);
            }
          }

          const kind = asked.category === 'RESTAURANT' ? 'reservation' : 'quote';

          const guest = {
            date: asked.arrivalDate === undefined ? undefined : formatArrival(asked.arrivalDate),
            firstName: capitalized(asked.firstName),
            lastName: capitalized(asked.lastName),
            seats: asked.seats,
          };

          // Both emails leave before the request is recorded, as before: a
          // request nobody was told about is not kept.
          const [toGuest, toRestaurant] = yield* Effect.all(
            [
              Effect.promise(() => bookingReceivedEmail(kind, guest)).pipe(
                Effect.flatMap((email) => mailer.send({ email, to: asked.email }))
              ),
              Effect.promise(() =>
                bookingNoticeEmail(kind, {
                  ...guest,
                  comment: asked.comment,
                  email: asked.email,
                  eventLocation: asked.eventLocation,
                  phone: asked.phone,
                })
              ).pipe(Effect.flatMap((email) => mailer.send({ email, to: inbox }))),
            ],
            { concurrency: 2 }
          ).pipe(Effect.orDie);

          yield* Effect.logInfo('Booking emails sent', {
            guest: toGuest,
            restaurant: toRestaurant,
          });

          const [created] = yield* db
            .insert(booking)
            .values({
              arrivalDate: asked.arrivalDate ?? null,
              category: asked.category,
              comment: asked.comment ?? null,
              email: asked.email,
              eventLocation: asked.eventLocation ?? null,
              firstName: asked.firstName,
              lastName: asked.lastName,
              phone: asked.phone,
              seats: asked.seats ?? null,
            })
            .returning({ id: booking.id })
            .pipe(Effect.orDie);

          return { id: created?.id ?? '' };
        }),
    };
  })
);
