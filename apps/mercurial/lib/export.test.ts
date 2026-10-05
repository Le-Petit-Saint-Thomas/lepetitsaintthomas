import * as XLSX from "xlsx";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createSeedLedger } from "./fixtures";
import { buildInventorySnapshotWorkbook, buildInventoryWorkbook, buildMercurialeWorkbook } from "./export";
import { createPriceHistoryLedger, PRICE_HISTORY_AS_OF, rejectedPriceObservations } from "./price-history.test-fixtures";
import type { InventorySnapshot } from "./types";

function parseInventory(workbook: Buffer) {
  const parsed = XLSX.read(workbook, { type: "buffer", cellStyles: true });
  return parsed.Sheets.Inventaire;
}

describe("exports XLSX", () => {
  test("produit un classeur inventaire avec cellules numériques", () => {
    const workbook = buildInventoryWorkbook(createSeedLedger(), { "product-farine-t65": 7 });
    const parsed = XLSX.read(workbook, { type: "buffer", cellStyles: true });
    const sheet = parsed.Sheets.Inventaire;
    expect(sheet.A1.v).toBe("Produit");
    expect(sheet.C2.v).toBe(7);
    expect(typeof sheet.E2.v).toBe("number");
    expect(sheet.E2.f).toContain("ROUND(C2*D2,2)");
    expect(sheet.C2.z === "0.000" || sheet.C2.z === undefined).toBe(true);
    expect(typeof sheet.D2.v).toBe("number");
  });

  test("distingue une quantité non comptée (vide), zéro compté et quantité positive", () => {
    // Products order: farine, huile, serviette.
    const workbook = buildInventoryWorkbook(createSeedLedger(), {
      "product-farine-t65": null,
      "product-huile-olive": 0,
      "product-serviette": 4,
    });
    const sheet = parseInventory(workbook);

    expect(sheet.C2?.v ?? "").toBe("");
    expect(sheet.C2?.t).toBe("s");
    expect(sheet.C3?.v).toBe(0);
    expect(sheet.C4?.v).toBe(4);

    // The value column keeps the same distinction: blank formula result for an
    // uncounted product, 0 for a counted empty stock.
    expect(sheet.E2?.v ?? "").toBe("");
    expect(sheet.E3?.v).toBe(0);
  });

  test("n'utilise jamais une quantité absente du ledger comme zéro", () => {
    const workbook = buildInventoryWorkbook(createSeedLedger(), {});
    const sheet = parseInventory(workbook);
    expect(sheet.C2?.v ?? "").toBe("");
    expect(sheet.C3?.v ?? "").toBe("");
    expect(sheet.C4?.v ?? "").toBe("");
  });

  test("l'export d'un inventaire clôturé fige les valeurs sans formule", () => {
    const workbook = buildInventoryWorkbook(createSeedLedger(), { "product-farine-t65": 7 }, { closed: true });
    const parsed = XLSX.read(workbook, { type: "buffer" });
    expect(parsed.Sheets.Inventaire.E2.f).toBeUndefined();
    expect(parsed.Sheets.Inventaire.E2.v).toBe(87.5);
  });

  test("l'export d'un instantané historique restitue les valeurs enregistrées", () => {
    const snapshot: InventorySnapshot = {
      id: "snapshot-1",
      createdAt: "2026-09-20T10:00:00.000Z",
      closed: true,
      closedAt: "2026-09-20T10:00:00.000Z",
      totalHT: 87.5,
      lines: [
        { productId: "product-farine-t65", productName: "Farine T65", unit: "kg", quantity: null },
        { productId: "product-huile-olive", productName: "Huile d'olive", unit: "L", quantity: 0, unitPriceHT: 12.34, valueHT: 0 },
        { productId: "product-serviette", productName: "Serviette papier", unit: "piece", quantity: 7, unitPriceHT: 12.5, valueHT: 87.5 },
      ],
    };
    const sheet = parseInventory(buildInventorySnapshotWorkbook(snapshot));

    expect(sheet.C2?.v ?? "").toBe("");
    expect(sheet.C3?.v).toBe(0);
    expect(sheet.C4?.v).toBe(7);
    expect(sheet.E4?.v).toBe(87.5);
    expect(sheet.E4?.f).toBeUndefined();
    expect(sheet.A5?.v).toBe("TOTAL");
    expect(sheet.E5?.v).toBe(87.5);
  });

  test("produit aussi la mercuriale historique", () => {
    const workbook = buildMercurialeWorkbook(createSeedLedger(), 12);
    const parsed = XLSX.read(workbook, { type: "buffer" });
    expect(parsed.SheetNames).toContain("Mercuriale");
    expect(parsed.Sheets.Mercuriale.F2.t).toBe("n");
    expect(XLSX.utils.sheet_to_json(parsed.Sheets.Mercuriale, { header: 1 })[0]).not.toContain("Référence");
  });

  test("le classeur inventaire ne contient que la feuille Inventaire", () => {
    const parsed = XLSX.read(buildInventoryWorkbook(createSeedLedger(), {}), { type: "buffer" });
    expect(parsed.SheetNames).toEqual(["Inventaire"]);
  });

  test("le classeur mercuriale garde les trois feuilles documentées", () => {
    const parsed = XLSX.read(buildMercurialeWorkbook(createSeedLedger(), 12), { type: "buffer" });
    expect(parsed.SheetNames).toEqual(["Mercuriale", "Historique des prix", "Fournisseurs"]);
  });
});

describe("accepted price history in XLSX", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(PRICE_HISTORY_AS_OF); });
  afterEach(() => { vi.useRealTimers(); });

  test.each(rejectedPriceObservations)("both price sheets exclude $name", (rejection) => {
    const ledger = createPriceHistoryLedger(rejection);
    const before = structuredClone(ledger);
    const workbook = XLSX.read(buildMercurialeWorkbook(ledger, 12), { type: "buffer" });
    const history = XLSX.utils.sheet_to_json(workbook.Sheets["Historique des prix"]);
    expect(history).toEqual([
      expect.objectContaining({ Document: "before", "Prix HT / unité": 10, Quantité: 1 }),
      expect.objectContaining({ Document: "latest", "Prix HT / unité": 12, Quantité: 1 }),
    ]);
    expect(XLSX.utils.sheet_to_json(workbook.Sheets.Mercuriale)).toEqual([
      expect.objectContaining({ Date: "2026-09-15", "Prix HT / unité": 12 }),
      expect.objectContaining({ Date: "2026-09-01", "Prix HT / unité": 10 }),
    ]);
    expect(ledger).toEqual(before);
  });

  test("history keeps ledger order, old prices, archived products and unmatched labels", () => {
    const ledger = createPriceHistoryLedger();
    ledger.lines[0]!.invoiceDate = "2020-01-01";
    ledger.lines[1]!.invoiceDate = "2026-01-01";
    ledger.lines[2]!.invoiceDate = "2026-09-22";
    ledger.products.push({ ...ledger.products[0]!, id: "archived", name: "Archived product", archivedAt: "2026-09-01" });
    ledger.lines.push(
      { ...ledger.lines[2]!, id: "archived-line", productId: "archived", normalizedUnitPriceHT: 0 },
      { ...ledger.lines[2]!, id: "unmatched-line", productId: undefined, originalDescription: "=Unmatched" },
    );
    // Insertion order differs from invoice-date order, including equal-day rows.
    ledger.lines = [ledger.lines[2]!, ledger.lines[0]!, ledger.lines[1]!, ...ledger.lines.slice(3)];
    const shortWindow = XLSX.read(buildMercurialeWorkbook(ledger, 8), { type: "buffer" });
    const longWindow = XLSX.read(buildMercurialeWorkbook(ledger, 24), { type: "buffer" });
    expect(XLSX.utils.sheet_to_json(shortWindow.Sheets["Historique des prix"])).toEqual([
      expect.objectContaining({ Document: "latest", Date: "2026-09-22", "Prix HT / unité": 12 }),
      expect.objectContaining({ Document: "before", Date: "2020-01-01", "Prix HT / unité": 10 }),
      expect.objectContaining({ Document: "blocked", Date: "2026-01-01", "Prix HT / unité": 1 }),
      expect.objectContaining({ Produit: "Archived product", "Prix HT / unité": 0 }),
      expect.objectContaining({ Produit: "'=Unmatched" }),
    ]);
    expect(XLSX.utils.sheet_to_json(longWindow.Sheets["Historique des prix"])).toEqual(
      XLSX.utils.sheet_to_json(shortWindow.Sheets["Historique des prix"]),
    );
    expect(XLSX.utils.sheet_to_json(shortWindow.Sheets.Mercuriale)).toHaveLength(1);
    expect(XLSX.utils.sheet_to_json(longWindow.Sheets.Mercuriale)).toEqual([
      expect.objectContaining({ Date: "2026-09-22" }),
      expect.objectContaining({ Date: "2026-01-01" }),
    ]);
  });
});
