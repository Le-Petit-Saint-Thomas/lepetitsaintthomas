import Decimal from "decimal.js";
import type { ExportSnapshot, Inventory, InventoryLine } from "../contracts";
import { decimalSchema } from "../decimal-contract";

// Two Decimal(28,8) operands can require 56 significant digits before cent rounding.
const Money = Decimal.clone({ precision: 80, rounding: Decimal.ROUND_HALF_UP });

export function incompleteLine(line: InventoryLine): boolean {
  return (
    line.quantity === null ||
    (new Money(line.quantity).gt(0) &&
      (!line.description.trim() || !line.unit || line.unitPrice === null))
  );
}

export function excelNumber(value: string): number {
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

type ExportAssessment =
  | { ok: true; values: Pick<ExportSnapshot, "lines" | "total"> }
  | { ok: false; code: "incomplete_inventory" | "excel_precision"; lineIds: string[] };

/** Shared browser/server assessment; it imports no workbook, auth or HTTP runtime. */
export function assessInventoryExport(inventory: Inventory): ExportAssessment {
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
  if (invalid.length) return { ok: false, code: "incomplete_inventory", lineIds: invalid };
  const value = total.toFixed(2);
  try {
    decimalSchema.parse(value);
    excelNumber(value);
  } catch {
    return { ok: false, code: "excel_precision", lineIds: lines.map((line) => line.id) };
  }
  return { ok: true, values: { lines, total: value } };
}
