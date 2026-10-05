import { access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createInitialLedger } from "@/lib/fixtures";

const getSession = vi.hoisted(() => vi.fn());
const loadLedger = vi.hoisted(() => vi.fn());
const persistLedger = vi.hoisted(() => vi.fn());
const loadLedgerRevision = vi.hoisted(() => vi.fn());
const persistLedgerIfAbsent = vi.hoisted(() => vi.fn());
const persistLedgerIfRevision = vi.hoisted(() => vi.fn());
const ensureEstablishmentForUser = vi.hoisted(() => vi.fn());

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

import { GET, POST } from "./route";

const establishmentId = "est_le_petit_saint_thomas";

beforeEach(() => {
  process.env.INVOICE_LEDGER_BACKEND = "postgres";
  process.env.INVOICE_TRACKER_STORAGE = path.join(os.tmpdir(), `invoice-ledger-route-${Date.now()}`);
  getSession.mockResolvedValue({ user: { id: "user-1" } });
  ensureEstablishmentForUser.mockResolvedValue(establishmentId);
  persistLedger.mockResolvedValue(undefined);
  loadLedger.mockImplementation(async () => ({
    ...createInitialLedger(),
    establishmentId,
    products: [{ id: "product-1", name: "Farine T65", unit: "kg", aliases: [], createdAt: "2026-01-01T00:00:00.000Z" }],
  }));
  loadLedgerRevision.mockImplementation(async () => ({ ledger: await loadLedger(), revision: 0 }));
  persistLedgerIfRevision.mockResolvedValue(true);
});

afterEach(() => {
  delete process.env.INVOICE_LEDGER_BACKEND;
  delete process.env.INVOICE_TRACKER_STORAGE;
  getSession.mockReset();
  loadLedger.mockReset();
  persistLedger.mockReset();
  loadLedgerRevision.mockReset();
  persistLedgerIfAbsent.mockReset();
  persistLedgerIfRevision.mockReset();
  ensureEstablishmentForUser.mockReset();
});

describe("GET/POST /api/ledger (PostgreSQL)", () => {
  test("lit le ledger de session sans mkdir local", async () => {
    const storage = process.env.INVOICE_TRACKER_STORAGE as string;
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json() as { establishmentId: string; products: unknown[] };
    expect(body.establishmentId).toBe(establishmentId);
    expect(body.products).toHaveLength(1);
    expect(ensureEstablishmentForUser).toHaveBeenCalledWith("user-1");
    await expect(access(storage)).rejects.toMatchObject({ code: "ENOENT" });
  });

  test("persiste une action via PostgreSQL", async () => {
    const storage = process.env.INVOICE_TRACKER_STORAGE as string;
    const response = await POST(new Request("http://localhost:3000/api/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "set-stock", productId: "product-1", quantity: 4 }),
    }));
    expect(response.status).toBe(200);
    expect(persistLedgerIfRevision).toHaveBeenCalledWith(
      expect.objectContaining({
        establishmentId,
        stocks: [expect.objectContaining({ productId: "product-1", quantity: 4 })],
      }),
      establishmentId,
      0,
    );
    await expect(access(storage)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
