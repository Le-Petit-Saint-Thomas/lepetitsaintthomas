import { Effect, Schema } from 'effect';
import {
  assertAllowedOrigin,
  decodeJsonBody,
  jsonResponse,
  resolveForwardedVisitorHeaders,
  upstreamPostJson,
} from 'lpst-web-server';

const trimmedNonEmpty = Schema.String.pipe(
  Schema.check(Schema.isTrimmed()),
  Schema.check(Schema.isMinLength(1)),
  Schema.check(Schema.isMaxLength(100))
);

const trimmedEmail = Schema.String.pipe(
  Schema.check(Schema.isTrimmed()),
  Schema.check(Schema.isMaxLength(254)),
  Schema.check(Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u))
);

const trimmedMessage = Schema.String.pipe(
  Schema.check(Schema.isTrimmed()),
  Schema.check(Schema.isMinLength(1)),
  Schema.check(Schema.isMaxLength(5000))
);

const optionalPhone = Schema.optional(
  Schema.String.pipe(
    Schema.check(Schema.isTrimmed()),
    Schema.check(Schema.isMaxLength(40))
  )
);

const optionalTurnstileToken = Schema.optional(
  Schema.String.pipe(Schema.check(Schema.isMaxLength(2048)))
);

export const ContactRequestSchema = Schema.Struct({
  email: trimmedEmail,
  firstName: trimmedNonEmpty,
  lastName: trimmedNonEmpty,
  message: trimmedMessage,
  phone: optionalPhone,
  turnstileToken: optionalTurnstileToken,
});

export type ContactRequest = typeof ContactRequestSchema.Type;

export const submitHousingContact = (request: Request) =>
  Effect.gen(function* submitContact() {
    yield* assertAllowedOrigin(request);

    const payload = yield* decodeJsonBody(request, ContactRequestSchema);

    yield* Effect.logInfo('housing.contact.submit').pipe(
      Effect.annotateLogs({
        hasPhone:
          payload.phone !== undefined && payload.phone.trim().length > 0,
        hasTurnstileToken: Boolean(payload.turnstileToken),
      })
    );

    const headers = yield* resolveForwardedVisitorHeaders(request);

    const upstream = yield* upstreamPostJson({
      body: {
        email: payload.email,
        firstName: payload.firstName,
        lastName: payload.lastName,
        message: payload.message,
        phone: payload.phone ?? '',
        turnstileToken:
          payload.turnstileToken !== undefined &&
          payload.turnstileToken.length > 0
            ? payload.turnstileToken
            : undefined,
      },
      headers,
      path: '/contact',
    });

    return jsonResponse(upstream, 200);
  });
