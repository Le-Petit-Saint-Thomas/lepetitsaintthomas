import { describe, expect, test } from "vitest";
import type { Inventory } from "../contracts";
import { InventoryController } from "./inventory-controller";
import { ExportIncomplete, exportInventory } from "./export-inventory";

const inventory: Inventory = { id: "i1", date: "2026-09-28", revision: 0, incompleteCount: 0, createdAt: "2026-09-28T00:00:00Z", updatedAt: "2026-09-28T00:00:00Z", lines: [] };
const uncounted: Inventory = { ...inventory, incompleteCount: 1, lines: [{ id: "line-1", sourceLineId: null, variantKey: null, supplierName: null, supplierReference: null, description: "Sel", unit: "kg", unitPrice: "1", quantity: null, position: 0 }] };

describe("inventory export", () => {
  test("does not request an export while a visible decimal is uncommitted", async () => {
    const controller = new InventoryController(inventory, async () => new Response());
    controller.setCellDraft("one:quantity", "1,123456789");
    let called = false;
    await expect(exportInventory(controller, async () => { called = true; return new Response(); })).rejects.toThrow("Corrigez");
    expect(called).toBe(false);
  });
  test("waits for a pending save and requests the saved revision", async () => {
    let release!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    const controller = new InventoryController(inventory, async () => pending);
    controller.addManual({ description: "Sel", supplierName: null, supplierReference: null, unit: "kg", unitPrice: "1.00000000", quantity: "0" });
    const calls: Array<{ url: string; body?: string }> = [];
    const fetcher = async (url: string, init?: RequestInit) => { calls.push({ url, body: init?.body as string }); return new Response(JSON.stringify({ id: "snapshot-1" }), { status: 201 }); };
    const result = exportInventory(controller, fetcher);
    expect(calls).toEqual([]);
    release(new Response(JSON.stringify({ ...inventory, revision: 1, lines: [{ id: "server-1", sourceLineId: null, variantKey: null, supplierName: null, supplierReference: null, description: "Sel", unit: "kg", unitPrice: "1.00000000", quantity: "0", position: 0 }] })));
    expect(await result).toBe("snapshot-1");
    expect(calls).toEqual([{ url: "/api/mercurial/inventories/i1/exports", body: '{"revision":1}' }]);
  });

  test("incomplete export returns affected line ids without a download", async () => {
    const controller = new InventoryController(uncounted, async () => new Response());
    const fetcher = async () => new Response(JSON.stringify({ error: "Lignes incomplètes", lineIds: ["line-1"] }), { status: 422 });
    await expect(exportInventory(controller, fetcher)).rejects.toEqual(new ExportIncomplete(["line-1"], "Lignes incomplètes"));
    expect(controller.blockedLineIds).toEqual(["line-1"]);
  });

  test("a late rejection does not restore markers corrected since the requested revision", async () => {
    let release!: (response: Response) => void;
    let started!: () => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    const requestStarted = new Promise<void>((resolve) => { started = resolve; });
    const controller = new InventoryController(uncounted, async () => new Response(JSON.stringify({ ...uncounted, revision: 1, incompleteCount: 0, lines: [{ ...uncounted.lines[0]!, quantity: "0" }] })));
    const attempt = exportInventory(controller, async () => { started(); return pending; });
    await requestStarted;
    controller.update("line-1", { quantity: "0" });
    await controller.settled();
    release(new Response(JSON.stringify({ lineIds: ["line-1"] }), { status: 422 }));
    await expect(attempt).rejects.toBeInstanceOf(ExportIncomplete);
    expect(controller.blockedLineIds).toEqual([]);
  });

  test("successful export clears previous server-only blockers", async () => {
    const controller = new InventoryController({ ...uncounted, incompleteCount: 0, lines: [{ ...uncounted.lines[0]!, quantity: "1" }] }, async () => new Response());
    await expect(exportInventory(controller, async () => new Response(JSON.stringify({ lineIds: ["line-1"] }), { status: 422 }))).rejects.toBeInstanceOf(ExportIncomplete);
    expect(controller.blockedLineIds).toEqual(["line-1"]);
    expect(await exportInventory(controller, async () => new Response(JSON.stringify({ id: "snapshot-1" }), { status: 201 }))).toBe("snapshot-1");
    expect(controller.blockedLineIds).toEqual([]);
  });
});
