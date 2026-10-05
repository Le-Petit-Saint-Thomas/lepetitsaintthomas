import { describe, expect, test } from "vitest";
import type { MercurialeRow } from "../contracts";
import { LatestRows, HistorySelection, loadInitialDate } from "./selection";

const row = (id: string, unit: "kg" | "L"): MercurialeRow => ({ id, variantKey: id, supplierKey: "supplier", supplierName: "Supplier", supplierReference: null, description: id, unit, unitPrice: "1.00000000", invoiceDate: "2026-09-01", invoiceId: id, documentId: id, lineId: id, position: 0, status: "ready", reasons: [] });
const deferred = <T>() => { let resolve!: (value: T) => void; return { promise: new Promise<T>((done) => { resolve = done; }), resolve }; };

describe("dated mercuriale and history selection", () => {
  test("initial load uses the selected inventory date", async () => {
    const dates: string[] = [];
    await loadInitialDate(async () => "2026-08-12", async (date) => { dates.push(date); }, "2026-09-28");
    expect(dates).toEqual(["2026-08-12"]);
  });

  test("older dated responses cannot replace newer rows", async () => {
    const first = deferred<MercurialeRow[]>();
    const second = deferred<MercurialeRow[]>();
    const loader = new LatestRows();
    const older = loader.load("2026-08-01", () => first.promise);
    const newer = loader.load("2026-09-01", () => second.promise);
    second.resolve([row("new", "kg")]);
    await newer;
    first.resolve([row("old", "kg")]);
    await older;
    expect(loader.date).toBe("2026-09-01");
    expect(loader.rows.map((item) => item.id)).toEqual(["new"]);
  });

  test("history clears on selection and ignores a late response for another product", async () => {
    const first = deferred<MercurialeRow[]>();
    const second = deferred<MercurialeRow[]>();
    const selection = new HistorySelection();
    const a = row("a", "kg");
    const b = row("b", "L");
    const loadingA = selection.select(a, () => first.promise);
    const loadingB = selection.select(b, () => second.promise);
    expect(selection.selected?.id).toBe("b");
    expect(selection.loading).toBe(true);
    expect(selection.rows).toEqual([]);
    first.resolve([a]);
    await loadingA;
    expect(selection.rows).toEqual([]);
    second.resolve([a, b]);
    await loadingB;
    expect(selection.rows.map((item) => item.id)).toEqual(["b"]);
    selection.clear();
    expect(selection.selected).toBeNull();
  });
});
