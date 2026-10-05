import type { InvoiceDocument, InvoiceLine } from "./types";

/** Shadow provenance is a permanent write veto, not a review status a matcher can clear. */
export function isShadowEvidence(value: { pipeline?: string } | undefined): boolean {
  return value?.pipeline !== undefined && value.pipeline !== "legacy";
}

export function assertNotShadow(line: InvoiceLine, document?: InvoiceDocument): void {
  if (isShadowEvidence(line) || isShadowEvidence(document)) {
    throw new Error("Analyse en mode ombre : aucune écriture de produit ou de prix autorisée.");
  }
}

/** The parent decision is mandatory; a confirmed child alone is never price admission. */
export function acceptedPriceEvidence(line: InvoiceLine, document?: InvoiceDocument): boolean {
  return !isShadowEvidence(line) && !isShadowEvidence(document)
    && line.status === "confirmed" && !line.reviewReason && !line.excludedFromValuation
    && (!line.feeKind || line.feeKind === "product")
    && Boolean(document && document.kind === "invoice" && document.status === "confirmed"
      && !document.duplicateExcluded && !document.isDuplicatePrint
      && !document.reconciliationFailures?.length);
}
