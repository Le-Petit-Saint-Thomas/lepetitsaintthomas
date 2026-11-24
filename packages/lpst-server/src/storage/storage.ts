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
import { Config, Context, Data, Effect, Layer, Redacted } from 'effect';

export class StorageFailed extends Data.TaggedError('StorageFailed')<{
  readonly cause: unknown;
  /** The store's own status, when it answered: 404 and 416 pass through. */
  readonly status: number | undefined;
}> {}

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

const statusOf = (cause: unknown): number | undefined => {
  const status = (cause as { $metadata?: { httpStatusCode?: unknown } } | null)?.$metadata
    ?.httpStatusCode;

  return typeof status === 'number' ? status : undefined;
};

const failed = (cause: unknown) => new StorageFailed({ cause, status: statusOf(cause) });

export const StorageLive = Layer.effect(
  Storage,
  Effect.gen(function* StorageLive() {
    const bucket = yield* Config.NonEmptyString('STORAGE_BUCKET');
    const publicBaseUrl = yield* httpsUrl('STORAGE_PUBLIC_BASE_URL');

    const client = new S3Client({
      credentials: {
        accessKeyId: yield* Config.NonEmptyString('STORAGE_ACCESS_KEY_ID'),
        secretAccessKey: Redacted.value(yield* Config.Redacted('STORAGE_SECRET_ACCESS_KEY')),
      },
      endpoint: yield* httpsUrl('STORAGE_ENDPOINT'),
      forcePathStyle: yield* Config.Boolean('STORAGE_FORCE_PATH_STYLE').pipe(
        Config.withDefault(true)
      ),
      region: yield* Config.NonEmptyString('STORAGE_REGION'),
    });

    return {
      delete: (key) =>
        Effect.tryPromise({
          catch: failed,
          try: () => client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })),
        }).pipe(Effect.asVoid),

      get: (key, { head, range, signal }) =>
        Effect.tryPromise({
          catch: failed,
          try: async () => {
            const input = { Bucket: bucket, Key: key };
            const sending = signal === undefined ? {} : { abortSignal: signal };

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

      publicBaseUrl,

      upload: (key, body, contentType) =>
        Effect.tryPromise({
          catch: failed,
          try: () =>
            client.send(
              new PutObjectCommand({
                Body: body,
                Bucket: bucket,
                ContentType: contentType,
                Key: key,
              })
            ),
        }).pipe(Effect.as(`${publicBaseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`)),
    };
  })
);
