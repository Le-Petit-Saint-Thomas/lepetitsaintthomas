import type { ExtractedInvoice, PdfSource } from "../contracts";
import { clefScreeningReceiptSchema, type ClefScreeningReceipt } from "./clef-receipt";
import { invoiceScreeningReceiptSchema, type InvoiceScreeningReceipt } from "./screening-receipt";
import type { PdfPage } from "./pdf";

const fold = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/gu, "")
  .replace(/[’‘]/gu, "'").replace(/\s+/gu, " ").trim().toLowerCase();
// Even a corroborated non-invoice designation cannot discard a possible
// transaction elsewhere in the complete source (including services only).
const transaction = /\b(?:factur\w*|invoic\w*|avoirs?|devis|quotation|credit note|delivery note|bon de livraison|billed|bill to|billing|client|customer|net a payer|montant|total|tva|vat|qty|qte|quantite|amount due|payment due|echeance|paiement|reglement|acompte)\b/u;
const lines = (text: string) => text.split(/\r?\n/u).map(fold).filter(Boolean);

/** Closed voucher layout: unknown native fields retain ordinary extraction. */
function nativeGiftCard(text: string): boolean {
  const rows = lines(text);
  const number = rows.findIndex(row => /^bon cadeau n[°ºo] ?:/u.test(row));
  if (rows[0] !== "bon cadeau" || number < 2 || number > 4 || rows.length !== number + 10) return false;
  const description = rows.slice(1, number).join(" ");
  if (!/^coffret [^:|]{1,100}$/u.test(description) && description !== "test securite - sans valeur commerciale") return false;
  return /^bon cadeau n[°ºo] ?: [a-z0-9][a-z0-9/_-]{0,60}$/u.test(rows[number]!)
    && /^valable jusqu'au ?: (?:\d{1,2} [a-z]+ \d{4}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4})$/u.test(rows[number + 1]!)
    && /^offert par ?: [^:|]{1,200}$/u.test(rows[number + 2]!)
    && rows[number + 3] === "ce bon cadeau est valable un an a compter de la date d'emission."
    && rows[number + 4] === "la duree de validite du bon cadeau ne pourra pas etre etendue."
    && rows[number + 5] === "pensez a reserver en ligne sur notre site ou par telephone"
    && rows[number + 6] === "en precisant le numero de votre bon cadeau."
    && /^\d{2}(?: \d{2}){4} · [a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/u.test(rows[number + 7]!)
    && /^\d{1,4}[a-z]? [a-z0-9 ,'/-]+ · \d{5} [a-z '-]+$/u.test(rows[number + 8]!)
    && /^@[a-z0-9_.-]+ · www\.[a-z0-9.-]+\.[a-z]{2,}\/?$/u.test(rows[number + 9]!);
}

/** Every native publicity row needs a complete supported role; unknown content
 * and raster marketing retain ordinary extraction, including mixed languages. */
function nativeMarketing(page: PdfPage): boolean {
  if (page.image) return false;
  const rows = lines(page.text);
  return rows.length >= 4 && rows.length <= 36 && rows[0] === "document publicitaire"
    && /^catalogue promotionnel [\p{L}\d ,'-]{1,120}$/u.test(rows[1] ?? "")
    && /^offre valable du \d{2}\/\d{2}\/\d{4} au \d{2}\/\d{2}\/\d{4}$/u.test(rows[2] ?? "")
    && rows[3] === "sans valeur contractuelle"
    && rows.slice(4).every(row => /^produit [\p{L}\d '()-]{1,120} propose au tarif de \d{1,8}(?:[.,]\d{1,2})? eur\.$/u.test(row));
}

/** Private screening corroborates complete native non-invoice source; confidence is not a gate. */
export function qualifiedScreeningNonInvoice(source: Pick<PdfSource, "id" | "hash">, pages: PdfPage[],
  receipt: ClefScreeningReceipt | InvoiceScreeningReceipt): ExtractedInvoice | null {
  const parsed = "provider" in receipt ? invoiceScreeningReceiptSchema.safeParse(receipt) : clefScreeningReceiptSchema.safeParse(receipt);
  if (!parsed.success) return null;
  const verified = parsed.data;
  const result = verified.result;
  if (verified.documentId !== source.id || verified.sourceHash !== source.hash || !pages.length || pages.length > 4
    || result.documentType.choice !== "other" || result.readability.choice !== "readable"
    || result.pages.length !== pages.length || verified.images.length !== pages.length
    || pages.some((page, index) => page.page !== index + 1 || result.pages[index] !== page.page
      || verified.images[index]?.page !== page.page || !page.text.trim() || page.text.length > 8192
      || /[\u0000\uD800-\uDFFF]/u.test(page.text) || transaction.test(fold(page.text)))) return null;
  const kind = pages.every(page => nativeGiftCard(page.text)) ? "gift_card"
    : pages.every(nativeMarketing) ? "marketing" : null;
  if (!kind) return null;
  // These are document classifications, never transcribed identities, dates,
  // currency or financial observations. Preserve the full native source.
  return { id: "screened-non-invoice-1", documentId: source.id, pages: pages.map(page => page.page), kind: "non_invoice",
    seller: { name: null, taxId: null, address: null }, buyer: { name: null, taxId: null, address: null },
    number: null, date: null, currency: null, lines: [], charges: [], totals: { net: null, tax: null, gross: null },
    evidence: pages.map(({ page, text }) => ({ page, text })),
    issues: ["classification_only_non_invoice", `source_supported_screening_${kind}`] };
}
/** Historical name retained for callers using the Clef-only adapter. */
export const qualifiedClefNonInvoice = qualifiedScreeningNonInvoice;
