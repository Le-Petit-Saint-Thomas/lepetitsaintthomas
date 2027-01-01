import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import {
  assertAllowedOrigin,
  decodeJsonBody,
  jsonResponse,
  resolveForwardedVisitorHeaders,
  upstreamPostJson,
} from 'lpst-web-server';

const trimmedEmail = Schema.String.pipe(
  Schema.check(Schema.isTrimmed()),
  Schema.check(Schema.isMaxLength(254)),
  Schema.check(Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u))
);

const optionalShortText = Schema.optional(
  Schema.String.pipe(Schema.check(Schema.isMaxLength(2048)))
);

export const NewsletterRequestSchema = Schema.Struct({
  email: trimmedEmail,
  turnstileToken: optionalShortText,
});

export type NewsletterRequest = typeof NewsletterRequestSchema.Type;

export const submitNewsletterSubscription = (request: Request) =>
  Effect.gen(function* submitNewsletter() {
    yield* assertAllowedOrigin(request);

    const payload = yield* decodeJsonBody(request, NewsletterRequestSchema);

    yield* Effect.logInfo('restaurant.newsletter.submit').pipe(
      Effect.annotateLogs({
        hasTurnstileToken: Boolean(payload.turnstileToken),
      })
    );

    const headers = yield* resolveForwardedVisitorHeaders(request);

    const upstream = yield* upstreamPostJson({
      body: payload,
      headers,
      path: '/newsletterSubscription',
    });

    return jsonResponse(upstream, 200);
  });
