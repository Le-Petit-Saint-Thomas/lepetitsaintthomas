import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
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
  Schema.check(Schema.isMaxLength(200))
);

const trimmedEmail = Schema.String.pipe(
  Schema.check(Schema.isTrimmed()),
  Schema.check(Schema.isMaxLength(254)),
  Schema.check(Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u))
);

const trimmedPhone = Schema.String.pipe(
  Schema.check(Schema.isTrimmed()),
  Schema.check(Schema.isMaxLength(15)),
  Schema.check(Schema.isPattern(/^\+?\d{6,15}$/u))
);

const optionalLongText = Schema.optional(
  Schema.String.pipe(Schema.check(Schema.isMaxLength(5000)))
);

const optionalShortText = Schema.optional(
  Schema.String.pipe(Schema.check(Schema.isMaxLength(2048)))
);

export const BookingCategorySchema = Schema.Literals([
  'RESTAURANT',
  'CATERING',
]);

export const BookingRequestSchema = Schema.Struct({
  arrivalDate: Schema.optional(trimmedNonEmpty),
  category: BookingCategorySchema,
  comment: optionalLongText,
  email: trimmedEmail,
  eventLocation: optionalShortText,
  firstName: trimmedNonEmpty,
  lastName: trimmedNonEmpty,
  phone: trimmedPhone,
  seats: Schema.optional(
    Schema.Number.pipe(
      Schema.check(Schema.isInt()),
      Schema.check(Schema.isGreaterThanOrEqualTo(1)),
      Schema.check(Schema.isLessThanOrEqualTo(500))
    )
  ),
  turnstileToken: optionalShortText,
});

export type BookingRequest = typeof BookingRequestSchema.Type;

export const submitRestaurantBooking = (request: Request) =>
  Effect.gen(function* submitBooking() {
    yield* assertAllowedOrigin(request);

    const payload = yield* decodeJsonBody(request, BookingRequestSchema);

    yield* Effect.logInfo('restaurant.booking.submit').pipe(
      Effect.annotateLogs({
        category: payload.category,
        hasTurnstileToken: Boolean(payload.turnstileToken),
      })
    );

    const headers = yield* resolveForwardedVisitorHeaders(request);

    const upstream = yield* upstreamPostJson({
      body: payload,
      headers,
      path: '/booking',
    });

    return jsonResponse(upstream, 200);
  });
