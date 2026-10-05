import { z } from "zod";
import { evidenceSchema, partySchema, type AssessmentIdentity, type Evidence, type ExtractedInvoice } from "../contracts";
import { hasSupportedBillingIdentity } from "./billing";
import { buyerPaymentRoleEvidence } from "./payment-role";
import { outgoingRoleProven } from "./outgoing-role";
import { matchesTrustedParty, sourceRoleConflicts } from "./source-role";

const id = z.string().min(1).max(200);
const quote = evidenceSchema.extend({ text: z.string().min(1).max(2000) });
const quotes = z.array(quote).max(8);
const roleReviewSchema = z.strictObject({
  invoiceId: id,
  pages: z.array(z.number().int().positive()).min(1).max(16),
  decision: z.enum(["issuer_established", "roles_established", "unresolved"]),
  issuer: partySchema.nullable(),
  billedRecipient: partySchema.nullable(),
  issuerSupport: quotes,
  recipientSupport: quotes,
  paymentContext: z.strictObject({ role: z.enum(["issuer_receives", "third_party_collection", "buyer_debit", "refund", "absent", "unresolved"]), evidence: quotes }),
  contradictions: quotes,
  unresolvedReasons: z.array(z.string().min(1).max(200)).max(8),
});
const roleResponseSchema = z.strictObject({ documentId: id, complete: z.literal(true), reviews: z.array(roleReviewSchema).min(1).max(16) });
export const roleResponseJsonSchema = z.toJSONSchema(roleResponseSchema, { target: "draft-7" });
export type RoleReview = z.infer<typeof roleReviewSchema>;

export function parseRoleResponses(raw: unknown, invoices: readonly ExtractedInvoice[]): RoleReview[] | null {
  const result = roleResponseSchema.safeParse(raw);
  if (!result.success || invoices.length !== result.data.reviews.length || !invoices.length) return null;
  if (result.data.documentId !== invoices[0]!.documentId || invoices.some((invoice) => invoice.documentId !== result.data.documentId)) return null;
  const ids = new Set<string>();
  for (const review of result.data.reviews) {
    const invoice = invoices.find((candidate) => candidate.id === review.invoiceId);
    if (!invoice || ids.has(review.invoiceId) || JSON.stringify(review.pages) !== JSON.stringify(invoice.pages)) return null;
    ids.add(review.invoiceId);
  }
  return result.data.reviews;
}

export function parseRoleResponse(raw: unknown, invoice: ExtractedInvoice): RoleReview | null {
  return parseRoleResponses(raw, [invoice])?.[0] ?? null;
}

const canonical = (text: string) => text.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const sourceNorm = (text: string) => text.normalize("NFKC").trim().replace(/\s+/g, " ");
const plain = (text: string) => canonical(text).normalize("NFKD").replace(/\p{M}/gu, "");
const escapes = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const quoteKey = (evidence: Evidence) => `${evidence.page}\u0000${evidence.text}`;

function pageText(invoice: ExtractedInvoice, page: number): string | null {
  const source = invoice.sourceContext;
  if (!source || !source.exclusivePages.includes(page) || !invoice.pages.includes(page)) return null;
  return source.nativePages.find((entry) => entry.page === page)?.text ?? null;
}

function exact(invoice: ExtractedInvoice, evidence: Evidence): boolean {
  const source = pageText(invoice, evidence.page);
  return Boolean(source && sourceNorm(source).includes(sourceNorm(evidence.text)));
}

function allExact(invoice: ExtractedInvoice, evidence: Evidence[]): boolean {
  return evidence.every((entry) => exact(invoice, entry));
}

function partySupported(invoice: ExtractedInvoice, party: NonNullable<RoleReview["issuer"]>, support: Evidence[]): boolean {
  if (!party.name?.value.trim() || !party.address?.value.trim() || !support.length) return false;
  const fields = [party.name, party.taxId, party.address].filter((field): field is NonNullable<typeof field> => field !== null);
  if (!fields.every((field) => field.evidence.length && allExact(invoice, field.evidence)
    && field.evidence.some((entry) => sourceNorm(entry.text).includes(sourceNorm(field.value))))) return false;
  return support.every((entry) => exact(invoice, entry)) && support.some((entry) => {
    const text = sourceNorm(entry.text);
    return text.includes(sourceNorm(party.name!.value)) && text.includes(sourceNorm(party.address!.value));
  });
}

function completeSource(invoice: ExtractedInvoice): boolean {
  const source = invoice.sourceContext;
  return Boolean(source && invoice.pages.length > 0 && invoice.pages.every((page) => source.exclusivePages.includes(page)
    && source.nativePages.some((entry) => entry.page === page && entry.text.trim())));
}

function invoiceLocal(invoice: ExtractedInvoice): boolean {
  const number = invoice.number?.value.trim();
  if (!number || !invoice.number?.evidence.some((quote) => exact(invoice, quote))) return false;
  const header = new RegExp(`\\b(?:facture|invoice)\\s*(?:(?:n[°o.]|num[eé]ro|number|no\\.?)\\s*)?[:#-]?\\s*${escapes(number)}(?:\\b|$)`, "i");
  if (!invoice.pages.some((page) => header.test(pageText(invoice, page) ?? ""))) return false;
  for (const page of invoice.pages) {
    const text = pageText(invoice, page)!;
    for (const line of text.split(/\r?\n/)) {
      if (/^\s*(?:avoir|note\s+de\s+cr[eé]dit|credit\s+note|devis|bon\s+de\s+livraison|delivery\s+note)\s*(?:n[°o.]|num[eé]ro|number|no\.?)?\s*[:#-]?\s*\S/i.test(line)) return false;
      const other = line.match(/^\s*(?:facture|invoice)\s*(?:(?:n[°o.]|num[eé]ro|number|no\.?)\s*)?[:#-]?\s*(\S+)/i);
      if (other && canonical(other[1]!).replace(/[^\p{L}\p{N}]/gu, "") !== canonical(number).replace(/[^\p{L}\p{N}]/gu, "")) return false;
    }
  }
  return true;
}

function issuerProven(invoice: ExtractedInvoice, review: RoleReview): boolean {
  const issuer = review.issuer;
  if (!issuer || !partySupported(invoice, issuer, review.issuerSupport)) return false;
  const name = plain(issuer.name!.value);
  const explicit = review.issuerSupport.some((entry) => {
    const rows = entry.text.split(/\r?\n/).map(plain);
    return rows.some((row) => new RegExp(`^(?:emetteur|fournisseur|vendeur|issuer|supplier|seller)\\s*:?\\s*${escapes(name)}$`, "i").test(row));
  });
  const legal = review.issuerSupport.some((entry) => {
    const text = plain(entry.text);
    return text.includes(name) && text.includes(plain(issuer.address!.value))
      && Boolean(issuer.taxId?.value && text.includes(plain(issuer.taxId.value)) || /\b(?:siret|siren|tva intracommunautaire|vat id)\b/.test(text));
  });
  // An unlabelled legal block needs a second, distinct, non-payment issuing
  // statement naming the same business. A model support tag is never enough.
  const independentCue = review.issuerSupport.some((entry) => {
    if (plain(entry.text).includes(plain(issuer.address!.value))) return false;
    return entry.text.split(/\r?\n/).map(plain).some((row) =>
      new RegExp(`^(?:(?:service|prestation)\\s+)?(?:emis|etabli|fourni)\\s+par\\s+${escapes(name)}$|^(?:prestataire|supplier|seller)\\s*:\\s*${escapes(name)}$`, "i").test(row)
      && !/\b(?:banque|virement|iban|beneficiaire|titulaire|remboursement)\b/.test(row));
  });
  const unlabelledName = review.issuerSupport.some((entry) => entry.text.split(/\r?\n/).some((row) => plain(row) === name));
  const businessContact = legal && unlabelledName && contactCueProven(invoice, review);
  if (!((explicit && legal) || (legal && unlabelledName && independentCue) || businessContact)) return false;
  const rows = invoice.pages.flatMap((page) => pageText(invoice, page)!.split(/\r?\n/).flatMap(row => row.split("|")).map(plain));
  const issuerLabels = rows.filter((line) => /^(?:emetteur|fournisseur|vendeur|issuer|supplier|seller)\s*:/i.test(line));
  if (issuerLabels.some((line) => !new RegExp(`^(?:emetteur|fournisseur|vendeur|issuer|supplier|seller)\\s*:\\s*${escapes(name)}$`).test(line))) return false;
  const issuerBilled = rows.some((line) => new RegExp(`^(?:facture a|client|acheteur|billed? to)\\s*:\\s*${escapes(name)}$`).test(line));
  if (issuerBilled) return false;
  return true;
}

const publicMailDomains = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "yahoo.fr", "icloud.com", "aol.com", "orange.fr", "free.fr", "laposte.net"]);
const emailDomain = (text: string): string[] => [...text.matchAll(/\b[A-Z0-9._%+-]+@([A-Z0-9.-]+\.[A-Z]{2,})\b/gi)].map((match) => match[1]!.toLowerCase());
function phoneNumbers(text: string): string[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const value = plain(line).match(/^(?:tel|telephone|phone)(?:\s+client)?\s*:\s*(.+)$/)?.[1];
    if (!value) return [];
    const digits = value.replace(/\D/g, "");
    return digits.length >= 9 && digits.length <= 15 ? [digits] : [];
  });
}

/** Very narrow unlabelled path: legal block, separately headed billing-service
 * contact with the same non-public domain, and complete remittance to that
 * business. Ambiguous section scopes and reused domains abstain. */
function contactCueProven(invoice: ExtractedInvoice, review: RoleReview): boolean {
  const issuer = review.issuer;
  if (!issuer?.name || review.paymentContext.role !== "issuer_receives") return false;
  const name = plain(issuer.name.value);
  const remittance = review.paymentContext.evidence.some((entry) => {
    const rows = entry.text.split(/\r?\n/).map(plain);
    return exact(invoice, entry) && rows.some((row) => /\bvirement\b/.test(row))
      && rows.some((row) => new RegExp(`^(?:beneficiaire|titulaire|coordonnees bancaires de)\\s*:?\\s*${escapes(name)}$`).test(row));
  });
  if (!remittance) return false;
  for (const legal of review.issuerSupport) {
    const legalText = plain(legal.text);
    if (!legalText.includes(name) || !legalText.includes(plain(issuer.address?.value ?? ""))
      || !/\b(?:siret|siren|tva intracommunautaire|vat id)\b/.test(legalText)) continue;
    for (const domain of emailDomain(legal.text)) {
      const businessLabel = domain.split(".")[0] ?? "";
      const namedDomain = name.split(/[^\p{L}\p{N}]+/u).some((token) => token.length >= 5 && businessLabel.includes(token));
      if (publicMailDomains.has(domain) || !namedDomain) continue;
      for (const cue of review.issuerSupport) {
        if (cue === legal || cue.page !== legal.page || plain(cue.text).includes(name) || plain(cue.text).includes(plain(issuer.address!.value))) continue;
        const row = plain(cue.text);
        const billingService = new RegExp(`^service\\s+(?:de\\s+)?facturation\\s*:\\s*[a-z0-9._%+-]+@${escapes(domain)}$`).test(row);
        const invoiceContact = /^votre\s+contact\s*:\s*\S/.test(plain(cue.text.split(/\r?\n/)[0] ?? ""))
          && emailDomain(cue.text).length === 1 && emailDomain(cue.text)[0] === domain
          && phoneNumbers(legal.text).length === 1 && phoneNumbers(cue.text).length === 1
          && phoneNumbers(legal.text)[0] === phoneNumbers(cue.text)[0]
          && invoice.pages.flatMap((page) => phoneNumbers(pageText(invoice, page)!))
            .filter((number) => number === phoneNumbers(legal.text)[0]).length === 2;
        if (!billingService && !invoiceContact) continue;
        const native = pageText(invoice, legal.page)!;
        const begin = canonical(native).indexOf(canonical(legal.text));
        const contact = canonical(native).indexOf(canonical(cue.text));
        if (begin < 0 || contact < begin + canonical(legal.text).length) continue;
        const between = canonical(native).slice(begin + canonical(legal.text).length, contact);
        if (/\b(?:factur[eé]\s+[aà]|client\s*:|acheteur\s*:|livraison\s*:|attention\s*:|contact\s*:|shipping|delivery)/.test(between)) continue;
        const occurrences = invoice.pages.flatMap((page) => emailDomain(pageText(invoice, page)!)).filter((found) => found === domain).length;
        if (occurrences !== 2 || review.recipientSupport.some((entry) => emailDomain(entry.text).includes(domain))) continue;
        return true;
      }
    }
  }
  return false;
}

function recipientProven(invoice: ExtractedInvoice, review: RoleReview): boolean {
  const buyer = review.billedRecipient;
  if (!buyer || !partySupported(invoice, buyer, review.recipientSupport)) return false;
  const name = plain(buyer.name!.value);
  return review.recipientSupport.some((entry) => {
    const text = plain(entry.text);
    const rows = entry.text.split(/\r?\n/).map(plain);
    const addressRowComplete = entry.text.split(/\r?\n/).some((row) => sourceNorm(row) === sourceNorm(buyer.address!.value));
    return rows.some((row) => new RegExp(`^(?:facture a|client|acheteur|billed? to|billing recipient)\\s*:?\\s*${escapes(name)}$`, "i").test(row))
      && addressRowComplete && text.includes(plain(buyer.address!.value))
      && !/\b(?:livraison|shipping|delivery|contact|attention)\b/.test(text);
  });
}

function paymentProven(invoice: ExtractedInvoice, review: RoleReview): boolean {
  if (!allExact(invoice, review.paymentContext.evidence)) return false;
  const holder = plain(review.issuer?.name?.value ?? "");
  const nativeRows = invoice.pages.flatMap((page) => pageText(invoice, page)!.split(/\r?\n/).map(plain));
  const qualifier = /^(?:encaissement\s+(?:par|pour)|affacturage|compte\s+(?:du|de)\s+(?:client|acheteur)|remboursement)\b/;
  const transferOrBank = /^(?:reglement\s+par\s+virement|virement\s+bancaire|iban|bic|rib)\b/;
  const attachedQualification = nativeRows.some((row, index) => {
    if (!new RegExp(`^(?:beneficiaire|titulaire|coordonnees bancaires de)\\s*:?\\s*${escapes(holder)}$`).test(row)) return false;
    return qualifier.test(nativeRows[index - 1] ?? "") || qualifier.test(nativeRows[index + 1] ?? "")
      || (transferOrBank.test(nativeRows[index - 1] ?? "") && qualifier.test(nativeRows[index - 2] ?? ""))
      || (transferOrBank.test(nativeRows[index + 1] ?? "") && qualifier.test(nativeRows[index + 2] ?? ""));
  });
  if (attachedQualification) return false;
  if (!buyerPaymentRoleEvidence(invoice).length) return true;
  if (!review.paymentContext.evidence.length || review.paymentContext.role === "absent" || review.paymentContext.role === "unresolved") return false;
  // The full unqualified transfer instruction and holder must be present in
  // the same native quote; a detached payment label cannot dismiss conflict.
  return review.paymentContext.role === "issuer_receives" && review.paymentContext.evidence.some((entry) => {
    const rows = entry.text.split(/\r?\n/).map(plain);
    return rows.some((row) => /\b(?:virement|bank transfer)\b/.test(row))
      && rows.some((row) => new RegExp(`^(?:beneficiaire|titulaire|coordonnees bancaires de)\\s*:?\\s*${escapes(holder)}$`, "i").test(row));
  });
}

export function mergeProvenRole(invoice: ExtractedInvoice, review: RoleReview, identity?: AssessmentIdentity): ExtractedInvoice {
  if (!completeSource(invoice) || !invoiceLocal(invoice) || review.decision === "unresolved" || review.contradictions.length
    || review.unresolvedReasons.length || !allExact(invoice, [...review.issuerSupport, ...review.recipientSupport, ...review.contradictions])
    || !(issuerProven(invoice, review) || (review.issuer && matchesTrustedParty(review.issuer, identity)
      && outgoingRoleProven(invoice, review))) || !paymentProven(invoice, review)) return invoice;
  const issuer = review.issuer!;
  let buyer = invoice.buyer;
  let kind: ExtractedInvoice["kind"];
  if (matchesTrustedParty(issuer, identity)) {
    kind = "sales_invoice";
    if (review.decision === "roles_established" && recipientProven(invoice, review)
      && hasSupportedBillingIdentity({ ...invoice, buyer: review.billedRecipient!,
        evidence: invoice.evidence.filter((entry) => exact(invoice, entry)) })) buyer = review.billedRecipient!;
    else buyer = { name: null, taxId: null, address: null };
  } else {
    if (review.decision !== "roles_established" || !recipientProven(invoice, review)
      || !matchesTrustedParty(review.billedRecipient!, identity)) return invoice;
    kind = "purchase_invoice";
    buyer = review.billedRecipient!;
  }
  const originalQuotes = [...invoice.evidence,
    ...[...(invoice.seller.name?.evidence ?? []), ...(invoice.buyer.name?.evidence ?? [])]
      .filter((entry) => exact(invoice, entry))];
  const evidence = [...new Map([...originalQuotes, ...review.issuerSupport, ...review.recipientSupport,
    ...review.paymentContext.evidence].map((entry) => [quoteKey(entry), entry])).values()];
  const merged: ExtractedInvoice = { ...invoice, kind, seller: issuer, buyer, evidence,
    priorPartyObservations: invoice.priorPartyObservations ?? { kind: invoice.kind, seller: invoice.seller, buyer: invoice.buyer } };
  if (kind === "purchase_invoice" && !hasSupportedBillingIdentity({ ...merged,
    evidence: [...merged.evidence.filter((entry) => exact(merged, entry)), ...merged.sourceContext!.nativePages] })) return invoice;
  if (sourceRoleConflicts(merged, identity).length) return invoice;
  return merged;
}
