import { describe, expect, test, vi } from "vitest";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
import type { Inventory, InventoryLine } from "../contracts";
import { snapshotLines } from "../inventory/workbook";
import { MercurialHttpError } from "../mercurial/http";
import { ExportIncomplete, exportInventory } from "./export-inventory";
import { InventoryController } from "./inventory-controller";

const line: InventoryLine = {
  id: "a", sourceLineId: null, variantKey: null, supplierName: null, supplierReference: null,
  description: "Synthetic item", unit: "kg", unitPrice: "1", quantity: "1", position: 0,
};
const inventory: Inventory = {
  id: "inventory", date: "2026-09-28", revision: 0, incompleteCount: 0,
  createdAt: "2026-09-28T00:00:00Z", updatedAt: "2026-09-28T00:00:00Z", lines: [line],
};

function serverExportResponse(value: Inventory): Response {
  try {
    snapshotLines(value);
    return Response.json({ id: `snapshot-${value.revision}` }, { status: 201 });
  } catch (error) {
    if (!(error instanceof MercurialHttpError)) throw error;
    return Response.json({ error: error.message, code: error.code, lineIds: error.lineIds }, { status: error.status });
  }
}

function savedController(initial: Inventory) {
  let saved = initial;
  const controller = new InventoryController(initial, async (patch) => {
    if (patch.operation !== "update") throw new Error("Unexpected operation");
    saved = { ...saved, revision: saved.revision + 1, lines: saved.lines.map((item) => item.id === patch.lineId ? { ...item, ...patch.changes } : item) };
    return Response.json(saved);
  });
  return { controller, exportSaved: () => exportInventory(controller, async () => serverExportResponse(saved)) };
}

describe("inventory export blocker reconciliation", () => {
  test.each([
    { quantity: "1234567890123456", unitPrice: "1" },
    { quantity: "1", unitPrice: "99999999.12345678" },
    { quantity: "123456789012345", unitPrice: "1.1" },
    { quantity: "100000000000", unitPrice: "100000000000" },
  ])("description edits retain a line whose exported numbers remain invalid: %j", async (numbers) => {
    const initial = { ...inventory, lines: [{ ...line, ...numbers }] };
    expect(() => snapshotLines(initial)).toThrowError(expect.objectContaining({ code: "incomplete_inventory", lineIds: ["a"] }));
    const { controller, exportSaved } = savedController(initial);
    await expect(exportSaved()).rejects.toBeInstanceOf(ExportIncomplete);
    controller.update("a", { description: "Corrected description" });
    await controller.settled();
    expect(() => snapshotLines(controller.draft)).toThrowError(expect.objectContaining({ code: "incomplete_inventory", lineIds: ["a"] }));
    expect(controller.blockedLineIds).toEqual(["a"]);

    controller.update("a", { quantity: "1", unitPrice: "1" });
    await controller.settled();
    expect(snapshotLines(controller.draft).total).toBe("1.00");
    expect(controller.blockedLineIds).toEqual([]);
  });

  test.each([
    { first: "500000000000001", second: "500000000000002", corrected: "1", total: "500000000000003.00" },
    { first: "90000000000000000000", second: "90000000000000000000", corrected: "0", total: "90000000000000000000.00" },
  ])("total blockers clear together only after the aggregate is exportable: %j", async ({ first, second, corrected, total }) => {
    const initial = { ...inventory, lines: [{ ...line, quantity: first }, { ...line, id: "b", quantity: second, position: 1 }] };
    expect(() => snapshotLines(initial)).toThrowError(expect.objectContaining({ code: "excel_precision", lineIds: ["a", "b"] }));
    const { controller, exportSaved } = savedController(initial);
    await expect(exportSaved()).rejects.toBeInstanceOf(ExportIncomplete);
    controller.update("a", { description: "Corrected description" });
    await controller.settled();
    expect(() => snapshotLines(controller.draft)).toThrowError(expect.objectContaining({ code: "excel_precision", lineIds: ["a", "b"] }));
    expect(controller.blockedLineIds).toEqual(["a", "b"]);

    controller.update("a", { quantity: corrected });
    await controller.settled();
    expect(snapshotLines(controller.draft).total).toBe(total);
    expect(controller.blockedLineIds).toEqual([]);
  });

  test("an older successful export cannot clear a newer revision's precision rejection", async () => {
    let release!: (response: Response) => void;
    let started!: () => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    const requestStarted = new Promise<void>((resolve) => { started = resolve; });
    const { controller, exportSaved } = savedController(inventory);
    const olderResponse = serverExportResponse(controller.draft);
    const olderExport = exportInventory(controller, async () => { started(); return pending; });
    await requestStarted;
    controller.update("a", { quantity: "1234567890123456" });
    await controller.settled();
    await expect(exportSaved()).rejects.toBeInstanceOf(ExportIncomplete);
    expect(controller.blockedLineIds).toEqual(["a"]);
    release(olderResponse);
    expect(await olderExport).toBe("snapshot-0");
    expect(controller.blockedLineIds).toEqual(["a"]);
  });
});
