import { Clock, Duration, Effect, Layer, Option, Schema, Stream } from 'effect';
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from 'effect/http';

import {
  extractWorkerEnvFromLocals,
  makeRuntimeConfigLayer,
  RuntimeConfig,
} from './config';
import type {
  AstroCloudflareLocals,
  EnvRecord,
  WebRuntimeConfig,
} from './config';
import {
  ForbiddenOriginError,
  InvalidJsonError,
  PayloadTooLargeError,
  toErrorResponse,
  UpstreamHttpError,
  UpstreamRequestError,
  ValidationError,
} from './errors';
import type { WebServerError } from './errors';
import { StructuredLoggerLive, withRequestLogging } from './logger';
import { applySecurityHeaders } from './middleware';

export const DEFAULT_GET_TIMEOUT = Duration.seconds(8);

/**
 * Coordinated above `lpst-server`'s worst-case form budget (5s Turnstile +
 * 8s SMTP) so the Worker does not time out right before the backend commits a
 * booking and trigger a duplicate-submission 429 on retry.
 */
export const DEFAULT_POST_TIMEOUT = Duration.seconds(15);

/** Hard request-body cap for Worker JSON endpoints (matches backend budget). */
export const DEFAULT_MAX_JSON_BODY_BYTES = 64 * 1024;

/** Hard response-body cap for 2xx upstream JSON responses (prevents Worker OOM). */
export const DEFAULT_MAX_UPSTREAM_BODY_BYTES = 1024 * 1024;

/** Hard response-body cap when reading non-2xx upstream error payloads. */
export const DEFAULT_MAX_UPSTREAM_ERROR_BYTES = 16 * 1024;

export const CLIENT_IP_HEADER = 'x-lpst-client-ip';
export const CLIENT_IP_TS_HEADER = 'x-lpst-client-ip-ts';
export const CLIENT_IP_SIG_HEADER = 'x-lpst-client-ip-sig';

export type JsonValue = Schema.Json;

export type JsonPayload =
  | JsonValue
  | undefined
  | readonly JsonPayload[]
  | { readonly [key: string]: JsonPayload };

export type VisitorHeaders = {
  readonly 'cf-connecting-ip'?: string;
  readonly 'x-forwarded-for'?: string;
};

export type OutboundHeaders = Readonly<Record<string, string | undefined>>;

const decodeJsonString = Schema.decodeEffect(
  Schema.fromJsonString(Schema.Json)
);

const textEncoder = new TextEncoder();

const applyOptionalHeaders = (
  request: HttpClientRequest.HttpClientRequest,
  headers?: OutboundHeaders
): HttpClientRequest.HttpClientRequest => {
  if (headers === undefined) {
    return request;
  }

  let current = request;

  for (const [key, value] of Object.entries(headers)) {
    if (value !== undefined) {
      current = HttpClientRequest.setHeader(current, key, value);
    }
  }

  return current;
};

const formatSchemaIssues = (error: Schema.SchemaError): string[] =>
  error.message
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

interface AccumulatedBody {
  readonly chunks: Uint8Array[];
  readonly totalBytes: number;
}

const initialAccumulatedBody = (): AccumulatedBody => ({
  chunks: [],
  totalBytes: 0,
});

const mergeByteChunks = (accumulated: AccumulatedBody): string => {
  const merged = new Uint8Array(accumulated.totalBytes);
  let offset = 0;

  for (const chunk of accumulated.chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(merged);
};

const cancelClientResponseBody = (
  response: HttpClientResponse.HttpClientResponse
): Effect.Effect<void> =>
  Option.match(HttpClientResponse.toWeb(response), {
    onNone: () => Effect.void,
    onSome: (web) => {
      const stream = web.body;

      return stream === null
        ? Effect.void
        : Effect.tryPromise({
            catch: () => undefined,
            try: () => stream.cancel(),
          }).pipe(Effect.ignore);
    },
  });

const readBoundedClientResponseText = <E>(
  response: HttpClientResponse.HttpClientResponse,
  maxBytes: number,
  onTooLarge: (message: string) => E,
  onReadError: (cause: unknown) => E
): Effect.Effect<string, E> =>
  Effect.gen(function* readBoundedResponse() {
    const contentLengthHeader = response.headers['content-length'];

    if (contentLengthHeader !== undefined) {
      const declared = Number(contentLengthHeader);

      if (Number.isFinite(declared) && declared > maxBytes) {
        yield* cancelClientResponseBody(response);

        return yield* Effect.fail(
          onTooLarge(`Upstream response exceeds ${maxBytes} bytes`)
        );
      }
    }

    const accumulated = yield* response.stream.pipe(
      Stream.mapError(onReadError),
      Stream.runFoldEffect(initialAccumulatedBody, (state, chunk) => {
        const nextTotal = state.totalBytes + chunk.byteLength;

        if (nextTotal > maxBytes) {
          return Effect.fail(
            onTooLarge(`Upstream response exceeds ${maxBytes} bytes`)
          );
        }

        state.chunks.push(chunk);

        return Effect.succeed({
          chunks: state.chunks,
          totalBytes: nextTotal,
        });
      })
    );

    return mergeByteChunks(accumulated);
  });

const executeUpstreamText = (options: {
  readonly maxBodyBytes: number;
  readonly method: 'GET' | 'POST';
  readonly request: HttpClientRequest.HttpClientRequest;
  readonly targetUrl: string;
  readonly timeout: Duration.Input;
}): Effect.Effect<
  string,
  UpstreamHttpError | UpstreamRequestError,
  HttpClient.HttpClient
> =>
  Effect.gen(function* runUpstream() {
    const client = yield* HttpClient.HttpClient;

    const response = yield* client.execute(options.request).pipe(
      Effect.mapError(
        (cause) =>
          new UpstreamRequestError({
            message: String(cause),
            method: options.method,
            url: options.targetUrl,
          })
      )
    );

    if (response.status < 200 || response.status >= 300) {
      const body = yield* readBoundedClientResponseText(
        response,
        DEFAULT_MAX_UPSTREAM_ERROR_BYTES,
        () => undefined,
        () => undefined
      ).pipe(Effect.orElseSucceed(() => undefined));

      const retryAfter = response.headers['retry-after'];

      return yield* new UpstreamHttpError({
        body,
        method: options.method,
        retryAfter,
        status: response.status,
        url: options.targetUrl,
      });
    }

    return yield* readBoundedClientResponseText(
      response,
      options.maxBodyBytes,
      (message) =>
        new UpstreamRequestError({
          message,
          method: options.method,
          url: options.targetUrl,
        }),
      (cause) =>
        new UpstreamRequestError({
          message: `Upstream response body error: ${String(cause)}`,
          method: options.method,
          url: options.targetUrl,
        })
    );
  }).pipe(
    Effect.timeoutOrElse({
      duration: options.timeout,
      orElse: () =>
        Effect.fail(
          new UpstreamRequestError({
            message: `Upstream ${options.method} request timed out`,
            method: options.method,
            url: options.targetUrl,
          })
        ),
    })
  );

const readBoundedBodyText = (
  request: Request,
  maxBytes: number
): Effect.Effect<string, InvalidJsonError | PayloadTooLargeError> =>
  Effect.gen(function* readBody() {
    const contentLengthHeader = request.headers.get('content-length');

    if (contentLengthHeader !== null) {
      const declared = Number(contentLengthHeader);

      if (Number.isFinite(declared) && declared > maxBytes) {
        const stream = request.body;

        if (stream !== null) {
          yield* Effect.tryPromise({
            catch: () => undefined,
            try: () => stream.cancel(),
          }).pipe(Effect.ignore);
        }

        return yield* new PayloadTooLargeError({
          maxBytes,
          message: `Request body exceeds ${maxBytes} bytes`,
        });
      }
    }

    const { body } = request;

    if (body === null) {
      return yield* new InvalidJsonError({
        message: 'Request body must be valid JSON',
      });
    }

    const accumulated = yield* Stream.fromReadableStream({
      evaluate: () => body,
      onError: () =>
        new InvalidJsonError({
          message: 'Request body could not be read',
        }),
    }).pipe(
      Stream.runFoldEffect(initialAccumulatedBody, (state, chunk) => {
        const nextTotal = state.totalBytes + chunk.byteLength;

        if (nextTotal > maxBytes) {
          return Effect.fail(
            new PayloadTooLargeError({
              maxBytes,
              message: `Request body exceeds ${maxBytes} bytes`,
            })
          );
        }

        state.chunks.push(chunk);

        return Effect.succeed({
          chunks: state.chunks,
          totalBytes: nextTotal,
        });
      })
    );

    return mergeByteChunks(accumulated);
  });

/**
 * Reads a byte-bounded JSON Request body (rejecting declared or streamed
 * payloads over `maxBytes` with 413) and decodes it with an Effect Schema.
 */
export const decodeJsonBody = <A, I>(
  request: Request,
  schema: Schema.Codec<A, I>,
  maxBytes = DEFAULT_MAX_JSON_BODY_BYTES
): Effect.Effect<
  A,
  InvalidJsonError | PayloadTooLargeError | ValidationError
> =>
  Effect.gen(function* parseBody() {
    const rawText = yield* readBoundedBodyText(request, maxBytes);

    const raw = yield* decodeJsonString(rawText).pipe(
      Effect.mapError(
        () =>
          new InvalidJsonError({
            message: 'Request body must be valid JSON',
          })
      )
    );

    return yield* Schema.decodeUnknownEffect(schema)(raw).pipe(
      Effect.mapError(
        (cause) =>
          new ValidationError({
            issues: formatSchemaIssues(cause),
            message: 'Validation failed',
          })
      )
    );
  });

/** Decodes query parameters from a URL against an Effect Schema. */
export const decodeSearchParams = <A, I>(
  url: URL,
  schema: Schema.Codec<A, I>
): Effect.Effect<A, ValidationError> =>
  Schema.decodeUnknownEffect(schema)(
    Object.fromEntries(url.searchParams.entries())
  ).pipe(
    Effect.mapError(
      (cause) =>
        new ValidationError({
          issues: formatSchemaIssues(cause),
          message: 'Invalid query parameters',
        })
    )
  );

/**
 * Verifies that an incoming browser `Origin` header (when present) matches
 * either the Worker's own request origin or the configured canonical `siteUrl`.
 * Rejects cross-site POST form abuse with 403 before reading body or hitting upstream.
 */
export const assertAllowedOrigin = (
  request: Request
): Effect.Effect<void, ForbiddenOriginError, RuntimeConfig> =>
  Effect.gen(function* checkOrigin() {
    const originHeader = request.headers.get('origin');

    if (originHeader === null) {
      const fetchSite = request.headers
        .get('sec-fetch-site')
        ?.trim()
        .toLowerCase();

      if (fetchSite === 'cross-site') {
        return yield* new ForbiddenOriginError({
          message: 'Origin not allowed',
          origin: 'cross-site',
        });
      }

      return;
    }

    const rawOrigin = originHeader.trim();

    if (rawOrigin.length === 0 || !URL.canParse(rawOrigin)) {
      return yield* new ForbiddenOriginError({
        message: 'Origin not allowed',
        origin: rawOrigin,
      });
    }

    const config = yield* RuntimeConfig;
    const incomingOrigin = new URL(rawOrigin).origin.toLowerCase();
    const requestOrigin = new URL(request.url).origin.toLowerCase();
    const configuredOrigin = new URL(config.siteUrl).origin.toLowerCase();

    if (
      incomingOrigin !== requestOrigin &&
      incomingOrigin !== configuredOrigin
    ) {
      return yield* new ForbiddenOriginError({
        message: 'Origin not allowed',
        origin: rawOrigin,
      });
    }
  });

const MAX_FORWARDED_FOR_IPS = 8;
const IPV4_OCTET_RE = /^(?:0|[1-9]\d{0,2})$/u;
const IPV6_HEXTET_RE = /^[0-9a-fA-F]{1,4}$/u;

const isValidIpv4 = (value: string): boolean => {
  const parts = value.split('.');

  if (parts.length !== 4) {
    return false;
  }

  for (const part of parts) {
    if (!IPV4_OCTET_RE.test(part) || Number(part) > 255) {
      return false;
    }
  }

  return true;
};

const countIpv6Groups = (segments: readonly string[]): number | undefined => {
  let count = 0;

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];

    if (segment === undefined || segment.length === 0) {
      return undefined;
    }

    if (segment.includes('.')) {
      if (index !== segments.length - 1 || !isValidIpv4(segment)) {
        return undefined;
      }

      count += 2;
    } else if (IPV6_HEXTET_RE.test(segment)) {
      count += 1;
    } else {
      return undefined;
    }
  }

  return count;
};

const isValidIpv6 = (value: string): boolean => {
  if (!value.includes(':') || value.length > 45) {
    return false;
  }

  const halves = value.split('::');

  if (halves.length > 2) {
    return false;
  }

  if (halves.length === 1) {
    return countIpv6Groups(value.split(':')) === 8;
  }

  const leftRaw = halves[0] ?? '';
  const rightRaw = halves[1] ?? '';

  if (leftRaw.includes('.')) {
    return false;
  }

  const leftCount =
    leftRaw.length === 0 ? 0 : countIpv6Groups(leftRaw.split(':'));
  const rightCount =
    rightRaw.length === 0 ? 0 : countIpv6Groups(rightRaw.split(':'));

  if (leftCount === undefined || rightCount === undefined) {
    return false;
  }

  return leftCount + rightCount < 8;
};

const isValidClientIp = (value: string): boolean =>
  value.length > 0 &&
  value.length <= 45 &&
  (isValidIpv4(value) || isValidIpv6(value));

const parseForwardedForIps = (header: string | null): readonly string[] => {
  if (header === null) {
    return [];
  }

  const valid: string[] = [];

  for (const part of header.split(',')) {
    const candidate = part.trim();

    if (isValidClientIp(candidate)) {
      valid.push(candidate);
    }
  }

  return valid.slice(-MAX_FORWARDED_FOR_IPS);
};

/**
 * Extracts the best single visitor IP literal from an incoming Cloudflare
 * Worker request (`cf-connecting-ip` first, then rightmost valid `x-forwarded-for`).
 */
export const extractClientIp = (request: Request): string | undefined => {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();

  if (cfIp !== undefined && isValidClientIp(cfIp)) {
    return cfIp.toLowerCase();
  }

  const candidate = parseForwardedForIps(
    request.headers.get('x-forwarded-for')
  ).at(-1);

  return candidate?.toLowerCase();
};

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * Computes an HMAC-SHA256 hex signature authenticating a Worker-forwarded
 * visitor IP across Cloudflare Worker -> proxied origin hops (where Cloudflare
 * overwrites `CF-Connecting-IP` with the Worker egress address).
 */
export const signForwardedClientIp = (
  clientIp: string,
  secret: string,
  timestampSeconds: number
): Effect.Effect<string> =>
  Effect.tryPromise({
    catch: String,
    try: async () => {
      const key = await crypto.subtle.importKey(
        'raw',
        textEncoder.encode(secret),
        { hash: 'SHA-256', name: 'HMAC' },
        false,
        ['sign']
      );

      const payload = `${timestampSeconds}.${clientIp}`;
      const signature = await crypto.subtle.sign(
        'HMAC',
        key,
        textEncoder.encode(payload)
      );

      return toHex(new Uint8Array(signature));
    },
  }).pipe(
    Effect.catch((error) =>
      Effect.logWarning('Failed signing forwarded client IP', { error }).pipe(
        Effect.as('')
      )
    )
  );

/** Extracts validated client IP headers to forward to the upstream API. */
export const forwardVisitorHeaders = (request: Request): VisitorHeaders => {
  const rawCfIp = request.headers.get('cf-connecting-ip')?.trim();
  const cfIp =
    rawCfIp !== undefined && isValidClientIp(rawCfIp) ? rawCfIp : undefined;
  const forwardedIps = parseForwardedForIps(
    request.headers.get('x-forwarded-for')
  );

  if (cfIp !== undefined) {
    const lastForwarded = forwardedIps.at(-1);
    const alreadyAppended =
      lastForwarded !== undefined &&
      lastForwarded.toLowerCase() === cfIp.toLowerCase();
    const chain = alreadyAppended
      ? forwardedIps
      : [...forwardedIps.slice(-(MAX_FORWARDED_FOR_IPS - 1)), cfIp];

    return {
      'cf-connecting-ip': cfIp,
      'x-forwarded-for': chain.join(', '),
    };
  }

  if (forwardedIps.length > 0) {
    return {
      'x-forwarded-for': forwardedIps.join(', '),
    };
  }

  return {};
};

/**
 * Builds outbound visitor IP headers, adding HMAC-authenticated
 * `x-lpst-client-ip` headers when `PROXY_TRUST_SECRET` is configured so
 * `lpst-server` preserves per-visitor rate limits and Turnstile `remoteip`
 * even after Cloudflare rewrites `CF-Connecting-IP` on Worker subrequests.
 */
export const resolveForwardedVisitorHeaders = (
  request: Request
): Effect.Effect<OutboundHeaders, never, RuntimeConfig> =>
  Effect.gen(function* buildHeaders() {
    const base = forwardVisitorHeaders(request);
    const config = yield* RuntimeConfig;
    const secret = config.proxyTrustSecret;
    const clientIp = extractClientIp(request);

    if (secret === undefined || clientIp === undefined) {
      return base;
    }

    const nowMs = yield* Clock.currentTimeMillis;
    const timestampSeconds = Math.floor(nowMs / 1000);
    const signature = yield* signForwardedClientIp(
      clientIp,
      secret,
      timestampSeconds
    );

    if (signature.length === 0) {
      return base;
    }

    return {
      ...base,
      [CLIENT_IP_HEADER]: clientIp,
      [CLIENT_IP_SIG_HEADER]: signature,
      [CLIENT_IP_TS_HEADER]: String(timestampSeconds),
    };
  });

/** Executes a typed JSON GET against the configured upstream API via Effect HttpClient. */
export const upstreamGetJson = <A, I>(options: {
  readonly headers?: OutboundHeaders;
  readonly maxBodyBytes?: number;
  readonly path: `/${string}`;
  readonly query?: Readonly<Record<string, string | undefined>>;
  readonly responseSchema: Schema.Codec<A, I>;
  readonly timeout?: Duration.Input;
}): Effect.Effect<
  A,
  UpstreamHttpError | UpstreamRequestError,
  RuntimeConfig | HttpClient.HttpClient
> =>
  Effect.gen(function* fetchUpstream() {
    const config = yield* RuntimeConfig;
    const url = new URL(`${config.apiUrl}${options.path}`);

    if (options.query !== undefined) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined && value.length > 0) {
          url.searchParams.set(key, value);
        }
      }
    }

    const targetUrl = url.toString();
    const request = applyOptionalHeaders(
      HttpClientRequest.get(targetUrl).pipe(
        HttpClientRequest.setHeader('accept', 'application/json')
      ),
      options.headers
    );

    const rawText = yield* executeUpstreamText({
      maxBodyBytes: options.maxBodyBytes ?? DEFAULT_MAX_UPSTREAM_BODY_BYTES,
      method: 'GET',
      request,
      targetUrl,
      timeout: options.timeout ?? DEFAULT_GET_TIMEOUT,
    });

    const parsed = yield* decodeJsonString(rawText).pipe(
      Effect.mapError(
        (cause) =>
          new UpstreamRequestError({
            message: `Invalid upstream JSON: ${String(cause)}`,
            method: 'GET',
            url: targetUrl,
          })
      )
    );

    return yield* Schema.decodeUnknownEffect(options.responseSchema)(
      parsed
    ).pipe(
      Effect.mapError(
        (cause) =>
          new UpstreamRequestError({
            message: `Upstream response failed schema validation: ${formatSchemaIssues(cause).join('; ')}`,
            method: 'GET',
            url: targetUrl,
          })
      )
    );
  });

/** Executes a typed JSON POST against the configured upstream API via Effect HttpClient. */
export const upstreamPostJson = <A = JsonValue, I = A>(options: {
  readonly body: object;
  readonly headers?: OutboundHeaders;
  readonly maxBodyBytes?: number;
  readonly path: `/${string}`;
  readonly responseSchema?: Schema.Codec<A, I>;
  readonly timeout?: Duration.Input;
}): Effect.Effect<
  A | JsonValue,
  UpstreamHttpError | UpstreamRequestError,
  RuntimeConfig | HttpClient.HttpClient
> =>
  Effect.gen(function* postUpstream() {
    const config = yield* RuntimeConfig;
    const targetUrl = `${config.apiUrl}${options.path}`;

    const request = applyOptionalHeaders(
      HttpClientRequest.post(targetUrl).pipe(
        HttpClientRequest.setHeaders({
          accept: 'application/json',
          'content-type': 'application/json',
        }),
        HttpClientRequest.bodyJsonUnsafe(options.body)
      ),
      options.headers
    );

    const rawText = yield* executeUpstreamText({
      maxBodyBytes: options.maxBodyBytes ?? DEFAULT_MAX_UPSTREAM_BODY_BYTES,
      method: 'POST',
      request,
      targetUrl,
      timeout: options.timeout ?? DEFAULT_POST_TIMEOUT,
    });

    if (rawText.trim().length === 0) {
      if (options.responseSchema === undefined) {
        return { ok: true };
      }

      return yield* Schema.decodeUnknownEffect(options.responseSchema)({}).pipe(
        Effect.mapError(
          (cause) =>
            new UpstreamRequestError({
              message: `Upstream response failed schema validation: ${formatSchemaIssues(cause).join('; ')}`,
              method: 'POST',
              url: targetUrl,
            })
        )
      );
    }

    const parsed = yield* decodeJsonString(rawText).pipe(
      Effect.mapError(
        () =>
          new UpstreamRequestError({
            message: 'Upstream returned non-JSON body',
            method: 'POST',
            url: targetUrl,
          })
      )
    );

    if (options.responseSchema === undefined) {
      return parsed;
    }

    return yield* Schema.decodeUnknownEffect(options.responseSchema)(
      parsed
    ).pipe(
      Effect.mapError(
        (cause) =>
          new UpstreamRequestError({
            message: `Upstream response failed schema validation: ${formatSchemaIssues(cause).join('; ')}`,
            method: 'POST',
            url: targetUrl,
          })
      )
    );
  });

/** Creates a JSON HTTP Response with explicit cache-control. */
export const jsonResponse = (
  payload: JsonPayload,
  status = 200,
  extraHeaders?: Readonly<Record<string, string>>
): Response =>
  Response.json(payload, {
    headers: {
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
    status,
  });

/** Standard `/api/health` Effect shared by all web Workers. */
export const healthResponse: Effect.Effect<Response, never, RuntimeConfig> =
  Effect.gen(function* health() {
    const config = yield* RuntimeConfig;

    return jsonResponse({
      app: config.appName,
      ok: true,
      siteUrl: config.siteUrl,
    });
  });

const logApiFailure = (error: WebServerError): Effect.Effect<void> => {
  if (error._tag === 'UpstreamHttpError') {
    return Effect.logWarning('API request failed').pipe(
      Effect.annotateLogs({
        errorTag: error._tag,
        upstreamMethod: error.method,
        upstreamStatus: error.status,
      })
    );
  }

  if (error._tag === 'UpstreamRequestError') {
    return Effect.logWarning('API request failed').pipe(
      Effect.annotateLogs({
        errorTag: error._tag,
        upstreamMethod: error.method,
      })
    );
  }

  return Effect.logWarning('API request failed').pipe(
    Effect.annotateLogs({ errorTag: error._tag })
  );
};

/**
 * Runs an Effect API route handler with RuntimeConfig, FetchHttpClient, and
 * structured JSON logging, converting typed WebServerErrors AND unexpected
 * defects into clean HTTP responses so the Worker never crashes with Error 1101.
 */
export const runApiHandler = (
  options: {
    readonly defaults: WebRuntimeConfig;
    readonly fallbackEnv?: EnvRecord;
    readonly httpClientLayer?: Layer.Layer<HttpClient.HttpClient>;
    readonly request: Request;
    readonly workerEnv?: EnvRecord;
  },
  effect: Effect.Effect<
    Response,
    WebServerError,
    RuntimeConfig | HttpClient.HttpClient
  >
): Promise<Response> => {
  const requestLayer = Layer.mergeAll(
    makeRuntimeConfigLayer(
      options.defaults,
      options.workerEnv,
      options.fallbackEnv
    ),
    options.httpClientLayer ?? FetchHttpClient.layer
  );

  const handled = withRequestLogging(
    options.defaults.appName,
    options.request,
    effect.pipe(
      Effect.provide(requestLayer),
      Effect.map((response) => applySecurityHeaders(response)),
      Effect.tap((response) =>
        Effect.logInfo('API request completed').pipe(
          Effect.annotateLogs({ status: response.status })
        )
      ),
      Effect.catch((error) =>
        logApiFailure(error).pipe(
          Effect.as(applySecurityHeaders(toErrorResponse(error)))
        )
      ),
      Effect.catchCause((cause) =>
        Effect.logError(
          'API request crashed with unexpected defect',
          cause
        ).pipe(
          Effect.as(
            applySecurityHeaders(
              jsonResponse(
                {
                  error: 'Internal server error',
                  status: 500,
                  tag: 'InternalError',
                },
                500
              )
            )
          )
        )
      )
    )
  ).pipe(Effect.provide(StructuredLoggerLive));

  return Effect.runPromise(handled);
};

/** Runs an Astro API endpoint handler using defaults and Worker env from Astro `locals`. */
export const runAstroApi = (
  defaults: WebRuntimeConfig,
  request: Request,
  locals: AstroCloudflareLocals | undefined,
  effect: Effect.Effect<
    Response,
    WebServerError,
    RuntimeConfig | HttpClient.HttpClient
  >
): Promise<Response> =>
  runApiHandler(
    {
      defaults,
      request,
      workerEnv: extractWorkerEnvFromLocals(locals),
    },
    effect
  );
