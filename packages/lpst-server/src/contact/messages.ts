import { Context, Effect, Layer } from 'effect';
import { contactNoticeEmail, contactReceivedEmail, newsletterNoticeEmail } from 'lpst-emails';

import type { JsonObject, ValidationFailed } from '#app/http.ts';
import { housingInbox, Mailer, reservationInbox } from '#mail/mailer.ts';
import { Drizzle } from '#shared/database.ts';
import { Fields, isEmail } from '#shared/fields.ts';
import { newsletterSubscription } from '#shared/schema.ts';

export interface MessagesService {
  /** Le Clos's contact form: one email to the visitor, one to the owners. */
  readonly contact: (
    body: JsonObject
  ) => Effect.Effect<{ readonly success: true }, ValidationFailed>;
  /** Records a newsletter subscription and tells the restaurant. */
  readonly subscribe: (
    body: JsonObject
  ) => Effect.Effect<{ readonly id: string }, ValidationFailed>;
}

/** The two public forms that only send mail: contact and newsletter. */
export class Messages extends Context.Service<Messages, MessagesService>()(
  'lpst-server/contact/Messages'
) {}

export const MessagesLive = Layer.effect(
  Messages,
  Effect.gen(function* MessagesLive() {
    const db = yield* Drizzle;
    const mailer = yield* Mailer;
    const restaurant = yield* reservationInbox;
    const housing = yield* housingInbox;

    return {
      contact: (body) =>
        Effect.gen(function* contact() {
          const fields = new Fields(body);

          const email = fields.matching('email', isEmail, 'Invalid email', {
            trim: true,
          });

          const firstName = fields.text('firstName', {
            max: 100,
            min: 1,
            singleLine: true,
            trim: true,
          });

          const lastName = fields.text('lastName', {
            max: 100,
            min: 1,
            singleLine: true,
            trim: true,
          });

          const message = fields.text('message', {
            max: 5000,
            min: 1,
            trim: true,
          });

          const phone = fields.text('phone', {
            max: 40,
            optional: true,
            singleLine: true,
            trim: true,
          });

          yield* fields.checked;

          const visitor = {
            email: email ?? '',
            firstName: firstName ?? '',
            lastName: lastName ?? '',
            message: message ?? '',
            phone: phone ?? '',
          };

          // The owners' copy carries the visitor as reply-to, so they answer
          // straight from their mail client.
          const [toVisitor, toOwners] = yield* Effect.all(
            [
              Effect.promise(() => contactReceivedEmail(visitor)).pipe(
                Effect.flatMap((sent) => mailer.send({ email: sent, to: visitor.email }))
              ),
              Effect.promise(() => contactNoticeEmail(visitor)).pipe(
                Effect.flatMap((sent) =>
                  mailer.send({
                    email: sent,
                    replyTo: visitor.email,
                    to: housing,
                  })
                )
              ),
            ],
            { concurrency: 2 }
          ).pipe(Effect.orDie);

          yield* Effect.logInfo('Contact emails sent', {
            owners: toOwners,
            visitor: toVisitor,
          });

          return { success: true } as const;
        }),

      subscribe: (body) =>
        Effect.gen(function* subscribe() {
          const fields = new Fields(body);
          const email = fields.matching('email', isEmail, 'Invalid email');

          yield* fields.checked;

          const address = email ?? '';

          const notice = yield* Effect.promise(() => newsletterNoticeEmail({ email: address }));

          const sent = yield* mailer.send({ email: notice, to: restaurant }).pipe(Effect.orDie);

          yield* Effect.logInfo('Newsletter notice sent', { restaurant: sent });

          const [created] = yield* db
            .insert(newsletterSubscription)
            .values({ email: address })
            .returning({ id: newsletterSubscription.id })
            .pipe(Effect.orDie);

          return { id: created?.id ?? '' };
        }),
    };
  })
);
