import { verifiedNativeSourceV3Amounts } from "./source-proof-receipts";
import Decimal from "decimal.js";
import type { AssessmentIdentity, ExtractedInvoice, ExtractedLine, QuantityUnit, ReviewFinding } from "../contracts";
import { hasSupportedPriceBasis, hasSupportedQuantityEvidence } from "../pricing/unit-evidence";
import { hasSupportedNetAmountEvidence } from "../pricing/net-amount-evidence";
import { hasSupportedInvoiceBilling } from "./billing-support";
import { sourceRoleConflicts } from "./source-role";
import { hasSupportedNonBilledAmounts } from "../pricing/non-billed-amounts";

function hasCompletePackageConversion(line: ExtractedLine): boolean {
  let unit: QuantityUnit = "pack";
  for (const factor of line.packFactors) {
    if (factor.fromUnit !== unit) return false;
    unit = factor.toUnit;
  }
  return unit !== "pack";
}

const labelText = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
const D = Decimal.clone({ precision: 120, rounding: Decimal.ROUND_HALF_UP });

/** This is an integrity check, not a way to calculate or repair an observation.
 * Compare only an explicitly shared printed quantity/price basis. */
function contradictsPrintedArithmetic(line: ExtractedLine): boolean {
  if (!line.quantity || !line.quantityUnit || !line.unitPrice || !line.unitPriceColumn || !line.priceBasis || !line.netAmount
    || line.quantityUnit.value !== line.priceBasis.unit || new D(line.quantity.value).lte(0)) return false;
  const units = new D(line.quantity.value).div(line.priceBasis.quantity);
  let unitPrice = new D(line.unitPrice.value);
  let total = unitPrice.mul(units);
  if (!hasNetPriceColumn(line)) for (const discount of line.discounts) {
    if (discount.kind === "percent") {
      const multiplier = new D(1).minus(new D(discount.value).div(100));
      unitPrice = unitPrice.mul(multiplier);
      total = total.mul(multiplier);
    } else {
      unitPrice = unitPrice.minus(new D(discount.value).div(units));
      total = total.minus(discount.value);
    }
  }
  const matches = (amount: Decimal) => amount.toDecimalPlaces(2).minus(new D(line.netAmount!.value).toDecimalPlaces(2)).abs().lte("0.01");
  return !matches(total) && !matches(unitPrice.toDecimalPlaces(2).mul(units));
}

function hasNetPriceColumn(line: ExtractedLine): boolean {
  const column = labelText(line.unitPriceColumn?.value ?? "");
  return /\bnet\b|apres\s+remise|after\s+discount/.test(column)
    && !/\b(?:brut|gross)\b|avant\s+remise|before\s+discount/.test(column);
}

export function reviewFindings(invoice: ExtractedInvoice, identity?: AssessmentIdentity, capability?: object): ReviewFinding[] {
  const nativeAmounts = verifiedNativeSourceV3Amounts(invoice, identity, capability);
  const reasons: ReviewFinding[] = [];
  const add = (code: string, message: string, lineId?: string, blocksInvoice = true,
    scope: ReviewFinding["scope"] = "financial") =>
    reasons.push({ code, message, ...(lineId ? { lineId } : {}), blocksInvoice, scope });
  if (invoice.kind === "unknown") add("document_role", "document role uncertain", undefined, true, "eligibility");
  for (const conflict of sourceRoleConflicts(invoice, identity)) reasons.push({ ...conflict, blocksInvoice: true, scope: "eligibility" });
  if (invoice.kind !== "purchase_invoice") return reasons;
  if (!hasSupportedInvoiceBilling(invoice, identity, capability)) add("billing_role", "buyer billing identity lacks complete source support", undefined, true, "eligibility");
  if (invoice.issues.length || [...invoice.lines, ...invoice.charges].some((line) => line.issues.length))
    add("provider_issues", "provider reported unresolved fields");
  if (!invoice.seller.name || !invoice.buyer.name || !invoice.number || !invoice.date) add("identity_missing", "identity field absent", undefined, true, "eligibility");
  if (!invoice.lines.length) add("body_missing", "purchase body absent");
  if (!invoice.totals.net) add("net_total_missing", "net total absent");
  if (!hasSupportedNonBilledAmounts(invoice)) add("non_billed_amount_unproven", "non-billed transport lacks complete native source support");
  for (const line of invoice.lines) {
    // These local diagnostics still trigger source recovery, but the shared
    // pricing guards independently withhold the affected line. Copying them to
    // generic issues would veto unrelated, financially reconciled rows.
    if (!line.quantity) add("quantity_missing", "product quantity absent", line.id, false);
    if (!line.netAmount) add("net_amount_missing", "product observation absent", line.id);
    if (!line.quantityUnit) add("unit_missing", "product unit absent", line.id, false);
    if (line.quantity && line.quantityUnit && !hasSupportedQuantityEvidence(line))
      add("quantity_support", "quantity unit or conversion lacks printed support", line.id, false);
    if (line.unitPrice && line.unitPriceColumn
      && ((line.priceBasis && !hasSupportedPriceBasis(line)) || (hasNetPriceColumn(line) && !line.priceBasis)))
      // A missing basis prevents using the printed rate. Assessment can still
      // value a proven net amount/base quantity, or withhold this line when
      // its quantity or an asserted basis is unsupported.
      add("price_basis_support", "printed price basis absent or unsupported", line.id, false);
    if (line.unitPrice && hasNetPriceColumn(line) && !line.priceBasis && line.netAmount
      && !hasSupportedNetAmountEvidence(line) && !nativeAmounts?.includes(line.id))
      add("net_amount_support", "net line amount lacks before-tax amount-column support", line.id);
    if (line.quantityUnit?.value === "pack" && !hasCompletePackageConversion(line))
      add("package_missing", "package conversion absent", line.id, false);
    if (!/\p{L}/u.test(line.description.value)) add("description_heading", "product description lacks shared heading", line.id);
    if (contradictsPrintedArithmetic(line)) add("row_arithmetic", "printed row arithmetic does not reconcile", line.id);
    const column = labelText(line.unitPriceColumn?.value ?? "");
    if (/\b(?:conditionnement|condition|cond|colis|quantite|qte|poids)\b/.test(column)
      && !/\b(?:prix|p\.?u\.?|tarif|price|rate)\b/.test(column))
      add("price_column", "unit price cites a quantity or packaging column", line.id);
  }
  if ([invoice.totals.net, ...invoice.lines.map((line) => line.netAmount)].some((amount) => amount?.evidence.some((quote) => {
    const text = labelText(quote.text);
    return /\bttc\b|tax[- ]inclusive|incl\.?\s+tax/.test(text) && !/\bht\b|hors\s+taxe|excl\.?\s+tax/.test(text);
  }))) add("net_tax_column", "net amount cites tax-inclusive column");
  if (invoice.charges.some((line) => line.kind === "unknown" || !line.netAmount)) add("charge_uncertain", "charge observation uncertain");
  const charges = invoice.charges.filter((line) => line.kind !== "tax");
  const rows = [...invoice.lines, ...charges];
  if (invoice.totals.net && rows.every((line) => Boolean(line.netAmount))) {
    const sum = rows.reduce((value, line) => {
      const amount = new D(line.netAmount!.value);
      return value.plus(line.kind === "discount" ? amount.abs().negated() : amount);
    }, new D(0));
    if (sum.minus(invoice.totals.net.value).abs().greaterThan("0.02")) add("net_reconciliation", "net total does not reconcile");
  }
  if (invoice.totals.net && invoice.totals.tax && invoice.totals.gross
    && new D(invoice.totals.net.value).plus(invoice.totals.tax.value).minus(invoice.totals.gross.value).abs().gt("0.02"))
    add("tax_reconciliation", "tax total does not reconcile");
  return reasons;
}

export function reviewReasons(invoice: ExtractedInvoice, identity?: AssessmentIdentity): string[] {
  return [...new Set(reviewFindings(invoice, identity).map((finding) => finding.message))];
}
