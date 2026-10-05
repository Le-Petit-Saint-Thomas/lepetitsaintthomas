import { access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createInitialLedger } from "@/lib/fixtures";
import type { InvoiceDocument, InvoiceLine } from "@/lib/types";

const getSession = vi.hoisted(() => vi.fn());
const loadLedger = vi.hoisted(() => vi.fn());
const persistLedger = vi.hoisted(() => vi.fn());
const loadLedgerRevision = vi.hoisted(() => vi.fn());
const persistLedgerIfAbsent = vi.hoisted(() => vi.fn());
const persistLedgerIfRevision = vi.hoisted(() => vi.fn());
const ensureEstablishmentForUser = vi.hoisted(() => vi.fn());
const matchProductWithTypeSafe = vi.hoisted(() => vi.fn());

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("@/lib/pg-ledger", () => ({
  LEDGER_ROW_ABSENT: -1,
  loadLedger,
  persistLedger,
  loadLedgerRecord: loadLedgerRevision,
  createLedgerRecord: persistLedgerIfAbsent,
  persistLedgerIfRevision,
  ensureEstablishmentForUser,
  postgresLedgerEnabled: () => process.env.INVOICE_LEDGER_BACKEND === "postgres",
}));
vi.mock("@/lib/ai/typesafe", () => ({
  matchProductWithTypeSafe: (...args: unknown[]) => matchProductWithTypeSafe(...args),
}));

import { POST } from "./route";

const establishmentId = "est_le_petit_saint_thomas";

function pricedLine(overrides: Partial<InvoiceLine> = {}): InvoiceLine {
  return {
    id: "line-1",
    documentId: "doc-1",
    originalDescription: "Courgette | 2 | 1 kg | kg | 2,10 | 4,20",
    quantity: 2,
    printedUnit: "kg",
    unitPriceHT: 2.1,
    totalHT: 4.2,
    normalizedUnit: "kg",
    normalizedUnitPriceHT: 2.1,
    normalizedQuantity: 2,
    invoiceDate: "2026-09-01",
    evidence: { text: "Courgette", source: "ocr" },
    status: "review",
    ...overrides,
  };
}

const invoice: InvoiceDocument = {
  id: "doc-1",
  contentHash: "hash",
  filename: "facture.pdf",
  storagePath: "documents/hash.pdf",
  source: "mailbox",
  kind: "invoice",
  status: "review",
  lineIds: ["line-1"],
  importedAt: "2026-09-21T00:00:00.000Z",
};

beforeEach(() => {
  process.env.INVOICE_LEDGER_BACKEND = "postgres";
  process.env.INVOICE_TRACKER_STORAGE = path.join(os.tmpdir(), `invoice-match-route-${Date.now()}`);
  process.env.TYPESAFE_API_KEY = "synthetic-key";
  getSession.mockResolvedValue({ user: { id: "user-1" } });
  ensureEstablishmentForUser.mockResolvedValue(establishmentId);
  persistLedger.mockResolvedValue(undefined);
  matchProductWithTypeSafe.mockResolvedValue({});
  loadLedger.mockImplementation(async () => ({
    ...createInitialLedger(),
    establishmentId,
    stocks: [{ productId: "product-keep", quantity: 9, version: 1, updatedAt: "2026-09-01T00:00:00.000Z" }],
    documents: [invoice],
    lines: [pricedLine()],
  }));
  loadLedgerRevision.mockImplementation(async () => ({ ledger: await loadLedger(), revision: 0 }));
  persistLedgerIfRevision.mockResolvedValue(true);
});

afterEach(() => {
  delete process.env.INVOICE_LEDGER_BACKEND;
  delete process.env.INVOICE_TRACKER_STORAGE;
  delete process.env.TYPESAFE_API_KEY;
  getSession.mockReset();
  loadLedger.mockReset();
  persistLedger.mockReset();
  loadLedgerRevision.mockReset();
  persistLedgerIfAbsent.mockReset();
  persistLedgerIfRevision.mockReset();
  ensureEstablishmentForUser.mockReset();
  matchProductWithTypeSafe.mockReset();
});

describe("POST /api/ledger/match", () => {
  test("refuse sans session", async () => {
    getSession.mockResolvedValue(null);
    const response = await POST();
    expect(response.status).toBe(401);
    expect(persistLedger).not.toHaveBeenCalled();
  });

  test("préserve une revue et le catalogue sans mkdir local ni mutation de stock", async () => {
    const storage = process.env.INVOICE_TRACKER_STORAGE as string;
    const response = await POST();
    expect(response.status).toBe(200);
    const body = await response.json() as { matched: number; created: number; confirmed: number; remaining: number; stocks?: unknown };
    expect(body.created).toBe(0);
    expect(body.confirmed).toBe(0);
    expect(body.remaining).toBe(1);
    expect(body.stocks).toBeUndefined();
    expect(ensureEstablishmentForUser).toHaveBeenCalledWith("user-1");
    expect(persistLedgerIfRevision).toHaveBeenCalledWith(
      expect.objectContaining({
        establishmentId,
        stocks: [expect.objectContaining({ productId: "product-keep", quantity: 9, version: 1 })],
        products: [],
        lines: [expect.objectContaining({ status: "review" })],
      }),
      establishmentId,
      0,
    );
    await expect(access(storage)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
