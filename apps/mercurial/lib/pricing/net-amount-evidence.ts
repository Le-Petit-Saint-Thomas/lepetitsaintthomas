import Decimal from "decimal.js";
import type { ExtractedLine } from "../contracts";

const canonical = (text: string) => text.normalize("NFKC").normalize("NFKD").replace(/\p{M}/gu, "")
  .trim().replace(/\s+/g, " ").toLowerCase();
const money = "[+-]?(?:\\d{1,3}(?:[ \\u00a0]\\d{3})+|\\d+)(?:[.,]\\d+)?";
const scalar = new RegExp(`^(?:€\\s*)?(${money})\\s*(?:€|EUR)?$`, "i");
const labelledScalar = new RegExp(`^(.+?)\\s*(?:[:=]\\s*|\\s+)(${money})\\s*(?:€|EUR)?$`, "i");

function amountLabel(text: string): boolean {
  const label = canonical(text).replace(/[.:]/g, "").replace(/\s+/g, " ").trim();
  return /^(?:(?:montant|mt|total)(?: (?:de la ligne|ligne))?(?: net)? (?:ht|hors taxes?)|net ht|(?:net )?(?:line amount|line total|amount) (?:excl(?:uding)? tax|before tax))$/.test(label);
}

function equalsPrinted(text: string, value: string): boolean {
  const match = text.trim().match(scalar);
  if (!match) return false;
  try { return new Decimal(match[1]!.replace(/[ \u00a0]/g, "").replace(",", ".")).eq(value); }
  catch { return false; }
}

/** A displayed NET rate without a denominator cannot justify its numerator.
 * Require the observed line amount itself under an explicit before-tax amount
 * label explicitly scoped to a line, or in its own identified row under a
 * stable before-tax amount column. Generic HT labels may belong to an invoice
 * or section total; bare numbers and arithmetic never establish row ownership. */
export function hasSupportedNetAmountEvidence(line: ExtractedLine): boolean {
  const amount = line.netAmount;
  if (!amount) return false;
  return amount.evidence.some((quote) => {
    const rows = quote.text.split(/\r?\n/).filter(row => row.trim());
    for (const row of rows) {
      const field = row.trim().match(labelledScalar);
      if (field && amountLabel(field[1]!) && /\b(?:ligne|line)\b/.test(canonical(field[1]!))
        && equalsPrinted(field[2]!, amount.value)) return true;
    }
    for (let index = 0; index < rows.length - 1; index++) {
      if (!rows[index]!.includes("|")) continue;
      const header = rows[index]!.split("|").map(cell => cell.trim());
      const columns = header.flatMap((cell, column) => amountLabel(cell) ? [column] : []);
      if (columns.length !== 1) continue;
      const values = rows[index + 1]!.split("|").map(cell => cell.trim());
      if (values.length !== header.length) continue;
      const ownDescription = values.some(cell => canonical(cell) === canonical(line.description.value));
      if (ownDescription && equalsPrinted(values[columns[0]!]!, amount.value)) return true;
    }
    return false;
  });
}
