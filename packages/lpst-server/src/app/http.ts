// What every route shares: the errors a use case may fail with, the JSON
// answers they become, and reading a bounded JSON body.
import { ByteSize, Data, Effect } from 'effect';
import type { HttpServerRequest } from 'effect/http';
import { HttpIncomingMessage, HttpServerResponse } from 'effect/http';

export interface Issue {
  readonly message: string;
  readonly path: readonly (string | number)[];
}

/** The request was understood and refused: its fields do not validate. */
export class ValidationFailed extends Data.TaggedError('ValidationFailed')<{
  readonly issues: readonly Issue[];
}> {}

/** A plain refusal with its status and a one-line reason. */
export class Refused extends Data.TaggedError('Refused')<{
  readonly body: Record<string, unknown>;
  readonly headers?: Record<string, string> | undefined;
  readonly status: number;
}> {}

export const refuse = (
  status: number,
  body: Record<string, unknown>,
  headers?: Record<string, string>
) => new Refused({ body, headers, status });

export const invalid = (message: string, path: readonly (string | number)[] = []) =>
  new ValidationFailed({ issues: [{ message, path }] });

export type RouteError = ValidationFailed | Refused;

export const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  HttpServerResponse.jsonUnsafe(body, {
    status,
    ...(headers === undefined ? {} : { headers }),
  });

const internalError = json(
  {
    status: 500,
    title: 'An error occurred while processing your request',
    type: 'https://tools.ietf.org/html/rfc7231#section-6.6.1',
  },
  500
);

/**
 * Turns a route's failures into their answers: a validation failure is a
 * 400 listing its issues, a refusal is its own status, and anything
 * unexpected is logged and answered with a bare 500.
 */
export const answered = <R>(
  route: Effect.Effect<HttpServerResponse.HttpServerResponse, RouteError, R>
): Effect.Effect<HttpServerResponse.HttpServerResponse, never, R> =>
  route.pipe(
    Effect.catchTags({
      Refused: (refusal) => Effect.succeed(json(refusal.body, refusal.status, refusal.headers)),
      ValidationFailed: (failure) =>
        Effect.succeed(
          json(
            {
              errors: failure.issues,
              status: 400,
              title: 'The request was invalid',
              type: 'https://tools.ietf.org/html/rfc7231#section-6.5.1',
            },
            400
          )
        ),
    }),
    Effect.catchCause((cause) =>
      Effect.logError('Request failed', cause).pipe(Effect.as(internalError))
    )
  );

const DEFAULT_BODY_LIMIT = 100 * 1024;

/**
 * The request's JSON body, or a refusal: 413 past the limit, 400 when it is
 * not JSON. An empty body reads as an empty object, as the forms expect.
 */
export const readJson = (
  request: HttpServerRequest.HttpServerRequest,
  limit = DEFAULT_BODY_LIMIT
): Effect.Effect<unknown, Refused> =>
  Effect.gen(function* readJson() {
    const declared = Number(request.headers['content-length'] ?? 0);

    if (declared > limit) {
      return yield* refuse(413, { status: 413, title: 'Request body too large' });
    }

    // The limit also holds while the body is read, so one sent in chunks,
    // without a declared length, is cut off rather than buffered.
    const text = yield* request.text.pipe(
      Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit)),
      Effect.mapError(() => refuse(413, { status: 413, title: 'Request body too large' }))
    );

    if (new TextEncoder().encode(text).byteLength > limit) {
      return yield* refuse(413, { status: 413, title: 'Request body too large' });
    }

    if (text.trim() === '') {
      return {};
    }

    return yield* Effect.try({
      catch: () => refuse(400, { status: 400, title: 'Malformed JSON body' }),
      try: () => JSON.parse(text) as unknown,
    });
  });

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The body as an object; anything else reads as an empty one. */
export const asRecord = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});
