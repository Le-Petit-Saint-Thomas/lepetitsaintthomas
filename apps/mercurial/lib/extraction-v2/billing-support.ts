import type { AssessmentIdentity, ExtractedInvoice } from "../contracts";
import { hasSupportedBillingIdentity } from "./billing";
import { visualBillingCorroboration } from "./visual-billing";

/** A requested inspection remains an obligation after serialization or a
 * failed response; a later financial interpretation cannot bypass it. */
export function hasSupportedInvoiceBilling(invoice: ExtractedInvoice, identity?: AssessmentIdentity): boolean {
  const configured = Boolean(identity?.buyerPostalIdentities?.length);
  if (!invoice.visualPartyReviewRequested && !(configured && invoice.visualPartyObservation))
    return hasSupportedBillingIdentity(invoice);
  return Boolean(configured && identity && visualBillingCorroboration(invoice, identity).supported);
}
