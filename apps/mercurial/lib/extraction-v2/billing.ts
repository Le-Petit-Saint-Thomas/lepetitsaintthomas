import type { ExtractedInvoice } from "../contracts";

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
