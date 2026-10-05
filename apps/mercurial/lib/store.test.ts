import { access, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const loadLedgerRecord = vi.hoisted(() => vi.fn());
const persistLedger = vi.hoisted(() => vi.fn());
const createLedgerRecord = vi.hoisted(() => vi.fn());
const persistLedgerIfRevision = vi.hoisted(() => vi.fn());
const ensureEstablishmentForUser = vi.hoisted(() => vi.fn());

vi.mock("./pg-ledger", () => ({
  loadLedgerRecord,
  persistLedger,
  createLedgerRecord,
  persistLedgerIfRevision,
  ensureEstablishmentForUser,
  LEDGER_ROW_ABSENT: -1,
  postgresLedgerEnabled: () => process.env.INVOICE_LEDGER_BACKEND === "postgres",
}));

import { createInitialLedger } from "./fixtures";
import { readLedger, readLedgerForWrite, writeLedger } from "./store";

let storage: string | undefined;

afterEach(async () => {
  if (storage) await rm(storage, { recursive: true, force: true });
  storage = undefined;
  delete process.env.INVOICE_TRACKER_STORAGE;
  delete process.env.INVOICE_LEDGER_BACKEND;
  loadLedgerRecord.mockReset();
  persistLedger.mockReset();
  createLedgerRecord.mockReset();
  persistLedgerIfRevision.mockReset();
  ensureEstablishmentForUser.mockReset();
});

describe("amorçage du ledger privé", () => {
  test("affiche les exemples de démonstration tant qu'aucune donnée n'est écrite", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-store-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const ledger = await readLedger();
    expect(ledger.documents.length).toBeGreaterThan(0);
    expect(ledger.lines.some((line) => line.status === "confirmed" && typeof line.normalizedUnitPriceHT === "number")).toBe(true);
  });

  test("les écritures partent du catalogue sans persister les exemples", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-store-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const writable = await readLedgerForWrite();
    expect(writable.demo).toBe(false);
    expect(writable.products).toEqual([]);
    expect(writable.documents).toEqual([]);
    expect(writable.lines).toEqual([]);
    expect(writable.stocks).toEqual([]);
    expect(writable.snapshots).toEqual([]);
    expect(writable.imports).toEqual([]);
  });

  test("la lecture JSON n'appelle pas mkdir", async () => {
    storage = path.join(os.tmpdir(), `invoice-tracker-missing-${Date.now()}`);
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const ledger = await readLedger();
    expect(ledger.demo).toBe(true);
    await expect(access(storage)).rejects.toMatchObject({ code: "ENOENT" });
  });
});

describe("ledger PostgreSQL sans système de fichiers local", () => {
  test("charge le payload de l'établissement authentifié", async () => {
    const missing = path.join(os.tmpdir(), `invoice-tracker-pg-absent-${Date.now()}`);
    process.env.INVOICE_TRACKER_STORAGE = missing;
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    ensureEstablishmentForUser.mockResolvedValue("est_le_petit_saint_thomas");
    loadLedgerRecord.mockResolvedValue({
      revision: 0,
      ledger: {
        ...createInitialLedger(),
        establishmentId: "est_le_petit_saint_thomas",
        documents: [{
          id: "document-migrated",
          contentHash: "hash-migrated",
          filename: "facture.pdf",
          storagePath: "documents/hash-migrated.pdf",
          source: "mailbox",
          kind: "invoice",
          status: "confirmed",
          lineIds: [],
          importedAt: "2026-01-01T00:00:00.000Z",
        }],
      },
    });

    const ledger = await readLedger("user-1");
    expect(ledger.establishmentId).toBe("est_le_petit_saint_thomas");
    expect(ledger.documents).toHaveLength(1);
    expect(ledger.demo).toBe(false);
    expect(ensureEstablishmentForUser).toHaveBeenCalledWith("user-1");
    expect(loadLedgerRecord).toHaveBeenCalledWith("est_le_petit_saint_thomas");
    await expect(access(missing)).rejects.toMatchObject({ code: "ENOENT" });
  });

  test("sans ligne ledger, retourne un établissement vide sans données de démo", async () => {
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    ensureEstablishmentForUser.mockResolvedValue("est_new");
    loadLedgerRecord.mockResolvedValue(null);

    const display = await readLedger("user-1");
    const writable = await readLedgerForWrite("user-1");

    expect(display).toMatchObject({ establishmentId: "est_new", demo: false, documents: [], products: [], lines: [] });
    expect(writable).toMatchObject({ establishmentId: "est_new", demo: false, documents: [], products: [] });
  });

  test("persiste via PostgreSQL sans écrire le JSON local", async () => {
    const missing = path.join(os.tmpdir(), `invoice-tracker-pg-write-${Date.now()}`);
    process.env.INVOICE_TRACKER_STORAGE = missing;
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    ensureEstablishmentForUser.mockResolvedValue("est_le_petit_saint_thomas");
    persistLedger.mockResolvedValue(undefined);

    await writeLedger({ ...createInitialLedger(), establishmentId: "est_le_petit_saint_thomas" }, "user-1");

    expect(persistLedger).toHaveBeenCalledWith(
      expect.objectContaining({ establishmentId: "est_le_petit_saint_thomas", demo: false }),
      "est_le_petit_saint_thomas",
    );
    await expect(access(missing)).rejects.toMatchObject({ code: "ENOENT" });
  });

  test("exige l'utilisateur authentifié", async () => {
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    await expect(readLedger()).rejects.toThrow(/identifiant utilisateur/);
    await expect(readLedgerForWrite()).rejects.toThrow(/identifiant utilisateur/);
    await expect(writeLedger(createInitialLedger())).rejects.toThrow(/identifiant utilisateur/);
    expect(loadLedgerRecord).not.toHaveBeenCalled();
    expect(persistLedger).not.toHaveBeenCalled();
  });
});
