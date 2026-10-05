import { describe, expect, it, vi } from "vitest";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
import * as XLSX from "xlsx";
import type { Inventory } from "../contracts";
import { snapshotLines, buildInventoryWorkbook } from "./workbook";
const base: Inventory = {
  id: "inventory",
  date: "2026-09-28",
  revision: 2,
  createdAt: "2026-09-28T00:00:00.000Z",
  updatedAt: "2026-09-28T00:00:00.000Z",
  incompleteCount: 0,
  lines: [],
};
const line = {
  id: "line",
  sourceLineId: null,
  variantKey: null,
  supplierName: "Supplier",
  supplierReference: "001",
  description: "Coffee",
  unit: "kg" as const,
  unitPrice: "24.42",
  quantity: "8",
  position: 0,
};
describe("immutable inventory workbook", () => {
  it("blocks uncounted or positive incomplete lines and identifies them, but allows zero without price", () => {
    expect(() =>
      snapshotLines({ ...base, lines: [{ ...line, quantity: null }] }),
    ).toThrowError(expect.objectContaining({ status: 422, lineIds: ["line"] }));
    for (const change of [
      { unit: null },
      { unitPrice: null },
      { description: "  " },
    ])
      expect(() =>
        snapshotLines({ ...base, lines: [{ ...line, ...change }] }),
      ).toThrowError(
        expect.objectContaining({ status: 422, lineIds: ["line"] }),
      );
    expect(
      snapshotLines({
        ...base,
        lines: [
          {
            ...line,
            quantity: "0",
            description: "",
            unit: null,
            unitPrice: null,
          },
        ],
      }),
    ).toMatchObject({
      total: "0.00",
      lines: [{ quantity: "0", value: "0.00" }],
    });
  });
  it("rounds each line half up with high precision before summing", () => {
    const result = snapshotLines({
      ...base,
      lines: [
        { ...line, quantity: "3", unitPrice: "0.335" },
        { ...line, id: "other", quantity: "3", unitPrice: "0.335" },
      ],
    });
    expect(result.lines.map((l) => l.value)).toEqual(["1.01", "1.01"]);
    expect(result.total).toBe("2.02");
  });
  it("refuses decimals Excel cannot represent without silently changing saved numbers", () => {
    for (const change of [
      { quantity: "9007199254740993" },
      { unitPrice: "99999999.12345678" },
      { quantity: "99999999999999999999", unitPrice: "99999999999999999999" },
    ])
      expect(() =>
        snapshotLines({ ...base, lines: [{ ...line, ...change }] }),
      ).toThrowError(
        expect.objectContaining({ status: 422, lineIds: ["line"] }),
      );
  });
  it("produces an actual XLSX with source columns, formulas, cached values and rounded total", () => {
    const values = snapshotLines({
      ...base,
      lines: [
        { ...line, quantity: "3", unitPrice: "0.335" },
        { ...line, id: "zero", quantity: "0", unitPrice: null, unit: null },
      ],
    });
    const bytes = buildInventoryWorkbook({
      ...base,
      ...values,
      id: "export",
      inventoryId: base.id,
    });
    const wb = XLSX.read(bytes, { type: "buffer", cellFormula: true });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    expect(sheet.A2.v).toBe("Coffee");
    expect(sheet.B2.v).toBe("Supplier");
    expect(sheet.C2).toMatchObject({ t: "s", v: "001" });
    expect(sheet.D2.v).toBe("kg");
    expect(sheet.E2.v).toBe(3);
    expect(sheet.F2.v).toBe(0.335);
    expect(sheet.G2).toMatchObject({ f: "ROUND(E2*F2,2)", v: 1.01 });
    expect(sheet.E3.v).toBe(0);
    expect(sheet.F3?.v).toBeUndefined();
    expect(sheet.G3.v).toBe(0);
    expect(sheet.G4).toMatchObject({ f: "SUM(G2:G3)", v: 1.01 });
  });
});
