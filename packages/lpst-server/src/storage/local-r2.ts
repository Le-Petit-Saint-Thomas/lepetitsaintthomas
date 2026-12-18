// Minimal in-memory `R2BucketLike` shim for local dev and automated tests so
// they exercise the real `StorageLive` byte-range, ETag, and 404/416 paths
// without requiring remote R2 credentials.
import { DateTime } from 'effect';

import type {
  R2BucketLike,
  R2ObjectBodyLike,
  R2ObjectLike,
  R2RangeSpec,
} from '#storage/storage.ts';

const isSuffixRange = (range: R2RangeSpec): range is { readonly suffix: number } =>
  'suffix' in range;

const sliceForRange = (bytes: Uint8Array, range: R2RangeSpec | undefined): Uint8Array => {
  if (range === undefined) {
    return bytes;
  }

  if (isSuffixRange(range)) {
    const start = Math.max(0, bytes.byteLength - range.suffix);

    return bytes.slice(start);
  }

  const start = range.offset;
  const end =
    range.length === undefined
      ? bytes.byteLength
      : Math.min(bytes.byteLength, start + range.length);

  return bytes.slice(start, end);
};

/** Creates a local in-memory `R2BucketLike` backed by a plain `Map<string, Uint8Array>`. */
export const createLocalR2Bucket = (
  backing: Map<string, Uint8Array> = new Map(),
  uploadedAt: Date = DateTime.toDate(DateTime.makeUnsafe('2026-11-01T10:00:00.000Z'))
): R2BucketLike => {
  const metaOf = (key: string, body: Uint8Array): R2ObjectLike => ({
    httpEtag: `"${key}-${body.byteLength}"`,
    size: body.byteLength,
    uploaded: uploadedAt,
  });

  return {
    delete: (key) => {
      backing.delete(key);

      return Promise.resolve();
    },
    get: (key, options): Promise<R2ObjectBodyLike | null> => {
      const body = backing.get(key);

      if (body === undefined) {
        return Promise.resolve(null);
      }

      const part = sliceForRange(body, options?.range);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          if (part.byteLength > 0) {
            controller.enqueue(part);
          }

          controller.close();
        },
      });

      return Promise.resolve({
        ...metaOf(key, body),
        body: stream,
      });
    },
    head: (key) => {
      const body = backing.get(key);

      return Promise.resolve(body === undefined ? null : metaOf(key, body));
    },
    put: (key, value) => {
      backing.set(key, new Uint8Array(value));

      return Promise.resolve(metaOf(key, value));
    },
  };
};
