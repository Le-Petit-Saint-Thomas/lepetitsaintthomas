import { Dec, roundMoney, roundUnitPrice } from "./decimal";
import { latestValidatedPrice, validatedPriceHistory, valueInventory, weightedAverageUnitPrice } from "./pricing";
import { stockQuantities } from "./stock";
import type { AlertItem, InvoiceDocument, Ledger, Product } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

function finiteNumber(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function netPurchasesHT(ledger: Ledger, from: Date, to: Date): { amount: number; invoiceCount: number; creditNotes: number } {
  const inPeriod = ledger.documents.filter((document) => {
    if (!document.invoiceDate) return false;
    const time = new Date(document.invoiceDate).getTime();
    return time >= from.getTime() && time <= to.getTime();
  });
  const invoices = inPeriod.filter((document) => document.kind === "invoice" && document.status === "confirmed" && !document.duplicateExcluded);
  const creditNotes = inPeriod.filter((document) => document.kind === "credit_note" && document.status === "confirmed");
  const invoiceAmount = invoices.reduce((sum, document) => sum + (document.totals?.ht ?? lineSum(ledger, document)), 0);
  const creditAmount = creditNotes.reduce((sum, document) => sum + (document.totals?.ht ?? lineSum(ledger, document)), 0);
  return { amount: roundMoney(invoiceAmount - creditAmount), invoiceCount: invoices.length, creditNotes: creditNotes.length };
}

function lineSum(ledger: Ledger, document: InvoiceDocument): number {
  return ledger.lines
    .filter((line) => line.documentId === document.id && !line.excludedFromValuation)
    .reduce((sum, line) => sum + (line.lineNet ?? line.totalHT ?? 0), 0);
}

export function comparableBasketIndex(
  ledger: Ledger,
  baseAt: Date,
  at: Date,
  quantities?: Record<string, number>
): { index: number; productCount: number; coverage: number } | null {
  const q0 = quantities ?? Object.fromEntries(ledger.products.map((product) => [product.id, 1]));
  let numerator = Dec.zero();
  let denominator = Dec.zero();
  let productCount = 0;
  for (const product of ledger.products) {
    const qty = q0[product.id];
    if (!finiteNumber(qty) || qty <= 0) continue;
    const base = latestValidatedPrice(ledger, product.id, { asOf: baseAt, staleDays: Number.POSITIVE_INFINITY });
    const current = latestValidatedPrice(ledger, product.id, { asOf: at, staleDays: Number.POSITIVE_INFINITY });
    if (!base || !current) continue;
    const p0 = base.line.normalizedUnitPriceHT;
    const pt = current.line.normalizedUnitPriceHT;
    if (!finiteNumber(p0) || !finiteNumber(pt) || p0 <= 0) continue;
    numerator = numerator.add(Dec.from(qty).mul(pt));
    denominator = denominator.add(Dec.from(qty).mul(p0));
    productCount += 1;
  }
  if (productCount < 1 || denominator.isZero()) return null;
  return {
    index: roundUnitPrice(numerator.div(denominator).mul(100)),
    productCount,
    coverage: productCount / Math.max(1, ledger.products.length),
  };
}

export function periodWeightedAverage(ledger: Ledger, productId: string, from: Date, to: Date): number | undefined {
  const lines = validatedPriceHistory(ledger, { productId, asOf: to, order: "ledger" }).filter((line) => {
    const time = new Date(line.invoiceDate as string).getTime();
    return time >= from.getTime() && time <= to.getTime();
  });
  return weightedAverageUnitPrice(lines);
}

export function priceRises(ledger: Ledger, asOf = new Date(), threshold = 0.1): Array<{ product: Product; previous: number; latest: number; change: number }> {
  const rises: Array<{ product: Product; previous: number; latest: number; change: number }> = [];
  for (const product of ledger.products) {
    const latest = latestValidatedPrice(ledger, product.id, { asOf, staleDays: Number.POSITIVE_INFINITY });
    if (!latest) continue;
    const previous = validatedPriceHistory(ledger, { productId: product.id, asOf })
      .find((line) => (line.invoiceDate as string) < (latest.line.invoiceDate ?? ""))?.normalizedUnitPriceHT;
    if (!finiteNumber(previous) || previous <= 0 || !finiteNumber(latest.line.normalizedUnitPriceHT)) continue;
    const change = (latest.line.normalizedUnitPriceHT - previous) / previous;
    if (change >= threshold) rises.push({ product, previous, latest: latest.line.normalizedUnitPriceHT, change });
  }
  return rises.sort((a, b) => b.change - a.change);
}

export function deriveAlerts(ledger: Ledger, asOf = new Date(), riseThreshold = 0.1): AlertItem[] {
  const alerts: AlertItem[] = [];
  for (const rise of priceRises(ledger, asOf, riseThreshold)) {
    alerts.push({
      id: `alert-rise-${rise.product.id}`,
      kind: "price_rise",
      productId: rise.product.id,
      message: `Hausse à vérifier pour ${rise.product.name} (${Math.round(rise.change * 100)} %).`,
      status: "open",
      createdAt: asOf.toISOString(),
    });
  }
  for (const product of ledger.products) {
    const latest = latestValidatedPrice(ledger, product.id, { asOf });
    if (latest?.stale) {
      alerts.push({
        id: `alert-stale-${product.id}`,
        kind: "stale_price",
        productId: product.id,
        message: `Prix trop ancien pour ${product.name} (${latest.ageDays} j).`,
        status: "open",
        createdAt: asOf.toISOString(),
      });
    }
  }
  const reviewCount = ledger.lines.filter((line) => line.status === "review" || line.status === "failed").length + ledger.documents.filter((document) => document.status === "review" || document.status === "failed").length;
  if (reviewCount > 0) {
    alerts.push({
      id: "alert-review",
      kind: "review",
      message: `${reviewCount} élément(s) à vérifier.`,
      status: "open",
      createdAt: asOf.toISOString(),
    });
  }
  return alerts;
}

export function dashboardKpis(ledger: Ledger, from: Date, to: Date, asOf = to) {
  const stocks = stockQuantities(ledger);
  const inventory = valueInventory(ledger, stocks, asOf);
  const purchases = netPurchasesHT(ledger, from, to);
  const basket = comparableBasketIndex(ledger, new Date(from.getTime() - (to.getTime() - from.getTime())), asOf);
  const reviewItems = ledger.lines.filter((line) => line.status === "review" || line.status === "failed").length;
  return {
    stockValueHT: inventory.total,
    netPurchasesHT: purchases.amount,
    invoiceCount: purchases.invoiceCount,
    basketIndex: basket?.index,
    reviewItems,
    trackedProducts: ledger.products.length,
    dataFreshness: ledger.imports[0]?.finishedAt ?? ledger.documents[0]?.importedAt,
  };
}
