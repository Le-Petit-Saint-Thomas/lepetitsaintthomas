import { afterEach, describe, expect, test, vi } from "vitest";
import { applyLedgerAction } from "./actions";
import { createSeedLedger } from "./fixtures";
import type { LedgerMutator } from "./store";
import type { InventorySnapshot, Ledger } from "./types";

const mutateLedger = vi.hoisted(() => vi.fn());
const persistLedger = vi.hoisted(() => vi.fn());

vi.mock("./store", () => ({ mutateLedger }));

afterEach(() => {
  mutateLedger.mockReset();
  persistLedger.mockReset();
});

function withLedger(ledger: Ledger): Ledger {
  mutateLedger.mockImplementation(async (_userId: string | undefined, mutate: LedgerMutator<unknown>) => {
    const outcome = await mutate(ledger);
    if (outcome.write !== false) persistLedger(ledger);
    return { ledger, result: outcome.result };
  });
  return ledger;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

function closedSnapshot(overrides: Partial<InventorySnapshot> = {}): InventorySnapshot {
  return {
    id: "snapshot-closed",
    createdAt: "2026-09-20T10:00:00.000Z",
    countedAt: "2026-09-20T10:00:00.000Z",
    closed: true,
    closedAt: "2026-09-20T10:00:00.000Z",
    totalHT: 87.5,
    coverage: { counted: 1, uncounted: 2, missingPrice: 0 },
    lines: [
      { productId: "product-farine-t65", productName: "Farine T65", unit: "kg", quantity: 7, unitPriceHT: 12.5, valueHT: 87.5 },
      { productId: "product-huile-olive", productName: "Huile d'olive", unit: "L", quantity: null },
      { productId: "product-serviette", productName: "Serviette papier", unit: "piece", quantity: 0 },
    ],
    ...overrides,
  };
}

describe("instantanés d'inventaire", () => {
  test("conserve non compté, zéro compté et quantité positive dans l'instantané", async () => {
    const ledger = withLedger(createSeedLedger());

    await applyLedgerAction(
      {
        type: "save-snapshot",
        quantities: { "product-farine-t65": null, "product-huile-olive": 0, "product-serviette": 4 },
      },
      "user-1"
    );

    const snapshot = ledger.snapshots[0]!;
    expect(snapshot.closed).toBe(false);
    expect(snapshot.lines.map((line) => line.quantity)).toEqual([null, 0, 4]);
    expect(snapshot.coverage).toEqual({ counted: 2, uncounted: 1, missingPrice: 1 });
    expect(ledger.stocks.map((stock) => stock.quantity)).toEqual([null, 0, 4]);
    expect(persistLedger).toHaveBeenCalledTimes(1);
  });

  test("clôture l'instantané et ne le recalcule jamais ensuite", async () => {
    const ledger = withLedger(createSeedLedger());

    await applyLedgerAction({ type: "save-snapshot", quantities: { "product-farine-t65": 7 }, close: true }, "user-1");
    const closed = deepFreeze(ledger.snapshots[0]!);
    expect(closed.closed).toBe(true);
    expect(closed.closedAt).toBeTruthy();
    expect(closed.totalHT).toBe(87.5);

    ledger.lines[0]!.normalizedUnitPriceHT = 99;
    await applyLedgerAction({ type: "set-stock", productId: "product-farine-t65", quantity: 1 }, "user-1");
    await applyLedgerAction({ type: "save-snapshot", quantities: { "product-farine-t65": 1 } }, "user-1");

    expect(ledger.snapshots.find((snapshot) => snapshot.id === closed.id)).toBe(closed);
    expect(closed.totalHT).toBe(87.5);
    expect(closed.lines[0]!.quantity).toBe(7);
    expect(closed.lines[0]!.unitPriceHT).toBe(12.5);
  });

  test("rouvre un instantané clôturé sélectionné dans un nouveau brouillon qui restaure les comptages", async () => {
    const ledger = withLedger(createSeedLedger());
    ledger.snapshots = [
      deepFreeze(closedSnapshot({ id: "snapshot-newer", createdAt: "2026-09-21T10:00:00.000Z", closedAt: "2026-09-21T10:00:00.000Z" })),
      deepFreeze(closedSnapshot()),
    ];

    await applyLedgerAction({ type: "reopen-snapshot", snapshotId: "snapshot-closed" }, "user-1");

    expect(ledger.snapshots).toHaveLength(3);
    const draft = ledger.snapshots[0]!;
    expect(draft.id).not.toBe("snapshot-closed");
    expect(draft.closed).toBe(false);
    expect(draft.closedAt).toBeUndefined();
    expect(draft.reopenedFrom).toBe("snapshot-closed");
    expect(draft.lines.map((line) => line.quantity)).toEqual([7, null, 0]);
    expect(ledger.snapshots[1]!.id).toBe("snapshot-newer");
    expect(ledger.snapshots[2]).toEqual(closedSnapshot());
    expect(ledger.stocks.find((stock) => stock.productId === "product-farine-t65")?.quantity).toBe(7);
    expect(ledger.stocks.find((stock) => stock.productId === "product-huile-olive")?.quantity).toBeNull();
    expect(ledger.stocks.find((stock) => stock.productId === "product-serviette")?.quantity).toBe(0);
  });

  test("refuse de rouvrir un brouillon ou un instantané inconnu", async () => {
    const ledger = withLedger(createSeedLedger());
    ledger.snapshots = [
      closedSnapshot({ id: "draft-open", closed: false, closedAt: undefined }),
      closedSnapshot({ id: "older-closed" }),
    ];

    await expect(applyLedgerAction({ type: "reopen-snapshot", snapshotId: "draft-open" }, "user-1")).rejects.toThrow(
      "Seul un instantané clôturé peut être rouvert."
    );
    await expect(applyLedgerAction({ type: "reopen-snapshot", snapshotId: "inconnu" }, "user-1")).rejects.toThrow("Instantané introuvable");
    expect(persistLedger).not.toHaveBeenCalled();
  });

  test("marque non comptés les produits absents d'un ancien instantané rouvert", async () => {
    const ledger = withLedger(createSeedLedger());
    ledger.snapshots = [deepFreeze(closedSnapshot({ lines: closedSnapshot().lines.slice(0, 2) }))];

    await applyLedgerAction({ type: "reopen-snapshot", snapshotId: "snapshot-closed" }, "user-1");

    expect(ledger.stocks.find((stock) => stock.productId === "product-serviette")?.quantity).toBeNull();
    expect(ledger.snapshots[0]!.lines.find((line) => line.productId === "product-serviette")?.quantity).toBeNull();
  });

  test("un renommage produit ne touche pas les instantanés clôturés", async () => {
    const ledger = withLedger(createSeedLedger());
    ledger.snapshots = [deepFreeze(closedSnapshot())];

    await applyLedgerAction({ type: "update-product", productId: "product-farine-t65", name: "Farine T80", unit: "kg" }, "user-1");

    expect(ledger.products.find((product) => product.id === "product-farine-t65")?.name).toBe("Farine T80");
    expect(ledger.snapshots[0]!.lines[0]!.productName).toBe("Farine T65");
  });
});
