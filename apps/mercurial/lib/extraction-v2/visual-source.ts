import type { ExtractedInvoice, VisualPartyObservation, VisualPartyReview } from "../contracts";

const normalized = (text: string) => text.normalize("NFKC").toLocaleLowerCase("fr").replace(/[’‘]/g, "'")
  .replace(/[.,:;()[\]–—-]/g, " ").replace(/\s+/g, " ").trim();
const unique = <T>(values: readonly T[]) => new Set(values).size === values.length;
const samePages = (left: readonly number[], right: readonly number[]) => unique(left) && unique(right)
  && left.length === right.length && left.every(page => right.includes(page));
const rectValid = (rectangle: VisualPartyReview["panels"][number]["rectangle"]) =>
  rectangle.x0 < rectangle.x1 && rectangle.y0 < rectangle.y1;

export function invoiceFramesAgree(text: string, number: string, strictFrame = false): boolean {
  // A literal number marker owns its value, even when unreadable or alphabetic.
  // Otherwise an unparsed "Invoice # OTHER" could be mistaken for harmless
  // metadata beside a compatible numbered fragment.
  const source = text.normalize("NFKC");
  for (const heading of source.matchAll(/\b(?:facture|invoice)\b/giu)) {
    const rest = source.slice(heading.index + heading[0].length).replace(/^[\s:|]+/, "");
    const marker = rest.match(/^(?:(?:num[eé]ro|number|r[eé]f[eé]rence|r[eé]f\.?|no\.?|id)(?:\s*[:#|]\s*|\s+|$)|n\s*[°º.]\s*:?\s*|#\s*)/iu);
    const value = (marker ? rest.slice(marker[0].length) : rest).trimStart().match(/^([\p{L}\d][\p{L}\d/_.-]*)/u)?.[1];
    if (marker && !value) return false;
    // A frame is a bounded heading/reference observation. Unknown reference
    // syntax is not harmless metadata. Native body prose uses the non-strict
    // path so ordinary mentions of invoices do not become document frames.
    if (strictFrame && rest && !marker && (!value || !/\d/.test(value))) return false;
    if (value && (marker || /\d/.test(value)) && normalized(value) !== normalized(number)) return false;
  }
  return true;
}

function ancillaryFrame(text: string): boolean {
  const value = text.normalize("NFKC").trim();
  return /^(?:facture|invoice)\s*:?$/iu.test(value)
    || /^(?:page\s*)?\d+\s*(?:\/|sur|of)\s*\d+$/iu.test(value)
    || /^(?:en date du|date)\s*:?\s*(?:\d{2}[/.-]\d{2}[/.-]\d{4}|\d{4}-\d{2}-\d{2})$/iu.test(value)
    || /^document parent\s*:?\s*[\p{L}\d][\p{L}\d/_.-]*$/iu.test(value);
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
  const anchors = (quote: string) => ` ${normalized(quote)} `.includes(` ${normalized(invoice.number!.value)} `);
  if (!samePages(invoice.pages, [...new Set(frames.map(frame => frame.page))])
    || frames.some(frame => !rectValid(frame.rectangle) || !invoiceFramesAgree(frame.quote, invoice.number!.value, true)
      || (!anchors(frame.quote) && !ancillaryFrame(frame.quote)))
    || !invoice.pages.every(page => frames.some(frame => frame.page === page
      && anchors(frame.quote)))) return false;

  return review.panels.every(panel => invoice.pages.includes(panel.page) && rectValid(panel.rectangle)
    && invoiceFramesAgree(panel.lines.map(line => line.text).join("\n"), invoice.number!.value));
}
