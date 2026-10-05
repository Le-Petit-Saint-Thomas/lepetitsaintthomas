import { access, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { InvoiceDocument, InvoiceLine, Ledger, Product } from "./types";

/**
 * In-memory stand-in for the Neon/Prisma client. It enforces the exact
 * uniqueness and revision predicates the persistence layer relies on, so the
 * tests exercise the real `pg-ledger` and `store` code paths.
 */
const fake = vi.hoisted(() => {
  type EstablishmentRow = { id: string; name: string };
  type MemberRow = { id: string; establishmentId: string; userId: string; role: string; createdAt: Date };
  type LedgerRow = { id: string; establishmentId: string; payload: unknown; revision: number };
  type StockRow = { id: string; establishmentId: string; productId: string; quantity: number | null; version: number };

  const establishments = new Map<string, EstablishmentRow>();
  const members: MemberRow[] = [];
  const ledgers = new Map<string, LedgerRow>();
  const stocks = new Map<string, StockRow>();
  const catalogProducts = new Map<string, { id: string; establishmentId: string }>();
  const counts = { findUnique: 0, updateMany: 0 };
  let beforeUpdateMany: (() => void | Promise<void>) | undefined;
  let rejectAllWrites = false;

  function uniqueError(): Error & { code: string } {
    const error = new Error("Unique constraint failed") as Error & { code: string };
    error.code = "P2002";
    return error;
  }

  const database = {
    establishment: {
      async create({ data }: { data: EstablishmentRow & { members: { create: { id: string; userId: string; role: string } } } }) {
        await Promise.resolve();
        if (establishments.has(data.id)) throw uniqueError();
        establishments.set(data.id, { id: data.id, name: data.name });
        members.push({ id: data.members.create.id, establishmentId: data.id, userId: data.members.create.userId, role: data.members.create.role, createdAt: new Date() });
        return { id: data.id };
      },
    },
    establishmentMember: {
      async findFirst({ where }: { where: { userId: string } }) {
        await Promise.resolve();
        const found = members
          .filter((member) => member.userId === where.userId)
          .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
        return found[0] ? { establishmentId: found[0].establishmentId } : null;
      },
      async create({ data }: { data: Omit<MemberRow, "createdAt"> }) {
        await Promise.resolve();
        if (members.some((member) => member.establishmentId === data.establishmentId && member.userId === data.userId)) throw uniqueError();
        members.push({ ...data, createdAt: new Date() });
        return data;
      },
    },
    establishmentLedger: {
      async findUnique({ where }: { where: { establishmentId: string } }) {
        await Promise.resolve();
        counts.findUnique += 1;
        const row = ledgers.get(where.establishmentId);
        // A real database deserializes a fresh payload per read; the fake must
        // not hand the stored object to mutators or stale writes would appear
        // to succeed through aliasing.
        return row ? { ...row, payload: structuredClone(row.payload) } : null;
      },
      async create({ data }: { data: LedgerRow }) {
        await Promise.resolve();
        if (ledgers.has(data.establishmentId)) throw uniqueError();
        ledgers.set(data.establishmentId, { ...data, payload: structuredClone(data.payload) });
        return data;
      },
      async updateMany({ where, data }: { where: { establishmentId: string; revision: number }; data: { payload: unknown; revision: number } }) {
        counts.updateMany += 1;
        const hook = beforeUpdateMany;
        if (hook) await hook();
        if (rejectAllWrites) return { count: 0 };
        const row = ledgers.get(where.establishmentId);
        if (!row || row.revision !== where.revision) return { count: 0 };
        row.payload = structuredClone(data.payload);
        row.revision = data.revision;
        return { count: 1 };
      },
      async upsert({ where, update, create }: { where: { establishmentId: string }; update: { payload: unknown; revision: { increment: number } }; create: LedgerRow }) {
        const row = ledgers.get(where.establishmentId);
        if (row) {
          row.payload = structuredClone(update.payload);
          row.revision += update.revision.increment;
          return row;
        }
        ledgers.set(where.establishmentId, { ...create, payload: structuredClone(create.payload) });
        return create;
      },
    },
    physicalStock: {
      async updateMany({ where, data }: { where: { establishmentId: string; productId: string; version: { lte: number } }; data: { quantity: number | null; version: number } }) {
        await Promise.resolve();
        const row = stocks.get(where.productId);
        if (!row || row.establishmentId !== where.establishmentId || row.version > where.version.lte) return { count: 0 };
        row.quantity = data.quantity;
        row.version = data.version;
        return { count: 1 };
      },
      async create({ data }: { data: StockRow }) {
        await Promise.resolve();
        if (stocks.has(data.productId)) throw uniqueError();
        stocks.set(data.productId, { ...data });
        return data;
      },
      async findUnique({ where }: { where: { productId: string } }) {
        return stocks.get(where.productId) ?? null;
      },
    },
    catalogProduct: {
      async findUnique({ where }: { where: { id: string } }) {
        return catalogProducts.get(where.id) ?? null;
      },
      async create({ data }: { data: { id: string; establishmentId: string } }) {
        if (catalogProducts.has(data.id)) throw uniqueError();
        const created = { id: data.id, establishmentId: data.establishmentId };
        catalogProducts.set(data.id, created);
        return created;
      },
    },
  };

  return {
    database,
    establishments,
    members,
    ledgers,
    stocks,
    counts,
    setBeforeUpdateMany(hook: (() => void | Promise<void>) | undefined) {
      beforeUpdateMany = hook;
    },
    setRejectAllWrites(value: boolean) {
      rejectAllWrites = value;
    },
    reset() {
      establishments.clear();
      members.length = 0;
      ledgers.clear();
      stocks.clear();
      catalogProducts.clear();
      counts.findUnique = 0;
      counts.updateMany = 0;
      beforeUpdateMany = undefined;
      rejectAllWrites = false;
    },
  };
});

vi.mock("@lpst/mercurial-database", () => ({ database: fake.database }));

import { applyLedgerAction } from "./actions";
import { matchEstablishmentLedger } from "./auto-match";
import { createInitialLedger } from "./fixtures";
import { createLedgerRecord, ensureEstablishmentForUser, establishmentIdForUser, loadLedgerRecord, persistLedgerIfRevision } from "./pg-ledger";
import { LEDGER_MUTATION_MAX_ATTEMPTS, LedgerConflictError, ledgerPath, mutateLedger, readLedger } from "./store";

let storage: string | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  if (storage) await rm(storage, { recursive: true, force: true });
  storage = undefined;
  delete process.env.INVOICE_TRACKER_STORAGE;
  delete process.env.INVOICE_LEDGER_BACKEND;
  fake.reset();
});

function product(id: string): Product {
  return { id, name: `Produit ${id}`, unit: "kg", aliases: [], createdAt: "2026-09-21T00:00:00.000Z" };
}

function ledgerWithProducts(...ids: string[]): Ledger {
  return { ...createInitialLedger(), products: ids.map(product) };
}

describe("création d'établissement sans course", () => {
  test("deux premiers accès simultanés convergent vers un seul établissement", async () => {
    const [first, second] = await Promise.all([ensureEstablishmentForUser("user-1"), ensureEstablishmentForUser("user-1")]);

    expect(first).toBe(second);
    expect(first).toBe(establishmentIdForUser("user-1"));
    expect(fake.establishments.size).toBe(1);
    expect(fake.members).toHaveLength(1);
  });

  test("répare un établissement créé sans adhésion", async () => {
    const id = establishmentIdForUser("user-1");
    fake.establishments.set(id, { id, name: "Établissement" });

    const resolved = await ensureEstablishmentForUser("user-1");

    expect(resolved).toBe(id);
    expect(fake.members).toEqual([expect.objectContaining({ establishmentId: id, userId: "user-1" })]);
  });
});

describe("persistance conditionnelle par révision", () => {
  test("une écriture basée sur une révision périmée ne peut pas gagner", async () => {
    const establishmentId = "est-1";
    expect(await createLedgerRecord(ledgerWithProducts("product-a"), establishmentId)).toBe(true);
    const stale = await loadLedgerRecord(establishmentId);
    expect(stale?.revision).toBe(0);
    if (!stale) throw new Error("ledger attendu");

    const concurrent = await loadLedgerRecord(establishmentId);
    if (!concurrent) throw new Error("ledger attendu");
    concurrent.ledger.products.push(product("product-b"));
    expect(await persistLedgerIfRevision(concurrent.ledger, establishmentId, concurrent.revision)).toBe(true);

    stale.ledger.products.push(product("product-c"));
    expect(await persistLedgerIfRevision(stale.ledger, establishmentId, stale.revision)).toBe(false);

    const stored = await loadLedgerRecord(establishmentId);
    expect(stored?.revision).toBe(1);
    expect(stored?.ledger.products.map((item) => item.id)).toEqual(["product-a", "product-b"]);
    if (!stored) throw new Error("ledger attendu");

    stored.ledger.products.push(product("product-c"));
    expect(await persistLedgerIfRevision(stored.ledger, establishmentId, stored.revision)).toBe(true);

    const final = await loadLedgerRecord(establishmentId);
    expect(final?.revision).toBe(2);
    expect(final?.ledger.products.map((item) => item.id)).toEqual(["product-a", "product-b", "product-c"]);
  });

  test("la création du payload perd la course face à un écrivain concurrent", async () => {
    const establishmentId = "est-1";
    expect(await createLedgerRecord(ledgerWithProducts("product-a"), establishmentId)).toBe(true);
    expect(await createLedgerRecord(ledgerWithProducts("product-b"), establishmentId)).toBe(false);

    const stored = await loadLedgerRecord(establishmentId);
    expect(stored?.ledger.products.map((item) => item.id)).toEqual(["product-a"]);
  });

  test("une projection périmée n'écrase pas un stock plus récent", async () => {
    const establishmentId = "est-1";
    const fresh = ledgerWithProducts("product-a");
    fresh.stocks = [{ productId: "product-a", quantity: 5, version: 3, updatedAt: "2026-09-21T00:00:00.000Z" }];
    await createLedgerRecord(fresh, establishmentId);
    expect(fake.stocks.get("product-a")).toMatchObject({ quantity: 5, version: 3 });

    const stale = ledgerWithProducts("product-a");
    stale.stocks = [{ productId: "product-a", quantity: 0, version: 1, updatedAt: "2026-09-20T00:00:00.000Z" }];
    expect(await persistLedgerIfRevision(stale, establishmentId, 1)).toBe(true);

    expect(fake.stocks.get("product-a")).toMatchObject({ quantity: 5, version: 3 });
  });
});

describe("contrat de mutation par établissement", () => {
  test("un écrivain concurrent entre la lecture et l'écriture : les deux changements survivent", async () => {
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    await mutateLedger("user-1", (ledger) => {
      ledger.products.push(product("product-a"));
      return { result: undefined };
    });
    const establishmentId = establishmentIdForUser("user-1");

    fake.setBeforeUpdateMany(() => {
      fake.setBeforeUpdateMany(undefined);
      const row = fake.ledgers.get(establishmentId);
      if (!row) throw new Error("ledger attendu");
      const competing = structuredClone(row.payload) as Ledger;
      competing.products.push(product("product-b"));
      row.payload = competing;
      row.revision += 1;
    });

    const { result } = await mutateLedger("user-1", (ledger) => {
      ledger.products.push(product("product-c"));
      return { result: "appliqué" };
    });

    expect(result).toBe("appliqué");
    const final = await readLedger("user-1");
    expect(final.products.map((item) => item.id).sort()).toEqual(["product-a", "product-b", "product-c"]);
  });

  test("une écriture ne peut jamais écraser un changement accepté", async () => {
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    await mutateLedger("user-1", (ledger) => {
      ledger.products.push(product("product-a"));
      return { result: undefined };
    });
    const establishmentId = establishmentIdForUser("user-1");
    const before = await loadLedgerRecord(establishmentId);
    if (!before) throw new Error("ledger attendu");

    // The competing writer lands after this writer read revision `before`.
    const competing = structuredClone(before.ledger);
    competing.products.push(product("product-b"));
    await persistLedgerIfRevision(competing, establishmentId, before.revision);

    // A stale write is refused, then the retry re-applies on the fresh payload.
    const stale = structuredClone(before.ledger);
    stale.products.push(product("product-c"));
    expect(await persistLedgerIfRevision(stale, establishmentId, before.revision)).toBe(false);

    const final = await readLedger("user-1");
    expect(final.products.map((item) => item.id).sort()).toEqual(["product-a", "product-b"]);
  });

  test("une mutation sans écriture ne touche pas la révision", async () => {
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    await mutateLedger("user-1", (ledger) => {
      ledger.products.push(product("product-a"));
      return { result: undefined };
    });
    const establishmentId = establishmentIdForUser("user-1");
    const before = await loadLedgerRecord(establishmentId);
    if (!before) throw new Error("ledger attendu");

    const { result } = await mutateLedger("user-1", () => ({ result: "rien à faire", write: false }));

    expect(result).toBe("rien à faire");
    const after = await loadLedgerRecord(establishmentId);
    expect(after?.revision).toBe(before.revision);
  });

  test("épuise les tentatives puis signale le conflit", async () => {
    const records: Record<string, any>[] = [];
    for (const method of ["warn", "error"] as const) vi.spyOn(console, method).mockImplementation((line) => records.push(JSON.parse(line)));
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    await mutateLedger("user-1", (ledger) => {
      ledger.products.push(product("product-a"));
      return { result: undefined };
    });
    fake.setRejectAllWrites(true);
    const writesBefore = fake.counts.updateMany;

    await expect(mutateLedger("user-1", (ledger) => {
      ledger.products.push(product("product-b"));
      return { result: undefined };
    })).rejects.toBeInstanceOf(LedgerConflictError);

    expect(fake.counts.updateMany - writesBefore).toBe(LEDGER_MUTATION_MAX_ATTEMPTS);
    expect(records.filter((record) => record.event === "ledger.conflict" && record.outcome === "conflict")).toHaveLength(LEDGER_MUTATION_MAX_ATTEMPTS);
    expect(records).toContainEqual(expect.objectContaining({ event: "ledger.conflict", outcome: "failed", reason: "revision_conflict", attempt: LEDGER_MUTATION_MAX_ATTEMPTS, error: expect.objectContaining({ type: "LedgerConflictError" }) }));
    expect(JSON.stringify(records)).not.toMatch(/user-1|product-a|product-b/);
    const final = await readLedger("user-1");
    expect(final.products.map((item) => item.id)).toEqual(["product-a"]);
  });
});

describe("fallback JSON sérialisé", () => {
  test("des mutations simultanées conservent toutes les modifications", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-concurrency-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;

    await Promise.all(Array.from({ length: 12 }, async (_, index) => {
      await mutateLedger(undefined, async (ledger) => {
        await new Promise((resolve) => setTimeout(resolve, 1));
        ledger.products.push(product(`product-${index}`));
        return { result: undefined };
      });
    }));

    const final = await readLedger();
    expect(final.products.map((item) => item.id).sort()).toEqual(Array.from({ length: 12 }, (_, index) => `product-${index}`).sort());
  });

  test("une mutation sans écriture ne crée pas de fichier", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-concurrency-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;

    await mutateLedger(undefined, () => ({ result: undefined, write: false }));

    await expect(access(ledgerPath())).rejects.toMatchObject({ code: "ENOENT" });
  });
});

describe("écritures métier concurrentes", () => {
  test("un rattachement autonome et une sauvegarde de stock simultanés survivent tous les deux", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-concurrency-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const tomate: Product = { id: "product-tomate", name: "Tomate", unit: "kg", aliases: ["tomate"], createdAt: "2026-09-21T00:00:00.000Z" };
    const document: InvoiceDocument = {
      id: "doc-1",
      contentHash: "hash-1",
      filename: "facture.pdf",
      storagePath: "documents/hash-1.pdf",
      source: "upload",
      kind: "invoice",
      status: "review",
      lineIds: ["line-1"],
      importedAt: "2026-09-21T00:00:00.000Z",
    };
    const line: InvoiceLine = {
      id: "line-1",
      documentId: "doc-1",
      originalDescription: "Coeur de boeuf | 2 | 1 kg | kg | 3,00 | 6,00",
      quantity: 2,
      printedUnit: "kg",
      unitPriceHT: 3,
      totalHT: 6,
      normalizedUnit: "kg",
      normalizedUnitPriceHT: 3,
      normalizedQuantity: 2,
      invoiceDate: "2026-09-01",
      evidence: { text: "Coeur de boeuf", source: "ocr" },
      status: "review",
    };
    await mutateLedger(undefined, (ledger) => {
      ledger.products.push(tomate);
      ledger.documents.push(document);
      ledger.lines.push(line);
      return { result: undefined };
    });

    const matchProduct = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { productId: "product-tomate", evidence: { provider: "typesafe" as const, confidence: 0.9 } };
    });
    const [summary] = await Promise.all([
      matchEstablishmentLedger(undefined, { matchProduct }),
      applyLedgerAction({ type: "set-stock", productId: "product-tomate", quantity: 7 }),
    ]);

    const final = await readLedger();
    expect(summary.matched).toBe(1);
    expect(final.lines.find((candidate) => candidate.id === "line-1")).toMatchObject({ productId: "product-tomate", status: "review" });
    expect(summary.confirmed).toBe(0);
    expect(final.stocks.find((candidate) => candidate.productId === "product-tomate")).toMatchObject({ quantity: 7 });
  });
});
