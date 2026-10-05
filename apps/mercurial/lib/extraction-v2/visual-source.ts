import type { ExtractedInvoice, VisualPartyObservation, VisualPartyReview } from "../contracts";

const normalized = (text: string) => text.normalize("NFKC").toLocaleLowerCase("fr").replace(/[’‘]/g, "'")
  .replace(/[.,:;()[\]–—-]/g, " ").replace(/\s+/g, " ").trim();
const unique = <T>(values: readonly T[]) => new Set(values).size === values.length;
const samePages = (left: readonly number[], right: readonly number[]) => unique(left) && unique(right)
  && left.length === right.length && left.every(page => right.includes(page));
const rectValid = (rectangle: VisualPartyReview["panels"][number]["rectangle"]) =>
  rectangle.x0 < rectangle.x1 && rectangle.y0 < rectangle.y1;
const referenceMarker = /^(?:(?:num[eé]ro|number|r[eé]f[eé]rence|r[eé]f\.?|no\.?|id)(?:\s*[:#|]\s*|\s+|$)|n\s*[°º.]\s*:?\s*|#\s*)/iu;
// NFKC folds the ordinal marker º into o. Consume that normalized marker
// with the heading so an attached NoFacture cannot lose its word boundary.
const invoiceHeading = /\b(?:n[ \t]*[°o.][ \t]*)?(?:facture|invoice)\b/giu;
const referenceValue = /^([\p{L}\d][\p{L}\d/_.-]*)/u;
const pageCounter = /^(?:page\s*)?\d+\s*(?:\/|sur|of)\s*\d+$/iu;

/** A complete date-labelled field is neutral only against the current date.
 * A short printed year is compared to that evidenced date, never used to infer
 * a century or to establish an invoice/page anchor. */
export function invoiceDateField(text: string, date?: string | null): boolean {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const instant = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(instant.valueOf()) || instant.toISOString().slice(0, 10) !== date) return false;
  const source = text.normalize("NFKC").trim();
  const field = source.match(/^date[ \t]+facture[ \t]*:?[ \t]*(?:\n[ \t]*)?(\d{4}-\d{2}-\d{2}|\d{2}([/.-])\d{2}\2(?:\d{2}|\d{4}))$/iu)
    ?? source.match(/^(?:en date du|date)\s*:?\s*(\d{4}-\d{2}-\d{2}|\d{2}([/.-])\d{2}\2\d{4})$/iu);
  if (!field) return false;
  const value = field[1]!;
  if (/^\d{4}-/.test(value)) return value === date;
  return value.slice(0, 2) === date.slice(8) && value.slice(3, 5) === date.slice(5, 7)
    && value.slice(6) === (value.length === 8 ? date.slice(2, 4) : date.slice(0, 4));
}

/** Marked or digit-bearing invoice references must consume their whole field.
 * A matching date or complete page counter may accompany the reference. */
function labelledReferenceAnchor(text: string, number: string, date?: string | null): boolean | null {
  const source = text.normalize("NFKC").trim();
  if (invoiceDateField(source, date)) return null;
  for (const heading of source.matchAll(invoiceHeading)) {
    const afterHeading = source.slice(heading.index + heading[0].length);
    const marked = afterHeading.replace(/^[\s:|]+/, "");
    const marker = marked.match(referenceMarker);
    const rest = (marker ? marked.slice(marker[0].length) : marked).trimStart();
    const value = rest.match(referenceValue)?.[1];
    if (!marker && (!value || !/\d/.test(value))) continue;
    // The shared scan consumes complete leading markers; any remaining prefix
    // or mixed separator is invalid rather than absent from recognition.
    if (heading.index !== 0
      || afterHeading.slice(0, afterHeading.length - marked.length).includes("|")) return false;
    if (!value || value.length > 200 || normalized(value) !== normalized(number)) return false;
    const suffix = rest.slice(value.length).trim();
    return !suffix || /^[–—-][ \t]+/u.test(suffix) && pageCounter.test(suffix.replace(/^[–—-][ \t]+/u, ""))
      || /^du\b/iu.test(suffix)
      && invoiceDateField(`Date facture ${suffix.replace(/^du[ \t]*:?[ \t]*/iu, "")}`, date);
  }
  return null;
}

export function invoiceFramesAgree(text: string, number: string, strictFrame = false, date?: string | null): boolean {
  // A literal number marker owns its value, even when unreadable or alphabetic.
  // Otherwise an unparsed "Invoice # OTHER" could be mistaken for harmless
  // metadata beside a compatible numbered fragment.
  const source = text.normalize("NFKC").replace(/\r\n/g, "\n");
  for (const heading of source.matchAll(invoiceHeading)) {
    const rowStart = source.lastIndexOf("\n", heading.index - 1) + 1;
    const prefix = source.slice(rowStart, heading.index);
    if (/\bdate[ \t]+$/iu.test(prefix)) {
      let rowEnd = source.indexOf("\n", heading.index);
      if (rowEnd < 0) rowEnd = source.length;
      // Only the next complete row may supply a split date value. Mixed cells
      // and appended roles remain part of the field and cannot be discarded.
      if (/^date[ \t]+facture[ \t]*:?[ \t]*$/iu.test(source.slice(rowStart, rowEnd).trim()) && rowEnd < source.length) {
        const nextEnd = source.indexOf("\n", rowEnd + 1);
        rowEnd = nextEnd < 0 ? source.length : nextEnd;
      }
      if (!invoiceDateField(source.slice(rowStart, rowEnd), date)) return false;
      continue;
    }
    const rest = source.slice(heading.index + heading[0].length).replace(/^[\s:|]+/, "");
    const marker = rest.match(referenceMarker);
    const valueTail = (marker ? rest.slice(marker[0].length) : rest).trimStart();
    const value = valueTail.match(referenceValue)?.[1];
    if (marker && !value) return false;
    if (marker || value && /\d/.test(value)) {
      // Derive the span from the parsed value, not the heading's first row:
      // whitespace between heading, marker and value must not evade checking.
      const valueEnd = source.length - valueTail.length + value!.length;
      let rowEnd = source.indexOf("\n", valueEnd);
      if (rowEnd < 0) rowEnd = source.length;
      const continuation = source.slice(rowEnd).match(/^\n[ \t]*(?:\n[ \t]*)*du\b[^\n]*/iu);
      if (continuation) rowEnd += continuation[0].length;
      if (labelledReferenceAnchor(source.slice(rowStart, rowEnd), number, date) !== true) return false;
    }
    // A frame is a bounded heading/reference observation. Unknown reference
    // syntax is not harmless metadata. Native body prose uses the non-strict
    // path so ordinary mentions of invoices do not become document frames.
    if (strictFrame && rest && !marker && (!value || !/\d/.test(value))) return false;
    if (value && (marker || /\d/.test(value)) && normalized(value) !== normalized(number)) return false;
  }
  return true;
}

function ancillaryFrame(text: string, date?: string | null): boolean {
  const value = text.normalize("NFKC").trim();
  return invoiceDateField(value, date) || /^(?:facture|invoice)\s*:?$/iu.test(value)
    || pageCounter.test(value)
    || /^(?:en date du|date)\s*:?\s*(?:\d{2}[/.-]\d{2}[/.-]\d{4}|\d{4}-\d{2}-\d{2})$/iu.test(value)
    || /^document parent\s*:?\s*[\p{L}\d][\p{L}\d/_.-]*$/iu.test(value);
}

/** A rectangle may group several complete metadata fields. Consume each field
 * without dropping unknown tails; grouped dates must agree with the invoice.
 * These fields still cannot establish an invoice anchor. */
function groupedAncillaryFrame(text: string, number: string, date?: string | null): boolean {
  const lines = text.normalize("NFKC").replace(/\r\n/g, "\n").split("\n").map(line => line.trim()).filter(Boolean);
  let fields = 0;
  for (let index = 0; index < lines.length; index++) {
    let field = lines[index]!;
    if (/^date[ \t]+facture[ \t]*:?[ \t]*$/iu.test(field)) field += `\n${lines[++index] ?? ""}`;
    if (!ancillaryFrame(field, date) || !invoiceFramesAgree(field, number, true, date)) return false;
    const genericDate = field.match(/^(?:en date du|date)\s*:?\s*(\d.*)$/iu);
    if (genericDate && !invoiceDateField(`Date facture ${genericDate[1]}`, date)) return false;
    fields++;
  }
  return fields > 1;
}

/** Ownership is independent of the buyer policy. Adapters bind hashes to actual
 * source bytes; this validates invoice/page/frame relationships without treating
 * model roles, rectangles or completeness flags as independent identity proof. */
export function hasVisualSourceOwnership(invoice: ExtractedInvoice, observation: VisualPartyObservation): boolean {
  const source = invoice.sourceContext;
  const review = observation.review;
  if (!source || !invoice.number || !samePages(invoice.pages, source.exclusivePages)
    || !samePages(invoice.pages, review.pages) || !samePages(invoice.pages, observation.images.map(image => image.page))
    || !unique(source.nativePages.map(page => page.page)) || source.nativePages.some(page => !invoice.pages.includes(page.page))
    || review.invoiceId !== invoice.id || review.documentId !== invoice.documentId
    || normalized(review.invoiceNumber ?? "") !== normalized(invoice.number.value)) return false;

  // A page may have several compatible heading/reference/date fragments. Keep
  // every fragment, reject conflicting invoice numbers, and require an anchor on
  // every page. Unnumbered appendices still need a separate ownership mechanism.
  const frames = review.frameEvidence;
  const anchors = (quote: string) => {
    const labelled = labelledReferenceAnchor(quote, invoice.number!.value, invoice.date?.value);
    if (labelled !== null) return labelled;
    const lines = quote.normalize("NFKC").replace(/\r\n/g, "\n").trim().split("\n");
    // A metadata-led group needs its own separate reference frame. A parent
    // number or unknown trailing row containing this number cannot supply it.
    if (lines.length > 1 && ancillaryFrame(lines[0]!, invoice.date?.value)) return false;
    const referenceLines: string[] = [];
    for (let index = 0; index < lines.length; index++) {
      if (invoiceDateField(lines[index]!, invoice.date?.value)) continue;
      if (invoiceDateField(`${lines[index]}\n${lines[index + 1] ?? ""}`, invoice.date?.value)) { index++; continue; }
      referenceLines.push(lines[index]!);
    }
    // Even a date-shaped current number needs its own reference observation.
    return ` ${normalized(referenceLines.join("\n"))} `.includes(` ${normalized(invoice.number!.value)} `);
  };
  if (!samePages(invoice.pages, [...new Set(frames.map(frame => frame.page))])
    || frames.some(frame => !rectValid(frame.rectangle)
      || (!groupedAncillaryFrame(frame.quote, invoice.number!.value, invoice.date?.value)
        && (!invoiceFramesAgree(frame.quote, invoice.number!.value, true, invoice.date?.value)
          || (!anchors(frame.quote) && !ancillaryFrame(frame.quote, invoice.date?.value)))))
    || !invoice.pages.every(page => frames.some(frame => frame.page === page
      && anchors(frame.quote)))) return false;

  return review.panels.every(panel => invoice.pages.includes(panel.page) && rectValid(panel.rectangle)
    && invoiceFramesAgree(panel.lines.map(line => line.text).join("\n"), invoice.number!.value, false, invoice.date?.value));
}
