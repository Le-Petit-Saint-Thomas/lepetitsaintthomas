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
const invoiceHeading = /\b(?:(?:n[ \t]*[°o.][ \t]*)|(?:num[eé]ro[ \t]+de[ \t]+))?(?:facture|invoice)\b/giu;
const headingNumberMarker = /^(?:n[ \t]*[°o.]|num[eé]ro[ \t]+de[ \t]+)/iu;
const referenceValue = /^([\p{L}\d][\p{L}\d/_.-]*)/u;
const pageCounter = /^(?:page\s*)?\d+\s*(?:\/|sur|of)\s*\d+$/iu;
export const boundedSourceEmail = (text: string) => text.length <= 254 && /^[A-Z\d._%+-]+@[A-Z\d.-]+\.[A-Z]{2,}$/iu.test(text);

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

export function boundedSourceStreet(text: string): boolean {
  const value = text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  return !/[\r\n\u0085\u2028\u2029]/u.test(value)
    && /^\d+[a-z]?\s+(?:(?:bis|ter)\s+)?(?:rue|avenue|boulevard|route|chemin|impasse|place|allee|quai)\s+[\p{L}\d][\p{L}\d '’.-]*$/u.test(value);
}

/** One complete joined supplier header. Its literal client/page/date fields
 * are metadata only; the independently printed reference owns the invoice. */
export function nativeJoinedInvoiceHeader(text: string, number: string, date?: string | null): {
  startLine: number; endLine: number; headingOffsets: number[];
  ordinal: number; dueDate: string; frameFields: string[];
} | null {
  if (!date || /[\u0000\u000b\u000c\u0085\u2028\u2029]/u.test(text)) return null;
  const source = text.normalize("NFKC").replace(/\r\n/gu, "\n");
  const original = source.split("\n"), rows = original.map(row => row.trim());
  const candidates = rows.flatMap((row, index) => /^N[°o.]\s*client\s+\d{1,32}\s*\|/iu.test(row) ? [index] : []);
  if (candidates.length !== 1) return null;
  const start = candidates[0]!;
  const cells = (row: string) => row.split("|").map(cell => cell.trim());
  const reference = cells(rows[start]!), controls = cells(rows[start + 1] ?? "");
  const numbered = reference[3]?.match(/^([\p{L}\d][\p{L}\d/_.-]{0,199})\s+REGLEMENT\s+Mode$/iu);
  const ordinal = controls[0]?.match(/^Page\s+(\d{1,2})$/iu)?.[1];
  const due = controls[3]?.match(/^[EÉ]ch[eé]ance\s+(\d{2}\/\d{2}\/\d{4})$/iu)?.[1];
  if (start < 1 || !/^FACTURE$/iu.test(rows[start - 1]!) || reference.length !== 5
    || !/^FACTURE$/iu.test(reference[1]!) || !/^N[°o.]$/iu.test(reference[2]!)
    || !numbered || normalized(numbered[1]!) !== normalized(number)
    || !/^(?:Virement|Ch[eè]que)$/iu.test(reference[4]!) || controls.length !== 4
    || !ordinal || Number(ordinal) < 1 || Number(ordinal) > 16
    || !/^Transporteur\s+[\p{L}\d .&/'’-]{1,80}\s+Du$/iu.test(controls[1]!)
    || !invoiceDateField(`Date : ${controls[2]}`, date) || !due
    || !invoiceDateField(`Date : ${due}`, `${due.slice(6)}-${due.slice(3, 5)}-${due.slice(0, 2)}`)) return null;
  const offset = (line: number) => original.slice(0, line).reduce((length, row) => length + row.length + 1, 0);
  return { startLine: start - 1, endLine: start + 2, ordinal: Number(ordinal), dueDate: due,
    headingOffsets: [offset(start - 1) + original[start - 1]!.search(/FACTURE/iu),
      offset(start) + original[start]!.search(/FACTURE/iu)],
    frameFields: ["FACTURE", reference[0]!, `FACTURE N° ${numbered[1]}`, controls[0]!,
      controls[1]!.replace(/\s+Du$/iu, ""), `Du ${controls[2]}`, `REGLEMENT Mode ${reference[4]}`, controls[3]!] };
}

/** Sales terms share baselines with a detachable payment coupon. Account for
 * the whole literal layout before recognizing its reference; its abbreviated
 * account name and amount provide no buyer or financial authority. */
export function nativePaymentCoupon(text: string, number: string, date?: string | null): {
  headingOffset: number; terms: string[]; coupon: string[];
} | null {
  const original = text.split("\n"), rows = original.map(row => row.trim());
  const starts = rows.flatMap((row, index) => /^Nos Conditions Générales de Vente sont disponibles sur simple demande à l[’']adresse \| Papillon à joindre à votre règlement$/u.test(row) ? [index] : []);
  if (starts.length !== 1) return null;
  const start = starts[0]!;
  const mail = rows[start + 1]?.match(/^([^\s]+)\. Elles doivent être communiquées et acceptées préalablement$/u)?.[1];
  const reference = rows[start + 2]?.split("|").map(cell => cell.trim()) ?? [];
  const value = reference[2]?.match(/^([\p{L}\d][\p{L}\d/_.-]{0,199}) Du (\d{2}\/\d{2}\/\d{4})$/u);
  if (!mail || !boundedSourceEmail(mail) || reference.length !== 3 || reference[0] !== "à toute commande."
    || !/^Facture N[°o.]$/iu.test(reference[1]!) || !value || normalized(value[1]!) !== normalized(number)
    || !invoiceDateField(`Date : ${value[2]}`, date)
    || !/^Montant \(EUR\) \| \d+(?:[.,]\d{2})? [\p{L}\d &'’.-]{1,80}$/u.test(rows[start + 3] ?? "")
    || rows[start + 4] !== "Our General Terms and Conditions of Sale are available upon request at"
    || !/^\d{1,32}$/u.test(rows[start + 5] ?? "")
    || rows[start + 6] !== `${mail}. They must be provided to and accepted by the customer`
    || rows[start + 7] !== "before any order is placed.") return null;
  return { headingOffset: original.slice(0, start + 2).reduce((length, row) => length + row.length + 1, 0)
      + original[start + 2]!.search(/Facture/iu),
    terms: [rows[start]!.split("|")[0]!.trim(), rows[start + 1]!, reference[0]!, rows[start + 4]!, rows[start + 6]!, rows[start + 7]!],
    coupon: [rows[start]!.split("|")[1]!.trim(), `${reference[1]} ${reference[2]}`, rows[start + 3]!.replace("|", " "), rows[start + 5]!] };
}

/** One complete EBP-style frame/customer table. Adjacent cells are meaningful
 * only inside this whole layout; a pipe alone never licenses a dropped suffix. */
export function invoiceCustomerBox(text: string, number: string, date?: string | null): {
  headingOffset: number; recipient: string[]; prefix: string[]; suffix: string[];
} | null {
  if (!date || /[\u0000\u000b\u000c\u0085\u2028\u2029]|\r(?!\n)/u.test(text)
    || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(text)) return null;
  const original = text.normalize("NFKC").replace(/\r\n/g, "\n").split("\n");
  const rows = original.map(row => row.trim());
  const starts = rows.flatMap((row, index) => /^num[eé]ro$/iu.test(row) && /^facture$/iu.test(rows[index + 1] ?? "") ? [index] : []);
  if (starts.length !== 1) return null;
  const start = starts[0]!;
  const cells = (row: string) => row.split("|").map(cell => cell.trim());
  const reference = cells(rows[start + 2] ?? "");
  if (reference.length !== 2 || !referenceValue.test(reference[0]!) || referenceValue.exec(reference[0]!)?.[0] !== reference[0]
    || normalized(reference[0]!) !== normalized(number) || !reference[1]) return null;
  const street = rows[start + 3] ?? "", dateField = rows[start + 4] ?? "", locality = rows[start + 5] ?? "";
  if (!boundedSourceStreet(street) || !/^\d{5}\s+\p{L}[\p{L}\s'’.-]*$/u.test(locality) || !invoiceDateField(dateField, date)) return null;
  const headings = cells(rows[start + 6] ?? ""), values = cells(rows[start + 7] ?? "");
  const validDate = (value: string) => /^\d{2}\/\d{2}\/\d{4}$/.test(value)
    && invoiceDateField(`Date : ${value}`, `${value.slice(6)}-${value.slice(3, 5)}-${value.slice(0, 2)}`);
  if (![3, 4].includes(headings.length) || headings.slice(0, 3).map(normalized).join("|") !== "code client|date d'échéance|mode de règlement"
    || headings.length === 4 && !boundedSourceEmail(headings[3]!)
    || values.length !== 3 || !/^CL\d{1,12}$/i.test(values[0]!) || !validDate(values[1]!)
    || !/^(?:ch[eè]que|virement)(?:\s+[aà]\s+\d{1,3}\s+jours\s+(?:NET|fin de mois))?$/iu.test(values[2]!)) return null;
  const legal = cells(rows[start + 8] ?? "");
  if (legal.length !== 2 || !/^n[°o.]\s+de\s+tva\s+intracom\s*:$/iu.test(legal[0]!) || !/^FR[A-Z0-9]{2}\d{9}$/.test(legal[1]!)) return null;
  const commercial = rows[start + 9] ?? "", delivery = rows[start + 10] ?? "";
  if (!/^Commercial\s*:\s*\p{L}[\p{L}\s'’.-]*$/iu.test(commercial)
    || !/^Date de livraison\s*:\s*\d{2}\/\d{2}\/\d{4}$/iu.test(delivery) || !validDate(delivery.replace(/^Date de livraison\s*:\s*/iu, ""))
    || cells(rows[start + 11] ?? "").map(normalized).join("|") !== "description|qté|unité|p u ht|montant ht|tva") return null;
  return { headingOffset: original.slice(0, start + 1).reduce((length, row) => length + row.length + 1, 0)
      + original[start + 1]!.search(/\S/u),
    recipient: [reference[1]!, street, locality, legal.join(" ")],
    prefix: rows.slice(0, start).filter(Boolean), suffix: rows.slice(start + 12).filter(Boolean) };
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
    const explicitlyNumbered = !!marker || headingNumberMarker.test(heading[0]);
    const rest = (marker ? marked.slice(marker[0].length) : marked).trimStart();
    const value = rest.match(referenceValue)?.[1];
    if (!explicitlyNumbered && (!value || !/\d/.test(value))) continue;
    // The shared scan consumes complete leading markers; any remaining prefix
    // or mixed separator is invalid rather than absent from recognition.
    if (heading.index !== 0
      || afterHeading.slice(0, afterHeading.length - marked.length).includes("|")) return false;
    if (!value || value.length > 200 || normalized(value) !== normalized(number)) return false;
    const suffix = rest.slice(value.length).trim();
    const separated = suffix.replace(/^[–—-][ \t]+/u, "");
    return !suffix || separated !== suffix && (pageCounter.test(separated) || invoiceDateField(separated, date))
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
  const customer = invoiceCustomerBox(source, number, date);
  const joined = nativeJoinedInvoiceHeader(source, number, date);
  const couponHeading = nativePaymentCoupon(source, number, date)?.headingOffset;
  for (const heading of source.matchAll(invoiceHeading)) {
    if (heading.index === customer?.headingOffset || joined?.headingOffsets.includes(heading.index)
      || heading.index === couponHeading) continue;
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
    const explicitlyNumbered = !!marker || headingNumberMarker.test(heading[0]);
    const valueTail = (marker ? rest.slice(marker[0].length) : rest).trimStart();
    const value = valueTail.match(referenceValue)?.[1];
    if (explicitlyNumbered && !value) return false;
    if (explicitlyNumbered || value && /\d/.test(value)) {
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
    if (strictFrame && rest && !explicitlyNumbered && (!value || !/\d/.test(value))) return false;
    if (value && (explicitlyNumbered || /\d/.test(value)) && normalized(value) !== normalized(number)) return false;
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
function groupedAncillaryFrame(text: string, number: string, date?: string | null, minimumFields = 2): boolean {
  const lines = text.normalize("NFKC").replace(/\r\n/g, "\n").split("\n").map(line => line.trim()).filter(Boolean);
  let fields = 0;
  for (let index = 0; index < lines.length; index++) {
    let field = lines[index]!;
    if (/^(?:date(?:[ \t]+facture)?|en[ \t]+date[ \t]+du)[ \t]*:?[ \t]*$/iu.test(field)) field += `\n${lines[++index] ?? ""}`;
    if (!ancillaryFrame(field, date) || !invoiceFramesAgree(field, number, true, date)) return false;
    const genericDate = field.match(/^(?:en date du|date)\s*:?\s*(\d.*)$/iu);
    if (genericDate && !invoiceDateField(`Date facture ${genericDate[1]}`, date)) return false;
    fields++;
  }
  return fields >= minimumFields;
}

/** A visual rectangle may contain the full reference followed by separate
 * complete date/page fields. Consume all of them; an unknown tail, role,
 * conflicting reference or date can never be dropped to recover an anchor. */
function groupedReferenceFrame(text: string, number: string, date?: string | null): boolean {
  const lines = text.normalize("NFKC").replace(/\r\n/g, "\n").split("\n").map(line => line.trim()).filter(Boolean);
  for (let end = 1; end <= Math.min(lines.length, 3); end++) {
    const field = lines.slice(0, end).join("\n");
    const customerHeading = field.match(/^Num[eé]ro[\s]+Facture[\s]+([\p{L}\d][\p{L}\d/_.-]*)$/iu);
    const reference = customerHeading
      ? normalized(customerHeading[1]!) === normalized(number)
      : labelledReferenceAnchor(field, number, date) === true && invoiceFramesAgree(field, number, true, date);
    if (!reference) continue;
    if (end === lines.length || groupedAncillaryFrame(lines.slice(end).join("\n"), number, date, 1)) return true;
  }
  // A cell separator is allowed only after a complete bound reference, never
  // inside its heading/marker prefix. Every following cell must be metadata.
  const cells = text.split("|");
  if (cells.length > 1 && labelledReferenceAnchor(cells[0]!, number, date) === true
    && invoiceFramesAgree(cells[0]!, number, true, date)
    && groupedAncillaryFrame(cells.slice(1).join("\n"), number, date, 1)) return true;
  // Image reading order can put the date between the title and its labelled
  // number. Both fields remain complete and separately owned by their labels.
  if (!/^(?:facture|invoice)\s*:?$/iu.test(lines[0] ?? "")) return false;
  let references = 0;
  for (let index = 1; index < lines.length; index++) {
    let field = lines[index]!;
    const marker = field.match(referenceMarker);
    if (marker) {
      if (!field.slice(marker[0].length).trim()) field += `\n${lines[++index] ?? ""}`;
      if (labelledReferenceAnchor(`Facture ${field}`, number, date) !== true
        || !invoiceFramesAgree(`Facture ${field}`, number, true, date)) return false;
      references++;
    } else {
      if (/^(?:date(?:[ \t]+facture)?|en[ \t]+date[ \t]+du)[ \t]*:?[ \t]*$/iu.test(field)) field += `\n${lines[++index] ?? ""}`;
      if (!groupedAncillaryFrame(field, number, date, 1)) return false;
    }
  }
  return references > 0;
}

/** Image observations may serialize separate printed cells with an em dash.
 * Parse complete labelled fields; the original quote remains untouched. */
function serializedFrame(text: string, invoice: ExtractedInvoice, page: number): { anchor: boolean } | null {
  const fields = text.normalize("NFKC").split(/[ \t]+—[ \t]+/u).map(field => field.trim());
  if (fields.length < 2 || fields.some(field => !field || field.includes("\n"))) return null;
  const number = invoice.number!.value, date = invoice.date?.value;
  let start = 0;
  if (/^(?:facture|invoice)\s*:?$/iu.test(fields[0]!)) {
    if (!groupedReferenceFrame(fields.slice(0, 2).join("\n"), number, date)) return null;
    start = 2;
  } else if (labelledReferenceAnchor(fields[0]!, number, date) === true
    && invoiceFramesAgree(fields[0]!, number, true, date)) start = 1;
  if (!start && !fields.some(field => invoiceDateField(field, date))) return null;
  const native = invoice.sourceContext?.nativePages.find(native => native.page === page);
  const box = native && invoiceCustomerBox(native.text, number, date);
  const nativeVat = box?.recipient[3]?.match(/\bFR[A-Z\d]{2}\d{9}\b/iu)?.[0];
  const buyerVat = invoice.buyer.taxId?.value ?? nativeVat;
  for (const field of fields.slice(start)) {
    if (invoiceDateField(field, date) || pageCounter.test(field)) continue;
    if (/^Code client\s*:?\s*[A-Z\d][A-Z\d/_.-]{0,39}$/iu.test(field)) continue;
    const due = field.match(/^Date d['’]échéance\s*:?\s*(\d{2}\/\d{2}\/\d{4})$/iu)?.[1];
    if (due && invoiceDateField(`Date : ${due}`, `${due.slice(6)}-${due.slice(3, 5)}-${due.slice(0, 2)}`)) continue;
    if (/^Mode de règlement\s*:?\s*(?:ch[eè]que|virement)(?:\s+[aà]\s+\d{1,3}\s+jours\s+(?:NET|fin de mois))?$/iu.test(field)) continue;
    const vat = field.match(/^N[°o.]\s+de\s+TVA\s+Intracom\s*:\s*(FR[A-Z\d]{2}\d{9})?$/iu);
    if (vat && (vat[1] ? Boolean(buyerVat) && normalized(vat[1]) === normalized(buyerVat!) : !buyerVat)) continue;
    return null;
  }
  return { anchor: start > 0 };
}

/** Three printed header cells may be joined with spaced slashes by image
 * transcription. Match the whole shape and its same-page native fields;
 * internal reference slashes are preserved, never treated as delimiters. */
function nativeSeparatedFrame(text: string, invoice: ExtractedInvoice, page: number): boolean {
  const match = text.normalize("NFKC").trim().match(/^Facture[ \t]+\/[ \t]+Num[eé]ro[ \t]+\/[ \t]+([\p{L}\d][\p{L}\d/_.-]*)$/iu);
  if (!match || normalized(match[1]!) !== normalized(invoice.number!.value)) return false;
  const native = invoice.sourceContext?.nativePages.find(native => native.page === page);
  if (!native) return false;
  const lines = native.text.normalize("NFKC").split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  return lines.filter((line, index) => /^Facture$/iu.test(line)
    && normalized(lines[index + 1]?.split("|")[0]?.trim() ?? "") === normalized(invoice.number!.value)
    && lines.slice(Math.max(0, index - 2), index).some(field => /^Num[eé]ro$/iu.test(field))).length === 1;
}

/** A detached du-date has meaning only beside its own complete native invoice
 * header. It is ancillary; a separate reference observation still owns the page. */
function nativeDetachedInvoiceDate(frame: { quote: string; page: number }, invoice: ExtractedInvoice): boolean {
  const dateValue = (value: string) => value.normalize("NFKC").trim().match(/^du[ \t]*(\d{2}([/.-])\d{2}\2\d{4})$/iu)?.[1];
  const date = dateValue(frame.quote);
  if (!date || !invoiceDateField(`Date : ${date}`, invoice.date?.value)) return false;
  const native = invoice.sourceContext?.nativePages.find(native => native.page === frame.page);
  if (!native) return false;
  const lines = native.text.normalize("NFKC").split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  const matches = lines.flatMap((line, index) => {
    if (dateValue(line) !== date || index === 0) return [];
    const cells = lines[index - 1]!.split("|").map(cell => cell.trim());
    if (cells.length > 2 || labelledReferenceAnchor(cells[0]!, invoice.number!.value, invoice.date?.value) !== true
      || !invoiceFramesAgree(cells[0]!, invoice.number!.value, true, invoice.date?.value)) return [];
    if (cells.length === 2) {
      const delivery = cells[1]!.match(/^Livraison du[ \t]*:[ \t]*(\d{2}([/.-])\d{2}\2(?:\d{2}|\d{4}))$/iu)?.[1];
      if (!delivery || !invoiceDateField(`Date facture ${delivery}`, invoice.date?.value)) return [];
    }
    return [index];
  });
  return matches.length === 1;
}

/** A repeated print header is ancillary only. Its complete native line,
 * recipient, date and file reference must all agree; it never supplies an anchor. */
function nativeRepeatedFrameHeader(frame: { quote: string; page: number }, invoice: ExtractedInvoice): boolean {
  const match = frame.quote.trim().match(/^([^\n]+) - (\d{2}\/\d{2}\/\d{4}) - FC_([\p{L}\d/_.-]+)$/u);
  return Boolean(match && invoice.buyer.name
    && normalized(match[1]!) === normalized(invoice.buyer.name.value)
    && normalized(match[3]!) === normalized(invoice.number!.value)
    && invoiceDateField(`Date : ${match[2]}`, invoice.date?.value)
    && invoice.sourceContext?.nativePages.some(page => page.page === frame.page
      && page.text.split(/\r?\n/u).some(line => normalized(line) === normalized(frame.quote))));
}

function nativeJoinedFrameObservation(frame: { quote: string; page: number }, invoice: ExtractedInvoice): { anchor: boolean } | null {
  const source = invoice.sourceContext?.nativePages.find(page => page.page === frame.page);
  const header = source && nativeJoinedInvoiceHeader(source.text, invoice.number!.value, invoice.date?.value);
  if (!header || header.ordinal !== invoice.pages.indexOf(frame.page) + 1) return null;
  const fields = frame.quote.normalize("NFKC").replace(/\r\n/gu, "\n").split("\n").map(field => field.trim()).filter(Boolean);
  // Only this complete field label permits its usual accent variants. Values
  // and reference spellings retain their exact source comparison.
  const fieldLabel = (field: string) => normalized(field).replace(/^[eé]ch[eé]ance(?=\s)/u, "echeance");
  if (!fields.length || fields.length > header.frameFields.length || !unique(fields.map(fieldLabel))
    || fields.some(field => !header.frameFields.some(known => fieldLabel(known) === fieldLabel(field)))) return null;
  return { anchor: fields.some(field => normalized(field) === normalized(header.frameFields[2]!)) };
}

/** Ownership is independent of the buyer policy. Adapters bind hashes to actual
 * source bytes; this validates invoice/page/frame relationships without treating
 * model roles, rectangles or completeness flags as independent identity proof. */
export function visualSourceOwnershipDiagnostics(invoice: ExtractedInvoice, observation: VisualPartyObservation): string[] {
  const source = invoice.sourceContext;
  const review = observation.review;
  if (!source || !invoice.number) return ["visual_source_context_missing"];
  if (!samePages(invoice.pages, source.exclusivePages)) return ["visual_source_exclusive_pages"];
  if (!samePages(invoice.pages, review.pages) || !samePages(invoice.pages, observation.images.map(image => image.page))) return ["visual_source_review_pages"];
  if (!unique(source.nativePages.map(page => page.page)) || source.nativePages.some(page => !invoice.pages.includes(page.page))) return ["visual_source_native_pages"];
  if (review.invoiceId !== invoice.id || review.documentId !== invoice.documentId) return ["visual_source_identity_binding"];
  if (normalized(review.invoiceNumber ?? "") !== normalized(invoice.number.value)) return ["visual_source_invoice_number"];

  // A page may have several compatible heading/reference/date fragments. Keep
  // every fragment, reject conflicting invoice numbers, and require an anchor on
  // every page. Unnumbered appendices still need a separate ownership mechanism.
  const frames = review.frameEvidence;
  const anchors = (quote: string, page: number) => {
    // A du-date cannot become a reference through substring matching, even
    // when the invoice's actual number happens to have the shape of a date.
    if (/^du(?=[ \t]|\d)/iu.test(quote.normalize("NFKC").trim())) return false;
    const joined = nativeJoinedFrameObservation({ quote, page }, invoice);
    if (joined) return joined.anchor;
    if (nativeSeparatedFrame(quote, invoice, page)) return true;
    if (serializedFrame(quote, invoice, page)?.anchor) return true;
    if (groupedReferenceFrame(quote, invoice.number!.value, invoice.date?.value)) return true;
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
  if (!samePages(invoice.pages, [...new Set(frames.map(frame => frame.page))])) return ["visual_source_frame_pages"];
  if (frames.some(frame => !rectValid(frame.rectangle))) return ["visual_source_frame_rectangle"];
  const invalidFrames = frames.filter(frame => !serializedFrame(frame.quote, invoice, frame.page)
    && !nativeSeparatedFrame(frame.quote, invoice, frame.page)
    && !nativeDetachedInvoiceDate(frame, invoice)
    && !nativeRepeatedFrameHeader(frame, invoice)
    && !nativeJoinedFrameObservation(frame, invoice)
    && !groupedReferenceFrame(frame.quote, invoice.number!.value, invoice.date?.value)
    && !groupedAncillaryFrame(frame.quote, invoice.number!.value, invoice.date?.value)
    && (!invoiceFramesAgree(frame.quote, invoice.number!.value, true, invoice.date?.value)
      || (!anchors(frame.quote, frame.page) && !ancillaryFrame(frame.quote, invoice.date?.value))));
  if (invalidFrames.length) {
    const reasons = new Set(["visual_source_frame_quote"]);
    for (const { quote } of invalidFrames) {
      if (quote.includes("|")) reasons.add("visual_source_frame_cells");
      if (/^(?:facture|invoice)\s*:?$/iu.test(quote.split(/\r?\n/)[0]!.trim())) reasons.add("visual_source_frame_split_title");
      if (/^Num[eé]ro\b/iu.test(quote.trim())) reasons.add("visual_source_frame_number_first");
      if (!` ${normalized(quote)} `.includes(` ${normalized(invoice.number.value)} `)) reasons.add("visual_source_frame_reference_missing");
      const dateFields = quote.split(/\r?\n|[ \t]+—[ \t]+/u).filter(field => /^(?:date(?:[ \t]+facture)?|en date du)\s*:/iu.test(field));
      if (dateFields.some(field => !invoiceDateField(field, invoice.date?.value))) reasons.add("visual_source_frame_date_conflict");
    }
    return [...reasons];
  }
  if (!invoice.pages.every(page => frames.some(frame => frame.page === page && anchors(frame.quote, frame.page)))) return ["visual_source_frame_anchor"];

  if (!review.panels.every(panel => invoice.pages.includes(panel.page) && rectValid(panel.rectangle)
    && invoiceFramesAgree(panel.lines.map(line => line.text).join("\n"), invoice.number!.value, false, invoice.date?.value))) return ["visual_source_panel_frame"];
  return [];
}

export function hasVisualSourceOwnership(invoice: ExtractedInvoice, observation: VisualPartyObservation): boolean {
  return visualSourceOwnershipDiagnostics(invoice, observation).length === 0;
}
