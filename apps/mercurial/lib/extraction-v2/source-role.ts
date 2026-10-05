import type { AssessmentIdentity, Evidence, ExtractedInvoice } from "../contracts";
import { buyerPaymentRoleEvidence } from "./payment-role";

const canonical = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const plain = (value: string) => canonical(value).normalize("NFKD").replace(/\p{M}/gu, "");

export function matchesTrustedParty(party: ExtractedInvoice["buyer"], identity?: AssessmentIdentity): boolean {
  if (!identity) return false;
  const taxId = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (party.taxId && identity.buyerTaxIds.length) {
    const value = taxId(party.taxId.value);
    return value.length > 0 && identity.buyerTaxIds.some((candidate) => taxId(candidate) === value);
  }
  const name = canonical(party.name?.value ?? "");
  return name.length > 0 && identity.buyerNames.some((value) => canonical(value) === name);
}

function hasPartyLabel(party: ExtractedInvoice["buyer"], role: "buyer" | "seller"): boolean {
  if (!party.name) return false;
  const name = plain(party.name.value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const labels = role === "buyer" ? "facture a|client|acheteur|bill(?:ed)? to|customer"
    : "emetteur|fournisseur|vendeur|issuer|supplier|seller";
  const pattern = new RegExp(`(?:^|\\b)(?:${labels})\\s*:?\\s*${name}(?:$|\\W)`);
  return party.name.evidence.some((quote) => pattern.test(plain(quote.text)));
}

export interface SourceRoleConflict { code: "party_role" | "sales_role" | "buyer_payment_role"; message: string; evidence?: Evidence[] }

/** Source contradictions must be assessed before kind/seller exclusion. */
export function sourceRoleConflicts(invoice: ExtractedInvoice, identity?: AssessmentIdentity): SourceRoleConflict[] {
  if (!["purchase_invoice", "sales_invoice", "unknown"].includes(invoice.kind)) return [];
  const conflicts: SourceRoleConflict[] = [];
  if (hasPartyLabel(invoice.seller, "buyer") || hasPartyLabel(invoice.buyer, "seller"))
    conflicts.push({ code: "party_role", message: "party role contradicts printed billing label" });
  if (invoice.kind === "sales_invoice" && matchesTrustedParty(invoice.buyer, identity))
    conflicts.push({ code: "sales_role", message: "sales classification contradicts trusted buyer" });
  const paymentEvidence = buyerPaymentRoleEvidence(invoice);
  if (paymentEvidence.length) conflicts.push({ code: "buyer_payment_role", message: "buyer is named as transfer recipient; issuer role needs source review", evidence: paymentEvidence });
  return conflicts;
}
