import type { ExtractedInvoice, VisualPartyReview } from "../contracts";
import { nativeJoinedInvoiceHeader } from "./visual-source";

type Panel = VisualPartyReview["panels"][number];
const literal = (text: string) => text.normalize("NFKC").toLocaleLowerCase("fr").replace(/\s+/gu, " ").trim();

function nativeRegistryRows(text: string, start: number, issuerRows: readonly string[]): string[] | null {
  const eori = issuerRows.flatMap(row => row.match(/^ACCISE\s*:\s*FR[A-Z\d]+\s+-\s+EORI\s*:\s*(FR[A-Z\d]+)$/iu)?.[1] ?? []);
  const rex = issuerRows.flatMap(row => row.match(/^FDA\s*:\s*\d+\s+-\s+REX\s*:\s*(FRREX[A-Z\d]+)$/iu)?.[1] ?? []);
  if (eori.length !== 1 || rex.length !== 1) return null;
  // Inspect every labelled registration after the qualified header, including
  // fields omitted from the visual response. Never stop at the first match.
  const registrations = text.split(/\r?\n/gu).slice(start).map(literal)
    .filter(row => /\bN[°o.]\s*(?:EORI|REX)\b|\bEORI\s+Exp[eé]diteur\b|\b(?:EORI|REX)\s*:|^(?:EORI|REX)\b/iu.test(row));
  const kinds = registrations.map(row => {
    const exportId = row.match(/^N[°o.]\s*EORI\s+Expéditeur\s*:\s*(FR[A-Z\d]+)$/iu)?.[1];
    if (exportId === literal(eori[0]!)) return "eori";
    const registration = row.match(/^N[°o.]\s*REX\s*:\s*(FRREX[A-Z\d]+)$/iu)?.[1];
    return registration === literal(rex[0]!) ? "rex" : null;
  });
  return kinds.some(kind => kind === null) || new Set(kinds).size !== kinds.length ? null : registrations;
}

/** Native conflicts remain vetoes even when no visual registration panel was
 * returned. Call only after the complete paired party header is qualified. */
export function pairedPartyRegistrationsAgree(invoice: ExtractedInvoice, issuerRows: readonly string[]): boolean {
  return !!invoice.number && !!invoice.date && !!invoice.sourceContext && invoice.sourceContext.nativePages.every(page => {
    const joined = nativeJoinedInvoiceHeader(page.text, invoice.number!.value, invoice.date!.value);
    return !!joined && nativeRegistryRows(page.text, joined.endLine + 1, issuerRows) !== null;
  });
}

/** Account for complete control fields and repeated registrations only after
 * their whole paired issuer/buyer header has been qualified. These fields
 * supply no independent party or merchandise-price authority. */
export function pairedPartyMetadata(panel: Panel, invoice: ExtractedInvoice, issuerRows?: readonly string[]): "export_registry" | "frame" | null {
  if (!issuerRows || !invoice.number || !invoice.date || !invoice.sourceContext?.exclusivePages.includes(panel.page)
    || !panel.lines.length || panel.issues.length) return null;
  const pages = invoice.sourceContext.nativePages.filter(page => page.page === panel.page);
  if (pages.length !== 1 || pages[0]!.text.length > 8192) return null;
  const native = pages[0]!;
  const joined = nativeJoinedInvoiceHeader(native.text, invoice.number.value, invoice.date.value);
  if (!joined || joined.ordinal !== invoice.pages.indexOf(panel.page) + 1) return null;
  const observed = panel.lines.map(line => literal(line.text));
  if (observed.some(line => !line) || new Set(observed).size !== observed.length) return null;

  // These complete labelled values are reconstructed from the same page's
  // validated joined cells, never from another page or a model role/tag.
  const controls = [joined.frameFields[1]!, joined.frameFields[4]!, joined.frameFields[6]!, joined.frameFields[7]!].map(literal);
  const positions = observed.map(line => controls.indexOf(line));
  if (positions.every((position, index) => position >= 0 && (index === 0 || position > positions[index - 1]!))) return "frame";

  const registrations = nativeRegistryRows(native.text, joined.endLine + 1, issuerRows);
  if (!registrations || !observed.every(line => registrations.includes(line))) return null;
  const source = native.text.split(/\r?\n/gu).map(literal);
  return source.some((_, start) => observed.every((line, offset) => source[start + offset] === line)) ? "export_registry" : null;
}
