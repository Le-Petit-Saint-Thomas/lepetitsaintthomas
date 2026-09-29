import { assessmentIdentitySchema, visualPartyObservationSchema,
  type AssessmentIdentity, type BuyerPostalIdentity, type ExtractedInvoice, type VisualPartyReview } from "../contracts";
import { billingIdentityEvidence } from "./billing";
import { sourceRoleConflicts } from "./source-role";

type Panel = VisualPartyReview["panels"][number];
type Result = { supported: boolean; identityVersion?: string; reasons: string[] };
const no = (reason: string): Result => ({ supported: false, reasons: [reason] });
const normalized = (text: string) => text.normalize("NFKC").toLocaleLowerCase("fr").replace(/[’‘]/g, "'").replace(/[.,:;()[\]–—-]/g, " ").replace(/\s+/g, " ").trim();
const label = (text: string) => normalized(text).normalize("NFKD").replace(/\p{M}/gu, "");
const exactName = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const rows = (text: string) => text.split(/\r?\n/).map(text => text.trim()).filter(Boolean);
const unique = <T>(values: readonly T[]) => new Set(values).size === values.length;
const samePages = (left: readonly number[], right: readonly number[]) => unique(left) && unique(right)
  && left.length === right.length && left.every(page => right.includes(page));
const street = (text: string) => /^(?:\d+[a-z]?\s+(?:(?:bis|ter)\s+)?(?:rue|avenue|av|boulevard|bd|route|chemin|impasse|place|allee|quai|street|road|lane)\b|(?:rue|avenue|boulevard|route|chemin|impasse|allee|quai|lieu dit)\s)/u.test(label(text));
const locality = (text: string) => /^\d{5}\s+\p{L}[\p{L}\s'-]*$/u.test(label(text));
const billingRoles = "adresse (?:de )?facturation|facture a|facturation|bill(?:ed)? to|billing (?:address|recipient)|client|acheteur|buyer|customer";
const shippingRoles = "adresse (?:de )?livraison|livraison|livre a|ship(?:ped)? to|delivery address";
const billingHeading = new RegExp(`^(?:${billingRoles})(?:\\s*:\\s*|\\s*$)`, "i");
const shippingHeading = new RegExp(`^(?:${shippingRoles})(?:\\s*:\\s*|\\s*$)`, "i");
const nestedRole = new RegExp(`\\b(?:${billingRoles}|${shippingRoles}|fournisseur|vendeur|supplier|seller|issuer|emetteur|beneficiaire|titulaire|payee|account holder)\\b`, "i");
const headingText = (text: string) => text.normalize("NFKC").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("’", "'").trim();
const payment = (text: string) => /\b(?:beneficiaire|titulaire du compte|coordonnees bancaires|virement|iban|bic|swift|bank|payee|account holder)\b/.test(label(text));
const attention = (text: string) => {
  const plain = headingText(text);
  const match = plain.match(/^(?:a l'attention (?:de\s+)?|attention\s+(?:de\s+)?|attn\.?\s*:?\s*|contact\s*:\s*)(.+)$/);
  return !!match?.[1]?.trim() && !nestedRole.test(match[1]) && !payment(match[1]);
};
const rectValid = (rectangle: Panel["rectangle"]) => rectangle.x0 < rectangle.x1 && rectangle.y0 < rectangle.y1;

/** Match every literal line; model tags and cropped rectangles do not partition names. */
function wholeBuyer(lines: string[], record: BuyerPostalIdentity, allowShipping = false): boolean {
  const content = [...lines];
  const prefix = headingText(content[0] ?? "").match(billingHeading)
    ?? (allowShipping ? headingText(content[0] ?? "").match(shippingHeading) : null);
  if (prefix) {
    const rest = content[0]!.slice(prefix[0].length).trim();
    if (rest) content[0] = rest; else content.shift();
  }
  const recipient = content.shift();
  if (!recipient || !record.buyerNames.some(name => normalized(name) === normalized(recipient))) return false;
  let contactSeen = false;
  const postal: string[] = [];
  for (const line of content) {
    if (attention(line)) { if (contactSeen) return false; contactSeen = true; }
    else postal.push(line);
  }
  if (postal.length === record.addressLines.length + 1) {
    if (!record.countryNames.some(country => normalized(country) === normalized(postal.at(-1)!))) return false;
    postal.pop();
  }
  return postal.length === record.addressLines.length && postal.every((line, index) => normalized(line) === normalized(record.addressLines[index]!));
}

function invoiceFramesAgree(text: string, number: string): boolean {
  // Literal numbered frame labels, not arbitrary occurrences of "facture" in terms.
  const frames = [...text.matchAll(/\b(?:facture|invoice)\s*:?\s+(?:(?:n[°o]|no\.?|number)\s*:?\s*)?([\p{L}\d][\p{L}\d/_-]*)/giu)];
  return frames.filter(frame => /\d/.test(frame[1]!)).every(frame => normalized(frame[1]!) === normalized(number));
}

function legalIds(text: string): Array<{ kind: string; value: string }> {
  return rows(text).flatMap(line => {
    const plain = line.toUpperCase();
    // Keep delimiters: compacting the entire row would join one ID to the next
    // label and let a later compatible ID hide the earlier contradiction.
    const vat = [...plain.matchAll(/\b(?:TVA|VAT)(?:\s+INTRACOMMUNAUTAIRE)?\s*:?\s*([A-Z]{2}[ .-]*[A-Z0-9]{2}[ .-]*\d(?:[ .-]*\d){8})(?![A-Z0-9])/g)];
    const registration = [...plain.matchAll(/\b(SIRET|SIREN)\s*:?\s*(\d(?:[ .-]*\d){8}(?:(?:[ .-]*\d){5})?)(?![A-Z0-9])/g)];
    return [...vat.map(match => ({ kind: "vat", value: taxValue(match[1]!) })),
      ...registration.filter(match => taxValue(match[2]!).length === (match[1] === "SIRET" ? 14 : 9))
        .map(match => ({ kind: match[1]!.toLowerCase(), value: taxValue(match[2]!) }))];
  });
}
const taxValue = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Split an observed street/postal row only at its complete postal suffix.
 * This is issuer address formatting, never a way to discard buyer panel text. */
function issuerPostalRows(lines: string[]): string[] {
  return lines.flatMap(line => {
    const postal = line.match(/\s+(\d{5}\s+\p{L}[\p{L}\s'-]*)$/u);
    if (!postal || !street(line)) return [line];
    const address = line.slice(0, postal.index).trim();
    return street(address) ? [address, postal[1]!] : [line];
  });
}

function issuerSupported(panels: Panel[], invoice: ExtractedInvoice): boolean {
  const name = normalized(invoice.seller.name!.value);
  const named = (line: string) => {
    const value = normalized(line);
    if (value === name) return true;
    const business = value.replace(/^(?:sarl|sas|sasu|eurl|sa|societe|fournisseur|vendeur|supplier|seller)\s+/, "");
    if (business === name) return true;
    if (!business.startsWith(`${name} `)) return false;
    // Consume complete legal clauses. A recognized first word does not excuse
    // an arbitrary trailing company name ("SAS / Other Company").
    return label(business.slice(name.length)).split(/\s*[|/;]\s*/).every(clause => {
      const remainder = clause.replace(/^(?:sarl|sas|sasu|eurl|sa)(?:\s+|$)/, "");
      return !remainder || /^(?:au )?capital (?:de )?\d[\d ]*(?: eur| euros?| €)$/.test(remainder)
        || /^(?:tva|vat) [a-z]{2}[a-z0-9]{2}\d{9}$/.test(remainder)
        || /^siren \d{9}$/.test(remainder) || /^siret \d{14}$/.test(remainder)
        || /^rcs [\p{L} '-]+ \d{9}$/u.test(remainder);
    });
  };
  const lines = panels.flatMap(panel => panel.lines.map(line => line.text));
  if (!lines.some(line => named(line) && !payment(line))) return false;
  // Every issuer line needs business context; a role hypothesis cannot disguise another name.
  const businessLine = (line: string) => named(line) || street(line) || locality(line)
    || /^[^\s@<>]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(line)
    || /^(?:france|tva\b|vat\b|siret\b|siren\b|rcs\b|capital\b|tel\b|telephone\b|e mail\b|email\b|www\b|https?\b|siege social\b|fournisseur$|vendeur$)/.test(label(line));
  if (!lines.every(businessLine)) return false;
  const nativeNamedBlocks = (invoice.sourceContext?.nativePages ?? []).flatMap(page => page.text.split(/\n\s*\n/)
    .map(rows).filter(block => block.some(named)));
  // A name inside a bank/contact/delivery block does not establish positive
  // issuer scope. Keep that block separately: its conflicting legal IDs still veto.
  const nativeBusiness = nativeNamedBlocks.filter(block => block.every(businessLine) && !block.some(payment)).flat();
  const context = [...lines, ...nativeBusiness];
  const postal = issuerPostalRows(context);
  if (!postal.some(street) || !postal.some(locality)) return false;
  if (invoice.seller.address && !issuerPostalRows(rows(invoice.seller.address.value))
    .every(line => postal.some(source => normalized(source) === normalized(line)))) return false;
  const ids = legalIds([...lines, ...nativeNamedBlocks.flat()].join("\n"));
  if (["vat", "siret", "siren"].some(kind => new Set(ids.filter(id => id.kind === kind).map(id => id.value)).size > 1)) return false;
  const tax = taxValue(invoice.seller.taxId?.value ?? "");
  if (tax && ids.some(id => id.kind === "vat" ? id.value !== tax
    : /^FR[A-Z0-9]{2}\d{9}$/.test(tax) && id.value.slice(0, 9) !== tax.slice(-9))) return false;
  return true;
}

function nativeRecipientsAgree(invoice: ExtractedInvoice, record: BuyerPostalIdentity): boolean {
  const pages = invoice.sourceContext!.nativePages;
  const allEvidence = [...invoice.evidence, ...pages, ...pages.flatMap(page => page.text.split(/\n\s*\n/).filter(Boolean)
    .map(text => ({ page: page.page, text })))];
  const inspected = { ...invoice, evidence: allEvidence };
  const unsupported = billingIdentityEvidence(inspected).unsupportedBlocks;
  for (const block of unsupported) {
    if (block.sourceKind !== "other_role_placeholder" || block.recipient.length) return false;
    // Empty parser placeholders mean no positive proof. Their literal content still
    // matters: a nested Client line or an extra unmarked person must not disappear.
    const lines = rows(block.text);
    if (lines.some(line => billingHeading.test(headingText(line)))) return false;
    if (lines.some(line => !attention(line) && !street(line) && !locality(line)
      && !shippingHeading.test(headingText(line))
      && !record.buyerNames.some(name => normalized(name) === normalized(line))
      && !record.countryNames.some(country => normalized(country) === normalized(line)))) return false;
  }
  for (const page of pages) {
    if (!invoiceFramesAgree(page.text, invoice.number!.value)) return false;
    // Account for native neighbours around a recipient even when the native parser
    // did not establish a billing heading. Blank lines/section labels bound this scan.
    const sections = page.text.split(/\n\s*\n/);
    for (const section of sections) {
      const lines = rows(section);
      const hasName = lines.some(line => record.buyerNames.some(name => normalized(line) === normalized(name)));
      const hasAddress = record.addressLines.every(address => lines.some(line => normalized(line) === normalized(address)));
      if (!hasName && !hasAddress) continue;
      // Finishing the expected address is not a source boundary: keep adjacent
      // names until an actual printed goods/total section (or the blank section end).
      const end = lines.findIndex(line => /^(?:description|designation|reference|quantite|qte|montant|total ht|net a payer)(?:\s|$)/.test(label(line)));
      if (!wholeBuyer(end < 0 ? lines : lines.slice(0, end), record, true)) return false;
    }
  }
  return !sourceRoleConflicts(inspected, { buyerNames: record.buyerNames, buyerTaxIds: [] }).length
    && !allEvidence.some(quote => rows(quote.text).some(line => {
      const value = label(line);
      return /^(?:fournisseur|vendeur|supplier|seller|emetteur|beneficiaire|titulaire du compte|coordonnees bancaires de|payee|account holder)\s*:?\s*/.test(value)
        && record.buyerNames.some(name => value.endsWith(label(name)));
    }));
}

/** Candidate corroboration only. Server adapters own byte/hash verification;
 * complete=true and exclusive assignment cannot prove image-only omission absent.
 * Never copy visual text into native provenance or mutate financial observations. */
export function visualBillingCorroboration(invoice: ExtractedInvoice, identity: AssessmentIdentity): Result {
  const parsed = visualPartyObservationSchema.safeParse(invoice.visualPartyObservation);
  const configured = assessmentIdentitySchema.safeParse(identity);
  if (!parsed.success || !configured.success) return no("visual_billing_invalid_contract");
  const observation = parsed.data;
  const review = observation.review;
  if (observation.model !== "deepseek-v4.1-flash" || !observation.complete || observation.issues.length
    || review.issues.length || review.panels.some(panel => panel.issues.length)) return no("visual_billing_uncertain");
  const source = invoice.sourceContext;
  if (!source || !samePages(invoice.pages, source.exclusivePages) || !samePages(invoice.pages, review.pages)
    || !samePages(invoice.pages, observation.images.map(image => image.page))
    || !unique(source.nativePages.map(page => page.page)) || source.nativePages.some(page => !invoice.pages.includes(page.page))
    || review.invoiceId !== invoice.id || review.documentId !== invoice.documentId
    || !invoice.number || normalized(review.invoiceNumber ?? "") !== normalized(invoice.number.value)
    || !samePages(invoice.pages, review.frameEvidence.map(frame => frame.page))
    || review.frameEvidence.some(frame => !rectValid(frame.rectangle) || !invoiceFramesAgree(frame.quote, invoice.number!.value)
      || !` ${normalized(frame.quote)} `.includes(` ${normalized(invoice.number!.value)} `))
    || review.panels.some(panel => !invoice.pages.includes(panel.page) || !rectValid(panel.rectangle)
      || !invoiceFramesAgree(panel.lines.map(line => line.text).join("\n"), invoice.number!.value))) return no("visual_billing_source_ownership");
  const selected = [...review.selectedBillingPanelIds, ...review.selectedIssuerPanelIds];
  if (review.selectedBillingPanelIds.length !== 1 || !review.selectedIssuerPanelIds.length || !unique(selected)
    || !unique(review.panels.map(panel => panel.id)) || selected.some(id => !review.panels.some(panel => panel.id === id))) return no("visual_billing_panel_selection");
  const buyerName = exactName(invoice.buyer.name?.value ?? "");
  const sellerName = exactName(invoice.seller.name?.value ?? "");
  if (invoice.kind !== "purchase_invoice" || !buyerName || !sellerName || buyerName === sellerName
    || !identity.buyerNames.some(name => exactName(name) === buyerName)
    || identity.buyerNames.some(name => exactName(name) === sellerName)
    || (invoice.buyer.taxId && identity.buyerTaxIds.length && !identity.buyerTaxIds.some(id => taxValue(id) === taxValue(invoice.buyer.taxId!.value)))
    || sourceRoleConflicts(invoice, identity).length) return no("visual_billing_current_party_conflict");
  const records = configured.data.buyerPostalIdentities?.filter(record => record.buyerNames.some(name => exactName(name) === buyerName)) ?? [];
  if (records.length !== 1 || !records[0]!.addressLines.some(street) || !records[0]!.addressLines.some(locality)) return no("visual_billing_postal_configuration");
  const record = records[0]!;
  const billing = review.panels.find(panel => panel.id === review.selectedBillingPanelIds[0])!;
  if (!wholeBuyer(billing.lines.map(line => line.text), record)) return no("visual_billing_whole_recipient");
  if (!nativeRecipientsAgree(invoice, record)) return no("visual_billing_native_conflict");
  const issuers = review.panels.filter(panel => review.selectedIssuerPanelIds.includes(panel.id));
  if (!issuerSupported(issuers, invoice)) return no("visual_billing_issuer_unproven");
  for (const panel of review.panels) {
    const lines = panel.lines.map(line => line.text);
    const text = lines.join("\n");
    if (payment(text) && lines.some(line => normalized(line).includes(normalized(invoice.buyer.name!.value)))) return no("visual_billing_payment_conflict");
    if (selected.includes(panel.id)) continue;
    // An unselected panel is still evidence. Only a whole identical recipient,
    // explicitly marked contact, or independently supported issuer can be ignored.
    if (wholeBuyer(lines, record, true) || lines.every(attention) || issuerSupported([panel], invoice)) continue;
    return no("visual_billing_competing_panel");
  }
  return { supported: true, identityVersion: record.version, reasons: [] };
}
