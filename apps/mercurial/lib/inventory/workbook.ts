import Decimal from "decimal.js";
import * as XLSX from "xlsx";
import {
  decimalSchema,
  type ExportSnapshot,
  type Inventory,
  type InventoryLine,
} from "../contracts";
import { MercurialHttpError } from "../mercurial/http";

// Two Decimal(28,8) operands can require 56 significant digits before cent rounding.
const Money = Decimal.clone({ precision: 80, rounding: Decimal.ROUND_HALF_UP });
export function incompleteLine(line: InventoryLine): boolean {
  return (
    line.quantity === null ||
    (new Money(line.quantity).gt(0) &&
      (!line.description.trim() || !line.unit || line.unitPrice === null))
  );
}
function excelNumber(value: string): number {
  const decimal = new Money(value);
  const result = Number(value);
  // Excel guarantees 15 significant decimal digits. Never export a silently rounded count or price.
  if (
    !Number.isFinite(result) ||
    decimal.sd() > 15 ||
    !new Money(result.toString()).eq(decimal)
  )
    throw new Error("Unrepresentable Excel number");
  return result;
}
export function snapshotLines(
  inventory: Inventory,
): Pick<ExportSnapshot, "lines" | "total"> {
  const invalid = inventory.lines.filter(incompleteLine).map((line) => line.id);
  const lines: ExportSnapshot["lines"] = [];
  let total = new Money(0);
  for (const line of inventory.lines) {
    if (invalid.includes(line.id)) continue;
    try {
      const quantity = line.quantity!;
      const value = new Money(quantity).times(line.unitPrice ?? 0).toFixed(2);
      decimalSchema.parse(value);
      excelNumber(quantity);
      if (line.unitPrice !== null) excelNumber(line.unitPrice);
      excelNumber(value);
      lines.push({ ...line, quantity, value });
      total = total.plus(value);
    } catch {
      invalid.push(line.id);
    }
  }
  if (invalid.length)
    throw new MercurialHttpError(
      422,
      "Des lignes restent à compléter ou dépassent la précision Excel.",
      "incomplete_inventory",
      invalid,
    );
  const value = total.toFixed(2);
  try {
    decimalSchema.parse(value);
    excelNumber(value);
  } catch {
    throw new MercurialHttpError(
      422,
      "Le total dépasse la précision Excel.",
      "excel_precision",
      lines.map((l) => l.id),
    );
  }
  return { lines, total: value };
}
export function buildInventoryWorkbook(snapshot: ExportSnapshot): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet([
    [
      "Produit",
      "Fournisseur",
      "Référence",
      "Unité",
      "Quantité comptée",
      "Prix HT",
      "Valeur HT",
    ],
    ...snapshot.lines.map((line) => [
      line.description,
      line.supplierName,
      line.supplierReference,
      line.unit,
      excelNumber(line.quantity),
      line.unitPrice === null ? null : excelNumber(line.unitPrice),
      excelNumber(line.value),
    ]),
    ["TOTAL HT", null, null, null, null, null, excelNumber(snapshot.total)],
  ]);
  snapshot.lines.forEach((line, index) => {
    const row = index + 2;
    sheet[`G${row}`] = {
      t: "n",
      f: `ROUND(E${row}*F${row},2)`,
      v: excelNumber(line.value),
      z: "0.00",
    };
    if (sheet[`F${row}`]) sheet[`F${row}`].z = "0.00000000";
    sheet[`E${row}`].z = "0.########";
  });
  const end = snapshot.lines.length + 2;
  sheet[`G${end}`] = {
    t: "n",
    f: snapshot.lines.length ? `SUM(G2:G${end - 1})` : "0",
    v: excelNumber(snapshot.total),
    z: "0.00",
  };
  sheet["!cols"] = [
    { wch: 45 },
    { wch: 28 },
    { wch: 20 },
    { wch: 10 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
  ];
  const workbook = XLSX.utils.book_new();
  workbook.Props = {
    Title: `Inventaire du ${snapshot.date}`,
    CreatedDate: new Date(snapshot.createdAt),
  };
  XLSX.utils.book_append_sheet(workbook, sheet, "Inventaire");
  return XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
    compression: true,
  });
}
