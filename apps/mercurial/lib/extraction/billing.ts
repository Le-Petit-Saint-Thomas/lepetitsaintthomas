import type { AssessmentIdentity, ExtractedInvoice } from "../contracts";
import Decimal from "decimal.js";
import { buyerLegalField, buyerLegalFieldsAgree, sameBuyerLegalIdentity } from "./buyer-legal-fields";
import { boundedSourceEmail, boundedSourceStreet, invoiceCustomerBox, invoiceFramesAgree } from "./visual-source";
import { matchesBuyerName } from "../buyer-name";

const canonical = (text: string) => text.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const labels = (text: string) => canonical(text).normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("’", "'");
const billingLabel = /^(?:adresse\s+(?:de\s+)?facturation|factur[eé]\s+[aà]|facturation|bill(?:ed)?\s+to|billing\s+(?:address|recipient)|client|acheteur)(?=\s|:|$)\s*:?\s*/i;
const contactLabel = /^(?:a\s+l'attention\s+(?:de\s+)?|attention\s+(?:de\s+)?|attn\.?\s*:?\s*|contact\s*:\s*)/;
const shippingLabel = /^(?:adresse\s+(?:de\s+)?livraison|livraison(?=\s*(?::|$))|livre\s+a|ship(?:ped)?\s+to|delivery\s+address)(?=\s|:|$)/;
const sellerLabel = /^(?:fournisseur|vendeur|supplier|seller|emetteur)(?=\s|:|$)/;
const boundary = /^(?:adresse\s+(?:de\s+)?livraison|livre\s+a|ship(?:ped)?\s+to|delivery\s+address|fournisseur|vendeur|supplier|seller|emetteur|designation|description|reference|quantite|qte|montant|total|net\s+a(?=\s|:|$)|date|facture\b|invoice\b|code\s+client|n[°o]\s|tva\b|siret\b|siren\b|telephone|tel\b|e-?mail\b)/;
const addressLine = /^(?:\d+[a-z]?\s+(?:(?:bis|ter)\s+)?(?:rue|avenue|av\.?|boulevard|bd\.?|route|chemin|impasse|place|allee|quai|street|road|lane)\b|(?:rue|avenue|boulevard|route|chemin|impasse|allee|quai|lieu[- ]dit)\s|(?:bp|cs|po\s+box)\s*\d|\d{5}\s+\p{L})/u;
const accountLabel = /^(?:(?:n[°o]\s*|numero\s+)(?:de\s+)?(?:compte\s+)?client|code\s+client)\s*:?\s*/;
const accountNumber = /^\d+(?:[-/]\d+)*$/;
const MAX_BLOCK_LINES = 20;
const MAX_BLOCK_CHARS = 6000;

interface BillingBlock {
  text: string;
  recipient: string[];
  complete: boolean;
  fragment: boolean;
  scope: string;
  address: string | null;
  sourceKind: "billing_block" | "other_role_placeholder";
}
export interface BillingEvidenceBlock {
  readonly page: number;
  readonly text: string;
  readonly recipient: readonly string[];
  readonly complete: boolean;
  readonly fragment: boolean;
  readonly scope: string;
  readonly address: string | null;
  readonly sourceKind: BillingBlock["sourceKind"];
}
interface AccountMetadata { index: number; text: string; code: string; invoiceBound: boolean; }
// Keep the source rows intact in evidence. Column selection is used only to
// interpret a labelled recipient, never to synthesize a replacement quote.
const cells = (line: string) => line.includes("|") ? line.split("|").map((part) => part.trim())
  : line.trim().split(/\s{2,}/);

function accountMetadata(text: string, invoiceNumber: string | null): AccountMetadata[] {
  const rows = text.split(/\r?\n/);
  return rows.flatMap<AccountMetadata>((row, index) => {
    const normalized = labels(row);
    const prefix = normalized.match(accountLabel)?.[0];
    if (prefix && accountNumber.test(normalized.slice(prefix.length)))
      return [{ index, text: row, code: normalized.slice(prefix.length), invoiceBound: false }];
    const heading = cells(row).map(labels);
    const client = heading.indexOf("client");
    const number = heading.findIndex((cell) => /^(?:facture|invoice)$/.test(cell));
    const date = heading.indexOf("date");
    const next = rows[index + 1];
    if (client < 0 || number < 0 || date < 0 || heading.length !== 3 || !next || !invoiceNumber) return [];
    const values = cells(next);
    const code = values[client] ?? "";
    // CLIENT in a dated invoice metadata table denotes an account number.
    // Bind it to this invoice number before using it to interpret a footer.
    if (values.length !== heading.length || canonical(values[number] ?? "") !== canonical(invoiceNumber) || !accountNumber.test(code)
      || !/^(?:\d{2}[/.\-]\d{2}[/.\-]\d{4}|\d{4}-\d{2}-\d{2})$/.test(values[date] ?? "")) return [];
    return [{ index, text: `${row}\n${next}`, code, invoiceBound: true }];
  });
}

function billingPrefix(text: string): string | null {
  const prefix = text.match(billingLabel)?.[0];
  if (!prefix) return null;
  // Generic recipient words also start ordinary contract prose. Inline names
  // need a delimiter; a standalone heading may introduce the following row.
  if (/^(?:client|acheteur)\b/i.test(prefix) && !/^(?:client|acheteur)\s*(?::|$)/i.test(text.trim())) return null;
  if (/^facturation\b/i.test(prefix) && !/^facturation\s*(?::|$)/i.test(text.trim())) return null;
  // "Facture A" can be an invoice identifier. An unaccented equivalent of
  // "Facturé à" needs the explicit colon to establish a recipient label.
  if (/^facture\s+a\b/i.test(prefix) && !/[éà:]/i.test(prefix)) return null;
  return prefix;
}

const genericRecipient = (text: string) => /^(?:client|acheteur)(?=\s|:|$)/i.test(text);

function billingBlocks(text: string, invoiceNumber: string | null, accountCodes: readonly string[]): BillingBlock[] {
  const rows = text.split(/\r?\n/);
  const blocks: BillingBlock[] = [];
  const metadata = accountMetadata(text, invoiceNumber);
  let enclosingOtherRole: number | null = null;
  let firstOtherRole: number | null = null;
  for (let start = 0; start < rows.length; start++) {
    if (metadata.some((entry) => entry.index === start)) continue;
    const heading = cells(rows[start]!);
    // The standalone word also names a fee. Unlike "Adresse de livraison",
    // it only opens a shipping scope with nearby recipient/address context.
    const shippingScope = (cell: string) => shippingLabel.test(labels(cell))
      && (!/^livraison\s*:?$/.test(labels(cell)) || rows.slice(start + 1, start + 4).some((row) => cells(row)
        .some((next) => addressLine.test(labels(next)) || (genericRecipient(next) && billingPrefix(next) !== null))));
    if (heading.some((cell) => billingPrefix(cell) !== null && !genericRecipient(cell))) enclosingOtherRole = null;
    else if (heading.some((cell) => shippingScope(cell) || contactLabel.test(labels(cell)))) {
      enclosingOtherRole = start;
      firstOtherRole ??= start;
    }
    // "Client" is not a new billing scope inside a labelled delivery/contact
    // block. Only an explicit billing label establishes a separate section.
    const column = heading.findIndex((cell) => billingPrefix(cell) !== null
      && !(genericRecipient(cell) && enclosingOtherRole !== null));
    if (column < 0) continue;
    const recipient: string[] = [];
    // A labelled column permits ignoring its neighbours only when their roles
    // are explicit too. A new unlabelled cell can be another billed recipient.
    let complete = heading.filter((cell) => billingPrefix(cell) !== null).length === 1
      && heading.every((cell) => billingPrefix(cell) !== null || shippingLabel.test(labels(cell))
        || sellerLabel.test(labels(cell)) || contactLabel.test(labels(cell)));
    let fragment = !genericRecipient(heading[column]!)
      && heading.filter((cell) => billingPrefix(cell) !== null).length === 1
      && heading.every((cell) => billingPrefix(cell) !== null || shippingLabel.test(labels(cell))
        || sellerLabel.test(labels(cell)) || contactLabel.test(labels(cell)) || /^(?:facture|invoice)$/.test(labels(cell)));
    const scope = labels(billingPrefix(heading[column]!)!).replace(/\s*:\s*$/, "").trim();
    let address: string | null = null;
    let end = start;
    for (let index = start; index < rows.length; index++) {
      const parts = cells(rows[index]!);
      const cell = parts[column];
      if (parts.length !== heading.length) complete = false;
      if (parts.length !== heading.length) fragment = false;
      if (index > start && parts.some((part, cellIndex) => {
        if (cellIndex === column || !part) return false;
        const role = labels(heading[cellIndex] ?? "");
        if (/^(?:facture|invoice)$/.test(role)) return canonical(part) !== canonical(invoiceNumber ?? "");
        // An identity-free fragment cannot establish a second recipient's
        // role from a name alone. Keep only explicit address/contact cells;
        // complete, labelled shipping blocks retain their separate path.
        if (contactLabel.test(role)) return !contactLabel.test(labels(part));
        return !addressLine.test(labels(part));
      })) fragment = false;
      if (index - start >= MAX_BLOCK_LINES || rows.slice(start, index + 1).join("\n").length > MAX_BLOCK_CHARS) {
        end = index;
        complete = false;
        fragment = false;
        break;
      }
      if (cell === undefined) { complete = false; fragment = false; break; }
      let value = cell.trim();
      const account = labels(value).match(accountLabel);
      if (account && accountNumber.test(labels(value).slice(account[0].length))) { end = index; continue; }
      if (index === start) {
        const prefix = billingPrefix(value)!;
        value = value.slice(prefix.length).trim();
        if (genericRecipient(prefix)) {
          const code = value.match(/^(\d+(?:[-/]\d+)*)\s+(.+)$/);
          if (code && accountCodes.includes(code[1]!)) value = code[2]!;
        }
      } else if (billingPrefix(value) !== null || shippingLabel.test(labels(value)) || (!account && boundary.test(labels(value)))) break;
      end = index;
      if (!value) continue;
      if (contactLabel.test(labels(value))) continue;
      if (addressLine.test(labels(value))) {
        address = canonical(value);
        break;
      }
      // An inline name/address span stays whole: neither a street marker nor
      // another model quote establishes where additional recipient names end.
      recipient.push(value);
    }
    blocks.push({ text: rows.slice(start, end + 1).join("\n").slice(0, 8192), recipient, complete, fragment, scope, address,
      sourceKind: "billing_block" });
  }
  if (!blocks.length && firstOtherRole !== null) {
    let end = firstOtherRole;
    for (let index = firstOtherRole + 1; index < rows.length && index - firstOtherRole < MAX_BLOCK_LINES; index++) {
      end = index;
      if (cells(rows[index]!).some((cell) => addressLine.test(labels(cell)))) break;
    }
    // Preserve negative source context too: appending only the nested Client
    // row would turn a shipping observation into fabricated billing evidence.
    blocks.push({ text: rows.slice(firstOtherRole, end + 1).join("\n").slice(0, 8192),
      recipient: [], complete: false, fragment: false, scope: "", address: null,
      sourceKind: "other_role_placeholder" });
  }
  return blocks;
}

/** Preserve the observed candidate while adding independent, exact native source
 * context. A narrowed model quote cannot erase another billing identity line. */
export function withNativeBillingEvidence(invoice: ExtractedInvoice,
  pages: ReadonlyArray<{ page: number; text: string }>): ExtractedInvoice {
  if (!invoice.buyer.name) return invoice;
  const evidence = [...invoice.buyer.name.evidence];
  for (const page of pages) {
    if (!invoice.pages.includes(page.page)) continue;
    const accounts = accountMetadata(page.text, invoice.number?.value ?? null);
    const blocks = billingBlocks(page.text, invoice.number?.value ?? null, accounts.filter((entry) => entry.invoiceBound).map((entry) => entry.code));
    for (const block of [...blocks, ...accounts]) {
      if (!evidence.some((quote) => quote.page === page.page && quote.text === block.text))
        evidence.push({ page: page.page, text: block.text });
    }
  }
  return { ...invoice, buyer: { ...invoice.buyer, name: { ...invoice.buyer.name, evidence } } };
}

/** Preserve positive billing evidence and every incompatible parsed block separately.
 * An empty contact/shipping placeholder is diagnostic, not a competing name. */
export function billingIdentityEvidence(invoice: ExtractedInvoice): {
  supported: boolean;
  hasUnsupportedBlocks: boolean;
  unsupportedBlocks: readonly BillingEvidenceBlock[];
} {
  const candidate = invoice.buyer.name;
  const quotes = [...(candidate?.evidence ?? []), ...(invoice.buyer.address?.evidence ?? []), ...invoice.evidence];
  const ownQuotes = quotes.filter((quote) => invoice.pages.includes(quote.page));
  const accounts = ownQuotes.flatMap((quote) => accountMetadata(quote.text, invoice.number?.value ?? null)
    .map((entry) => ({ ...entry, page: quote.page })));
  const blocks = ownQuotes.flatMap((quote) => billingBlocks(quote.text, invoice.number?.value ?? null,
    accounts.filter((entry) => entry.invoiceBound && entry.page === quote.page).map((entry) => entry.code))
    .map((block) => ({ ...block, page: quote.page })));
  const supported = candidate ? blocks.filter((block) => block.complete && block.recipient.length > 0
    && (canonical(block.recipient.join(" ")) === canonical(candidate.value)
      || block.recipient.every((recipient) => canonical(recipient) === canonical(candidate.value)))) : [];
  const unsupportedBlocks = blocks.filter((block) => !(supported.includes(block)
    // A heading/address fragment contains no competing identity. It can only
    // corroborate a complete observation of the same scope on the same page;
    // an unknown column, different address or any recipient text keeps its veto.
    || (block.fragment && block.recipient.length === 0 && supported.some((other) => other.page === block.page
      && other.scope === block.scope && (block.address === null || other.address === block.address
        || other.address?.startsWith(`${block.address} `))))));
  return { supported: supported.length > 0, hasUnsupportedBlocks: unsupportedBlocks.length > 0,
    unsupportedBlocks: unsupportedBlocks.map((block) => ({ ...block, recipient: [...block.recipient] })) };
}

/** Exact identity matching is meaningful only inside an established billing
 * block. Keep the original all-block veto unchanged for existing callers. */
export function hasSupportedBillingIdentity(invoice: ExtractedInvoice): boolean {
  const evidence = billingIdentityEvidence(invoice);
  return evidence.supported && !evidence.hasUnsupportedBlocks;
}

// Complete body coverage for the same bounded customer-box template. Unknown
// lines/cells cannot become neutral metadata merely by following merchandise.
function nativeCustomerBody(rows: string[], invoice: ExtractedInvoice): boolean {
  const amount = (text: string) => /^-?\d+(?:[.,]\d+)?(?:\s*€)?$/u.test(text);
  const printedDate = (text: string) => /^\d{2}\/\d{2}\/\d{4}$/.test(text);
  const sameAmount = (left: string, right: string | undefined) => {
    if (!right) return false;
    try { return new Decimal(left.replace(/\s*€$/u, "").replace(",", ".")).eq(right); } catch { return false; }
  };
  const observed = [...invoice.lines, ...invoice.charges];
  const used = new Set<string>();
  let index = 0;
  const take = (check: (text: string) => boolean) => check(rows[index] ?? "") ? (++index, true) : false;
  const takeWrapped = (check: (text: string) => boolean) => {
    for (let count = 1; count <= 3 && index + count <= rows.length; count++) {
      if (check(rows.slice(index, index + count).join(" "))) { index += count; return true; }
    }
    return false;
  };
  const goods = (text: string) => {
    const parts = cells(text);
    if (![5, 6].includes(parts.length) || !parts[0] || !parts.slice(-3).every(amount)
      || /^(?:client|acheteur|fournisseur|vendeur|supplier|seller|emetteur|buyer|customer|billing|delivery|beneficiaire|titulaire|payee|account holder|affacturage|factoring|factor|societe|association|entreprise|company|commercial|date|n[°o]|tva|siret|siren|rib|iban|bic|banque|contact|attention|facture|adresse|livraison)(?:\s|:|$)/u.test(labels(parts[0]!))) return false;
    const quantity = parts.length === 6 ? `${parts[1]} ${parts[2]}` : parts[1]!;
    const measured = quantity.match(/^(-?\d+(?:[.,]\d+)?)\s+(kg|g|l|cl|ml|pi[eè]ces?|bottes?)$/iu);
    if (measured) {
      const unit = /^(?:pi[eè]ces?|bottes?)$/iu.test(measured[2]!) ? "piece" : measured[2]!.toLowerCase();
      const line = observed.find(line => !used.has(line.id) && canonical(line.description.value) === canonical(parts[0]!)
        && sameAmount(parts.at(-2)!, line.netAmount?.value) && (!line.quantity || sameAmount(measured[1]!, line.quantity.value))
        && (!line.quantityUnit || line.quantityUnit.value === unit) && (!line.unitPrice || sameAmount(parts.at(-3)!, line.unitPrice.value))
        && !line.discounts.length && !line.packFactors.length);
      if (!line) return false;
      used.add(line.id); return true;
    }
    const neutral = parts.slice(1).every(part => /^0(?:[.,]0+)?$/.test(part))
      && (/^transforme de : bon de livraison n[°o] [a-z\d-]+ du \d{2}\/\s*\d{2}\/\s*\d{4}\.$/iu.test(labels(parts[0]!))
        || labels(parts[0]!).replace(/\s/g, "") === "receptionatelier");
    if (!neutral) return false;
    const selected = observed.find(line => !used.has(line.id)
      && labels(line.description.value).replace(/\s/g, "") === labels(parts[0]!).replace(/\s/g, ""));
    if (selected) {
      if (!sameAmount("0", selected.netAmount?.value)
        || selected.quantity && !sameAmount("0", selected.quantity.value)
        || selected.unitPrice && !sameAmount("0", selected.unitPrice.value)
        || selected.discounts.length || selected.packFactors.length || selected.priceBasis
        || selected.supplierReference || selected.packaging) return false;
      used.add(selected.id);
    }
    return true;
  };
  while (take(goods)) { /* Every aligned financial or zero heading row remains whole. */ }
  if (!index || used.size !== observed.length) return false;
  if (labels(rows[index] ?? "") === "recapitulatif des echeances :") {
    index++;
    if (!take(text => labels(text) === "montant de")
      || !take(text => cells(text).map(labels).join("|") === "date d'echeance|mode de paiement|solde du")
      || !take(text => labels(text) === "l'echeance")) return false;
    const start = index;
    while (take(text => { const parts = cells(text); return parts.length === 4 && printedDate(parts[0]!)
      && /^(?:ch[eè]que|virement)$/iu.test(parts[1]!) && parts.slice(2).every(amount); })) { /* Bounded schedule. */ }
    if (index === start) return false;
  }
  if (/^escompte /iu.test(rows[index] ?? "")) {
    if (!take(text => /^escompte pour reglement anticipe : \d+(?:[.,]\d+)?%$/u.test(labels(text)))
      || !takeWrapped(text => /^en cas de retard de paiement, une penalite egale a \d+ fois le taux d'interet legal sera exigible \( arrete du \d{1,2} \p{L}+ \d{4} - article l\. \d+[.-]\d+ du code de commerce\)$/u.test(labels(text)))
      || !takeWrapped(text => /^pour les professionnels, une indemnite forfaitaire de \d+€ pour frais de recouvrement sera exigible \(article d\. \d+[.-]\d+ du code de commerce\)$/u.test(labels(text)))) return false;
  }
  if (!take(text => { const parts = cells(text); return parts.length === 5
    && parts.slice(0, 4).map(labels).join("|") === "taux|base ht|montant tva|total ht" && amount(parts[4]!)
    && sameAmount(parts[4]!, invoice.totals.net?.value); })) return false;
  const otherTaxes = (text: string) => { const parts = cells(text); return parts.length === 2
    && labels(parts[0]!) === "autres taxes" && sameAmount(parts[1]!, "0"); };
  const precedingOtherTaxes = take(otherTaxes);
  const taxes = index;
  let bases = new Decimal(0), taxAmounts = new Decimal(0);
  while (take(text => {
    const parts = cells(text);
    if (parts.length !== 3 || !parts.every(amount) || !/^\d+(?:[.,]\d+)?$/u.test(parts[0]!)) return false;
    const rate = new Decimal(parts[0]!.replace(",", "."));
    const base = new Decimal(parts[1]!.replace(/\s*€$/u, "").replace(",", "."));
    const tax = new Decimal(parts[2]!.replace(/\s*€$/u, "").replace(",", "."));
    if (rate.gt(100) || !base.mul(rate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).eq(tax)) return false;
    bases = bases.add(base); taxAmounts = taxAmounts.add(tax); return true;
  })) { /* Whole tax fields must agree with the bound totals. */ }
  if (index === taxes || !sameAmount(bases.toString(), invoice.totals.net?.value)
    || !sameAmount(taxAmounts.toString(), invoice.totals.tax?.value) || !precedingOtherTaxes && !take(otherTaxes)) return false;
  for (const [heading, value] of [["total tva", invoice.totals.tax?.value], ["total ttc", invoice.totals.gross?.value]])
    if (!take(text => { const parts = cells(text); return parts.length === 2 && labels(parts[0]!) === heading && amount(parts[1]!) && sameAmount(parts[1]!, value); })) return false;
  if (!take(text => { const parts = cells(text); return parts.length === 3
    && parts.slice(0, 2).map(labels).join("|") === "coordonnees bancaires societe :|net a payer" && amount(parts[2]!)
    && sameAmount(parts[2]!, invoice.totals.gross?.value); })) return false;
  if (/^banque\s*:/iu.test(rows[index] ?? "")) {
    if (!take(text => /^Banque\s*:\s*\p{L}[\p{L}\s'’.-]*$/iu.test(text))
      || !take(text => /^RIB\s*:\s*\d{23}$/iu.test(text))
      || !take(text => /^IBAN\s*:\s*[A-Z]{2}\d{2}[A-Z\d ]{10,30}$/u.test(text))
      || !take(text => /^BIC\s*:\s*[A-Z\d]{8}(?:[A-Z\d]{3})?$/u.test(text))) return false;
  }
  if (/^Produits issus /iu.test(rows[index] ?? ""))
    if (!take(text => /^Produits issus de l'agriculture biologique - Certifi[eé] par ECOCERT FR-BIO-\d{2}$/iu.test(text))) return false;
  if (!take(text => {
    const footer = text.match(/^Siret\s*:\s*(\d{14})\s*-\s*APE\s*:\s*\d{4}[A-Z]\s*-\s*N[°o]\s*TVA intracom\s*:\s*(FR[A-Z\d]{2}\d{9})$/iu);
    return !!footer && footer[2] === invoice.seller.taxId?.value && footer[1]!.slice(0, 9) === footer[2]!.slice(-9);
  }) || !take(text => /^1 sur 1$/iu.test(text))) return false;
  if (index < rows.length && !take(text => cells(text).map(labels).join("|") === "document cree par|logiciels de gestion d'entreprise")) return false;
  return index === rows.length;
}

/** Ordinary native customer-box proof never replaces a dispatched inspection.
 * null means this layout is absent; false preserves a malformed full scope. */
export function nativeCustomerBoxBilling(invoice: ExtractedInvoice, identity?: AssessmentIdentity): boolean | null {
  const source = invoice.sourceContext;
  if (!source?.nativePages.some(page => /(?:^|\n)\s*Num[eé]ro\s*\n\s*Facture\s*(?:\n|$)/iu.test(page.text))) return null;
  if (!identity || !invoice.number || !invoice.date || !invoice.buyer.name || !invoice.seller.name
    || invoice.pages.length !== 1 || source.exclusivePages.length !== 1 || source.exclusivePages[0] !== invoice.pages[0]
    || source.nativePages.length !== 1 || source.nativePages[0]!.page !== invoice.pages[0]) return false;
  const page = source.nativePages[0]!;
  const box = invoiceCustomerBox(page.text, invoice.number.value, invoice.date.value);
  const matches = identity.buyerPostalIdentities?.filter(record => matchesBuyerName(invoice.buyer.name!.value, record.buyerNames)) ?? [];
  const exact = matches.filter(record => record.buyerNames.some(name => canonical(name) === canonical(invoice.buyer.name!.value)));
  const candidates = matches.length > 1 && sameBuyerLegalIdentity(matches) ? matches : exact.length ? exact : matches;
  const records = candidates.length > 1 && sameBuyerLegalIdentity(candidates) ? candidates.filter(record => box && record.addressLines.length === 2
    && record.addressLines.every((address, index) => canonical(address) === canonical(box.recipient[index + 1]!))) : candidates;
  if (!box || records.length > 1 || matches.length > 0 && records.length !== 1
    || !invoiceFramesAgree(page.text, invoice.number.value, false, invoice.date.value)) return false;
  const legal = buyerLegalField(box.recipient[3]!);
  if (canonical(box.recipient[0]!) !== canonical(invoice.buyer.name.value)
    || !matchesBuyerName(box.recipient[0]!, identity.buyerNames) || !legal
    || invoice.buyer.taxId && canonical(invoice.buyer.taxId.value) !== canonical(legal.value)
    || identity.buyerTaxIds.length && !identity.buyerTaxIds.some(id => id.normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "") === legal.value)
    || invoice.buyer.address && canonical(invoice.buyer.address.value).replace(/,\s*(?=\d{5}\b)/u, " ") !== canonical(box.recipient.slice(1, 3).join("\n"))) return false;
  // The fixed source layout supplies customer-role evidence, like a complete
  // Client: field. Additional configured identity constraints still apply.
  const record = records[0];
  if (record && (record.addressLines.length !== 2 || record.addressLines.some((address, index) => canonical(address) !== canonical(box.recipient[index + 1]!))
    || record.legalIds?.length && !buyerLegalFieldsAgree([legal], record))) return false;
  // Consume the entire issuer prefix too. An unmarked name beside the customer
  // cannot hide as arbitrary metadata or as a shortened model quote.
  const issuerEnd = box.prefix.findIndex((_, index) => canonical(box.prefix.slice(0, index + 1).join(" ")) === canonical(invoice.seller.name!.value));
  if (issuerEnd < 0 || issuerEnd > 2) return false;
  const prefix = box.prefix.slice(issuerEnd + 1);
  if (labels(prefix[0] ?? "") === "ventes de fruits et legumes biologiques") prefix.shift();
  if (!prefix[0] || !boundedSourceStreet(prefix[0])
    || !/^\d{5}\s+\p{L}[\p{L}\s'’.-]*$/u.test(prefix[1] ?? "")
    || invoice.seller.address && canonical(invoice.seller.address.value).replace(/,\s*(?=\d{5}\b)/u, " ") !== canonical(prefix.slice(0, 2).join("\n"))) return false;
  if (prefix.slice(2).some(line => !/^(?:T[eé]l\s*:\s*[+\d .()-]+|Site web\s*:\s*(?:https?:\/\/)?(?:www\.)?[A-Z\d.-]+\.[A-Z]{2,}(?:\/[A-Z\d/_-]*)?)$/iu.test(line)
    && !(line.startsWith("Email : ") && boundedSourceEmail(line.slice(8))))) return false;
  // A second recipient/address scope remains ambiguous, including a delivery
  // Client nested after the goods. Every literal source block keeps its veto.
  if (box.suffix.some(line => cells(line).some(cell => billingPrefix(cell) !== null || shippingLabel.test(labels(cell))
    || addressLine.test(labels(cell)) || canonical(cell).includes(canonical(invoice.buyer.name!.value))
    || /^(?:madame|monsieur|mme|mr|m\.)\s/iu.test(cell) || /^Date\s*:/iu.test(cell)))) return false;
  if (!nativeCustomerBody(box.suffix, invoice)) return false;
  const allSource = { ...invoice, evidence: [...invoice.evidence, { page: page.page, text: page.text }] };
  return !billingIdentityEvidence(allSource).hasUnsupportedBlocks;
}
