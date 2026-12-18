// What every route shares: the errors a use case may fail with, the JSON
// answers they become, and reading a bounded JSON body.
import { ByteSize, Effect, Schema } from 'effect';
import type { HttpServerRequest } from 'effect/http';
import { HttpIncomingMessage, HttpServerResponse } from 'effect/http';

export type JsonValue = Schema.Json;

export type JsonResponseBody =
  | JsonValue
  | Date
  | undefined
  | readonly JsonResponseBody[]
  | { readonly [key: string]: JsonResponseBody };

export interface JsonObject {
  readonly [key: string]: JsonValue | undefined;
}

export const isJsonObject = (value: JsonValue | JsonObject | undefined): value is JsonObject =>
  value !== null && value !== undefined && typeof value === 'object' && !Array.isArray(value);

export const isJsonArray = (value: JsonValue | undefined): value is readonly JsonValue[] =>
  Array.isArray(value);

export const isJsonString = (value: JsonValue | undefined): value is string =>
  typeof value === 'string';

export const isJsonNumber = (value: JsonValue | undefined): value is number =>
  typeof value === 'number';

export const isJsonBoolean = (value: JsonValue | undefined): value is boolean =>
  typeof value === 'boolean';

const IssueSchema = Schema.Struct({
  message: Schema.String,
  path: Schema.Array(Schema.Union([Schema.String, Schema.Finite])),
});

export type Issue = typeof IssueSchema.Type;

/** The request was understood and refused: its fields do not validate. */
export class ValidationFailed extends Schema.TaggedError<
  ValidationFailed,
  { readonly brand: unique symbol }
>()('ValidationFailed', {
  issues: Schema.Array(IssueSchema),
}) {}

/** A plain refusal with its status and a one-line reason. */
export class Refused extends Schema.TaggedError<Refused, { readonly brand: unique symbol }>()(
  'Refused',
  {
    body: Schema.Json,
    headers: Schema.UndefinedOr(Schema.Record(Schema.String, Schema.String)),
    status: Schema.Finite,
  }
) {}

export const refuse = (status: number, body: JsonValue, headers?: Record<string, string>) =>
  new Refused({ body, headers, status });

export const invalid = (message: string, path: readonly (string | number)[] = []) =>
  new ValidationFailed({ issues: [{ message, path }] });

export type RouteError = ValidationFailed | Refused;

export const json = (body: JsonResponseBody, status = 200, headers?: Record<string, string>) =>
  headers === undefined
    ? HttpServerResponse.jsonUnsafe(body, { status })
    : HttpServerResponse.jsonUnsafe(body, { headers, status });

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
const decodeJsonString = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The request's JSON body, or a refusal: 413 past the limit, 400 when it is
 * not JSON. An empty body reads as an empty object, as the forms expect.
 */
export const readJson = (
  request: HttpServerRequest.HttpServerRequest,
  limit = DEFAULT_BODY_LIMIT
): Effect.Effect<JsonValue, Refused> =>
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

    return yield* decodeJsonString(text).pipe(
      Effect.mapError(() => refuse(400, { status: 400, title: 'Malformed JSON body' }))
    );
  });

/** The body as an object; anything else reads as an empty one. */
export const asRecord = (value: JsonValue | undefined): JsonObject =>
  isJsonObject(value) ? value : {};
