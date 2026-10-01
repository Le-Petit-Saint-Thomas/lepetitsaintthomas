import type { AssessmentIdentity, ExtractedInvoice } from "../contracts";
import { hasSupportedBillingIdentity } from "./billing";
import { nativeBuyerLegalCorroboration, visualBillingCorroboration } from "./visual-billing";
import { nativePartyCorroboration } from "./native-party-billing";

/** A requested inspection remains an obligation after serialization or a
 * failed response; a later financial interpretation cannot bypass it. */
export function hasSupportedInvoiceBilling(invoice: ExtractedInvoice, identity?: AssessmentIdentity, capability?: object): boolean {
  const configured = Boolean(identity?.buyerPostalIdentities?.length);
  if (invoice.nativePartyReviewRequested || invoice.nativePartySource || invoice.nativePartyObservation || invoice.nativeSourceV3)
    return Boolean(configured && identity && nativePartyCorroboration(invoice, identity, capability).supported);
  if (!invoice.visualPartyReviewRequested && !(configured && invoice.visualPartyObservation))
    return hasSupportedBillingIdentity(invoice) && nativeBuyerLegalCorroboration(invoice, identity);
  return Boolean(configured && identity && visualBillingCorroboration(invoice, identity).supported);
}
