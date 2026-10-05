import type { AssessmentIdentity, Evidence, ExtractedInvoice } from "../contracts";
import type { RoleReview } from "./role-recovery";

type Cell = { page: number; row: number; column: number; start: number; end: number; text: string };
type Row = { page: number; row: number; text: string; cells: Cell[] };
const plain = (text: string) => text.normalize("NFKC").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("’", "'").trim().replace(/\s+/g, " ");
const tax = (text: string) => text.toUpperCase().replace(/[ .-]/g, "");
const email = (text: string) => /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(text);
const recipient = /^(?:facture a|client|acheteur|buyer|customer|bill(?:ed)? to|billing recipient|adresse (?:de )?livraison|livraison|lieu de reception|shipping|delivery)\s*:/;
// These headings make a subsequent contact a scoped addressee/contact, not
// independent invoice-contact evidence. Inspect only the cue's native column.
const contactScope = /^(?:contact(?: [^:]*)?|(?:customer|shipping|delivery|buyer) contact|(?:a l')?attention(?: [^:]*)?)\s*:/;
const issuerLabel = /^(?:emetteur|fournisseur|vendeur|issuer|supplier|seller)\s*:/;
const transfer = /^(?:(?:reglement|paiement) par )?virement(?: bancaire)?\.?$/;
const holder = /^(?:coordonnees bancaires de\s+|beneficiaire\s*:\s*|titulaire(?: du compte)?\s*:\s*)(.+)$/;

function sourceRows(invoice: ExtractedInvoice): Row[] {
  return (invoice.sourceContext?.nativePages ?? []).flatMap(page => {
    let start = 0;
    return page.text.split("\n").map((text, row) => {
      let offset = start; start += text.length + 1;
      const cells = text.split("|").map((part, column) => {
        const begin = offset + part.length - part.trimStart().length; offset += part.length + 1;
        return { page: page.page, row, column, start: begin, end: begin + part.trim().length, text: part.trim() };
      });
      return { page: page.page, row, text, cells };
    });
  });
}
function covered(invoice: ExtractedInvoice, quotes: Evidence[], cell: Cell): boolean {
  const source = invoice.sourceContext!.nativePages.find(page => page.page === cell.page)!.text;
  return quotes.some(quote => {
    if (quote.page !== cell.page || !quote.text) return false;
    for (let offset = source.indexOf(quote.text); offset >= 0; offset = source.indexOf(quote.text, offset + 1))
      if (offset <= cell.start && offset + quote.text.length >= cell.end) return true;
    return false;
  });
}
// This new path supports whole French phone tokens, never digits stripped from arbitrary rows.
function phone(text: string): string | null {
  if (!/^(?:0[1-9](?:[ .()-]?\d){8}|\+33[ .()-]?[1-9](?:[ .()-]?\d){8})$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  return digits.startsWith("33") ? `0${digits.slice(2)}` : digits;
}
function legalPhone(text: string): string | null {
  const parts = text.split(/\s*\/\s*/);
  return parts.length === 2 && email(parts[1]!) ? phone(parts[0]!) : null;
}
function invoiceContact(text: string): string | null {
  const match = text.match(/^Votre\s+contact\s*:\s*([^:/|;]+)\s*\/\s*([^/]+)\s*\/\s*([^/]+)$/i);
  return match && !recipient.test(plain(match[1]!)) && email(match[2]!.trim()) ? phone(match[3]!.trim()) : null;
}
function legalId(text: string): { kind: string; value: string; business: string } | null {
  const registry = plain(text).match(/^rcs\s*:\s*[\p{L}][\p{L}' -]*\s+(\d{9}|\d{3} \d{3} \d{3})$/u);
  if (registry) {
    const value = tax(registry[1]!);
    return { kind: "rcs", value, business: value };
  }
  const match = plain(text).match(/^(?:n[°o]\s*)?(siret|siren|tva(?: intracommunautaire)?)\s*:?\s*(.+)$/);
  if (!match) return null;
  const value = tax(match[2]!);
  if (match[1] === "siret" && /^\d{14}$/.test(value)) return { kind: "siret", value, business: value.slice(0, 9) };
  if (match[1] === "siren" && /^\d{9}$/.test(value)) return { kind: "siren", value, business: value };
  return match[1]!.startsWith("tva") && /^FR[A-Z0-9]{2}\d{9}$/.test(value) ? { kind: "vat", value, business: value.slice(-9) } : null;
}
const sideContact = (text: string) => !text || email(text)
  || /^(?:mme|madame|m\.?|mr|monsieur)\s+[\p{L}][\p{L} '-]*$/u.test(plain(text));
const addressComplete = (text: string) => /^\d+[a-z]?\s+(?:rue|avenue|route|boulevard|place|chemin|allee|quai|grand[' ]rue)\b.+\b\d{5}\s+[\p{L}][\p{L} '-]*$/u.test(plain(text));

function legalWindow(rows: Row[], name: Cell): Cell[] {
  const pageRows = rows.filter(row => row.page === name.page);
  const block = [name];
  for (let index = name.row + 1; index < pageRows.length && index <= name.row + 12; index++) {
    const row = pageRows[index]!, cell = row.cells[name.column];
    if (!row.text.trim() || !cell || /^(?:description|designation|votre contact|reglement|virement|facture a|client|livraison)\b/.test(plain(cell.text))) break;
    block.push(cell);
  }
  return block;
}
function remittanceWindow(rows: Row[], payee: Cell): Row[] {
  const pageRows = rows.filter(row => row.page === payee.page);
  let begin = payee.row, end = payee.row;
  while (begin > 0 && pageRows[begin - 1]!.text.trim()) begin--;
  while (end + 1 < pageRows.length && pageRows[end + 1]!.text.trim()) end++;
  return pageRows.slice(begin, end + 1);
}
/** Resolve a complete legal column from its name/address cells. Every parent
 * row remains inspected; only independently typed contact cells may sit beside it. */
function legalBlock(invoice: ExtractedInvoice, review: RoleReview, rows: Row[], name: Cell): { phone: Cell; end: number } | null {
  const issuer = review.issuer!;
  const pageRows = rows.filter(row => row.page === name.page);
  const address = pageRows[name.row + 1]?.cells[name.column];
  if (!address || address.text !== issuer.address?.value || !addressComplete(address.text)) return null;
  if (!covered(invoice, issuer.name!.evidence, name) || !covered(invoice, issuer.address.evidence, address)) return null;
  const block = legalWindow(rows, name);
  if (block.some(cell => !pageRows[cell.row]!.cells.every(side => side.column === name.column || sideContact(side.text)))) return null;
  const ids = block.slice(2).map(cell => ({ cell, id: legalId(cell.text) })).filter(entry => entry.id !== null);
  if (!issuer.taxId || !ids.some(({ cell, id }) => id!.kind !== "rcs" && id!.value === tax(issuer.taxId!.value)
    && covered(invoice, issuer.taxId!.evidence, cell) && covered(invoice, review.issuerSupport, cell))) return null;
  if (new Set(ids.map(entry => entry.id!.business)).size !== 1
    || ["siret", "siren", "vat", "rcs"].some(kind => new Set(ids.filter(entry => entry.id!.kind === kind).map(entry => entry.id!.value)).size > 1)) return null;
  const phones = block.slice(2).filter(cell => legalPhone(cell.text));
  if (phones.length !== 1 || ![name, address].every(cell => covered(invoice, review.issuerSupport, cell))) return null;
  if (!block.slice(2).every(cell => legalId(cell.text) || legalPhone(cell.text) || email(cell.text)
    || /^(?:ape\s*:\s*\d{4}[a-z]|france)$/u.test(plain(cell.text)))) return null;
  return { phone: phones[0]!, end: block.at(-1)!.row };
}
function twoOccurrences(rows: Row[], number: string, expected: Cell[]): boolean {
  const found: Array<{ page: number; offset: number }> = [];
  // Whole tokens only: a suffix of SIRET/IBAN or a longer number never qualifies.
  const pattern = /(?<![\p{L}\d])(?:\+33[ .()-]?[1-9](?:[ .()-]?\d){8}|0[1-9](?:[ .()-]?\d){8})(?![\p{L}\d])/gu;
  for (const row of rows) for (const cell of row.cells) for (const match of cell.text.matchAll(pattern))
    if (phone(match[0]) === number) found.push({ page: cell.page, offset: cell.start + match.index! });
  return found.length === 2 && expected.every(cell => found.some(item => item.page === cell.page && item.offset >= cell.start && item.offset < cell.end));
}
function sourceRolesAgree(rows: Row[], issuer: string, number: string): boolean {
  return rows.flatMap(row => row.cells).every(cell => {
    const text = plain(cell.text);
    if (/^(?:avoir|note de credit|credit note|devis|bon de livraison|delivery note)\s*(?:n[°o.]|numero|number|no\.?)?\s*[:#-]?\s*\S/.test(text)) return false;
    if (recipient.test(text)) {
      const value = text.slice(text.indexOf(":") + 1).trim();
      const next = rows.find(row => row.page === cell.page && row.row === cell.row + 1)?.cells[cell.column]?.text ?? "";
      return !(value || plain(next)).startsWith(plain(issuer));
    }
    if (issuerLabel.test(text) && text.slice(text.indexOf(":") + 1).trim() !== plain(issuer)) return false;
    const frame = text.match(/^(?:facture|invoice)\s*(?:(?:n[°o.]|numero|number|no\.?)\s*)?[:#-]?\s*(\S+)/);
    return !frame || frame[1] === plain(number);
  });
}
function bankDetail(text: string): boolean {
  return text.split(/\s+-\s+/).every(part => {
    const value = part.toUpperCase().trim();
    return /^IBAN\s*:\s*FR\d{12}[A-Z0-9]{11}\d{2}$/.test(value.replace(/(?<=\w) (?=\w)/g, ""))
      || /^(?:CODE )?(?:BIC(?:\s*\/\s*SWIFT)?|SWIFT)\s*:\s*[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(value)
      || /^(?:CODE BANQUE|CODE GUICHET|N[°O] DE COMPTE|CL[EÉ])\s*:\s*\d+$/.test(value);
  });
}
/** Read the original contiguous payment scope, including omitted adjacent
 * cells. Unknown prose and all debtor/refund/collection qualifications veto. */
function remittance(invoice: ExtractedInvoice, review: RoleReview, rows: Row[]): boolean {
  if (review.paymentContext.role !== "issuer_receives") return false;
  const holders = rows.flatMap(row => row.cells).filter(cell => holder.test(plain(cell.text)));
  if (holders.length !== 1 || holder.exec(plain(holders[0]!.text))![1] !== plain(review.issuer!.name!.value)) return false;
  const payee = holders[0]!;
  const cells = remittanceWindow(rows, payee).flatMap(row => row.cells).filter(cell => cell.text);
  const instructions = cells.filter(cell => transfer.test(plain(cell.text)));
  return instructions.length === 1 && cells.every(cell => cell === payee || transfer.test(plain(cell.text)) || bankDetail(cell.text))
    && review.paymentContext.evidence.some(quote => covered(invoice, [quote], payee) && covered(invoice, [quote], instructions[0]!));
}

/** Alternative for trusted-issuer sales exclusion only. Caller retains exact
 * evidence, complete-source and final conflict checks; no purchase proof here. */
export function outgoingRoleProven(invoice: ExtractedInvoice, review: RoleReview): boolean {
  const issuer = review.issuer;
  if (!issuer?.name || !issuer.address || !invoice.number) return false;
  const pages = invoice.sourceContext?.nativePages ?? [];
  if (pages.length !== invoice.pages.length || new Set(pages.map(page => page.page)).size !== pages.length
    || pages.some(page => !invoice.pages.includes(page.page) || !invoice.sourceContext!.exclusivePages.includes(page.page))) return false;
  if (![issuer.name, issuer.address, issuer.taxId].every(field => field && field.evidence.length
    && field.evidence.every(quote => pages.some(page => page.page === quote.page && quote.text && page.text.includes(quote.text))))) return false;
  const rows = sourceRows(invoice);
  if (!sourceRolesAgree(rows, issuer.name.value, invoice.number.value) || !remittance(invoice, review, rows)) return false;
  const names = rows.flatMap(row => row.cells).filter(cell => cell.text === issuer.name!.value);
  if (names.length !== 1) return false;
  const name = names[0]!, legal = legalBlock(invoice, review, rows, name);
  if (!legal) return false;
  const number = legalPhone(legal.phone.text)!;
  for (const cue of rows.flatMap(row => row.cells).filter(cell => cell.page === name.page && invoiceContact(cell.text) === number)) {
    if ((cue.row >= name.row && cue.row <= legal.end) || !covered(invoice, review.issuerSupport, cue)) continue;
    const start = cue.row > legal.end ? name.row : 0;
    if (rows.filter(row => row.page === cue.page && row.row >= start && row.row < cue.row)
      .some(row => {
        const text = plain(row.cells[cue.column]?.text ?? "");
        return recipient.test(text) || contactScope.test(text);
      })) continue;
    if (twoOccurrences(rows, number, [legal.phone, cue])) return true;
  }
  return false;
}

/** Enumerate only literal trusted name cells. No model party/support hypothesis
 * selects the candidate; the complete three-leg source proof must pass first. */
export function nativeOutgoingRoleCandidate(invoice: ExtractedInvoice, identity?: AssessmentIdentity): RoleReview | null {
  if (!identity?.buyerNames.length) return null;
  const rows = sourceRows(invoice), cells = rows.flatMap(row => row.cells);
  const names = cells.filter(cell => identity.buyerNames.some(name => plain(name) === plain(cell.text)));
  if (names.length !== 1) return null;
  const name = names[0]!, block = legalWindow(rows, name), address = block[1];
  const primary = block.slice(2).find(cell => {
    const id = legalId(cell.text);
    return id && id.kind !== "rcs";
  });
  const contacts = cells.filter(cell => cell.page === name.page && invoiceContact(cell.text));
  const holders = cells.filter(cell => holder.test(plain(cell.text)));
  if (!address || !primary || contacts.length !== 1 || holders.length !== 1) return null;
  const legalQuote = { page: name.page, text: rows.filter(row => row.page === name.page
    && row.row >= name.row && row.row <= block.at(-1)!.row).map(row => row.text).join("\n") };
  const paymentQuote = { page: holders[0]!.page, text: remittanceWindow(rows, holders[0]!).map(row => row.text).join("\n") };
  // Keep the same evidence-size bounds as role responses, without truncation.
  if (legalQuote.text.length > 2000 || paymentQuote.text.length > 2000 || contacts[0]!.text.length > 2000) return null;
  const observed = (cell: Cell, value = cell.text) => ({ value, evidence: [{ page: cell.page, text: cell.text }] });
  const candidate: RoleReview = { invoiceId: invoice.id, pages: [...invoice.pages], decision: "issuer_established",
    issuer: { name: observed(name), address: observed(address), taxId: observed(primary,
      primary.text.replace(/^(?:n[°o]\s*)?(?:siret|siren|tva(?: intracommunautaire)?)\s*:?\s*/i, "")) },
    billedRecipient: null, issuerSupport: [legalQuote, { page: name.page, text: name.text },
      { page: contacts[0]!.page, text: contacts[0]!.text }], recipientSupport: [],
    paymentContext: { role: "issuer_receives", evidence: [paymentQuote] }, contradictions: [], unresolvedReasons: [] };
  return outgoingRoleProven(invoice, candidate) ? candidate : null;
}
