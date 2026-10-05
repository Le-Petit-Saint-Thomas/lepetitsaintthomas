import * as XLSX from "xlsx";
import { latestValidatedPrice, mercuriale, validatedPriceHistory, valueInventory } from "./pricing";
import { stockQuantities } from "./stock";
import type { CountedQuantities } from "./pricing";
import type { InventorySnapshot, Ledger } from "./types";

const QTY_FORMAT = "0.000";
const UNIT_PRICE_FORMAT = '#,##0.00000 [$€-fr-FR]';
const MONEY_FORMAT = '#,##0.00 [$€-fr-FR]';
const VALUE_FORMULA = (row: number) => `IF(C${row}="","",IF(C${row}=0,0,IF(D${row}="","",ROUND(C${row}*D${row},2))))`;

function cell(value: string | number | undefined, format?: string, formula?: string): XLSX.CellObject {
  if (formula) {
    if (typeof value === "number") return { t: "n", v: value, f: formula, z: format ?? MONEY_FORMAT };
    // Blank formula result: keep the cached value empty so viewers that do not
    // recalculate never display 0 for an uncounted quantity. The writer emits
    // t="str" for a string-valued formula cell.
    return { t: "s", v: "", f: formula, z: format ?? MONEY_FORMAT };
  }
  if (typeof value === "number") return { t: "n", v: value, z: format };
  if (value == null || value === "") return { t: "s", v: "" };
  return { t: "s", v: String(value) };
}

function guardLabel(value: string): string {
  return value.startsWith("=") || value.startsWith("+") || value.startsWith("-") || value.startsWith("@") ? `'${value}` : value;
}

type InventorySheetLine = {
  productName: string;
  unit: string;
  quantity: number | null;
  price?: number;
  value?: number;
};

function inventorySheet(lines: InventorySheetLine[], options: { total: number; formulas: boolean }): XLSX.WorkSheet {
  const sheet: XLSX.WorkSheet = {
    A1: cell("Produit"),
    B1: cell("Unité"),
    C1: cell("Quantité comptée"),
    D1: cell("Prix HT par unité"),
    E1: cell("Valeur du stock HT"),
  };
  lines.forEach((line, index) => {
    const row = index + 2;
    sheet[`A${row}`] = cell(guardLabel(line.productName));
    sheet[`B${row}`] = cell(line.unit);
    sheet[`C${row}`] = line.quantity === null ? cell("") : cell(line.quantity, QTY_FORMAT);
    sheet[`D${row}`] = typeof line.price === "number" ? cell(line.price, UNIT_PRICE_FORMAT) : cell("");
    if (options.formulas) {
      sheet[`E${row}`] = cell(typeof line.value === "number" ? line.value : undefined, MONEY_FORMAT, VALUE_FORMULA(row));
    } else {
      sheet[`E${row}`] = typeof line.value === "number" ? cell(line.value, MONEY_FORMAT) : cell("");
    }
  });
  const totalRow = lines.length + 2;
  sheet[`A${totalRow}`] = cell("TOTAL");
  sheet[`E${totalRow}`] = options.formulas
    ? cell(options.total, MONEY_FORMAT, `SUM(E2:E${totalRow - 1})`)
    : cell(options.total, MONEY_FORMAT);
  sheet["!ref"] = `A1:E${totalRow}`;
  sheet["!cols"] = [{ wch: 28 }, { wch: 10 }, { wch: 18 }, { wch: 20 }, { wch: 22 }];
  Object.assign(sheet, { "!freeze": { xSplit: 0, ySplit: 1, topLeftCell: "A2", view: "frozen" } });
  return sheet;
}

export function buildInventoryWorkbook(ledger: Ledger, quantities: CountedQuantities, options: { closed?: boolean; title?: string } = {}): Buffer {
  const valuation = valueInventory(ledger, quantities);
  const workbook = XLSX.utils.book_new();
  const sheet = inventorySheet(
    valuation.lines.map((line) => ({
      productName: line.product.name,
      unit: line.product.unit,
      quantity: line.counted ? line.quantity : null,
      price: line.price,
      value: line.value,
    })),
    { total: valuation.total, formulas: !options.closed }
  );
  XLSX.utils.book_append_sheet(workbook, sheet, "Inventaire");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx", cellStyles: true });
}

/**
 * Exported historical snapshot: lines come from the recorded snapshot, never
 * from current prices or a fresh valuation. A null quantity stays blank; a
 * counted 0 stays 0.
 */
export function buildInventorySnapshotWorkbook(snapshot: InventorySnapshot): Buffer {
  const workbook = XLSX.utils.book_new();
  const sheet = inventorySheet(
    snapshot.lines.map((line) => ({
      productName: line.productName,
      unit: line.unit,
      quantity: line.quantity,
      price: line.unitPriceHT,
      value: line.valueHT,
    })),
    { total: snapshot.totalHT, formulas: false }
  );
  XLSX.utils.book_append_sheet(workbook, sheet, "Inventaire");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx", cellStyles: true });
}

/**
 * Mercuriale export: the Mercuriale, Historique des prix and Fournisseurs
 * sheets live here, not in the inventory workbook.
 */
export function buildMercurialeWorkbook(ledger: Ledger, months: number): Buffer {
  const asOf = new Date();
  const rows = mercuriale(ledger, months, asOf).flatMap(({ product, history }) =>
    (history.length ? history : [undefined]).map((line) => ({
      Produit: guardLabel(product.name),
      Unité: product.unit,
      Fournisseur: line?.supplier ?? "",
      Date: line?.invoiceDate ?? "",
      "Prix HT / unité": typeof line?.normalizedUnitPriceHT === "number" ? line.normalizedUnitPriceHT : "",
      "Quantité normalisée": typeof line?.normalizedQuantity === "number" ? line.normalizedQuantity : "",
    }))
  );
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(rows);
  for (const address of Object.keys(sheet)) {
    if (!/^[EF]\d+$/.test(address) || address.endsWith("1")) continue;
    const current = sheet[address];
    if (typeof current.v === "number") current.z = address.startsWith("E") ? UNIT_PRICE_FORMAT : QTY_FORMAT;
  }
  sheet["!cols"] = [{ wch: 28 }, { wch: 10 }, { wch: 26 }, { wch: 14 }, { wch: 18 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(workbook, sheet, "Mercuriale");
  // History has no display window or archive filter and retains ledger order.
  const historyRows = validatedPriceHistory(ledger, { asOf, order: "ledger" })
    .map((line) => ({
      Produit: guardLabel(ledger.products.find((product) => product.id === line.productId)?.name ?? line.originalDescription),
      Date: line.invoiceDate ?? "",
      Fournisseur: line.supplier ?? "",
      "Prix HT / unité": line.normalizedUnitPriceHT ?? "",
      Quantité: line.normalizedQuantity ?? "",
      Document: line.documentId,
    }));
  const history = XLSX.utils.json_to_sheet(historyRows);
  XLSX.utils.book_append_sheet(workbook, history, "Historique des prix");
  const suppliers = XLSX.utils.json_to_sheet(
    (ledger.suppliers ?? []).map((supplier) => ({
      Fournisseur: supplier.name,
      Factures: ledger.documents.filter((document) => document.supplier === supplier.name).length,
    }))
  );
  XLSX.utils.book_append_sheet(workbook, suppliers, "Fournisseurs");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

export function inventoryQuantitiesFromLedger(ledger: Ledger): CountedQuantities {
  return stockQuantities(ledger);
}

export function latestPriceForProduct(ledger: Ledger, productId: string): number | undefined {
  return latestValidatedPrice(ledger, productId)?.line.normalizedUnitPriceHT;
}
