// The menus' PDFs, in a private S3-compatible bucket (Cloudflare R2). The
// bucket is never public: readers get a PDF through this server's
// /menu/files route, under STORAGE_PUBLIC_BASE_URL.
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Config, Context, Duration, Effect, Layer, Redacted, Schema } from 'effect';

export const DEFAULT_STORAGE_READ_TIMEOUT = Duration.seconds(10);
export const DEFAULT_STORAGE_UPLOAD_TIMEOUT = Duration.seconds(30);

export class StorageFailed extends Schema.TaggedError<
  StorageFailed,
  { readonly brand: unique symbol }
>()('StorageFailed', {
  cause: Schema.Unknown,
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

const combineAbortSignals = (effectSignal: AbortSignal, callerSignal?: AbortSignal): AbortSignal =>
  callerSignal === undefined ? effectSignal : AbortSignal.any([effectSignal, callerSignal]);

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
      readonly signal?: AbortSignal | undefined;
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

const hasHttpStatusCode = (
  value: unknown
): value is { readonly $metadata: { readonly httpStatusCode: number } } =>
  typeof value === 'object' &&
  value !== null &&
  '$metadata' in value &&
  typeof value.$metadata === 'object' &&
  value.$metadata !== null &&
  'httpStatusCode' in value.$metadata &&
  typeof value.$metadata.httpStatusCode === 'number';

const statusOf = (cause: unknown): number | undefined =>
  hasHttpStatusCode(cause) ? cause.$metadata.httpStatusCode : undefined;

const failed = (cause: unknown) => new StorageFailed({ cause, status: statusOf(cause) });

export const StorageLive = Layer.effect(
  Storage,
  Effect.gen(function* StorageLive() {
    const bucket = yield* Config.NonEmptyString('STORAGE_BUCKET');
    const publicBaseUrl = yield* httpsUrl('STORAGE_PUBLIC_BASE_URL');
    const accessKeyId = yield* Config.NonEmptyString('STORAGE_ACCESS_KEY_ID');
    const secretAccessKey = yield* Config.Redacted('STORAGE_SECRET_ACCESS_KEY');
    const endpoint = yield* httpsUrl('STORAGE_ENDPOINT');

    const forcePathStyle = yield* Config.Boolean('STORAGE_FORCE_PATH_STYLE').pipe(
      Config.withDefault(true)
    );

    const region = yield* Config.NonEmptyString('STORAGE_REGION');

    const client = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new S3Client({
            credentials: {
              accessKeyId,
              secretAccessKey: Redacted.value(secretAccessKey),
            },
            endpoint,
            forcePathStyle,
            region,
          })
      ),
      (opened) =>
        Effect.sync(() => {
          opened.destroy();
        })
    );

    return {
      delete: (key) =>
        withStorageTimeout(
          Effect.tryPromise({
            catch: failed,
            try: (abortSignal) =>
              client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), { abortSignal }),
          }).pipe(Effect.asVoid),
          DEFAULT_STORAGE_READ_TIMEOUT
        ),

      get: (key, { head, range, signal }) =>
        withStorageTimeout(
          Effect.tryPromise({
            catch: failed,
            try: async (effectSignal) => {
              const input = { Bucket: bucket, Key: key };
              const sending = { abortSignal: combineAbortSignals(effectSignal, signal) };

              if (head) {
                const found = await client.send(new HeadObjectCommand(input), sending);

                return {
                  body: undefined,
                  contentLength: found.ContentLength,
                  contentRange: undefined,
                  etag: found.ETag,
                  lastModified: found.LastModified,
                };
              }

              const found = await client.send(
                new GetObjectCommand({ ...input, Range: range }),
                sending
              );

              if (found.Body === undefined) {
                throw new Error('Storage did not return a readable file');
              }

              return {
                body: found.Body.transformToWebStream(),
                contentLength: found.ContentLength,
                contentRange: found.ContentRange,
                etag: found.ETag,
                lastModified: found.LastModified,
              };
            },
          }),
          DEFAULT_STORAGE_READ_TIMEOUT
        ),

      publicBaseUrl,

      upload: (key, body, contentType) =>
        withStorageTimeout(
          Effect.tryPromise({
            catch: failed,
            try: (abortSignal) =>
              client.send(
                new PutObjectCommand({
                  Body: body,
                  Bucket: bucket,
                  ContentType: contentType,
                  Key: key,
                }),
                { abortSignal }
              ),
          }).pipe(
            Effect.as(`${publicBaseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`)
          ),
          DEFAULT_STORAGE_UPLOAD_TIMEOUT
        ),
    };
  })
);
