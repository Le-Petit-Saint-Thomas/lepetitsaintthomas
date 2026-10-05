import Decimal from "decimal.js";
import { extractedInvoiceSchema, type AssessmentIdentity, type ExtractedInvoice } from "../contracts";
import { assessInvoice } from "../pricing-v2/assessment";
import { buyerLegalField } from "./buyer-legal-fields";
import { nativeCustomerBoxBilling } from "./billing";
import type { PdfPage } from "./pdf";
import { invoiceCustomerBox } from "./visual-source";

const cells = (row: string) => row.split("|").map(cell => cell.trim());
const normalized = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/gu, " ").trim();
const decimal = (value: string) => value.replace(/\s*€$/u, "").replace(",", ".");
// A measured row does not establish merchandise: fees can carry quantities too.
// Unknown/mixed designations keep the ordinary extraction path.
const produce = /^(?:blettes?|choux? (?:lisses?|pak choi|kale)|poireaux?|courgettes?|patates? douces?|radis|coriandre|persil|fruits? (?:de la )?passion|pak choi|kale|carottes?|pommes? de terre|oignons?|ail|echalotes?|tomates?|concombres?|aubergines?|epinards?|laitues?|salades?|betteraves?|navets?|panais|celeri|fenouil|potimarrons?|potirons?|courges?|butternut|asperges?|artichauts?|petits? pois|haricots? verts?)(?: bio| vrac| declassee| rouges?| plat| \(gros calibre\))?(?: c\.ii(?:[ .]+n\.c\.?)? origine france - p\d{2})?$/u;

/** A whole supported source form, before any provider dispatch. No model fields
 * or historical inspection state are repaired by this financial reader. */
export function nativeCustomerInvoice(page: PdfPage, documentId: string, identity: AssessmentIdentity): ExtractedInvoice | null {
  if (page.page !== 1 || page.text.length > 8192) return null;
  const rows = page.text.split(/\r?\n/).map(row => row.trim());
  const start = rows.findIndex((row, index) => normalized(row) === "numero" && normalized(rows[index + 1] ?? "") === "facture");
  const number = cells(rows[start + 2] ?? "")[0];
  const dateParts = (rows[start + 4] ?? "").match(/^Date\s*:\s*(\d{2})\/(\d{2})\/(\d{4})$/iu);
  if (start < 0 || !number || !dateParts) return null;
  const date = `${dateParts[3]}-${dateParts[2]}-${dateParts[1]}`;
  const box = invoiceCustomerBox(page.text, number, date);
  // The recognizer normalizes for comparison. Observations and quotes remain
  // copies of the original native rows, including the actual printed headings.
  const prefix = rows.slice(0, start).filter(Boolean), suffix = rows.slice(start + 12).filter(Boolean);
  const recipient = [cells(rows[start + 2]!)[1]!, rows[start + 3]!, rows[start + 5]!, rows[start + 8]!];
  const header = rows[start + 11]!;
  const tagline = prefix.findIndex(row => normalized(row) === "ventes de fruits et legumes biologiques");
  const legal = box && buyerLegalField(cells(recipient[3]!).join(" "));
  const footer = suffix.find(row => /^Siret\s*:/iu.test(row))?.match(/N[°o]\s*TVA intracom\s*:\s*(FR[A-Z\d]{2}\d{9})$/iu);
  if (!box || tagline < 1 || tagline > 3 || !legal || !footer
    || !suffix.some(row => /^Coordonnées bancaires société\s*:\s*\|\s*Net à payer\s*\|\s*\d+[.,]\d+\s*€$/iu.test(row))) return null;
  const observed = (value: string, text: string) => ({ value, evidence: [{ page: 1, text }] });
  const lines = [];
  const taxBases = new Map<string, Decimal>();
  for (const [index, row] of suffix.entries()) {
    const parts = cells(row);
    const quantity = parts.length === 6 ? `${parts[1]} ${parts[2]}` : parts[1] ?? "";
    const measured = quantity.match(/^(\d+(?:[.,]\d+)?)\s+(kg|g|l|cl|ml|pi[eè]ces?|bottes?)$/iu);
    if (!measured || ![5, 6].includes(parts.length)) continue;
    if (!produce.test(normalized(parts[0]!))) return null;
    if (!/^\d+(?:[.,]\d+)?$/u.test(parts.at(-1)!) || !/^\d+(?:[.,]\d+)?$/u.test(parts.at(-2)!)) return null;
    const rate = new Decimal(decimal(parts.at(-1)!));
    if (rate.gt(100)) return null;
    taxBases.set(rate.toString(), (taxBases.get(rate.toString()) ?? new Decimal(0)).plus(decimal(parts.at(-2)!)));
    const unit = /^(?:pi[eè]ces?|bottes?)$/iu.test(measured[2]!) ? "piece" : measured[2]!.toLowerCase();
    const quote = `${header}\n${row}`;
    lines.push({ id: `native-line-${index + 1}`, position: index + 1, description: observed(parts[0]!, row), supplierReference: null,
      packaging: /\bvrac\b/iu.test(parts[0]!) ? observed("vrac", row) : null, nonContentMeasurements: [], discounts: [],
      quantity: observed(decimal(measured[1]!), quote), quantityUnit: observed(unit, quote), packFactors: [],
      unitPrice: observed(decimal(parts.at(-3)!), quote), unitPriceColumn: observed(cells(header)[3]!, header), priceBasis: null,
      netAmount: observed(decimal(parts.at(-2)!), quote), kind: "product", rawText: row, issues: [] });
  }
  const taxRows = suffix.map(cells).filter(parts => parts.length === 3 && parts.every(part => /^\d+(?:[.,]\d+)?$/u.test(part)));
  const seenRates = new Set<string>();
  if (taxRows.length !== taxBases.size || taxRows.some(parts => {
    const rate = new Decimal(decimal(parts[0]!)), base = new Decimal(decimal(parts[1]!)), tax = new Decimal(decimal(parts[2]!));
    const key = rate.toString();
    if (seenRates.has(key) || !taxBases.get(key)?.eq(base) || !base.mul(rate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).eq(tax)) return true;
    seenRates.add(key); return false;
  })) return null;
  const total = (label: string) => {
    const row = suffix.find(row => { const parts = cells(row); return normalized(parts.length === 5 ? parts[3]! : parts[0]!) === label; });
    return row ? observed(decimal(cells(row).at(-1)!), row) : null;
  };
  const parsed = extractedInvoiceSchema.safeParse({ id: "native-invoice-1", documentId, pages: [1], kind: "purchase_invoice", currency: "EUR",
    seller: { name: observed(prefix.slice(0, tagline).join(" "), prefix.join("\n")), taxId: observed(footer[1]!, footer[0]),
      address: observed(prefix.slice(tagline + 1, tagline + 3).join("\n"), prefix.join("\n")) },
    buyer: { name: observed(recipient[0]!, recipient.join("\n")), taxId: observed(legal.value, recipient[3]!),
      address: observed(recipient.slice(1, 3).join("\n"), recipient.join("\n")) },
    number: observed(number, rows.slice(start, start + 3).join("\n")), date: observed(date, rows[start + 4]!), lines, charges: [],
    totals: { net: total("total ht"), tax: total("total tva"), gross: total("total ttc") }, evidence: [{ page: 1, text: page.text }], issues: [],
    sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text: page.text }] } });
  if (!parsed.success || !lines.length || nativeCustomerBoxBilling(parsed.data, identity) !== true) return null;
  if (parsed.data.lines.some(line => !new Decimal(line.quantity!.value).gt(0) || new Decimal(line.netAmount!.value).lt(0)
    || new Decimal(line.unitPrice!.value).lt(0))) return null;
  const assessed = assessInvoice(parsed.data, identity);
  return assessed.status === "accepted" && assessed.lines.every(line => line.status === "ready") ? parsed.data : null;
}
