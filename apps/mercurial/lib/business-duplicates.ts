import type { InvoiceDocument, InvoiceLine, Ledger } from "./types";

export const BUSINESS_DUPLICATE_REASON = "Doublon métier conservé et exclu des totaux.";
export const BUSINESS_DUPLICATE_LINE_REASON = "Duplicata ou doublon métier lié, exclu des totaux.";
export const BUSINESS_DUPLICATE_MISMATCH_REASON = "duplicate_amount_mismatch : le même émetteur/référence/date porte des montants différents.";

function finiteNumber(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function businessDuplicateTotalsMismatch(a: InvoiceDocument["totals"], b: InvoiceDocument["totals"]): boolean {
  const pairs: Array<[number | undefined, number | undefined]> = [[a?.ht, b?.ht], [a?.vat, b?.vat], [a?.ttc, b?.ttc]];
  return pairs.some(([left, right]) => finiteNumber(left) && finiteNumber(right) && Math.abs(left - right) > 0.02);
}

function removeReasons(value: string | undefined, reasons: string[]): string | undefined {
  const next = reasons.reduce((current, reason) => current.replaceAll(reason, ""), value ?? "").replace(/\s+/g, " ").trim();
  return next || undefined;
}

export function clearBusinessDuplicateState(document: InvoiceDocument, lines: InvoiceLine[]): void {
  if (document.duplicateKind !== "business") return;
  document.reviewReason = removeReasons(document.reviewReason, [BUSINESS_DUPLICATE_REASON, BUSINESS_DUPLICATE_MISMATCH_REASON]);
  document.error = removeReasons(document.error, [BUSINESS_DUPLICATE_REASON, BUSINESS_DUPLICATE_MISMATCH_REASON]);
  document.duplicateOf = undefined;
  document.duplicateKind = undefined;
  document.duplicateExcluded = Boolean(document.isDuplicatePrint || document.kind === "credit_note");
  for (const line of lines) {
    if (line.status === "rejected") {
      line.excludedFromValuation = true;
      continue;
    }
    if (!document.isDuplicatePrint) line.reviewReason = removeReasons(line.reviewReason, [BUSINESS_DUPLICATE_LINE_REASON]);
    line.reviewReason = removeReasons(line.reviewReason, [BUSINESS_DUPLICATE_MISMATCH_REASON]);
    if (line.status === "review" && !line.reviewReason) line.status = "confirmed";
    const feeLine = Boolean(line.feeKind && line.feeKind !== "product");
    line.excludedFromValuation = document.kind !== "invoice" || document.duplicateExcluded || feeLine || line.status === "failed";
  }
  const lineFailures = lines.filter((line) => line.status !== "confirmed");
  const autoEligible = document.kind === "invoice" && lines.length > 0 && lineFailures.length === 0 && (document.reconciliationFailures?.length ?? 0) === 0 && document.issuerValid && document.referenceValid && Boolean(document.supplier) && Boolean(document.invoiceDate) && Boolean(document.reference) && !document.duplicateExcluded && document.extractionState === "embedded";
  document.status = autoEligible ? "confirmed" : document.kind === "irrelevant" ? "rejected" : "review";
  const remainingReason = document.reviewReason ?? document.reconciliationFailures?.[0] ?? (lineFailures.length ? `${lineFailures.length} ligne(s) conservée(s) hors mercuriale.` : undefined);
  document.reviewReason = remainingReason;
  document.error = remainingReason;
}

export function applyBusinessDuplicateState(document: InvoiceDocument, lines: InvoiceLine[], canonical: InvoiceDocument): void {
  clearBusinessDuplicateState(document, lines);
  const mismatch = businessDuplicateTotalsMismatch(canonical.totals, document.totals);
  const reason = mismatch ? BUSINESS_DUPLICATE_MISMATCH_REASON : BUSINESS_DUPLICATE_REASON;
  document.duplicateOf = canonical.id;
  document.duplicateKind = "business";
  document.duplicateExcluded = true;
  document.status = mismatch ? "failed" : "review";
  document.reviewReason = reason;
  document.error = reason;
  for (const line of lines) {
    if (line.status === "rejected") {
      line.excludedFromValuation = true;
      continue;
    }
    line.status = line.status === "failed" ? "failed" : "review";
    line.excludedFromValuation = true;
    const lineReason = mismatch ? reason : BUSINESS_DUPLICATE_LINE_REASON;
    if (!line.reviewReason?.includes(lineReason)) line.reviewReason = line.reviewReason ? `${line.reviewReason} ${lineReason}` : lineReason;
  }
}

export function reconcileBusinessDuplicateSet(ledger: Ledger, businessKey: string): void {
  const documents = ledger.documents.filter((document) => document.status !== "rejected" && document.businessKey === businessKey);
  const duplicates = documents.filter((document) => document.duplicateKind === "business");
  let canonical = documents.find((document) => document.kind === "invoice" && document.duplicateKind !== "business" && !document.duplicateExcluded && !document.isDuplicatePrint);
  if (!canonical) {
    for (const duplicate of duplicates) clearBusinessDuplicateState(duplicate, ledger.lines.filter((line) => line.documentId === duplicate.id));
    const promotable = duplicates.filter((document) => document.kind === "invoice" && !document.duplicateExcluded);
    canonical = promotable.sort((left, right) => {
      const usableLines = (document: InvoiceDocument) => ledger.lines.filter((line) => line.documentId === document.id && line.status === "confirmed" && !line.excludedFromValuation && Boolean(line.productId) && Boolean(line.normalizedUnit) && finiteNumber(line.normalizedUnitPriceHT)).length;
      const confirmedLines = (document: InvoiceDocument) => ledger.lines.filter((line) => line.documentId === document.id && line.status === "confirmed").length;
      return usableLines(right) - usableLines(left)
        || confirmedLines(right) - confirmedLines(left)
        || Number(right.status === "confirmed") - Number(left.status === "confirmed")
        || left.importedAt.localeCompare(right.importedAt);
    })[0];
  }
  if (!canonical) return;
  for (const duplicate of duplicates) {
    if (duplicate.id === canonical.id) continue;
    applyBusinessDuplicateState(duplicate, ledger.lines.filter((line) => line.documentId === duplicate.id), canonical);
  }
}

export function reconcileBusinessDuplicatesAfterRejection(ledger: Ledger, rejectedDocumentId: string): void {
  const rejected = ledger.documents.find((document) => document.id === rejectedDocumentId);
  if (rejected?.businessKey) reconcileBusinessDuplicateSet(ledger, rejected.businessKey);
}
