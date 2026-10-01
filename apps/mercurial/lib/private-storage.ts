import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { absoluteStoragePath, storeDocument } from "./store";

export type PrivateStorageBackend = "r2" | "blob" | "fs";

const R2_PREFIX = "r2:";
const BLOB_PREFIX = "blob:";
const OBJECT_PREFIX = "invoice-docs/";

function trimEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

function r2Endpoint(): string {
  const explicit = trimEnv("R2_ENDPOINT");
  if (explicit) return explicit.replace(/\/$/, "");
  const accountId = trimEnv("R2_ACCOUNT_ID");
  if (!accountId) {
    throw new Error("R2_ACCOUNT_ID ou R2_ENDPOINT est requis pour le stockage R2.");
  }
  return `https://${accountId}.r2.cloudflarestorage.com`;
}

export function r2Configured(): boolean {
  return Boolean(
    trimEnv("R2_ACCESS_KEY_ID") &&
    trimEnv("R2_SECRET_ACCESS_KEY") &&
    trimEnv("R2_BUCKET") &&
    (trimEnv("R2_ENDPOINT") || trimEnv("R2_ACCOUNT_ID"))
  );
}

function r2ObjectKey(hash: string): string {
  return `${OBJECT_PREFIX}${hash}.pdf`;
}

function r2KeyFromStoragePath(storagePath: string): string {
  const key = storagePath.startsWith(R2_PREFIX) ? storagePath.slice(R2_PREFIX.length) : storagePath;
  if (!key || key.includes("..") || key.startsWith("/") || !key.startsWith(OBJECT_PREFIX) || !/\.pdf$/i.test(key)) {
    throw new Error("Chemin de stockage R2 invalide.");
  }
  return key;
}

export function isRemotePrivateStoragePath(storagePath: string): boolean {
  return storagePath.startsWith(R2_PREFIX) || blobLocator(storagePath) !== undefined || /^https?:\/\//i.test(storagePath);
}

function blobLocator(storagePath: string): string | undefined {
  if (storagePath.startsWith(BLOB_PREFIX)) {
    const pathname = storagePath.slice(BLOB_PREFIX.length);
    if (!/^invoice-docs\/[a-zA-Z0-9_-]+\.bin$/.test(pathname)) throw new Error("Chemin de stockage Blob invalide.");
    return pathname;
  }
  // Older uploads stored the SDK pathname without a backend prefix.
  if (/^invoice-docs\/[a-zA-Z0-9_-]+\.bin$/.test(storagePath)) return storagePath;
  if (/^https:\/\//i.test(storagePath)) {
    const url = new URL(storagePath);
    if (url.hostname.endsWith(".blob.vercel-storage.com") && !url.username && !url.password && !url.port) return storagePath;
  }
  return undefined;
}

function createR2Client(): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: r2Endpoint(),
    credentials: {
      accessKeyId: trimEnv("R2_ACCESS_KEY_ID") as string,
      secretAccessKey: trimEnv("R2_SECRET_ACCESS_KEY") as string,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

async function bodyToBuffer(body: unknown, signal?: AbortSignal, maxBytes = Infinity): Promise<Buffer> {
  if (!body) throw new Error("Original R2 introuvable.");
  const checked = (buffer: Buffer) => {
    if (buffer.length > maxBytes) throw new Error("original_byte_limit");
    return buffer;
  };
  if (Buffer.isBuffer(body)) return checked(body);
  if (body instanceof Uint8Array) return checked(Buffer.from(body));
  if (typeof body === "string") return checked(Buffer.from(body));
  // A bounded caller must consume chunks, never materialize an unbounded SDK body first.
  if (maxBytes === Infinity && typeof body === "object" && body !== null && "transformToByteArray" in body) {
    const transform = (body as { transformToByteArray?: unknown }).transformToByteArray;
    if (typeof transform === "function") {
      return Buffer.from(await abortable((transform as () => Promise<Uint8Array>).call(body), signal, () => cancelBody(body)));
    }
  }
  if (typeof body === "object" && body !== null && Symbol.asyncIterator in body) {
    return abortable((async () => {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
        signal?.throwIfAborted();
        const buffer = typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk);
        size += buffer.length;
        if (size > maxBytes) { cancelBody(body); throw new Error("original_byte_limit"); }
        chunks.push(buffer);
      }
      return Buffer.concat(chunks);
    })(), signal, () => cancelBody(body));
  }
  throw new Error("Original R2 illisible.");
}

async function putR2Object(data: Buffer, hash: string, signal?: AbortSignal): Promise<string> {
  const key = r2ObjectKey(hash);
  const client = createR2Client();
  try {
    await client.send(new PutObjectCommand({
      Bucket: trimEnv("R2_BUCKET"),
      Key: key,
      Body: data,
      ContentType: "application/pdf",
      ContentLength: data.length,
    }), { abortSignal: signal });
  } catch (error) {
    signal?.throwIfAborted();
    throw new Error("Impossible d’enregistrer l’original sur R2.", { cause: error });
  } finally {
    client.destroy();
  }
  return `${R2_PREFIX}${key}`;
}

async function getR2Object(storagePath: string, signal?: AbortSignal, maxBytes = Infinity): Promise<Buffer> {
  const client = createR2Client();
  try {
    const result = await client.send(new GetObjectCommand({
      Bucket: trimEnv("R2_BUCKET"),
      Key: r2KeyFromStoragePath(storagePath),
    }), { abortSignal: signal });
    if (result.ContentLength !== undefined && result.ContentLength > maxBytes) {
      cancelBody(result.Body);
      throw new Error("original_byte_limit");
    }
    return await bodyToBuffer(result.Body, signal, maxBytes);
  } catch (error) {
    signal?.throwIfAborted();
    const limit = error instanceof Error && error.message === "original_byte_limit";
    throw new Error(limit ? "original_byte_limit" : "Impossible de lire l’original sur R2.", { cause: error });
  } finally {
    client.destroy();
  }
}

async function storeBlobOriginal(data: Buffer, hash: string, signal?: AbortSignal): Promise<string | undefined> {
  const token = trimEnv("BLOB_READ_WRITE_TOKEN");
  if (!token) return undefined;
  try {
    const { put } = await import("@vercel/blob");
    const stored = await put(`invoice-docs/${hash}.bin`, data, { access: "private", token, addRandomSuffix: false, abortSignal: signal });
    return `${BLOB_PREFIX}${stored.pathname}`;
  } catch {
    signal?.throwIfAborted();
    return undefined;
  }
}

async function readBlobOriginal(locator: string, signal?: AbortSignal, maxBytes = Infinity): Promise<Buffer> {
  const token = trimEnv("BLOB_READ_WRITE_TOKEN");
  if (!token) throw new Error("Stockage Blob non configuré.");
  const { get } = await import("@vercel/blob");
  const result = await get(locator, { access: "private", token, abortSignal: signal });
  if (!result || result.statusCode !== 200) throw new Error("Original Blob indisponible.");
  // The SDK types this as a DOM stream; its Node transport returns a native web stream.
  const body = Readable.fromWeb(result.stream as NodeReadableStream<Uint8Array>);
  if (result.blob.size > maxBytes) {
    body.destroy();
    throw new Error("original_byte_limit");
  }
  return bodyToBuffer(body, signal, maxBytes);
}

export async function storePrivateOriginal(data: Buffer, hash: string, filename: string, signal?: AbortSignal): Promise<{ storagePath: string; backend: PrivateStorageBackend }> {
  signal?.throwIfAborted();
  if (r2Configured()) {
    return { storagePath: await putR2Object(data, hash, signal), backend: "r2" };
  }

  const blobPath = await storeBlobOriginal(data, hash, signal);
  if (blobPath) return { storagePath: blobPath, backend: "blob" };

  if (process.env.VERCEL) {
    throw new Error("Stockage privé durable requis en production. Configurer R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY et R2_BUCKET, ou BLOB_READ_WRITE_TOKEN pour Vercel Blob.");
  }

  return { storagePath: await storeDocument(data, hash, filename), backend: "fs" };
}

export async function readPrivateOriginal(storagePath: string, signal?: AbortSignal, maxBytes?: number): Promise<Buffer> {
  signal?.throwIfAborted();
  if (maxBytes !== undefined && (!Number.isSafeInteger(maxBytes) || maxBytes < 1)) throw new Error("invalid_original_byte_limit");
  if (storagePath.startsWith(R2_PREFIX)) {
    if (!r2Configured()) throw new Error("Stockage R2 non configuré.");
    return getR2Object(storagePath, signal, maxBytes);
  }
  const locator = blobLocator(storagePath);
  if (locator !== undefined) return readBlobOriginal(locator, signal, maxBytes);
  if (/^https?:\/\//i.test(storagePath)) {
    const response = await fetch(storagePath, { signal });
    if (!response.ok) throw new Error("Original distant indisponible.");
    if (maxBytes !== undefined) return bodyToBuffer(response.body, signal, maxBytes);
    return Buffer.from(await response.arrayBuffer());
  }
  if (maxBytes !== undefined) return bodyToBuffer(createReadStream(absoluteStoragePath(storagePath), { signal, end: maxBytes }), signal, maxBytes);
  return readFile(absoluteStoragePath(storagePath), { signal });
}

export async function localFileForPrivateOriginal(storagePath: string, signal?: AbortSignal): Promise<{ filePath: string; cleanup: () => Promise<void> }> {
  if (!isRemotePrivateStoragePath(storagePath)) {
    return { filePath: absoluteStoragePath(storagePath), cleanup: async () => undefined };
  }
  const data = await readPrivateOriginal(storagePath, signal);
  signal?.throwIfAborted();
  const dir = await mkdtemp(path.join(os.tmpdir(), "invoice-original-"));
  const filePath = path.join(dir, "original.pdf");
  await writeFile(filePath, data);
  return {
    filePath,
    cleanup: async () => {
      await rm(dir, { recursive: true, force: true });
    },
  };
}

function cancelBody(body: unknown): void {
  if (typeof body !== "object" || body === null || !("destroy" in body)) return;
  const destroy = (body as { destroy?: unknown }).destroy;
  if (typeof destroy === "function") (destroy as () => void).call(body);
}

function abortable<T>(promise: Promise<T>, signal?: AbortSignal, onAbort?: () => void): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    onAbort?.();
    void promise.catch(() => undefined);
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const abort = () => {
      onAbort?.();
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
}

/** Private source-proof objects use a separate, scoped namespace. These are
 * immutable receipt bytes, never ordinary overwriteable original uploads. */
export type PrivateReceiptScope = { establishmentId: string; documentId: string };
const RECEIPT_OBJECT_LIMIT = 30_000_000;
function receiptPrefix(scope: PrivateReceiptScope): string {
  if (![scope.establishmentId, scope.documentId].every(value => typeof value === "string" && value.length > 0 && value.length <= 200))
    throw new Error("invalid_receipt_scope");
  const digest = (value: string) => createHash("sha256").update(value).digest("hex");
  return `source-proof/${digest(scope.establishmentId)}/${digest(scope.documentId)}/`;
}
function receiptKey(scope: PrivateReceiptScope, locator: string): { key: string; remote: boolean } {
  const remote = locator.startsWith("r2:");
  const key = remote ? locator.slice(3) : locator;
  const prefix = receiptPrefix(scope);
  if (!key.startsWith(prefix) || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.bin$/.test(key.slice(prefix.length)))
    throw new Error("invalid_receipt_locator");
  return { key, remote };
}
export async function readPrivateReceiptObject(scope: PrivateReceiptScope, locator: string, maxBytes: number,
  signal?: AbortSignal): Promise<Buffer> {
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > RECEIPT_OBJECT_LIMIT) throw new Error("receipt_byte_limit");
  const { key, remote } = receiptKey(scope, locator);
  if (!remote) {
    if (r2Configured() || trimEnv("BLOB_READ_WRITE_TOKEN") || process.env.VERCEL) throw new Error("receipt_backend_mismatch");
    return bodyToBuffer(createReadStream(absoluteStoragePath(key), { signal, end: maxBytes }), signal, maxBytes);
  }
  if (!r2Configured()) throw new Error("receipt_backend_unavailable");
  const client = createR2Client();
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: trimEnv("R2_BUCKET"), Key: key }), { abortSignal: signal });
    if (result.ContentLength !== undefined && result.ContentLength > maxBytes) { cancelBody(result.Body); throw new Error("receipt_byte_limit"); }
    return await bodyToBuffer(result.Body, signal, maxBytes);
  } finally { client.destroy(); }
}
export async function createPrivateReceiptObject(scope: PrivateReceiptScope, objectId: string, bytes: Buffer,
  signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  if (!bytes.length || bytes.length > RECEIPT_OBJECT_LIMIT) throw new Error("receipt_byte_limit");
  const key = `${receiptPrefix(scope)}${objectId}.bin`;
  const remote = r2Configured();
  const locator = remote ? `r2:${key}` : key;
  receiptKey(scope, locator);
  if (!remote && (trimEnv("BLOB_READ_WRITE_TOKEN") || process.env.VERCEL)) throw new Error("immutable_receipt_backend_unavailable");
  try {
    if (remote) {
      const client = createR2Client();
      try { await client.send(new PutObjectCommand({ Bucket: trimEnv("R2_BUCKET"), Key: key, Body: bytes,
        ContentLength: bytes.length, ContentType: "application/octet-stream", IfNoneMatch: "*" }), { abortSignal: signal }); }
      finally { client.destroy(); }
    } else {
      const file = absoluteStoragePath(key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, bytes, { flag: "wx", mode: 0o600, signal });
    }
  } catch {
    // One uncertain-create verification, never an overwrite or retry.
    signal?.throwIfAborted();
    const existing = await readPrivateReceiptObject(scope, locator, bytes.length, signal);
    if (!existing.equals(bytes)) throw new Error("immutable_receipt_conflict");
  }
  return locator;
}
