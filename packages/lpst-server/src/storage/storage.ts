// The menus' PDFs, in a private Cloudflare R2 bucket (`env.MENUS_BUCKET`).
// The bucket is never public: readers fetch PDFs through this Worker's
// `/menu/files/*` route (aliased at `https://assets.lepetitsaintthomas.com/menus/*`),
// under STORAGE_PUBLIC_BASE_URL.
import { Config, Context, Duration, Effect, Layer, Schema } from 'effect';

export type R2RangeSpec =
  | { readonly length?: number; readonly offset: number }
  | { readonly suffix: number };

export interface R2ObjectLike {
  readonly httpEtag: string;
  readonly size: number;
  readonly uploaded: Date;
}

export interface R2ObjectBodyLike extends R2ObjectLike {
  readonly body: ReadableStream<Uint8Array>;
}

/** Structural subset of Cloudflare Workers `R2Bucket` used by `StorageLive`. */
export interface R2BucketLike {
  readonly delete: (key: string) => Promise<void>;
  readonly get: (
    key: string,
    options?: { readonly range?: R2RangeSpec }
  ) => Promise<R2ObjectBodyLike | null>;
  readonly head: (key: string) => Promise<R2ObjectLike | null>;
  readonly put: (
    key: string,
    value: Uint8Array,
    options?: { readonly httpMetadata?: { readonly contentType?: string } }
  ) => Promise<R2ObjectLike | null>;
}

export const DEFAULT_STORAGE_READ_TIMEOUT = Duration.seconds(10);
export const DEFAULT_STORAGE_UPLOAD_TIMEOUT = Duration.seconds(30);

export class StorageFailed extends Schema.TaggedError<
  StorageFailed,
  { readonly brand: unique symbol }
>()('StorageFailed', {
  cause: Schema.Unknown,
  /** Optional `Content-Range` (e.g. `bytes *\/<size>`) for 416 responses. */
  contentRange: Schema.optional(Schema.String),
  /** The store's own status, when it answered: 404 and 416 pass through. */
  status: Schema.UndefinedOr(Schema.Finite),
}) {}

/** Bounds any object-storage operation so a stalled R2 call never wedges a handler. */
export const withStorageTimeout = <A>(
  effect: Effect.Effect<A, StorageFailed>,
  timeout: Duration.Input = DEFAULT_STORAGE_READ_TIMEOUT
): Effect.Effect<A, StorageFailed> =>
  effect.pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () =>
        Effect.fail(new StorageFailed({ cause: 'Storage request timed out', status: 504 })),
    })
  );

export interface StoredFile {
  readonly body: ReadableStream<Uint8Array> | undefined;
  readonly contentLength: number | undefined;
  readonly contentRange: string | undefined;
  readonly etag: string | undefined;
  readonly lastModified: Date | undefined;
}

export interface StorageService {
  readonly delete: (key: string) => Effect.Effect<void, StorageFailed>;
  readonly get: (
    key: string,
    options: {
      readonly head: boolean;
      readonly range?: string | undefined;
    }
  ) => Effect.Effect<StoredFile, StorageFailed>;
  /** The public base the stored URLs start with, without a trailing slash. */
  readonly publicBaseUrl: string;
  /** Stores the file and answers the URL readers fetch it from. */
  readonly upload: (
    key: string,
    body: Uint8Array,
    contentType: string
  ) => Effect.Effect<string, StorageFailed>;
}

export class Storage extends Context.Service<Storage, StorageService>()(
  'lpst-server/storage/Storage'
) {}

/** Native Cloudflare R2 binding (`env.MENUS_BUCKET` in Workers, or local shim in dev/tests). */
export class R2Binding extends Context.Service<R2Binding, R2BucketLike>()(
  'lpst-server/storage/R2Binding'
) {}

const httpsUrl = Effect.fn(function* httpsUrl(name: string) {
  const value = yield* Config.String(name);
  const url = URL.canParse(value) ? new URL(value) : undefined;

  if (
    url === undefined ||
    url.protocol !== 'https:' ||
    url.username !== '' ||
    url.password !== '' ||
    url.search !== '' ||
    url.hash !== ''
  ) {
    return yield* Effect.die(
      new Error(`Invalid ${name}: expected an HTTPS URL without credentials, query or fragment`)
    );
  }

  return url.href.replace(/\/+$/u, '');
});

type ParsedRange =
  | { readonly kind: 'bounded'; readonly from: number; readonly to: number }
  | { readonly kind: 'open'; readonly from: number }
  | { readonly kind: 'suffix'; readonly suffix: number };

const parseByteRange = (header: string): ParsedRange | undefined => {
  const match = /^bytes=(?<from>\d*)-(?<to>\d*)$/u.exec(header);

  if (match === null) {
    return undefined;
  }

  const fromText = match.groups?.['from'] ?? '';
  const toText = match.groups?.['to'] ?? '';

  if (fromText === '' && toText === '') {
    return undefined;
  }

  if (fromText === '') {
    const suffix = Number(toText);

    return Number.isSafeInteger(suffix) && suffix > 0 ? { kind: 'suffix', suffix } : undefined;
  }

  const from = Number(fromText);

  if (!Number.isSafeInteger(from)) {
    return undefined;
  }

  if (toText === '') {
    return { from, kind: 'open' };
  }

  const to = Number(toText);

  return Number.isSafeInteger(to) && from <= to ? { from, kind: 'bounded', to } : undefined;
};

const toR2Range = (parsed: ParsedRange): R2RangeSpec => {
  if (parsed.kind === 'suffix') {
    return { suffix: parsed.suffix };
  }

  if (parsed.kind === 'open') {
    return { offset: parsed.from };
  }

  const span = parsed.to - parsed.from;

  return span >= Number.MAX_SAFE_INTEGER
    ? { offset: parsed.from }
    : { length: span + 1, offset: parsed.from };
};

const resolveRangeBounds = (
  parsed: ParsedRange,
  totalSize: number
): { readonly end: number; readonly start: number } | undefined => {
  if (totalSize <= 0) {
    return undefined;
  }

  if (parsed.kind === 'suffix') {
    const start = Math.max(0, totalSize - parsed.suffix);

    return { end: totalSize - 1, start };
  }

  if (parsed.from >= totalSize) {
    return undefined;
  }

  const end = parsed.kind === 'open' ? totalSize - 1 : Math.min(totalSize - 1, parsed.to);

  return { end, start: parsed.from };
};

const isRangeErrorObject = (
  value: unknown
): value is { readonly code?: unknown; readonly message?: unknown } =>
  typeof value === 'object' && value !== null && ('code' in value || 'message' in value);

const isString = (value: unknown): value is string => typeof value === 'string';

const isStorageFailed = Schema.is(StorageFailed);

const isRangeError = (cause: unknown): boolean =>
  isRangeErrorObject(cause) &&
  (cause.code === 10_039 || (isString(cause.message) && /\brange\b/iu.test(cause.message)));

const failed = (cause: unknown): StorageFailed =>
  isStorageFailed(cause)
    ? cause
    : new StorageFailed({ cause, status: isRangeError(cause) ? 416 : undefined });

export const StorageLive = Layer.effect(
  Storage,
  Effect.gen(function* StorageLive() {
    const bucket = yield* R2Binding;
    const publicBaseUrl = yield* httpsUrl('STORAGE_PUBLIC_BASE_URL');

    return {
      delete: (key) =>
        withStorageTimeout(
          Effect.tryPromise({
            catch: failed,
            try: () => bucket.delete(key),
          }).pipe(Effect.asVoid),
          DEFAULT_STORAGE_READ_TIMEOUT
        ),

      get: (key, { head, range }) =>
        withStorageTimeout(
          Effect.gen(function* getFile() {
            if (head) {
              const found = yield* Effect.tryPromise({
                catch: failed,
                try: () => bucket.head(key),
              });

              if (found === null) {
                return yield* new StorageFailed({ cause: 'NoSuchKey', status: 404 });
              }

              return {
                body: undefined,
                contentLength: found.size,
                contentRange: undefined,
                etag: found.httpEtag,
                lastModified: found.uploaded,
              };
            }

            if (range !== undefined) {
              const parsed = parseByteRange(range);

              if (parsed === undefined) {
                return yield* new StorageFailed({ cause: 'InvalidRange', status: 416 });
              }

              const found = yield* Effect.tryPromise({
                catch: failed,
                try: () => bucket.get(key, { range: toR2Range(parsed) }),
              });

              if (found === null) {
                return yield* new StorageFailed({ cause: 'NoSuchKey', status: 404 });
              }

              const bounds = resolveRangeBounds(parsed, found.size);

              if (bounds === undefined) {
                void found.body.cancel();

                return yield* new StorageFailed({
                  cause: 'InvalidRange',
                  contentRange: `bytes */${found.size}`,
                  status: 416,
                });
              }

              return {
                body: found.body,
                contentLength: bounds.end - bounds.start + 1,
                contentRange: `bytes ${bounds.start}-${bounds.end}/${found.size}`,
                etag: found.httpEtag,
                lastModified: found.uploaded,
              };
            }

            const found = yield* Effect.tryPromise({
              catch: failed,
              try: () => bucket.get(key),
            });

            if (found === null) {
              return yield* new StorageFailed({ cause: 'NoSuchKey', status: 404 });
            }

            return {
              body: found.body,
              contentLength: found.size,
              contentRange: undefined,
              etag: found.httpEtag,
              lastModified: found.uploaded,
            };
          }),
          DEFAULT_STORAGE_READ_TIMEOUT
        ),

      publicBaseUrl,

      upload: (key, body, contentType) =>
        withStorageTimeout(
          Effect.tryPromise({
            catch: failed,
            try: () =>
              bucket.put(key, body, {
                httpMetadata: { contentType },
              }),
          }).pipe(
            Effect.as(`${publicBaseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`)
          ),
          DEFAULT_STORAGE_UPLOAD_TIMEOUT
        ),
    };
  })
);
