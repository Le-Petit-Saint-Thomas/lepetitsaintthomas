import { verifiedNativeSourceV3Amounts } from "../extraction-v2/source-proof-receipts";
import { createHash } from "node:crypto";
import Decimal from "decimal.js";
import {
  assessedInvoiceSchema, assessmentIdentitySchema, extractedInvoiceSchema,
  nonnegativeDecimalSchema, type AssessedInvoice, type AssessedLine,
  type AssessmentIdentity, type ExtractedInvoice, type ExtractedLine,
  type QuantityUnit, type Unit,
} from "../contracts";
import { hasSupportedPriceBasis, hasSupportedQuantityEvidence } from "./unit-evidence";
import { hasSupportedNetAmountEvidence } from "./net-amount-evidence";
import { hasSupportedInvoiceBilling } from "../extraction-v2/billing-support";
import { sourceRoleConflicts } from "../extraction-v2/source-role";
import { reviewFindings } from "../extraction-v2/review";

// Private settings avoid depending on another module's Decimal.set().
const D = Decimal.clone({ precision: 120, rounding: Decimal.ROUND_HALF_UP });
const canonical = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const taxId = (value: string) => value.normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "");
const key = (prefix: string, values: unknown[]) => `${prefix}:${createHash("sha256").update(JSON.stringify(values)).digest("hex")}`;

function matches(party: ExtractedInvoice["buyer"], identity?: AssessmentIdentity): boolean {
  if (!identity) return false;
  // A contradictory tax id cannot be rescued by a name.
  if (party.taxId && identity.buyerTaxIds.length > 0) {
    const value = taxId(party.taxId.value);
    return value.length > 0 && identity.buyerTaxIds.some((id) => taxId(id) === value);
  }
  const name = canonical(party.name?.value ?? "");
  return name.length > 0 && identity.buyerNames.some((value) => canonical(value) === name);
}

function metric(unit: QuantityUnit): { unit: Unit; multiplier: string } | null {
  switch (unit) {
    case "kg": return { unit: "kg", multiplier: "1" };
    case "g": return { unit: "kg", multiplier: "0.001" };
    case "mg": return { unit: "kg", multiplier: "0.000001" };
    case "L": case "l": return { unit: "L", multiplier: "1" };
    case "dL": case "dl": return { unit: "L", multiplier: "0.1" };
    case "cL": case "cl": return { unit: "L", multiplier: "0.01" };
    case "mL": case "ml": return { unit: "L", multiplier: "0.001" };
    case "piece": return { unit: "piece", multiplier: "1" };
    case "pack": return null;
  }
}

/** Only ordered, evidenced factors establish contents. Description/capacity text
 * and printed prices are never used to manufacture a base quantity. */
function convert(amount: Decimal, start: QuantityUnit, line: ExtractedLine): { amount: Decimal; unit: Unit } | null {
  for (let index = 1; index < line.packFactors.length; index++) {
    if (line.packFactors[index - 1].toUnit !== line.packFactors[index].fromUnit) return null;
  }
  let quantity = amount;
  let current = start;
  let started = false;
  for (const factor of line.packFactors) {
    if (factor.fromUnit === current) {
      quantity = quantity.mul(factor.factor);
      current = factor.toUnit;
      started = true;
    } else if (started) return null;
  }
  const normalized = metric(current);
  if (!started && line.packFactors.length) {
    const terminal = metric(line.packFactors[line.packFactors.length - 1].toUnit);
    if (!normalized || normalized.unit !== terminal?.unit) return null;
  }
  return normalized ? { amount: quantity.mul(normalized.multiplier), unit: normalized.unit } : null;
}

function withinCent(left: Decimal, right: Decimal): boolean {
  return left.toDecimalPlaces(2).minus(right.toDecimalPlaces(2)).abs().lte("0.01");
}

function isNetColumn(line: ExtractedLine): boolean {
  const column = canonical(line.unitPriceColumn?.value ?? "");
  // A gross/before-discount marker vetoes net authority even if both occur.
  return !/\b(?:brut|gross)\b|avant\s+remise|before\s+discount/.test(column)
    && /\bnet\b|apr[eè]s\s+remise|after\s+discount/.test(column);
}

function arithmeticConsistent(line: ExtractedLine, base: { amount: Decimal; unit: Unit }): boolean {
  if (line.discounts.some((discount) => new D(discount.value).lt(0) || (discount.kind === "percent" && new D(discount.value).gt(100)))) return false;
  // A net line amount remains usable when no evidenced price column exists.
  if (!line.unitPrice || !line.unitPriceColumn || !line.priceBasis) return true;
  if (!hasSupportedPriceBasis(line)) return false;
  const basis = convert(new D(line.priceBasis.quantity), line.priceBasis.unit, line);
  if (!basis || basis.unit !== base.unit || basis.amount.lte(0)) return false;
  const units = base.amount.div(basis.amount);
  const printedPrice = new D(line.unitPrice.value);
  if (printedPrice.lt(0)) return false;
  const net = new D(line.netAmount!.value);
  // Only an established net column can bypass the displayed discounts. It also
  // cannot be reinterpreted as gross when its own arithmetic contradicts the line.
  if (isNetColumn(line)) return withinCent(printedPrice.mul(units), net);
  let discountedUnit = printedPrice;
  let discountedTotal = printedPrice.mul(units);
  for (const discount of line.discounts) {
    const value = new D(discount.value);
    if (value.lt(0) || (discount.kind === "percent" && value.gt(100))) return false;
    if (discount.kind === "percent") {
      const multiplier = new D(1).minus(value.div(100));
      discountedUnit = discountedUnit.mul(multiplier);
      discountedTotal = discountedTotal.mul(multiplier);
    } else {
      discountedUnit = discountedUnit.minus(value.div(units));
      discountedTotal = discountedTotal.minus(value);
    }
  }
  return withinCent(discountedTotal, net) || withinCent(discountedUnit.toDecimalPlaces(2).mul(units), net);
}

function reconcile(invoice: ExtractedInvoice, hasBlockingFinancialFinding: boolean): AssessedInvoice["reconciliation"] {
  if (!invoice.totals.net || invoice.issues.length) return "incomplete";
  let sum = new D(0);
  for (const line of [...invoice.lines, ...invoice.charges]) {
    if (line.kind === "tax") continue;
    if (line.kind === "unknown" || !line.netAmount || line.issues.length) return "incomplete";
    const amount = new D(line.netAmount.value);
    sum = sum.add(line.kind === "discount" ? amount.abs().negated() : amount);
  }
  const net = new D(invoice.totals.net.value);
  if (net.lt(0) || sum.minus(net).abs().gt("0.02")) return "mismatch";
  const { tax, gross } = invoice.totals;
  if (tax && gross && net.plus(tax.value).minus(gross.value).abs().gt("0.02")) return "mismatch";
  return hasBlockingFinancialFinding ? "incomplete" : "matched";
}

function hasPrintedDeliveryChargeLabel(line: ExtractedLine): boolean {
  const designation = canonical(line.description.value);
  if (!/^(?:livraison|frais de (?:livraison|port))$/.test(designation)) return false;
  // A complete designation cell establishes this narrow non-goods role.
  // Delivery vocabulary in a product name or nearby footer does not.
  return line.description.evidence.some((quote) => quote.text.split(/\r?\n|\|/)
    .some((cell) => canonical(cell) === designation));
}

function isNonProductLine(line: ExtractedLine): boolean {
  return ["fee", "tax", "discount"].includes(line.kind) || hasPrintedDeliveryChargeLabel(line);
}

function assessLine(line: ExtractedLine, supplierKey: string | null, invoice: Pick<AssessedInvoice, "status" | "reconciliation">, nativeAmount = false): AssessedLine {
  const reasons: string[] = [];
  const excluded = invoice.status === "excluded" || isNonProductLine(line);
  if (excluded) reasons.push(invoice.status === "excluded" ? "invoice_excluded" : "non_product_line");
  if (invoice.status === "indeterminate") reasons.push("invoice_indeterminate");
  if (invoice.reconciliation !== "matched") reasons.push(`invoice_reconciliation_${invoice.reconciliation}`);
  if (line.issues.length) reasons.push("extraction_line_issues");
  if (line.kind === "unknown") reasons.push("unknown_line_kind");
  if (!line.description.value.trim()) reasons.push("missing_description");

  let baseQuantity: string | null = null;
  let unit: Unit | null = null;
  let unitPrice: string | null = null;
  const base = line.quantity && line.quantityUnit && hasSupportedQuantityEvidence(line)
    ? convert(new D(line.quantity.value), line.quantityUnit.value, line) : null;
  if (!base || base.amount.lte(0)) reasons.push("base_quantity_unestablished");
  else {
    unit = base.unit;
    const value = base.amount.toFixed();
    if (!nonnegativeDecimalSchema.safeParse(value).success) reasons.push("base_quantity_out_of_range");
    else baseQuantity = value;
  }
  if (nativeAmount && line.quantityUnit?.value === "pack" && (!line.priceBasis || !hasSupportedPriceBasis(line)))
    reasons.push("pack_price_basis_unestablished");
  if (!line.netAmount) reasons.push("net_amount_missing");
  else if (new D(line.netAmount.value).lt(0)) reasons.push("negative_product_amount");
  else if (line.unitPrice && isNetColumn(line) && !line.priceBasis && !hasSupportedNetAmountEvidence(line) && !nativeAmount)
    reasons.push("net_amount_role_unestablished");
  else if (base && base.amount.gt(0) && !arithmeticConsistent(line, base)) reasons.push("line_arithmetic_mismatch");

  if (!excluded && reasons.length === 0 && baseQuantity && line.netAmount) {
    // An evidenced coherent net rate survives legitimate line-total rounding.
    // Gross/unknown columns retain the effective net-amount fallback (e.g. coffee).
    const basis = line.priceBasis && isNetColumn(line)
      ? convert(new D(line.priceBasis.quantity), line.priceBasis.unit, line)
      : null;
    const price = (line.unitPrice && basis
      ? new D(line.unitPrice.value).div(basis.amount)
      : new D(line.netAmount.value).div(baseQuantity)).toFixed(8);
    if (!nonnegativeDecimalSchema.safeParse(price).success || (new D(price).eq(0) && new D(line.netAmount.value).gt(0))) reasons.push("unit_price_out_of_range");
    else unitPrice = price;
  }
  return {
    id: line.id,
    position: line.position,
    description: line.description.value,
    supplierReference: line.supplierReference?.value ?? null,
    variantKey: key("variant", [supplierKey, canonical(line.supplierReference?.value ?? ""), canonical(line.description.value), line.packaging ? canonical(line.packaging.value) : line.packFactors.map((factor) => [factor.fromUnit, factor.toUnit, new D(factor.factor).toFixed()])]),
    unit, baseQuantity,
    netAmount: line.netAmount?.value ?? null,
    unitPrice,
    status: excluded ? "excluded" : unitPrice === null ? "incomplete" : "ready",
    reasons,
    printed: line,
  };
}

/** Runtime validation rejects missing extraction fields. Valid-but-uncertain input
 * remains auditable with explicit reasons and no ready price. */
export function assessInvoice(input: ExtractedInvoice, trustedIdentity?: AssessmentIdentity, capability?: object): AssessedInvoice {
  const invoice = extractedInvoiceSchema.parse(input);
  const identity = trustedIdentity ? assessmentIdentitySchema.parse(trustedIdentity) : undefined;
  const nativeAmounts = verifiedNativeSourceV3Amounts(invoice, identity, capability);
  const findings = reviewFindings(invoice, identity, capability);
  const hasBlockingFinancialFinding = findings.some((finding) => finding.scope === "financial" && finding.blocksInvoice);
  const reasons: string[] = [];
  let status: AssessedInvoice["status"] = "accepted";
  const sourceConflicts = sourceRoleConflicts(invoice, identity);
  if (sourceConflicts.length) {
    status = "indeterminate";
    reasons.push(...sourceConflicts.map((conflict) => conflict.code === "buyer_payment_role"
      ? "buyer_payment_role_conflict" : conflict.code));
  } else if (matches(invoice.seller, identity)) {
    status = "excluded";
    reasons.push("restaurant_is_seller");
  } else if (invoice.kind !== "purchase_invoice" && invoice.kind !== "unknown") {
    status = "excluded";
    reasons.push("excluded_document_kind");
  } else {
    if (invoice.kind === "unknown") reasons.push("unknown_document_kind");
    if (!matches(invoice.buyer, identity)) reasons.push("buyer_identity_unestablished");
    if (!hasSupportedInvoiceBilling(invoice, identity, capability)) reasons.push("buyer_billing_role_unestablished");
    if (!invoice.number?.value.trim()) reasons.push("invoice_number_missing");
    if (!invoice.date) reasons.push("invoice_date_missing");
    if (!invoice.currency) reasons.push("invoice_currency_missing");
    if (!invoice.seller.name?.value.trim()) reasons.push("supplier_identity_missing");
    if (reasons.length) status = "indeterminate";
  }
  if (status === "accepted") {
    const rows = [...invoice.lines, ...invoice.charges];
    if (!rows.some(line => line.kind === "product" && !isNonProductLine(line))) {
      // Known charges alone are not a merchandise purchase. Missing or unknown
      // contents remain unresolved, rather than proving that goods are absent.
      const onlyNonProducts = rows.length > 0 && rows.every(isNonProductLine);
      status = onlyNonProducts ? "excluded" : "indeterminate";
      reasons.push(onlyNonProducts ? "no_merchandise_lines" : "merchandise_unestablished");
    }
  }
  // Eligibility and price certainty are separate. A known purchase with financial
  // issues must remain an incomplete observation that supersedes its older price.
  if (invoice.issues.length) reasons.push("extraction_invoice_issues");
  const supplierName = invoice.seller.name?.value ?? null;
  const supplierKey = supplierName ? key("supplier", invoice.seller.taxId && taxId(invoice.seller.taxId.value) ? ["tax", taxId(invoice.seller.taxId.value)] : ["name", canonical(supplierName), canonical(invoice.seller.address?.value ?? "")]) : null;
  const reconciliation = reconcile(invoice, hasBlockingFinancialFinding);
  if (hasBlockingFinancialFinding) reasons.push("review_invoice_financial_issues");
  if (reconciliation !== "matched") reasons.push(`invoice_reconciliation_${reconciliation}`);
  return assessedInvoiceSchema.parse({
    id: invoice.id, documentId: invoice.documentId, status, reasons, supplierKey, supplierName,
    invoiceNumber: invoice.number?.value ?? null,
    invoiceDate: invoice.date?.value ?? null,
    // Missing printed currency is vetoed above and retained in extracted.
    currency: "EUR",
    lines: [...invoice.lines, ...invoice.charges].map((line) => assessLine(line, supplierKey, { status, reconciliation }, nativeAmounts?.includes(line.id))),
    reconciliation, extracted: { ...invoice, reviewFindings: findings },
  });
}
