// Cloudflare Turnstile in front of the public forms (booking, contact,
// newsletter). Without TURNSTILE_SECRET_KEY nothing is checked: the sites
// ship their widget first, the key is installed on the server afterwards.
// With it, a submission carries the widget's token as `turnstileToken`, and
// Cloudflare is asked whether that token is good. When Cloudflare cannot
// answer, the submission goes through: a booking is not lost because a third
// party is down, and the server's own budget still applies.
import { Config, Context, Duration, Effect, Layer, Option, Redacted, Schema } from 'effect';

import { isJsonObject, isJsonString, refuse } from '#app/http.ts';
import type { JsonValue, Refused } from '#app/http.ts';

export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const TIMEOUT = Duration.seconds(5);

// Cloudflare's tokens are at most 2048 characters.
const MAX_TOKEN_LENGTH = 2048;

/** Cloudflare could not tell: unreachable, too slow, or failing on its side or ours. */
export class TurnstileUnavailable extends Schema.TaggedError<
  TurnstileUnavailable,
  { readonly brand: unique symbol }
>()('TurnstileUnavailable', {
  cause: Schema.Unknown,
}) {}

export interface SiteverifyRequest {
  readonly remoteip?: string | undefined;
  readonly response: string;
  readonly secret: string;
}

/** Asks Cloudflare about one token: `true` when it is good. */
export type Siteverify = (
  request: SiteverifyRequest
) => Effect.Effect<boolean, TurnstileUnavailable>;

// Codes that say nothing about the visitor: Cloudflare failing, or this
// server's key refused. Either way the visitor is not the one to turn away.
const NOT_THE_VISITOR = new Set(['internal-error', 'invalid-input-secret', 'missing-input-secret']);

const decodeSiteverifyJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

const verdictOf = (answer: JsonValue): Effect.Effect<boolean, TurnstileUnavailable> => {
  if (!isJsonObject(answer)) {
    return Effect.succeed(false);
  }

  if (answer['success'] === true) {
    return Effect.succeed(true);
  }

  const codes = answer['error-codes'];
  const reasons = Array.isArray(codes) ? codes.filter(isJsonString) : [];

  return reasons.some((code) => NOT_THE_VISITOR.has(code))
    ? Effect.fail(new TurnstileUnavailable({ cause: reasons }))
    : Effect.succeed(false);
};

/** What the siteverify call needs of `fetch`. */
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** Cloudflare's own siteverify endpoint, given up on after five seconds. */
export const cloudflareSiteverify =
  (fetcher: Fetcher = fetch, timeout: Duration.Input = TIMEOUT): Siteverify =>
  ({ remoteip, response, secret }) =>
    Effect.tryPromise({
      catch: (cause) => new TurnstileUnavailable({ cause }),
      try: async (signal) => {
        const body = new URLSearchParams({ response, secret });

        if (remoteip !== undefined) {
          body.set('remoteip', remoteip);
        }

        const answer = await fetcher(SITEVERIFY_URL, { body, method: 'POST', signal });

        if (!answer.ok) {
          throw new Error(`siteverify answered ${answer.status}`);
        }

        return await answer.text();
      },
    }).pipe(
      Effect.timeoutOrElse({
        duration: timeout,
        orElse: () => Effect.fail(new TurnstileUnavailable({ cause: 'timed out' })),
      }),
      Effect.flatMap((text) =>
        decodeSiteverifyJson(text).pipe(
          Effect.mapError((cause) => new TurnstileUnavailable({ cause }))
        )
      ),
      Effect.flatMap(verdictOf)
    );

export interface TurnstileService {
  /**
   * Lets the submission through, or refuses it with 403. Without a secret
   * key, everything goes through.
   */
  readonly check: (token: JsonValue | undefined, address: string) => Effect.Effect<void, Refused>;
}

const rejected = refuse(403, { status: 403, title: 'Bot check failed' });

export class Turnstile extends Context.Service<Turnstile, TurnstileService>()(
  'lpst-server/submissions/Turnstile'
) {
  static readonly layer = (
    secret: Option.Option<Redacted.Redacted>,
    siteverify: Siteverify = cloudflareSiteverify()
  ) =>
    Layer.succeed(Turnstile, {
      check: (token, address) =>
        Option.match(secret, {
          onNone: () => Effect.void,
          onSome: (key) =>
            Effect.gen(function* check() {
              if (!isJsonString(token) || token.trim() === '' || token.length > MAX_TOKEN_LENGTH) {
                return yield* rejected;
              }

              const passed = yield* siteverify({
                remoteip: address === 'unknown' ? undefined : address,
                response: token,
                secret: Redacted.value(key),
              }).pipe(
                Effect.catch((error) =>
                  Effect.logWarning(
                    'Turnstile could not verify a submission; it goes through',
                    error.cause
                  ).pipe(Effect.as(true))
                )
              );

              if (!passed) {
                return yield* rejected;
              }
            }),
        }),
    });
}

/** TURNSTILE_SECRET_KEY, unset or empty meaning no check. */
export const TurnstileLive = Layer.unwrap(
  Effect.gen(function* TurnstileLive() {
    const secret = yield* Config.option(Config.Redacted('TURNSTILE_SECRET_KEY'));

    return Turnstile.layer(
      Option.flatMap(secret, (key) => {
        const trimmed = Redacted.value(key).trim();

        return trimmed === '' ? Option.none() : Option.some(Redacted.make(trimmed));
      })
    );
  })
);
