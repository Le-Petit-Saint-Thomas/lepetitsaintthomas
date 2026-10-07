import Decimal from "decimal.js";
import type { ExtractedInvoice } from "../contracts";

const D = Decimal.clone({ precision: 120 });
const label = (text: string) => text.normalize("NFKC").trim().replace(/[ \t]+/g, " ").toLowerCase();
const rowKey = (text: string) => label(text.replace(/\s*\|\s*/g, " | "));
const words = (text: string) => label(text).normalize("NFD").replace(/\p{M}/gu, "");

function freeTransportLabel(description: string, nativeText: string): boolean {
  const match = label(description).match(/^transport franco de port(?: ([\p{L}\d .&/'’-]{1,80}))?$/u);
  if (!match) return false;
  const carrier = match[1];
  if (!carrier) return true;
  // This supported native layout prints a carrier code and "Messagerie".
  // Other suffix layouts retain a hold: even a repeated Transporteur field
  // cannot turn financial qualification into an arbitrary carrier name.
  if (!/^(?:[a-z\d]{2,16} messagerie|messagerie [a-z\d]{2,16})$/u.test(carrier)) return false;
  if (/\b(?:non|factur\p{L}*|frais|sauf|si|condition\p{L}*|reserv\p{L}*|minimum|pay\p{L}*|charge\p{L}*)\b/u.test(words(carrier))) return false;
  return nativeText.split(/\r?\n|\|/u).some(cell => {
    const field = label(cell);
    return field === `transporteur ${carrier}` || field === `transporteur ${carrier} du`;
  });
}

/** This narrow source check never reclassifies a billed row or repairs an
 * amount. Reconciliation separately requires every billed amount and the total
 * to agree before an informational annotation can coexist with usable prices. */
export function hasSupportedNonBilledAmounts(invoice: ExtractedInvoice): boolean {
  return (invoice.nonBilledAmounts ?? []).every(observation => {
    if (observation.reason !== "free_transport" || new D(observation.amount.value).lt(0)) return false;
    const supports = (quote: { page: number; text: string }) => {
      if (!invoice.pages.includes(quote.page) || !invoice.sourceContext?.exclusivePages.includes(quote.page)) return false;
      const source = invoice.sourceContext.nativePages.find(page => page.page === quote.page);
      if (!source || !freeTransportLabel(observation.description.value, source.text)) return false;
      // Preserve the native table's complete cells, including any printed tax
      // code. A detached label/amount or an invented minus sign cannot qualify.
      const cells = quote.text.trim().split(/\s*\|\s*/u);
      if (cells.length < 2 || cells.length > 3 || label(cells[0]!) !== label(observation.description.value)
        || cells.length === 3 && !/^\d{1,2}$/u.test(cells[2]!)) return false;
      const amount = cells[1]!.match(/^\(\s*(\d+(?:[.,]\d{1,2})?)\s*\)$/u)?.[1];
      if (!amount || !new D(amount.replace(",", ".")).eq(observation.amount.value)) return false;
      return source.text.split(/\r?\n/u).some(row => rowKey(row) === rowKey(quote.text));
    };
    return observation.description.evidence.every(supports) && observation.amount.evidence.every(supports);
  });
}
