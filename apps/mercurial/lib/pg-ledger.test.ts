import { beforeEach, describe, expect, test, vi } from "vitest";
import { createInitialLedger } from "./fixtures";

const updateMany = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn());
const findUnique = vi.hoisted(() => vi.fn());
const upsert = vi.hoisted(() => vi.fn());
const updateManyStock = vi.hoisted(() => vi.fn());
const createStock = vi.hoisted(() => vi.fn());
const findUniqueStock = vi.hoisted(() => vi.fn());
const createProduct = vi.hoisted(() => vi.fn());
const findUniqueProduct = vi.hoisted(() => vi.fn());

vi.mock("@lpst/mercurial-database", () => ({
  database: {
    establishmentLedger: { updateMany, create, findUnique, upsert },
    catalogProduct: { create: createProduct, findUnique: findUniqueProduct },
    physicalStock: { updateMany: updateManyStock, create: createStock, findUnique: findUniqueStock },
  },
}));

import { createLedgerRecord, loadLedgerRecord, persistLedgerIfRevision } from "./pg-ledger";

beforeEach(() => {
  updateMany.mockReset().mockResolvedValue({ count: 1 });
  create.mockReset().mockResolvedValue({ revision: 0 });
  findUnique.mockReset().mockResolvedValue(null);
  upsert.mockReset().mockResolvedValue({ revision: 0 });
  updateManyStock.mockReset().mockResolvedValue({ count: 1 });
  createStock.mockReset().mockResolvedValue({});
  findUniqueStock.mockReset().mockResolvedValue(null);
  createProduct.mockReset().mockResolvedValue({});
  findUniqueProduct.mockReset().mockResolvedValue({ establishmentId: "est-1" });
});

function ledgerWithStock(quantity: number | null, version: number) {
  return {
    ...createInitialLedger(),
    establishmentId: "est-1",
    products: [{ id: "product-1", name: "Farine", unit: "kg" as const, aliases: [], category: "epicerie" as const, createdAt: "2026-09-20T00:00:00.000Z" }],
    stocks: [{ productId: "product-1", quantity, version, updatedAt: "2026-09-21T00:00:00.000Z" }],
  };
}

describe("révision du ledger PostgreSQL", () => {
  test("avance strictement la révision lors d'une écriture conditionnelle", async () => {
    await expect(persistLedgerIfRevision(
      { ...createInitialLedger(), establishmentId: "est-1" },
      "est-1",
      7,
    )).resolves.toBe(true);

    expect(updateMany).toHaveBeenCalledWith({
      where: { establishmentId: "est-1", revision: 7 },
      data: {
        payload: expect.objectContaining({ establishmentId: "est-1" }),
        revision: 8,
      },
    });
  });

  test("synchronise le stock après une écriture conditionnelle réussie", async () => {
    const ledger = ledgerWithStock(4, 2);

    await expect(persistLedgerIfRevision(ledger, "est-1", 1)).resolves.toBe(true);

    expect(updateManyStock).toHaveBeenCalledWith({
      where: { establishmentId: "est-1", productId: "product-1", version: { lte: 2 } },
      data: { quantity: 4, version: 2 },
    });
  });

  test("ne touche pas au stock quand la révision conditionnelle est perdue", async () => {
    updateMany.mockResolvedValue({ count: 0 });
    const ledger = ledgerWithStock(4, 2);

    await expect(persistLedgerIfRevision(ledger, "est-1", 1)).resolves.toBe(false);

    expect(updateManyStock).not.toHaveBeenCalled();
    expect(createStock).not.toHaveBeenCalled();
  });

  test("synchronise le stock lors de la création conditionnelle", async () => {
    const projectedProducts = new Set<string>();
    findUniqueProduct.mockImplementation(async ({ where }) => projectedProducts.has(where.id) ? { establishmentId: "est-1" } : null);
    createProduct.mockImplementation(async ({ data }) => {
      projectedProducts.add(data.id);
      return {};
    });
    updateManyStock.mockResolvedValue({ count: 0 });
    createStock.mockImplementation(async ({ data }) => {
      if (!projectedProducts.has(data.productId)) throw { code: "P2003" };
      return {};
    });
    const ledger = ledgerWithStock(0, 1);

    await expect(createLedgerRecord(ledger, "est-1")).resolves.toBe(true);

    expect(createProduct).toHaveBeenCalledWith({
      data: expect.objectContaining({ id: "product-1", establishmentId: "est-1", name: "Farine", unit: "kg" }),
    });
    expect(createStock).toHaveBeenCalledWith({
      data: expect.objectContaining({ establishmentId: "est-1", productId: "product-1", quantity: 0, version: 1 }),
    });
    expect(createProduct.mock.invocationCallOrder[0]).toBeLessThan(createStock.mock.invocationCallOrder[0]!);
  });

  test("ne remplace pas les métadonnées d'un produit déjà projeté", async () => {
    findUniqueProduct.mockResolvedValue({ establishmentId: "est-1" });
    const ledger = ledgerWithStock(2, 1);
    ledger.products[0]!.name = "Nom obsolète d'un écrivain lent";

    await expect(persistLedgerIfRevision(ledger, "est-1", 1)).resolves.toBe(true);

    expect(createProduct).not.toHaveBeenCalled();
    expect(updateManyStock).toHaveBeenCalledTimes(1);
  });

  test("ne touche pas au stock quand la création conditionnelle est perdue", async () => {
    create.mockRejectedValue({ code: "P2002" });
    const ledger = ledgerWithStock(0, 1);

    await expect(createLedgerRecord(ledger, "est-1")).resolves.toBe(false);

    expect(updateManyStock).not.toHaveBeenCalled();
    expect(createStock).not.toHaveBeenCalled();
  });

  test("ignore une projection plus ancienne après un écrivain plus récent", async () => {
    updateManyStock.mockResolvedValue({ count: 0 });
    createStock.mockRejectedValue({ code: "P2002" });
    findUniqueStock.mockResolvedValue({ establishmentId: "est-1", version: 3 });
    const ledger = ledgerWithStock(4, 2);

    await expect(persistLedgerIfRevision(ledger, "est-1", 1)).resolves.toBe(true);

    expect(findUniqueStock).toHaveBeenCalledWith({
      where: { productId: "product-1" },
      select: { establishmentId: true, version: true },
    });
  });

  test("conserve un état de projection réparable sans signaler un faux échec", async () => {
    updateManyStock.mockRejectedValue(new Error("projection indisponible"));
    const ledger = ledgerWithStock(4, 2);

    await expect(persistLedgerIfRevision(ledger, "est-1", 1)).resolves.toBe(true);

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ payload: expect.objectContaining({ stockProjectionPending: true }) }),
    }));
  });

  test("répare idempotemment une projection en attente au chargement", async () => {
    findUnique.mockResolvedValue({
      payload: {
        ...createInitialLedger(),
        establishmentId: "est-1",
        stockProjectionPending: true,
        products: [{ id: "product-1", name: "Farine", unit: "kg", aliases: [], category: "epicerie", createdAt: "2026-09-20T00:00:00.000Z" }],
        stocks: [{ productId: "product-1", quantity: 5, version: 3, updatedAt: "2026-09-21T00:00:00.000Z" }],
      },
      revision: 3,
    });

    const result = await loadLedgerRecord("est-1");

    expect(result?.ledger.stockProjectionPending).toBeUndefined();
    expect(updateManyStock).toHaveBeenCalledWith({
      where: { establishmentId: "est-1", productId: "product-1", version: { lte: 3 } },
      data: { quantity: 5, version: 3 },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { establishmentId: "est-1", revision: 3 },
      data: {
        payload: expect.not.objectContaining({ stockProjectionPending: true }),
        revision: 4,
      },
    });
  });

  test("un nouvel essai sur la même révision ne duplique pas la mutation durable", async () => {
    let committedPayload: { snapshots: unknown[] } | undefined;
    updateMany
      .mockImplementationOnce(async (call) => {
        committedPayload = call.data.payload;
        return { count: 1 };
      })
      .mockResolvedValueOnce({ count: 0 });
    updateManyStock.mockRejectedValue(new Error("projection indisponible"));
    const ledger = {
      ...ledgerWithStock(4, 2),
      snapshots: [{ id: "snapshot-1", createdAt: "2026-09-21T00:00:00.000Z", valuationMethod: "last-admissible-ht" as const, totalHT: 0, lines: [] }],
    };
    const revision = 4;

    await expect(persistLedgerIfRevision(ledger, "est-1", revision)).resolves.toBe(true);
    await expect(persistLedgerIfRevision(ledger, "est-1", revision)).resolves.toBe(false);

    expect(committedPayload?.snapshots).toHaveLength(1);
  });
});
