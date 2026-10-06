import { createHash } from "node:crypto";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
const s3Configs: unknown[] = vi.hoisted(() => []);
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

const contentHash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
import { readPrivateOriginal, storePrivateOriginal } from "./private-storage";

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
  delete process.env.VERCEL;
}

afterEach(async () => {
  if (storage) await rm(storage, { recursive: true, force: true });
  storage = undefined;
  delete process.env.MERCURIAL_RECEIPT_STORAGE;
  clearR2Env();
  s3Configs.length = 0;
  send.mockReset();
  vi.unstubAllGlobals();
});

describe("stockage privé R2", () => {
  test("requires private R2 for every new original", async () => {
    clearR2Env();
    const bytes = Buffer.from("%PDF-1.4 synthetic");
    await expect(storePrivateOriginal(bytes, contentHash(bytes), "synthetic.pdf")).rejects.toThrow(/R2/);
  });

  test("rejects HTTP originals without making a remote request", async () => {
    const fetcher = vi.fn(async () => new Response("private"));
    vi.stubGlobal("fetch", fetcher);
    await expect(readPrivateOriginal("https://private.example/synthetic.pdf")).rejects.toThrow(/R2/);
    expect(fetcher).not.toHaveBeenCalled();
  });
  test("préfère R2 et pose un objet privé invoice-docs/{hash}.pdf sans ACL", async () => {
    setR2Env();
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
    expect(s3Configs[0]).toMatchObject({
      region: "auto",
      endpoint: "https://acct_test.r2.cloudflarestorage.com",
      credentials: { accessKeyId: "akid_test", secretAccessKey: "secret_test" },
    });
  });

  test("lit un original R2 via GetObject sans mkdir local", async () => {
    const missing = path.join(os.tmpdir(), `invoice-r2-missing-${Date.now()}`);
    process.env.MERCURIAL_RECEIPT_STORAGE = missing;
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

});

describe("immutable source-proof objects", () => {
  test("exclusive local creation cannot replace existing receipt bytes and reads enforce tenant scope", async () => {
    clearR2Env();
    storage = await mkdtemp(path.join(os.tmpdir(), "v3-receipt-"));
    process.env.MERCURIAL_RECEIPT_STORAGE = storage;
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
  test("R2 receipt puts are conditional and local receipt storage failures stay visible", async () => {
    setR2Env();
    send.mockResolvedValue({});
    const api = await import("./private-storage");
    expect(typeof api.createPrivateReceiptObject).toBe("function");
    await api.createPrivateReceiptObject({ establishmentId: "tenant", documentId: "doc" }, "00000000-0000-4000-8000-000000000002", Buffer.from("receipt"));
    expect(send.mock.calls[0]?.[0].input).toMatchObject({ IfNoneMatch: "*", ContentType: "application/octet-stream" });
    clearR2Env();
    storage = await mkdtemp(path.join(os.tmpdir(), "receipt-storage-failure-"));
    const blocked = path.join(storage, "regular-file");
    await writeFile(blocked, "blocked");
    process.env.MERCURIAL_RECEIPT_STORAGE = blocked;
    await expect(api.createPrivateReceiptObject({ establishmentId: "tenant", documentId: "doc" }, "00000000-0000-4000-8000-000000000003", Buffer.from("receipt"))).rejects.toThrow();
  });
});
