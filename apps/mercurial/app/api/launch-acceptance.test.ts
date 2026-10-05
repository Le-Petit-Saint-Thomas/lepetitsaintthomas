import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import * as XLSX from "xlsx";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Ledger } from "@/lib/types";

const db = vi.hoisted(() => ({ records: new Map<string, { revision: number; ledger: Ledger }>(), session: vi.fn() }));
vi.mock("@lpst/mercurial-auth/server", () => ({ getSession: db.session }));
vi.mock("@/lib/pg-ledger", () => ({
  LEDGER_ROW_ABSENT: -1,
  ensureEstablishmentForUser: async (userId: string) => `est-${userId}`,
  loadLedgerRecord: async (id: string) => structuredClone(db.records.get(id) ?? null),
  createLedgerRecord: async (ledger: Ledger, id: string) => {
    if (db.records.has(id)) return false;
    db.records.set(id, { revision: 0, ledger: structuredClone(ledger) }); return true;
  },
  persistLedgerIfRevision: async (ledger: Ledger, id: string, expected: number) => {
    if (db.records.get(id)?.revision !== expected) return false;
    db.records.set(id, { revision: expected + 1, ledger: structuredClone(ledger) }); return true;
  },
}));
import { setTypeSafeClientForTests } from "@/lib/ai/typesafe";
import { mockTypeSafeClient } from "@/lib/ai/test-fixtures";
import { syntheticInvoice, syntheticPdf } from "@/lib/testing/synthetic-pdf";
import { contentHash, mutateLedger, readLedgerForWrite } from "@/lib/store";
import { validatedPriceHistory } from "@/lib/pricing";
import { POST as upload } from "./import/upload/route";
import { POST as mutate } from "./ledger/route";
import { GET as original } from "./documents/[id]/original/route";
import { GET as exportInventory } from "./export/route";

let storage: string;
let logs: string[];
function syntheticJev(packaging = .99, beforeAnswer?: () => Promise<void>) {
  return mockTypeSafeClient(async ({ questions }) => {
    await beforeAnswer?.();
    const answers: Record<string, unknown> = {};
    for (const [id, question] of Object.entries(questions)) {
      answers[id] = question.type === "choice"
        ? { type: "choice", choice: id === "document_kind" ? "invoice" : "none", confidence: .99 }
        : { type: "noul", noul: id === "packaging_sufficient" ? packaging : .99 };
    }
    return { model: "jev-latest", answers };
  });
}
async function sendPdf(bytes: Buffer) {
  const form = new FormData();
  form.append("files", new File([Uint8Array.from(bytes)], "synthetic-private-name.pdf", { type: "application/pdf" }));
  const response = await upload(new Request("http://localhost:3000/api/import/upload", { method: "POST", body: form }));
  expect(response.status).toBe(200);
  return (await response.json()).results[0] as { status: string; documentId: string };
}
function action(body: Record<string, unknown>) {
  return mutate(new Request("http://localhost:3000/api/ledger", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }));
}
beforeEach(async () => {
  storage = await mkdtemp(path.join(os.tmpdir(), "invoice-launch-acceptance-"));
  vi.stubEnv("INVOICE_TRACKER_STORAGE", storage);
  vi.stubEnv("INVOICE_LEDGER_BACKEND", "postgres");
  vi.stubEnv("PATH", ""); // Model the container: no Poppler/Tesseract; the real JS subprocess remains available.
  for (const key of ["VERCEL", "R2_ACCOUNT_ID", "R2_ENDPOINT", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "BLOB_READ_WRITE_TOKEN"]) vi.stubEnv(key, "");
  db.records.clear(); db.session.mockResolvedValue({ user: { id: "operator-a" } });
  setTypeSafeClientForTests(syntheticJev());
  logs = [];
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((line) => { logs.push(String(line)); });
});
afterEach(async () => {
  setTypeSafeClientForTests(undefined);
  vi.unstubAllEnvs(); vi.restoreAllMocks();
  await rm(storage, { recursive: true, force: true });
});

describe("synthetic operator acceptance (real routes, PDF reader, parser and ledger; mocked auth/DB/SDK transport)", () => {
  test("text PDF, duplicate, private original after process restart and tenant isolation", async () => {
    const bytes = syntheticInvoice();
    const imported = await sendPdf(bytes);
    expect(imported.status).toBe("imported");
    const ledger = await readLedgerForWrite("operator-a");
    expect(ledger.documents).toHaveLength(1);
    expect(ledger.lines).toHaveLength(1);
    expect(ledger.lines[0]).toMatchObject({ normalizedUnitPriceHT: 6, normalizedUnit: "kg" });
    expect(validatedPriceHistory(ledger)).toHaveLength(1);
    expect(ledger.stocks).toEqual([]);
    expect((await sendPdf(bytes)).status).toBe("duplicate");
    expect((await readLedgerForWrite("operator-a")).documents).toHaveLength(1);
    const response = await original(new Request("http://localhost:3000/original"), { params: Promise.resolve({ id: imported.documentId }) });
    expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
    // A new Node process has no importer/store caches; read the durable locator.
    const script = 'const mod = await import("./lib/private-storage.ts"); const { readPrivateOriginal } = mod.default ?? mod; const { createHash } = await import("node:crypto"); const bytes = await readPrivateOriginal(process.argv[1]); process.stdout.write(createHash("sha256").update(bytes).digest("hex"));';
    const restarted = await promisify(execFile)(process.execPath, ["--conditions=react-server", "--import", "tsx", "--input-type=module", "-e", script, ledger.documents[0].storagePath], { cwd: process.cwd(), env: process.env });
    expect(restarted.stdout).toBe(contentHash(bytes));
    db.session.mockResolvedValue({ user: { id: "operator-b" } });
    expect((await original(new Request("http://localhost:3000/original"), { params: Promise.resolve({ id: imported.documentId }) })).status).toBe(404);
    db.session.mockResolvedValue(null);
    expect((await original(new Request("http://localhost:3000/original"), { params: Promise.resolve({ id: imported.documentId }) })).status).toBe(401);
    expect(logs.join("\n")).not.toMatch(/synthetic-private-name|Fournisseur Synthetique|Farine|%PDF/);
    expect(logs.map((line) => JSON.parse(line)).some((record) => record.event === "authorization.denied")).toBe(true);
  });

  test("image-only scan and corrupt extraction retain the original with no admitted price", async () => {
    for (const [bytes, state] of [
      [syntheticPdf([], true), "empty"],
      [Buffer.from("%PDF-1.4\nforced corrupt extraction failure\n%%EOF"), "corrupt"],
    ] as const) {
      const result = await sendPdf(bytes);
      expect(result.status).toBe("failed");
      const ledger = await readLedgerForWrite("operator-a");
      const document = ledger.documents.find((d) => d.id === result.documentId)!;
      expect(document.status).toBe("failed");
      expect(document.extractionState).toBe(state);
      expect(document.error).toMatch(/OCR indisponible|Extraction PDF impossible|PDF/);
      expect(ledger.lines).toHaveLength(0);
      expect(ledger.products).toHaveLength(0);
      const response = await original(new Request("http://localhost:3000/original"), { params: Promise.resolve({ id: result.documentId }) });
      expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
    }
    expect(logs.join("\n")).toContain("OCR_UNAVAILABLE");
  });

  test("ambiguous packaging remains review and cannot contribute a price", async () => {
    setTypeSafeClientForTests(syntheticJev(.1));
    const result = await sendPdf(syntheticInvoice("AMBIGUOUS"));
    const ledger = await readLedgerForWrite("operator-a");
    expect(ledger.documents.find((d) => d.id === result.documentId)?.status).toBe("review");
    expect(ledger.lines[0].status).toBe("review");
    expect(validatedPriceHistory(ledger)).toHaveLength(0);
    expect(ledger.stocks).toEqual([]);
  });

  test("inventory saved during extraction survives, distinguishes blank/zero and exports the recorded closure", async () => {
    await mutateLedger("operator-a", (ledger) => {
      ledger.products = ["blank", "zero", "positive"].map((id) => ({ id, name: id, unit: "kg" as const, aliases: [], createdAt: "2026-01-01" }));
      return { result: undefined };
    });
    let entered!: () => void, release!: () => void;
    const waiting = new Promise<void>((resolve) => { entered = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    setTypeSafeClientForTests(syntheticJev(.99, async () => { entered(); await gate; }));
    const importing = sendPdf(syntheticInvoice("CONCURRENT"));
    await waiting;
    const saved = await action({ type: "save-snapshot", quantities: { blank: null, zero: 0, positive: 3 }, close: true });
    expect(saved.status).toBe(200);
    release(); await importing;
    const ledger = await readLedgerForWrite("operator-a");
    expect(ledger.documents).toHaveLength(1);
    const closed = ledger.snapshots[0];
    expect(closed.closed).toBe(true);
    expect(closed.lines.map((line) => line.quantity)).toEqual([null, 0, 3]);
    await action({ type: "set-stock", productId: "positive", quantity: 20 });
    const exported = await exportInventory(new Request(`http://localhost:3000/api/export?kind=inventory&snapshot=${closed.id}`));
    const sheet = XLSX.read(Buffer.from(await exported.arrayBuffer()), { type: "buffer" }).Sheets.Inventaire;
    expect(sheet.C2?.v ?? "").toBe(""); expect(sheet.C3.v).toBe(0); expect(sheet.C4.v).toBe(3);
    expect((await action({ type: "reopen-snapshot", snapshotId: closed.id })).status).toBe(200);
    const reopened = await readLedgerForWrite("operator-a");
    expect(reopened.snapshots.find((s) => s.id === closed.id)).toEqual(closed);
    expect(reopened.snapshots[0].reopenedFrom).toBe(closed.id);
  });
});
