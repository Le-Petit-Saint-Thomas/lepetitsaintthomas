import { Dec, roundMoney, roundQuantity as roundQty, roundUnitPrice } from "./decimal";
import { convertFromInvoiceLine } from "./units";
import { acceptedPriceEvidence, isShadowEvidence } from "./acceptance";
import type {
  InvoiceLine,
  Ledger,
  NormalizedPrice,
  Product,
} from "./types";

const MONTH_MS = 30.4375 * 24 * 60 * 60 * 1000;
export const DEFAULT_STALE_PRICE_DAYS = 90;

function finiteNumber(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function normalizePrice(line: Pick<InvoiceLine, "quantity" | "packSizeValue" | "packSizeUnit" | "printedUnit" | "unitPriceHT" | "netUnitPrice" | "totalHT" | "discountAmount" | "discountPercent">): NormalizedPrice | null {
  const converted = convertFromInvoiceLine(line);
  if (converted.status !== "ok") return null;
  return {
    normalizedUnit: converted.normalizedUnit,
    normalizedUnitPriceHT: converted.normalizedUnitPriceHT,
    normalizedQuantity: converted.normalizedQuantity,
  };
}

export function roundCurrency(value: number): number {
  return roundMoney(value);
}

export function roundQuantity(value: number): number {
  return roundQty(value);
}

export function applyNormalizedPrice(line: InvoiceLine): InvoiceLine {
  const converted = convertFromInvoiceLine(line);
  if (converted.status === "ok") {
    return {
      ...line,
      normalizedUnit: converted.normalizedUnit,
      normalizedUnitPriceHT: converted.normalizedUnitPriceHT,
      normalizedQuantity: converted.normalizedQuantity,
      lineNet: converted.netHT,
    };
  }
  return {
    ...line,
    normalizedUnit: undefined,
    normalizedUnitPriceHT: undefined,
    normalizedQuantity: undefined,
    status: line.status === "confirmed" ? "review" : line.status,
    reviewReason: line.reviewReason ?? converted.reason,
  };
}

export function isAdmissibleObservation(line: InvoiceLine, product?: Product, asOf = new Date()): boolean {
  if (isShadowEvidence(line) || line.status !== "confirmed" || line.reviewReason || line.excludedFromValuation) return false;
  if (!finiteNumber(line.normalizedUnitPriceHT) || line.normalizedUnitPriceHT < 0) return false;
  if (product && line.normalizedUnit !== product.unit) return false;
  if (!line.invoiceDate) return false;
  const invoiceTime = new Date(line.invoiceDate).getTime();
  if (Number.isNaN(invoiceTime) || invoiceTime > asOf.getTime()) return false;
  return true;
}

/** Accepted price observations, before display windows or daily averaging. */
export function validatedPriceHistory(
  ledger: Ledger,
  options: { productId?: string; asOf?: Date; order?: "newest-first" | "ledger" } = {}
): InvoiceLine[] {
  const { productId, asOf = new Date(), order = "newest-first" } = options;
  const lines = ledger.lines
    .filter((line) => (productId === undefined || line.productId === productId)
      && acceptedPriceEvidence(line, ledger.documents.find((document) => document.id === line.documentId))
      && isAdmissibleObservation(line, ledger.products.find((product) => product.id === line.productId), asOf));
  return order === "ledger" ? lines : lines.sort((a, b) => (b.invoiceDate ?? "").localeCompare(a.invoiceDate ?? ""));
}

export function weightedAverageUnitPrice(lines: InvoiceLine[]): number | undefined {
  let weighted = Dec.zero();
  let weight = Dec.zero();
  for (const line of lines) {
    if (!finiteNumber(line.normalizedUnitPriceHT) || !finiteNumber(line.normalizedQuantity) || line.normalizedQuantity <= 0) continue;
    weighted = weighted.add(Dec.from(line.normalizedUnitPriceHT).mul(line.normalizedQuantity));
    weight = weight.add(line.normalizedQuantity);
  }
  if (weight.isZero()) return undefined;
  return roundUnitPrice(weighted.div(weight));
}

export function latestValidatedPrice(
  ledger: Ledger,
  productId: string,
  options: { asOf?: Date; months?: number; staleDays?: number } = {}
): { line: InvoiceLine; product?: Product; method: "latest" | "daily-qty-weighted"; stale: boolean; ageDays: number } | null {
  const asOf = options.asOf ?? new Date();
  const product = ledger.products.find((candidate) => candidate.id === productId);
  const candidates = validatedPriceHistory(ledger, { productId, asOf });
  const latestDate = candidates[0]?.invoiceDate;
  if (!latestDate) return null;
  const sameDay = candidates.filter((line) => line.invoiceDate === latestDate);
  const ageDays = Math.max(0, Math.floor((asOf.getTime() - new Date(latestDate).getTime()) / (24 * 60 * 60 * 1000)));
  const staleDays = options.staleDays ?? DEFAULT_STALE_PRICE_DAYS;
  if (sameDay.length === 1) {
    return { line: sameDay[0], product, method: "latest", stale: ageDays > staleDays, ageDays };
  }
  const weighted = weightedAverageUnitPrice(sameDay);
  if (!finiteNumber(weighted)) return { line: sameDay[0], product, method: "latest", stale: ageDays > staleDays, ageDays };
  return {
    line: { ...sameDay[0], normalizedUnitPriceHT: weighted },
    product,
    method: "daily-qty-weighted",
    stale: ageDays > staleDays,
    ageDays,
  };
}

export function mercuriale(ledger: Ledger, months = 12, asOf = new Date()): Array<{
  product: Product;
  latest?: InvoiceLine;
  history: InvoiceLine[];
  stale?: boolean;
  ageDays?: number;
  method?: "latest" | "daily-qty-weighted";
}> {
  const start = asOf.getTime() - Math.min(24, Math.max(8, months)) * MONTH_MS;
  return ledger.products.filter((product) => !product.archivedAt).map((product) => {
    const history = validatedPriceHistory(ledger, { productId: product.id, asOf }).filter((line) => new Date(line.invoiceDate as string).getTime() >= start);
    const latest = latestValidatedPrice(ledger, product.id, { asOf });
    return {
      product,
      latest: latest?.line,
      history,
      stale: latest?.stale,
      ageDays: latest?.ageDays,
      method: latest?.method,
    };
  });
}

export type CountedQuantities = Record<string, number | null | undefined>;

export function valueInventory(
  ledger: Ledger,
  quantities: CountedQuantities,
  asOf = new Date(),
  options: { staleDays?: number } = {}
): {
  lines: Array<{
    product: Product;
    quantity: number | null;
    counted: boolean;
    price?: number;
    priceDate?: string;
    stale?: boolean;
    value?: number;
    missingPrice: boolean;
  }>;
  total: number;
  uncounted: number;
  missingPrice: number;
} {
  const lines = ledger.products.filter((product) => !product.archivedAt).map((product) => {
    const raw = quantities[product.id];
    const counted = raw !== null && raw !== undefined && Number.isFinite(Number(raw));
    const quantity = counted ? Math.max(0, Number(raw)) : null;
    const latest = latestValidatedPrice(ledger, product.id, { asOf, staleDays: options.staleDays });
    const usable = latest && !latest.stale ? latest.line.normalizedUnitPriceHT : undefined;
    const missingPrice = counted && quantity !== null && quantity > 0 && !finiteNumber(usable);
    let value: number | undefined;
    if (counted && quantity === 0) value = 0;
    else if (counted && finiteNumber(usable) && quantity !== null) value = roundCurrency(Dec.from(quantity).mul(usable).toNumber());
    return {
      product,
      quantity,
      counted,
      price: usable,
      priceDate: latest?.line.invoiceDate,
      stale: latest?.stale,
      value,
      missingPrice,
    };
  });
  return {
    lines,
    total: roundCurrency(lines.reduce((sum, line) => sum + (line.value ?? 0), 0)),
    uncounted: lines.filter((line) => !line.counted).length,
    missingPrice: lines.filter((line) => line.missingPrice).length,
  };
}
