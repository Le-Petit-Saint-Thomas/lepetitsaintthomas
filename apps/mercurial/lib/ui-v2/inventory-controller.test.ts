import { describe, expect, test } from "vitest";
import type { Inventory, InventoryPatch, Unit } from "../contracts";
import { InventoryController, normalizeDecimalInput, comparableHistory } from "./inventory-controller";

const base: Inventory = {
  id: "inv", date: "2026-09-28", revision: 0, incompleteCount: 1,
  createdAt: "2026-09-28T00:00:00Z", updatedAt: "2026-09-28T00:00:00Z",
  lines: [{ id: "one", sourceLineId: "source", variantKey: "tea", supplierName: "Maison", supplierReference: "A", description: "Thé", unit: "kg", unitPrice: "1.12345678", quantity: null, position: 0 }],
};
const response = (inventory: Inventory, status = 200) => new Response(JSON.stringify(inventory), { status, headers: { "Content-Type": "application/json" } });
const deferred = <T>() => { let resolve!: (value: T) => void; return { promise: new Promise<T>((done) => { resolve = done; }), resolve }; };

describe("inventory save controller", () => {
  test("drops only a removed row's cell drafts after its removal is acknowledged", async () => {
    const removal = deferred<Response>();
    let attempts = 0;
    const other = { ...base.lines[0]!, id: "two" };
    const controller = new InventoryController({ ...base, lines: [...base.lines, other] }, async () => {
      attempts++;
      return attempts === 1 ? removal.promise : response({ ...base, revision: 1, lines: [other] });
    });
    controller.setCellDraft("one:quantity", "invalid");
    controller.setCellDraft("two:unitPrice", "also invalid");
    controller.remove("one");
    expect(controller.cellDraft("one:quantity")).toBe("invalid");
    removal.resolve(new Response(JSON.stringify({ error: "Indisponible" }), { status: 503 }));
    await expect(controller.settled()).rejects.toThrow("Indisponible");
    expect(controller.cellDraft("one:quantity")).toBe("invalid");
    controller.retry();
    await expect(controller.settled()).rejects.toThrow("Corrigez");
    expect(controller.cellDraft("one:quantity")).toBeUndefined();
    expect(controller.cellDraft("two:unitPrice")).toBe("also invalid");
    controller.setCellDraft("two:unitPrice", null);
    await controller.settled();
    expect(controller.canExport).toBe(true);
  });

  test("remaps edits queued on a new row to the acknowledged server id", async () => {
    const add = deferred<Response>();
    const requests: InventoryPatch[] = [];
    const controller = new InventoryController({ ...base, lines: [] }, async (patch) => {
      requests.push(patch);
      return requests.length === 1 ? add.promise : response({ ...base, revision: 2, lines: [{ ...base.lines[0]!, id: "server-1", quantity: "3" }] });
    });
    controller.addManual({ description: "Thé", supplierName: null, supplierReference: null, unit: "kg", unitPrice: "1.00000000", quantity: null });
    const localId = controller.draft.lines[0]!.id;
    controller.update(localId, { quantity: "3" });
    expect(controller.draft.lines[0]?.quantity).toBe("3");
    add.resolve(response({ ...base, revision: 1, lines: [{ ...base.lines[0]!, id: "server-1", quantity: null }] }));
    await controller.settled();
    expect(requests[1]).toMatchObject({ operation: "update", lineId: "server-1", expectedRevision: 1, changes: { quantity: "3" } });
    expect(controller.draft.lines[0]?.quantity).toBe("3");
  });

  test("uncommitted cell text survives acknowledgments and blocks export or switching", async () => {
    const first = deferred<Response>();
    const controller = new InventoryController(base, async () => first.promise);
    controller.update("one", { supplierName: "Autre" });
    controller.setCellDraft("one:quantity", "1,123456789");
    expect(controller.firstCellDraftKey).toBe("one:quantity");
    first.resolve(response({ ...base, revision: 1, lines: [{ ...base.lines[0]!, supplierName: "Autre" }] }));
    await expect(controller.settled()).rejects.toThrow("Corrigez");
    expect(controller.cellDraft("one:quantity")).toBe("1,123456789");
    expect(controller.canExport).toBe(false);
    controller.setCellDraft("one:quantity", null);
    await controller.settled();
    expect(controller.canExport).toBe(true);
  });
  test("sends rapid edits in revision order and retains the latest visible value", async () => {
    const first = deferred<Response>();
    const requests: InventoryPatch[] = [];
    const controller = new InventoryController(base, async (patch) => {
      requests.push(patch);
      return requests.length === 1 ? first.promise : response({ ...base, revision: 2, lines: [{ ...base.lines[0]!, quantity: "2" }] });
    });
    controller.update("one", { quantity: "1" });
    controller.update("one", { quantity: "2" });
    expect(controller.draft.lines[0]?.quantity).toBe("2");
    expect(requests).toHaveLength(1);
    first.resolve(response({ ...base, revision: 1, lines: [{ ...base.lines[0]!, quantity: "1" }] }));
    await controller.settled();
    expect(requests.map((item) => item.expectedRevision)).toEqual([0, 1]);
    expect(controller.draft.lines[0]?.quantity).toBe("2");
    expect(controller.status).toBe("saved");
  });

  test("a conflict keeps edits and requires explicit reapplication", async () => {
    let calls = 0;
    const controller = new InventoryController(base, async (patch) => {
      calls += 1;
      return calls === 1 ? new Response(JSON.stringify({ error: "Conflit" }), { status: 409 }) : response({ ...base, revision: 4 + calls - 1, lines: [{ ...base.lines[0]!, quantity: "3", unitPrice: patch.operation === "update" ? patch.changes.unitPrice ?? base.lines[0]!.unitPrice : base.lines[0]!.unitPrice }] });
    });
    controller.update("one", { quantity: "3" });
    await expect(controller.settled()).rejects.toThrow();
    expect(controller.draft.lines[0]?.quantity).toBe("3");
    expect(controller.status).toBe("conflict");
    expect(controller.error).toBe("Conflit");
    controller.update("one", { unitPrice: "2.12345678" });
    expect(calls).toBe(1);
    controller.reapply({ ...base, revision: 4 });
    await controller.settled();
    expect(controller.draft.lines[0]?.unitPrice).toBe("2.12345678");
    expect(controller.status).toBe("saved");
  });

  test("failed save blocks export until retry succeeds", async () => {
    let calls = 0;
    const controller = new InventoryController(base, async () => {
      calls += 1;
      return calls === 1 ? new Response(JSON.stringify({ error: "Indisponible" }), { status: 503 }) : response({ ...base, revision: 1, lines: [{ ...base.lines[0]!, quantity: "0" }] });
    });
    controller.update("one", { quantity: "0" });
    await expect(controller.settled()).rejects.toThrow();
    expect(controller.draft.lines[0]?.quantity).toBe("0");
    expect(controller.canExport).toBe(false);
    expect(controller.error).toBe("Indisponible");
    controller.retry();
    await controller.settled();
    expect(controller.canExport).toBe(true);
  });

  test("offline transport errors are actionable French and preserve the count for retry", async () => {
    let calls = 0;
    const controller = new InventoryController(base, async () => {
      calls++;
      if (calls === 1) throw new TypeError("Failed to fetch");
      return response({ ...base, revision: 1, lines: [{ ...base.lines[0]!, quantity: "0" }] });
    });
    controller.update("one", { quantity: "0" });
    await expect(controller.settled()).rejects.toThrow("Vérifiez votre connexion, puis réessayez.");
    expect(controller.error).toBe("Connexion interrompue. Vérifiez votre connexion, puis réessayez.");
    expect(controller.draft.lines[0]?.quantity).toBe("0");
    controller.retry();
    await controller.settled();
    expect(controller.status).toBe("saved");
  });

  test("normalizes French decimal input as strings and distinguishes blank from zero", () => {
    expect(normalizeDecimalInput(" 1 234,12345678 ")).toBe("1234.12345678");
    expect(normalizeDecimalInput("")).toBeNull();
    expect(normalizeDecimalInput("0")).toBe("0");
    expect(normalizeDecimalInput("1,123456789")).toBeUndefined();
  });

  test("history comparison excludes incompatible units", () => {
    const rows: Array<{ id: string; unit: Unit | null; unitPrice: string | null }> = [
      { id: "a", unit: "kg", unitPrice: "2.00000000" },
      { id: "b", unit: "L", unitPrice: "3.00000000" },
      { id: "c", unit: null, unitPrice: null },
    ];
    expect(comparableHistory(rows, "kg").map((row) => row.id)).toEqual(["a"]);
    expect(comparableHistory(rows, null)).toEqual([]);
  });
});
