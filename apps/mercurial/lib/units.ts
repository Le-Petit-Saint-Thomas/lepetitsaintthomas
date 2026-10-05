import { Dec, roundMoney, roundQuantity, roundUnitPrice } from "./decimal";
import type { InvoiceLine, NormalizedUnit, PrintedUnit } from "./types";

const BASE_PRINTED_UNITS = new Set<PrintedUnit>(["kg", "g", "L", "ml", "cl", "piece"]);

export interface ConversionInput {
  billedQuantity: number;
  netHT?: number;
  unitPriceHT?: number;
  netUnitPrice?: number;
  discountPercent?: number;
  discountAmount?: number;
  packSizeValue?: number;
  packSizeUnit?: NormalizedUnit;
  printedUnit: PrintedUnit;
  dozen?: boolean;
}

export type ConversionResult =
  | {
      status: "ok";
      normalizedUnit: NormalizedUnit;
      normalizedQuantity: number;
      normalizedUnitPriceHT: number;
      netHT: number;
    }
  | { status: "review"; reason: string };

function finiteNumber(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function netLineHT(input: ConversionInput): Dec | undefined {
  if (input.billedQuantity <= 0) return undefined;
  if (finiteNumber(input.netHT)) return Dec.from(input.netHT);
  const billed = Dec.from(input.billedQuantity);
  if (finiteNumber(input.netUnitPrice)) return Dec.from(input.netUnitPrice).mul(billed);
  if (!finiteNumber(input.unitPriceHT)) return undefined;
  const gross = Dec.from(input.unitPriceHT).mul(billed);
  if (finiteNumber(input.discountAmount)) return gross.sub(input.discountAmount);
  if (finiteNumber(input.discountPercent)) return gross.mul(Dec.from(1).sub(Dec.from(input.discountPercent).div(100)));
  return gross;
}

function unitFromPrinted(printed: PrintedUnit): NormalizedUnit | undefined {
  if (printed === "kg" || printed === "g") return "kg";
  if (printed === "L" || printed === "ml" || printed === "cl") return "L";
  if (printed === "piece") return "piece";
  return undefined;
}

function convertPrintedQuantity(quantity: Dec, printed: PrintedUnit): { qty: Dec; unit: NormalizedUnit } | undefined {
  if (printed === "kg" || printed === "piece") return { qty: quantity, unit: printed };
  if (printed === "g") return { qty: quantity.div(1000), unit: "kg" };
  if (printed === "L") return { qty: quantity, unit: "L" };
  if (printed === "ml") return { qty: quantity.div(1000), unit: "L" };
  if (printed === "cl") return { qty: quantity.div(100), unit: "L" };
  return undefined;
}

/**
 * Normalize billed quantity into kg / L / piece without double-applying a
 * packaging that is only mentioned when the line is already billed in a base unit.
 */
export function convertInvoiceLine(input: ConversionInput): ConversionResult {
  const net = netLineHT(input);
  if (!net || input.billedQuantity <= 0) {
    return { status: "review", reason: "Montant HT ou quantité facturée inexploitable." };
  }

  const billedInBase = BASE_PRINTED_UNITS.has(input.printedUnit);
  if (billedInBase) {
    let converted = convertPrintedQuantity(Dec.from(input.billedQuantity), input.printedUnit);
    if (!converted) return { status: "review", reason: "Unité imprimée inexploitable." };
    if (input.dozen && converted.unit === "piece") converted = { qty: converted.qty.mul(12), unit: "piece" };
    if (converted.qty.cmp(0) <= 0) return { status: "review", reason: "Quantité normalisée nulle." };
    return {
      status: "ok",
      normalizedUnit: converted.unit,
      normalizedQuantity: roundQuantity(converted.qty),
      normalizedUnitPriceHT: roundUnitPrice(net.div(converted.qty)),
      netHT: roundMoney(net),
    };
  }

  const unit = input.packSizeUnit ?? unitFromPrinted(input.printedUnit);
  const packSize = input.packSizeValue;
  if (!unit || !finiteNumber(packSize) || packSize <= 0) {
    return { status: "review", reason: "Conditionnement ou unité ambiguë." };
  }

  const normalizedQuantity = Dec.from(input.billedQuantity).mul(packSize);
  if (normalizedQuantity.cmp(0) <= 0) return { status: "review", reason: "Quantité normalisée nulle." };
  return {
    status: "ok",
    normalizedUnit: unit,
    normalizedQuantity: roundQuantity(normalizedQuantity),
    normalizedUnitPriceHT: roundUnitPrice(net.div(normalizedQuantity)),
    netHT: roundMoney(net),
  };
}

export function convertFromInvoiceLine(line: Pick<
  InvoiceLine,
  "quantity" | "packSizeValue" | "packSizeUnit" | "printedUnit" | "unitPriceHT" | "netUnitPrice" | "totalHT" | "discountAmount" | "discountPercent"
>): ConversionResult {
  return convertInvoiceLine({
    billedQuantity: line.quantity,
    netHT: line.totalHT,
    unitPriceHT: line.unitPriceHT,
    netUnitPrice: line.netUnitPrice,
    discountPercent: line.discountPercent,
    discountAmount: line.discountAmount,
    packSizeValue: line.packSizeValue,
    packSizeUnit: line.packSizeUnit,
    printedUnit: line.printedUnit,
  });
}
