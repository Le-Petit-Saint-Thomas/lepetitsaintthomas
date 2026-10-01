import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
const s3Configs: unknown[] = vi.hoisted(() => []);
const blobPut = vi.hoisted(() => vi.fn());
const blobGet = vi.hoisted(() => vi.fn());

vi.mock("@vercel/blob", () => ({ put: blobPut, get: blobGet }));

vi.mock("@aws-sdk/client-s3", () => {
  class PutObjectCommand {
    readonly input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }
  class GetObjectCommand {
    readonly input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }
  class S3Client {
    readonly config: unknown;
    constructor(config: unknown) {
      this.config = config;
      s3Configs.push(config);
    }
    send = send;
    destroy(): void {}
  }
  return { S3Client, PutObjectCommand, GetObjectCommand };
});

import { contentHash, storeDocument } from "./store";
import { isRemotePrivateStoragePath, localFileForPrivateOriginal, readPrivateOriginal, storePrivateOriginal } from "./private-storage";

let storage: string | undefined;

function setR2Env(): void {
  process.env.R2_ACCOUNT_ID = "acct_test";
  process.env.R2_ACCESS_KEY_ID = "akid_test";
  process.env.R2_SECRET_ACCESS_KEY = "secret_test";
  process.env.R2_BUCKET = "invoice-originals";
}

function clearR2Env(): void {
  delete process.env.R2_ACCOUNT_ID;
  delete process.env.R2_ACCESS_KEY_ID;
  delete process.env.R2_SECRET_ACCESS_KEY;
  delete process.env.R2_BUCKET;
  delete process.env.R2_ENDPOINT;
  delete process.env.R2_PUBLIC_BASE_URL;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VERCEL;
}

afterEach(async () => {
  if (storage) await rm(storage, { recursive: true, force: true });
  storage = undefined;
  delete process.env.INVOICE_TRACKER_STORAGE;
  clearR2Env();
  s3Configs.length = 0;
  send.mockReset();
  blobPut.mockReset();
  blobGet.mockReset();
  vi.unstubAllGlobals();
});

describe("stockage privé R2", () => {
  test("préfère R2 et pose un objet privé invoice-docs/{hash}.pdf sans ACL", async () => {
    setR2Env();
    process.env.BLOB_READ_WRITE_TOKEN = "blob-should-not-win";
    send.mockResolvedValue({});
    const data = Buffer.from("%PDF-1.4 r2-original");
    const hash = contentHash(data);

    const stored = await storePrivateOriginal(data, hash, "Facture Fournisseur.pdf");

    expect(stored).toEqual({ backend: "r2", storagePath: `r2:invoice-docs/${hash}.pdf` });
    expect(send).toHaveBeenCalledTimes(1);
    const command = send.mock.calls[0]?.[0] as { input: Record<string, unknown> };
    expect(command.input).toMatchObject({
      Bucket: "invoice-originals",
      Key: `invoice-docs/${hash}.pdf`,
      Body: data,
      ContentType: "application/pdf",
    });
    expect(command.input).not.toHaveProperty("ACL");
    expect(blobPut).not.toHaveBeenCalled();
    expect(s3Configs[0]).toMatchObject({
      region: "auto",
      endpoint: "https://acct_test.r2.cloudflarestorage.com",
      credentials: { accessKeyId: "akid_test", secretAccessKey: "secret_test" },
    });
  });

  test("lit un original R2 via GetObject sans mkdir local", async () => {
    const missing = path.join(os.tmpdir(), `invoice-r2-missing-${Date.now()}`);
    process.env.INVOICE_TRACKER_STORAGE = missing;
    setR2Env();
    const data = Buffer.from("%PDF-1.4 remote-bytes");
    const hash = contentHash(data);
    send.mockImplementation(async (command: { input: { Key?: string } }) => {
      if (command.input.Key === `invoice-docs/${hash}.pdf`) {
        return { Body: { transformToByteArray: async () => Uint8Array.from(data) } };
      }
      throw new Error(`unexpected key ${command.input.Key}`);
    });

    const stored = await storePrivateOriginal(data, hash, "facture.pdf");
    const read = await readPrivateOriginal(stored.storagePath);

    expect(read.equals(data)).toBe(true);
    await expect(access(missing)).rejects.toMatchObject({ code: "ENOENT" });
  });

  test("borne le flux R2 sans utiliser transformToByteArray", async () => {
    setR2Env();
    const transformToByteArray = vi.fn(); const destroy = vi.fn();
    let closed = false;
    send.mockResolvedValue({ Body: { transformToByteArray, destroy, async *[Symbol.asyncIterator]() {
      try { yield Buffer.alloc(4); yield Buffer.alloc(4); throw new Error("must not continue"); }
      finally { closed = true; }
    } } });
    await expect(readPrivateOriginal("r2:invoice-docs/bounded.pdf", undefined, 5)).rejects.toThrow("original_byte_limit");
    expect(transformToByteArray).not.toHaveBeenCalled(); expect(destroy).toHaveBeenCalled(); expect(closed).toBe(true);
  });

  test("borne aussi les originaux HTTP et locaux avant matérialisation complète", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(new Uint8Array(8))));
    await expect(readPrivateOriginal("https://private.example/synthetic.pdf", undefined, 5)).rejects.toThrow("original_byte_limit");
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-bounded-original-")); process.env.INVOICE_TRACKER_STORAGE = storage;
    const bytes = Buffer.from("%PDF-synthetic");
    const local = await storePrivateOriginal(bytes, contentHash(bytes), "synthetic.pdf");
    await expect(readPrivateOriginal(local.storagePath, undefined, 5)).rejects.toThrow("original_byte_limit");
    expect(await readPrivateOriginal(local.storagePath, undefined, bytes.length)).toEqual(bytes);
  });

  test("matérialise un original R2 dans un fichier temporaire, pas le volume local", async () => {
    const missing = path.join(os.tmpdir(), `invoice-r2-materialize-${Date.now()}`);
    process.env.INVOICE_TRACKER_STORAGE = missing;
    setR2Env();
    const data = Buffer.from("%PDF-1.4 tmp-bytes");
    const hash = contentHash(data);
    send.mockImplementation(async () => ({
      Body: { transformToByteArray: async () => Uint8Array.from(data) },
    }));

    const { filePath, cleanup } = await localFileForPrivateOriginal(`r2:invoice-docs/${hash}.pdf`);
    try {
      expect(await readFile(filePath)).toEqual(data);
      expect(filePath.startsWith(os.tmpdir())).toBe(true);
      expect(filePath.includes(missing)).toBe(false);
      await expect(access(missing)).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await cleanup();
    }
  });

  test("interrompt l'écriture R2 à l'échéance", async () => {
    setR2Env();
    const controller = new AbortController();
    send.mockImplementation((_command: unknown, options: { abortSignal?: AbortSignal }) => new Promise((_resolve, reject) => {
      options.abortSignal?.addEventListener("abort", () => reject(options.abortSignal?.reason), { once: true });
    }));
    const data = Buffer.from("%PDF-1.4 slow-upload");
    const pending = storePrivateOriginal(data, contentHash(data), "facture.pdf", controller.signal);
    controller.abort(new Error("deadline upload"));

    await expect(pending).rejects.toThrow("deadline upload");
    expect(send.mock.calls[0]?.[1]).toMatchObject({ abortSignal: controller.signal });
  });

  test("interrompt la lecture R2 à l'échéance", async () => {
    setR2Env();
    const controller = new AbortController();
    send.mockImplementation((_command: unknown, options: { abortSignal?: AbortSignal }) => new Promise((_resolve, reject) => {
      options.abortSignal?.addEventListener("abort", () => reject(options.abortSignal?.reason), { once: true });
    }));
    const pending = readPrivateOriginal("r2:invoice-docs/slow.pdf", controller.signal);
    controller.abort(new Error("deadline download"));

    await expect(pending).rejects.toThrow("deadline download");
    expect(send.mock.calls[0]?.[1]).toMatchObject({ abortSignal: controller.signal });
  });

  test("sans configuration R2, conserve le stockage fichier local", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-fs-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const data = Buffer.from("%PDF-1.4 local-bytes");
    const hash = contentHash(data);

    const stored = await storePrivateOriginal(data, hash, "local.pdf");

    expect(stored.backend).toBe("fs");
    expect(stored.storagePath).toBe(`documents/${hash}.pdf`);
    expect(send).not.toHaveBeenCalled();
    expect(blobPut).not.toHaveBeenCalled();
    expect(await readFile(path.join(storage, stored.storagePath))).toEqual(data);
    expect(await readPrivateOriginal(stored.storagePath)).toEqual(data);
    expect(await storeDocument(data, hash, "local.pdf")).toBe(stored.storagePath);
  });

  test("en production Vercel, refuse le disque local si R2 n'est pas configuré", async () => {
    process.env.VERCEL = "1";
    const data = Buffer.from("%PDF-1.4 vercel");
    await expect(storePrivateOriginal(data, contentHash(data), "prod.pdf")).rejects.toThrow(/R2_/);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("stockage privé Blob optionnel", () => {
  const token = "synthetic-blob-token";
  const bytes = Buffer.from("%PDF-1.4 synthetic-blob");
  const hash = contentHash(bytes);
  const pathname = `invoice-docs/${hash}.bin`;
  const url = `https://synthetic.private.blob.vercel-storage.com/${pathname}`;

  function mockRead(data = bytes): void {
    blobGet.mockImplementation(async () => ({
      statusCode: 200,
      stream: new Response(Uint8Array.from(data)).body,
      blob: { size: data.length },
    }));
  }

  test("écrit en privé et relit le locator Blob sans toucher au stockage local", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    process.env.VERCEL = "1";
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-blob-"));
    const missing = path.join(storage, "never-created");
    process.env.INVOICE_TRACKER_STORAGE = missing;
    const signal = new AbortController().signal;
    blobPut.mockResolvedValue({ pathname, url });
    mockRead();

    const stored = await storePrivateOriginal(bytes, hash, "Private Supplier.pdf", signal);

    expect(stored).toEqual({ backend: "blob", storagePath: `blob:${pathname}` });
    expect(blobPut).toHaveBeenCalledWith(pathname, bytes, {
      access: "private", token, addRandomSuffix: false, abortSignal: signal,
    });
    expect(await readPrivateOriginal(stored.storagePath, signal)).toEqual(bytes);
    expect(blobGet).toHaveBeenCalledWith(pathname, { access: "private", token, abortSignal: signal });
    expect(send).not.toHaveBeenCalled();
    await expect(access(missing)).rejects.toMatchObject({ code: "ENOENT" });
  });

  test.each([pathname, url])("relit un ancien locator %s via le SDK authentifié", async (locator) => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    // Changing the preferred write backend must not strand existing Blob originals.
    setR2Env();
    mockRead();
    expect(isRemotePrivateStoragePath(locator)).toBe(true);
    expect(await readPrivateOriginal(locator)).toEqual(bytes);
    expect(blobGet).toHaveBeenCalledWith(locator, { access: "private", token, abortSignal: undefined });
    expect(send).not.toHaveBeenCalled();
  });

  test("matérialise et nettoie un ancien pathname Blob comme un original distant", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    mockRead();
    const { filePath, cleanup } = await localFileForPrivateOriginal(pathname);
    try {
      expect(await readFile(filePath)).toEqual(bytes);
    } finally {
      await cleanup();
    }
    await expect(access(filePath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  test("refuse un original Blob sans token et un locator préfixé invalide", async () => {
    await expect(readPrivateOriginal(`blob:${pathname}`)).rejects.toThrow("Blob non configuré");
    process.env.BLOB_READ_WRITE_TOKEN = token;
    await expect(readPrivateOriginal("blob:../../private.bin")).rejects.toThrow("Blob invalide");
    expect(blobGet).not.toHaveBeenCalled();
  });

  test("ne transmet pas le token Blob à une URL HTTP externe", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    const fetch = vi.fn().mockResolvedValue(new Response(Uint8Array.from(bytes)));
    vi.stubGlobal("fetch", fetch);
    const external = "https://synthetic.private.blob.vercel-storage.com.attacker.example/document.bin";
    expect(await readPrivateOriginal(external)).toEqual(bytes);
    expect(blobGet).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith(external, { signal: undefined });
  });

  test.each([null, { statusCode: 304, stream: null }])("refuse un résultat Blob sans original", async (result) => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    blobGet.mockResolvedValue(result);
    await expect(readPrivateOriginal(`blob:${pathname}`)).rejects.toThrow("Original Blob indisponible");
  });

  test("propage l'échec de lecture sans basculer sur un fichier local", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    blobGet.mockRejectedValue(new Error("synthetic download failure"));
    await expect(readPrivateOriginal(`blob:${pathname}`)).rejects.toThrow("synthetic download failure");
  });

  test("refuse un échec d'écriture Blob sur Vercel sans archive temporaire", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    process.env.VERCEL = "1";
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-blob-failure-"));
    const missing = path.join(storage, "never-created");
    process.env.INVOICE_TRACKER_STORAGE = missing;
    blobPut.mockRejectedValue(new Error("synthetic upload failure"));
    await expect(storePrivateOriginal(bytes, hash, "synthetic.pdf")).rejects.toThrow("BLOB_READ_WRITE_TOKEN");
    await expect(access(missing)).rejects.toMatchObject({ code: "ENOENT" });
  });

  test("conserve le secours fichier en local si Blob échoue", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-blob-local-fallback-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    blobPut.mockRejectedValue(new Error("synthetic upload failure"));
    const stored = await storePrivateOriginal(bytes, hash, "synthetic.pdf");
    expect(stored.backend).toBe("fs");
    expect(await readPrivateOriginal(stored.storagePath)).toEqual(bytes);
  });

  test("ne contourne pas un échec R2 via Blob", async () => {
    setR2Env();
    process.env.BLOB_READ_WRITE_TOKEN = token;
    send.mockRejectedValue(new Error("synthetic R2 failure"));
    await expect(storePrivateOriginal(bytes, hash, "synthetic.pdf")).rejects.toMatchObject({
      message: "Impossible d’enregistrer l’original sur R2.",
      cause: expect.objectContaining({ message: "synthetic R2 failure" }),
    });
    expect(blobPut).not.toHaveBeenCalled();
  });

  test("borne le flux Blob même sans taille annoncée et annule la lecture", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    const cancel = vi.fn();
    blobGet.mockResolvedValue({ statusCode: 200, blob: { size: 0 }, stream: new ReadableStream({
      pull(controller) { controller.enqueue(new Uint8Array(8)); },
      cancel,
    }) });
    await expect(readPrivateOriginal(`blob:${pathname}`, undefined, 5)).rejects.toThrow("original_byte_limit");
    expect(cancel).toHaveBeenCalled();
  });

  test("rejette une taille annoncée trop grande avant de lire le flux", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    const cancel = vi.fn();
    blobGet.mockResolvedValue({ statusCode: 200, blob: { size: 100 }, stream: new ReadableStream({ cancel }) });
    await expect(readPrivateOriginal(`blob:${pathname}`, undefined, 5)).rejects.toThrow("original_byte_limit");
    expect(cancel).toHaveBeenCalled();
  });

  test("interrompt l'écriture Blob sans déclencher le secours fichier", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    const controller = new AbortController();
    blobPut.mockImplementation(async (_pathname, _body, options) => {
      expect(options.abortSignal).toBe(controller.signal);
      controller.abort(new Error("deadline Blob upload"));
      throw controller.signal.reason;
    });
    await expect(storePrivateOriginal(bytes, hash, "synthetic.pdf", controller.signal)).rejects.toThrow("deadline Blob upload");
  });

  test("interrompt un flux Blob bloqué et propage le signal au SDK", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = token;
    const controller = new AbortController();
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      pull() { controller.abort(new Error("deadline Blob stream")); },
      cancel,
    }, { highWaterMark: 0 });
    blobGet.mockResolvedValue({ statusCode: 200, blob: { size: 0 }, stream });
    await expect(readPrivateOriginal(`blob:${pathname}`, controller.signal)).rejects.toThrow("deadline Blob stream");
    expect(blobGet).toHaveBeenCalledWith(pathname, { access: "private", token, abortSignal: controller.signal });
    expect(cancel).toHaveBeenCalled();
  });
});

describe("immutable source-proof objects", () => {
  test("exclusive local creation cannot replace existing receipt bytes and reads enforce tenant scope", async () => {
    clearR2Env();
    storage = await mkdtemp(path.join(os.tmpdir(), "v3-receipt-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const api = await import("./private-storage");
    expect(typeof api.createPrivateReceiptObject).toBe("function");
    const scope = { establishmentId: "tenant-one", documentId: "document-one" };
    const key = "00000000-0000-4000-8000-000000000001";
    const locator = await api.createPrivateReceiptObject(scope, key, Buffer.from("original"));
    expect(await api.readPrivateReceiptObject(scope, locator, 8)).toEqual(Buffer.from("original"));
    expect(await api.createPrivateReceiptObject(scope, key, Buffer.from("original"))).toBe(locator);
    await expect(api.createPrivateReceiptObject(scope, key, Buffer.from("changed"))).rejects.toThrow();
    await expect(api.readPrivateReceiptObject({ ...scope, establishmentId: "tenant-two" }, locator, 8)).rejects.toThrow();
    await expect(api.readPrivateReceiptObject(scope, locator, 7)).rejects.toThrow();
  });
  test("R2 receipt puts are conditional and Blob never silently falls back to local receipts", async () => {
    setR2Env();
    send.mockResolvedValue({});
    const api = await import("./private-storage");
    expect(typeof api.createPrivateReceiptObject).toBe("function");
    await api.createPrivateReceiptObject({ establishmentId: "tenant", documentId: "doc" }, "00000000-0000-4000-8000-000000000002", Buffer.from("receipt"));
    expect(send.mock.calls[0]?.[0].input).toMatchObject({ IfNoneMatch: "*", ContentType: "application/octet-stream" });
    clearR2Env();
    process.env.BLOB_READ_WRITE_TOKEN = "synthetic-unsupported-immutable-backend";
    await expect(api.createPrivateReceiptObject({ establishmentId: "tenant", documentId: "doc" }, "00000000-0000-4000-8000-000000000003", Buffer.from("receipt"))).rejects.toThrow();
  });
});
