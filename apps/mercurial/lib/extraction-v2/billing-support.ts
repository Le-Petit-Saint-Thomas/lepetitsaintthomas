import type { AssessmentIdentity, ExtractedInvoice } from "../contracts";
import { hasSupportedBillingIdentity, nativeCustomerBoxBilling } from "./billing";
import { nativeBuyerLegalCorroboration, visualBillingCorroboration } from "./visual-billing";
import { nativePartyCorroboration } from "./native-party-billing";
import { visualSourceOwnershipDiagnostics } from "./visual-source";

/** A requested inspection remains an obligation after serialization or a
 * failed response; a later financial interpretation cannot bypass it. */
export function hasSupportedInvoiceBilling(invoice: ExtractedInvoice, identity?: AssessmentIdentity, capability?: object): boolean {
  const configured = Boolean(identity?.buyerPostalIdentities?.length);
  if (invoice.nativePartyReviewRequested || invoice.nativePartySource || invoice.nativePartyObservation || invoice.nativeSourceV3)
    return Boolean(configured && identity && nativePartyCorroboration(invoice, identity, capability).supported);
  if (!invoice.visualPartyReviewRequested && !(configured && invoice.visualPartyObservation))
    return nativeCustomerBoxBilling(invoice, identity) ?? (hasSupportedBillingIdentity(invoice) && nativeBuyerLegalCorroboration(invoice, identity));
  return Boolean(configured && identity && visualBillingCorroboration(invoice, identity).supported);
}

/** Bounded diagnostic codes only; no observations or identity configuration. */
export function invoiceBillingDiagnostics(invoice: ExtractedInvoice, identity: AssessmentIdentity): string[] {
  if (hasSupportedInvoiceBilling(invoice, identity)) return ["billing_reassessment_available"];
  if (invoice.nativePartyReviewRequested || invoice.nativePartySource || invoice.nativePartyObservation || invoice.nativeSourceV3)
    return nativePartyCorroboration(invoice, identity).reasons;
  if (invoice.visualPartyReviewRequested || invoice.visualPartyObservation) {
    const reasons = visualBillingCorroboration(invoice, identity).reasons;
    return reasons.includes("visual_billing_source_ownership") && invoice.visualPartyObservation
      ? [...reasons, ...visualSourceOwnershipDiagnostics(invoice, invoice.visualPartyObservation)] : reasons;
  }
  return [];
}
