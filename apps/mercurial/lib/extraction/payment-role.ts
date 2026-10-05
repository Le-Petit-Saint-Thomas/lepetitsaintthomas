import type { Evidence, ExtractedInvoice } from "../contracts";

const canonical = (text: string) => text.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const labels = (text: string) => canonical(text).normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("’", "'");
const holderLabel = /^(?:coordonn[ée]es\s+bancaires\s+de\s+|b[ée]n[ée]ficiaire\s*:\s*|titulaire\s+du\s+compte\s*:\s*)(.+)$/i;
const transferInstruction = /\b(?:virement\s+bancaire|(?:reglement|paiement)\s+par\s+virement)\b/;
const transferPrefix = /^(?:(?:reglement|paiement)\s+par\s+virement(?:\s+bancaire)?|virement\s+bancaire)\s*/;
const otherRoleStatement = /^(?:compte\s+(?:bancaire\s+)?(?:du\s+client|de\s+l'acheteur|(?:du\s+)?(?:debiteur|payeur|donneur\s+d'ordre))\b|encaissement\s+(?:pour\s+le\s+compte\b|par\s+(?:le|un)\s+factor\b)|beneficiaire\s+tiers\b|mandat\s+de\s+prelevement\b|pour\s+le\s+compte\s+(?:de|du)\b)/;
const refundStatement = /^remboursement\s+(?:au\s+client|a\s+l'acheteur)\s*\.?$/;
const bankDetail = /^(?:iban|bic|swift|rib|code\s+(?:banque|guichet|bic)|n[°o]\s*de\s*compte)\b/;

function qualifiesAccountRole(row: string): boolean {
  if (/\ben\s+cas\s+de\b|\bsi\b/.test(row)) return false;
  const instruction = row.replace(transferPrefix, "").replace(/^pour\s+(?=remboursement\b)/, "");
  return otherRoleStatement.test(instruction) || refundStatement.test(instruction);
}

function hasAdjacentRoleQualification(rows: string[], holder: number): boolean {
  for (const direction of [-1, 1]) {
    const limit = direction < 0 ? 3 : 4;
    for (let distance = 1; distance <= limit; distance++) {
      const row = rows[holder + direction * distance];
      if (row === undefined) break;
      const text = labels(row);
      if (qualifiesAccountRole(text)) return true;
      // Only an instruction or bank field connects a separate role statement
      // to this holder. A new section, prose or blank row ends that scope.
      if (!transferPrefix.test(text) && !bankDetail.test(text)) break;
    }
  }
  return false;
}

function paymentBlocks(text: string): Array<{ holder: string; text: string; qualified: boolean }> {
  const rows = text.split(/\r?\n/);
  return rows.flatMap((row, index) => {
    const holder = row.trim().match(holderLabel)?.[1];
    if (!holder) return [];
    // Keep nearby settlement instructions and role qualifications together.
    // A detached account-holder name cannot establish payment direction.
    const block = rows.slice(Math.max(0, index - 3), index + 5).join("\n");
    return block.length <= 2000 ? [{ holder, text: block, qualified: hasAdjacentRoleQualification(rows, index) }] : [];
  });
}

/** Preserve independent native context without changing either observed party. */
export function withNativePaymentEvidence(invoice: ExtractedInvoice,
  pages: ReadonlyArray<{ page: number; text: string }>): ExtractedInvoice {
  const evidence = [...invoice.evidence];
  for (const page of pages) {
    if (!invoice.pages.includes(page.page)) continue;
    for (const block of paymentBlocks(page.text)) {
      if (!evidence.some((quote) => quote.page === page.page && quote.text === block.text))
        evidence.push({ page: page.page, text: block.text });
    }
  }
  return { ...invoice, evidence };
}

/** A selected buyer receiving the invoice transfer contradicts its assigned
 * role unless the source qualifies that payment. This asks for source review;
 * it is never proof to swap parties or to classify a restaurant sale. */
export function buyerPaymentRoleEvidence(invoice: ExtractedInvoice): Evidence[] {
  const buyer = canonical(invoice.buyer.name?.value ?? "");
  const seller = canonical(invoice.seller.name?.value ?? "");
  if (!buyer || !seller || buyer === seller) return [];
  const result: Evidence[] = [];
  const quotes = [...invoice.evidence, ...(invoice.buyer.name?.evidence ?? []), ...(invoice.seller.name?.evidence ?? [])];
  for (const quote of quotes) {
    if (!invoice.pages.includes(quote.page)) continue;
    for (const block of paymentBlocks(quote.text)) {
      const context = labels(block.text);
      if (canonical(block.holder) !== buyer || !transferInstruction.test(context) || block.qualified) continue;
      if (!result.some((found) => found.page === quote.page && found.text === block.text))
        result.push({ page: quote.page, text: block.text });
    }
  }
  return result;
}
