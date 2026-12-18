import { Match, Schema } from 'effect';

/** Request body exceeded the allowed byte limit. */
export class PayloadTooLargeError extends Schema.TaggedError<
  PayloadTooLargeError,
  { readonly brand: unique symbol }
>()('PayloadTooLargeError', {
  maxBytes: Schema.Finite,
  message: Schema.String,
}) {}

/** Cross-origin request was rejected by origin enforcement. */
export class ForbiddenOriginError extends Schema.TaggedError<
  ForbiddenOriginError,
  { readonly brand: unique symbol }
>()('ForbiddenOriginError', {
  message: Schema.String,
  origin: Schema.String,
}) {}

/** Request body was not valid JSON or could not be read. */
export class InvalidJsonError extends Schema.TaggedError<
  InvalidJsonError,
  { readonly brand: unique symbol }
>()('InvalidJsonError', {
  message: Schema.String,
}) {}

/** Request payload or query failed typed Effect Schema validation. */
export class ValidationError extends Schema.TaggedError<
  ValidationError,
  { readonly brand: unique symbol }
>()('ValidationError', {
  issues: Schema.Array(Schema.String),
  message: Schema.String,
}) {}

/** Required runtime configuration was missing or invalid. */
export class RuntimeConfigError extends Schema.TaggedError<
  RuntimeConfigError,
  { readonly brand: unique symbol }
>()('RuntimeConfigError', {
  key: Schema.String,
  message: Schema.String,
}) {}

/** Upstream API returned a non-2xx HTTP response. */
export class UpstreamHttpError extends Schema.TaggedError<
  UpstreamHttpError,
  { readonly brand: unique symbol }
>()('UpstreamHttpError', {
  body: Schema.optional(Schema.String),
  method: Schema.String,
  retryAfter: Schema.optional(Schema.String),
  status: Schema.Finite,
  url: Schema.String,
}) {}

/** Upstream API could not be reached (network failure, DNS, timeout). */
export class UpstreamRequestError extends Schema.TaggedError<
  UpstreamRequestError,
  { readonly brand: unique symbol }
>()('UpstreamRequestError', {
  message: Schema.String,
  method: Schema.String,
  url: Schema.String,
}) {}

/** Requested resource does not exist. */
export class NotFoundError extends Schema.TaggedError<
  NotFoundError,
  { readonly brand: unique symbol }
>()('NotFoundError', {
  message: Schema.String,
  path: Schema.String,
}) {}

export type WebServerError =
  | ForbiddenOriginError
  | InvalidJsonError
  | PayloadTooLargeError
  | ValidationError
  | RuntimeConfigError
  | UpstreamHttpError
  | UpstreamRequestError
  | NotFoundError;

export interface ErrorResponsePayload {
  readonly error: string;
  readonly issues?: readonly string[];
  readonly status: number;
  readonly tag: WebServerError['_tag'];
}

interface ErrorDescriptor {
  readonly headers?: Readonly<Record<string, string>>;
  readonly issues?: readonly string[];
  readonly message: string;
  readonly status: number;
}

const isSafeRetryAfter = (value: string): boolean =>
  value.length > 0 && value.length <= 64 && !/[\r\n]/u.test(value);

const upstreamHttpErrorMessage = (status: number): string => {
  if (status === 403) {
    return 'Verification failed';
  }

  if (status === 429) {
    return 'Too many requests';
  }

  return `Upstream request failed (${status})`;
};

const describeError = (error: WebServerError): ErrorDescriptor =>
  Match.valueTags(error, {
    ForbiddenOriginError: ({ message }) => ({ message, status: 403 }),
    InvalidJsonError: ({ message }) => ({ message, status: 400 }),
    NotFoundError: ({ message }) => ({ message, status: 404 }),
    PayloadTooLargeError: ({ message }) => ({ message, status: 413 }),
    RuntimeConfigError: () => ({
      message: 'Server configuration error',
      status: 500,
    }),
    UpstreamHttpError: ({ retryAfter, status }) => {
      const mappedStatus = status >= 400 && status < 500 ? status : 502;
      const headers =
        retryAfter !== undefined &&
        (mappedStatus === 429 || status === 503) &&
        isSafeRetryAfter(retryAfter)
          ? { 'retry-after': retryAfter }
          : undefined;

      return {
        headers,
        message: upstreamHttpErrorMessage(status),
        status: mappedStatus,
      };
    },
    UpstreamRequestError: () => ({
      message: 'Upstream service unavailable',
      status: 502,
    }),
    ValidationError: ({ issues, message }) => ({
      issues,
      message,
      status: 400,
    }),
  });

/** Maps any typed WebServerError into a deterministic JSON HTTP Response. */
export const toErrorResponse = (error: WebServerError): Response => {
  const { headers, issues, message, status } = describeError(error);

  const payload: ErrorResponsePayload =
    issues === undefined
      ? { error: message, status, tag: error._tag }
      : { error: message, issues, status, tag: error._tag };

  return Response.json(payload, {
    headers: {
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
      ...headers,
    },
    status,
  });
};
