import { nativePartySelectionMercurialSchema, type BuyerLegalIdentifier, type BuyerPostalIdentity, type ExtractedInvoice,
  type NativePartyCatalog, type NativePartySelectionMercurial } from "../contracts";
import { buyerLegalField, buyerLegalFieldsAgree } from "./buyer-legal-fields";
import { nativePartyAtoms, type NativePartyAtom } from "./native-party-atoms";
import { contactLine, issuerName, label, locality, neutralInvoiceMetadata, shippingAddress, street, wholeBuyerFields } from "./visual-billing";
import { invoiceFramesAgree } from "./visual-source";
import { matchesBuyerName } from "../buyer-name";

type Baseline = NativePartyCatalog["baselineRows"][number];
const compact = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");
const same = (left: string, right: string) => label(left) === label(right);
const identityMarker = /\b(?:mme|madame|monsieur|mr|m(?=\s+\p{L})|beneficiaire|titulaire|payee|account holder|affacturage|factoring|factor|societe|association|entreprise|company)\b/iu;
const personalOrAccountMarker = /\b(?:mme|madame|monsieur|mr|m(?=\s+\p{L})|beneficiaire|titulaire|payee|account holder|affacturage|factoring|factor)\b/iu;
const legalMarker = /\b(?:siren|siret|vat|rcs|r\s*c\s*s)\b/;
const recipientMarker = /\b(?:facturation|facture a|billing|acheteur|buyer|customer|client|livraison|delivery|fournisseur|supplier|seller|vendeur|restaurant)\b/;

/** Keep literal offsets while consuming complete delimited clauses; no substring
 * returned by this scanner is independently selectable evidence. */
function clauses(text: string): Array<{ text: string; start: number; end: number }> | null {
  const output: Array<{ text: string; start: number; end: number }> = [];
  let start = 0;
  for (const delimiter of text.matchAll(/[;|]/g)) {
    output.push({ text: text.slice(start, delimiter.index).trim(), start, end: delimiter.index });
    start = delimiter.index + 1;
  }
  output.push({ text: text.slice(start).trim(), start, end: text.length });
  return output.every(part => part.text) ? output : null;
}
function legalField(text: string): BuyerLegalIdentifier | "clause" | null {
  const id = buyerLegalField(text);
  if (id) return id;
  const normalized = label(text);
  const rcs = normalized.match(/^r\s*c\s*s\s+(?:de\s+)?[\p{L} '-]+\s+(\d(?:[ .-]*\d){8})$/u);
  if (rcs) return { kind: "siren", value: compact(rcs[1]!) };
  if (/^(?:sarl|sas|sasu|eurl|sa)?\s*(?:au )?capital (?:de )?\d[\d ]*(?:[,.]\d+)?\s*(?:eur|euros?|€)$/u.test(normalized)
    || /^(?:ape|naf)\s*:?\s*\d{4}[a-z]$/.test(normalized)) return "clause";
  return null;
}
function issuerFacts(lines: string[], invoice: ExtractedInvoice, record: BuyerPostalIdentity) {
  const facts = { named: false, streets: [] as string[], localities: [] as string[], ids: [] as BuyerLegalIdentifier[], explicitIds: 0 };
  for (const line of lines) {
    const parts = clauses(line);
    if (!parts) return null;
    for (const part of parts) {
      const text = part.text;
      const normalized = label(text);
      if (matchesBuyerName(normalized, record.buyerNames) || record.buyerNames.some(name => normalized.includes(label(name)))) return null;
      if (personalOrAccountMarker.test(normalized)) return null;
      // Equality with a copied financial name cannot turn a labelled field
      // (including payment/account or administrative envelopes) into a seller name.
      if (!text.includes(":") && !legalMarker.test(normalized) && !/\b(?:tva|iban|bic|swift)\b/.test(normalized)
        && issuerName(text, label(invoice.seller.name!.value))) { facts.named = true; continue; }
      if (identityMarker.test(normalized) || /\b(?:sarl|sas|sasu|eurl|sa)\b/.test(normalized) && !legalField(text)) return null;
      const legal = legalField(text);
      if (legal) {
        if (legal !== "clause") { facts.ids.push(legal); if (buyerLegalField(text)) facts.explicitIds++; }
        continue;
      }
      if (legalMarker.test(normalized) || /\b(?:tva|iban|bic|swift)\b/.test(normalized)) return null;
      if (recipientMarker.test(normalized)) return null;
      const postal = text.match(/^(.+?),\s*(\d{5}\s+[\p{L}][\p{L}\s'-]*)$/u);
      if (postal && street(postal[1]!) && locality(postal[2]!)) {
        facts.streets.push(postal[1]!); facts.localities.push(postal[2]!); continue;
      }
      if (street(text)) { facts.streets.push(text); continue; }
      if (locality(text)) { facts.localities.push(text); continue; }
      if (same(text, "France")) continue;
      return null;
    }
  }
  return facts;
}
export function issuerSupported(header: NativePartyAtom[], legal: NativePartyAtom[], invoice: ExtractedInvoice, record: BuyerPostalIdentity): boolean {
  const nameAddress = issuerFacts(header.map(atom => atom.text), invoice, record);
  const registered = issuerFacts(legal.map(atom => atom.text), invoice, record);
  if (!nameAddress || !registered || !nameAddress.named || !nameAddress.streets.length || !nameAddress.localities.length
    || !registered.ids.length || nameAddress.explicitIds + registered.explicitIds === 0) return false;
  // Independent same-issuer judgment connects every selected group. Deterministic
  // repeats must agree even if one footer has no repeated name/address.
  const streets = [...nameAddress.streets, ...registered.streets];
  const towns = [...nameAddress.localities, ...registered.localities];
  if (new Set(streets.map(label)).size !== 1 || new Set(towns.map(label)).size !== 1) return false;
  const ids = [...nameAddress.ids, ...registered.ids];
  if (ids.some(id => ids.some(other => other.kind === id.kind && other.value !== id.value))) return false;
  if (new Set(ids.map(id => id.kind === "fr_vat" ? id.value.slice(-9) : id.value.slice(0, 9))).size !== 1) return false;
  return !invoice.seller.taxId || ids.some(id => id.value === compact(invoice.seller.taxId!.value));
}
const frameHeading = /^(?:n[ \t]*[°o.][ \t]*)?(?:facture|invoice)\b/iu;
export function metadata(text: string, invoice: ExtractedInvoice): boolean {
  if (neutralInvoiceMetadata(text, invoice)) return true;
  if (/^date\s+facture\b/i.test(text))
    return invoiceFramesAgree(text, invoice.number!.value, true, invoice.date!.value);
  if (frameHeading.test(text)) {
    const number = invoice.number!.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[\\s:#])${number}(?:$|\\s)`, "iu").test(text)
      && invoiceFramesAgree(text, invoice.number!.value, true, invoice.date!.value);
  }
  const parts = clauses(text);
  return !!parts && parts.length <= 2 && /^(?:commande|reference client|bon de livraison)\s*:/i.test(parts[0]!.text)
    && parts.every((part, index) => index === 0
      ? /^(?:commande|reference client|bon de livraison)\s*:\s*(?=[\p{L}\d/_.-]*\d)[\p{L}\d/_.-]+$/iu.test(part.text)
      : boundedContact(part.text) || referenceDate(part.text));
}
export function referenceDate(text: string): boolean {
  const date = text.match(/^date\s*:\s*(\d{4}-\d{2}-\d{2}|\d{2}([/.-])\d{2}\2\d{4})$/i);
  if (!date) return false;
  const value = date[1]!;
  const iso = /^\d{4}-/.test(value) ? value : `${value.slice(6)}-${value.slice(3, 5)}-${value.slice(0, 2)}`;
  const instant = new Date(`${iso}T00:00:00.000Z`);
  return Number.isFinite(instant.valueOf()) && instant.toISOString().slice(0, 10) === iso;
}
const numberShape = /^[-+]?\d[\d .,]*(?:€|EUR)?$/i;
function totalText(text: string): boolean {
  if (/^(?:(?:montant )?total(?: net| a regler)?(?: ht| ttc)?|net a payer|tva(?: \d+(?:[.,]\d+)?\s*%)?)(?:\s*[:|]?\s*[-+]?\d[\d .,]*(?:€|eur)?)?$/i.test(label(text))) return true;
  return explicitTotalSpelling(text);
}
function explicitTotalSpelling(text: string): boolean {
  // Preserve legacy lexical support above; only added spellings use this whole
  // field grammar. Neither branch binds an amount or proves financial meaning.
  const forbidden = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\ufffd]/u;
  if (forbidden.test(text)) return false;
  const normalized = text.normalize("NFKC").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/^ +| +$/g, "");
  if (normalized.length > 160 || forbidden.test(normalized)) return false;
  const match = /^(?:(?:total(?: +net)?|montant +total) +(?:h *\. *t *\.|t *\. *t *\. *c *\.|t *\. *v *\. *a *\.|tva)|(?:tva|t *\. *v *\. *a *\.) +(\d{1,3}[.,]\d{1,4}) *%)(?:(?: +| *[:|] *)[-+]?(?:\d{1,12}|\d{1,3}(?: \d{3}){1,3})(?:[.,]\d{1,2})?(?: *(?:€|eur))?)?$/.exec(normalized);
  return !!match && (!match[1] || Number(match[1].replace(",", ".")) <= 100);
}
function plainTable(text: string, record: BuyerPostalIdentity, seller: string, header = false, totals = false, completeHeader = false): boolean {
  const normalized = label(text);
  if (identityMarker.test(normalized) || /\b(?:sarl|sas|sasu|eurl|sa)\b/.test(normalized)
    || legalMarker.test(normalized) || recipientMarker.test(normalized)
    || /\b(?:iban|bic|swift|paiement|virement|echeance)\b/.test(normalized)
    || matchesBuyerName(normalized, record.buyerNames) || record.buyerNames.some(name => normalized.includes(label(name)))
    || record.addressLines.some(line => normalized.includes(label(line))) || normalized.includes(label(seller))) return false;
  if (/\btva\b/.test(normalized) && !(header && (normalized === "tva" || completeHeader)) && !(totals && totalText(text))) return false;
  return !totals || totalText(text) || numberShape.test(text.trim());
}
function glyphHeight(catalog: NativePartyCatalog, itemIds: readonly string[]): number {
  const scale = Math.hypot(catalog.nativeLayout.viewport.transform[2], catalog.nativeLayout.viewport.transform[3]);
  return Math.max(...catalog.nativeLayout.items.filter(item => itemIds.includes(item.id)).map(item => item.height * scale));
}
const gap = (upper: Baseline, lower: Baseline) => lower.bounds.y0 - upper.bounds.y1;
function tableSupported(catalog: NativePartyCatalog, selection: NativePartySelectionMercurial, atoms: NativePartyAtom[],
  roles: Map<string, string>, invoice: ExtractedInvoice, record: BuyerPostalIdentity): boolean {
  const rows = catalog.baselineRows;
  const headerIndex = rows.findIndex(row => row.id === selection.table.headerBaselineId);
  const bodyIndices = selection.table.bodyBaselineIds.map(id => rows.findIndex(row => row.id === id));
  const totalsIndices = selection.table.totalsBaselineIds.map(id => rows.findIndex(row => row.id === id));
  if (headerIndex < 0 || !bodyIndices.length || bodyIndices.some((index, offset) => index !== headerIndex + 1 + offset)
    || totalsIndices.some((index, offset) => index !== bodyIndices.at(-1)! + 1 + offset)) return false;
  const tableIndices = [headerIndex, ...bodyIndices];
  const selected = new Set([...tableIndices, ...totalsIndices].map(index => rows[index]!.id));
  if (atoms.some(atom => ["merchandise", "totals"].includes(roles.get(atom.atomId)!) && !selected.has(atom.baselineId))) return false;
  const owned = (row: Baseline, role: string) => {
    const members = atoms.filter(atom => atom.baselineId === row.id);
    return members.length === row.fragments.length && members.every(atom => roles.get(atom.atomId) === role);
  };
  const header = rows[headerIndex]!;
  if (!owned(header, "merchandise") || header.fragments.length < 2
    || !/\b(?:designation|description|reference|produit|article)\b/.test(label(header.text))
    || !/\b(?:quantite|qte|prix|pu|montant)\b/.test(label(header.text))
    || header.fragments.some(fragment => !plainTable(fragment.text, record, invoice.seller.name!.value, true))
    || !plainTable(header.fragments.map(fragment => fragment.text).join(" "), record, invoice.seller.name!.value, true, false, true)) return false;
  const anchor = atoms.filter(atom => selection.invoiceAnchorAtomIds.includes(atom.atomId));
  if (header.bounds.y0 <= Math.max(...anchor.map(atom => atom.bounds.y1))) return false;
  for (let offset = 1; offset < tableIndices.length; offset++) {
    const row = rows[tableIndices[offset]!]!;
    const previous = rows[tableIndices[offset - 1]!]!;
    const height = Math.max(glyphHeight(catalog, row.itemIds), glyphHeight(catalog, previous.itemIds));
    if (!owned(row, "merchandise") || gap(previous, row) < 0 || gap(previous, row) > 3 * height + 1e-7
      || row.fragments.some(fragment => !plainTable(fragment.text, record, invoice.seller.name!.value))
      || !plainTable(row.fragments.map(fragment => fragment.text).join(" "), record, invoice.seller.name!.value)) return false;
    const tolerance = Math.max(glyphHeight(catalog, header.itemIds), glyphHeight(catalog, row.itemIds)) / 2;
    const columns = header.fragments.map((fragment, index, values) => ({
      x0: Math.max(fragment.bounds.x0 - tolerance, index ? (values[index - 1]!.bounds.x1 + fragment.bounds.x0) / 2 : -Infinity),
      x1: Math.min(fragment.bounds.x1 + tolerance, index + 1 < values.length ? (fragment.bounds.x1 + values[index + 1]!.bounds.x0) / 2 : Infinity),
    }));
    if (columns.some((column, index) => column.x1 <= column.x0 || index > 0 && column.x0 < columns[index - 1]!.x1)) return false;
    const occupied = new Set<number>();
    for (const fragment of row.fragments) {
      // Header labels may be shorter than the product text beneath them. Each
      // original native text run supplies one column anchor; atom width alone
      // cannot invent a second occupied column for unsegmented prose.
      for (const itemId of fragment.itemIds) {
        const item = catalog.nativeLayout.items.find(item => item.id === itemId)!;
        const transform = catalog.nativeLayout.viewport.transform;
        const x = transform[0] * item.transform[4] + transform[2] * item.transform[5] + transform[4];
        const matches = columns.flatMap((column, index) => x >= column.x0 - 1e-7 && x <= column.x1 + 1e-7 ? [index] : []);
        if (matches.length !== 1) return false;
        occupied.add(matches[0]!);
      }
    }
    if (occupied.size < 2) return false;
  }
  const bottom = rows[bodyIndices.at(-1)!]!.bounds.y1;
  return totalsIndices.every(index => {
    const row = rows[index]!;
    return row.bounds.y0 > bottom && owned(row, "totals") && row.fragments.every(fragment => plainTable(fragment.text, record, invoice.seller.name!.value, false, true));
  });
}
export const configuredContact = (text: string, record: BuyerPostalIdentity) => {
  const match = text.match(/^(?:contact|votre contact)\s*:\s*(.+)$/i);
  return !!match && (matchesBuyerName(match[1]!, record.buyerNames) || record.buyerNames.some(name => same(name, match[1]!)));
};
const outsideEmail = (text: string) => label(text.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, " "));
export function boundedContact(text: string): boolean {
  if (!contactLine(text) || legalMarker.test(outsideEmail(text))
    || /\b(?:fournisseur|vendeur|restaurant|societe|sarl|sas|sasu|eurl|sa|beneficiaire|titulaire|company|association|entreprise)\b/.test(outsideEmail(text))) return false;
  const named = text.match(/^(?:contact|votre contact)\s*:\s*(.+)$/i);
  if (!named) return true; // Existing complete telephone/email fields carry no person name.
  const value = named[1]!.replace(/^(?:mme|madame|monsieur|mr|m)\.?\s+/iu, "");
  return /^[\p{L}][\p{L}'’-]*(?:\s+[\p{L}][\p{L}'’-]*)*$/u.test(value)
    && !identityMarker.test(label(value)) && !/\b(?:et|and|ou|or)\b/.test(label(value));
}
const siteBaselineText = (baseline: Baseline) => baseline.fragments.map(fragment => fragment.text).join(" ");
/** A literal field asserts only administrative role, never site ownership or a party. */
export function productionSiteField(text: string, invoice: ExtractedInvoice, record: BuyerPostalIdentity): boolean {
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\uFFFD]/u.test(text)) return false;
  const field = text.normalize("NFKC").replace(/^ +| +$/g, "").match(/^site +de +production *: *([\p{L}][\p{L}\d'’-]{0,79})$/iu);
  if (!field) return false;
  const value = field[1]!;
  const reserved = /(?:^|[^\p{L}\d])(?:mme|madame|monsieur|mr|mrs|dr|m|b[ée]n[ée]ficiaire|titulaire|payee|account[-'’]+holder|affacturage|factoring|factor|soci[ée]t[ée]|association|entreprise|company|sarl|sas|sasu|eurl|sa|siren|siret|vat|rcs|tva|facturation|facture|invoice|billing|acheteur|buyer|customer|client|livraison|delivery|fournisseur|supplier|seller|vendeur|restaurant|iban|bic|swift|banque|bank|r[èeé]glement|paiement|payment|virement|[ée]ch[ée]ance|contact|attention|t[ée]l[ée]phone|fax|email|date|commande|r[ée]f[ée]rence)(?:$|[^\p{L}\d])/iu;
  return !reserved.test(value) && !matchesBuyerName(value, record.buyerNames)
    && !record.buyerNames.some(name => same(name, value)) && !same(invoice.seller.name!.value, value);
}

function ancillary(lines: string[], invoice: ExtractedInvoice, record: BuyerPostalIdentity): boolean {
  const parts = lines.flatMap(line => clauses(line) ?? [{ text: "", start: 0, end: 0 }]).map(part => part.text);
  if (parts.some(text => !text || identityMarker.test(outsideEmail(text)) && !boundedContact(text)
    || legalMarker.test(outsideEmail(text)) || /\b(?:tva|sarl|sas|sasu|eurl|sa)\b/.test(outsideEmail(text)) && !configuredContact(text, record)
    || !configuredContact(text, record) && (matchesBuyerName(outsideEmail(text), record.buyerNames)
      || record.buyerNames.some(name => outsideEmail(text).includes(label(name))))
    || record.addressLines.some(address => outsideEmail(text).includes(label(address))) || outsideEmail(text).includes(label(invoice.seller.name!.value)))) return false;
  if (parts.filter(text => /^(?:contact|votre contact)\s*:/i.test(text)).length > 1) return false;
  const bank = parts.some(text => /\b(?:iban|bic|swift|banque|bank)\b/.test(label(text)));
  if (bank) {
    let named = false; let iban = false; let bic = false; let heading = false;
    for (const text of parts) {
      const field = text.match(/^(iban|bic|swift)\s*:\s*(.+)$/i);
      if (field) {
        const value = field[2]!.replaceAll(" ", "");
        if (field[1]!.toLowerCase() === "iban") {
          if (iban || !/^(?:FR\d{12}[A-Z0-9]{11}\d{2}|ES\d{22})$/.test(value)) return false;
          iban = true;
        } else {
          if (bic || !/^[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(value)) return false;
          bic = true;
        }
      } else {
        const value = text.replace(/^(?:banque|bank)\s*:\s*/i, "");
        const hasHeading = value !== text;
        if (named || !/^(?:banque|bank|credit|caisse)\b[\p{L}' -]+$/u.test(label(value))) return false;
        named = true; heading = hasHeading;
      }
    }
    // Explicit labels establish account-field context only; this supplies no
    // seller fact. Image/remainder judgments independently establish bank context.
    return named && iban && bic && (heading || parts.some(text => /^iban\s*:/i.test(text)) && parts.some(text => /^(?:bic|swift)\s*:/i.test(text)));
  }
  return parts.every(text => {
    const normalized = label(text);
    if (/^page\s*1\s*(?:\/|sur|of)\s*1$/i.test(text)) return true;
    if (/^fax\s*:\s*$/i.test(text)) return true;
    if (configuredContact(text, record)) return true;
    if (boundedContact(text)) return true;
    if (/^(?:merci (?:de|pour) votre (?:confiance|commande)|nous vous remercions de votre confiance)$/.test(normalized)) return true;
    if (/^(?:paiement|moyen de reglement)\s*:?\s*(?:virement(?: bancaire)?|prelevement|cheque|carte bancaire)$/.test(normalized)) return true;
    if (/^(?:echeance|date limite de reglement)\s*:?\s*\d{2}[/.-]\d{2}[/.-]\d{4}$/i.test(text)) return true;
    if (/^delai de reglement\s*:?\s*a \d+ jours$/.test(normalized)) return true;
    if (/^penalites de retard\s*:?\s*\d+(?:[.,]\d+)?\s*%$/.test(normalized)) return true;
    if (/^indemnite forfaitaire de recouvrement\s*:?\s*\d+(?:[.,]\d+)?\s*(?:eur|euros?|€)$/.test(normalized)) return true;
    return metadata(text, invoice);
  });
}


const forbiddenFieldCharacter = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\uFFFD]/u;
const fieldLabel = (text: string) => text.normalize("NFKC").toLowerCase().normalize("NFD")
  .replace(/\p{M}/gu, "").replaceAll("’", "'").replace(/^ +| +$/g, "");
/** Bounds apply to the incoming strings, including approved source joins. PDF
 * reader normalization has already happened and cannot be reversed here. */
function boundedFieldText(lines: string[]): string | null {
  const raw = lines.join(" ");
  if (!lines.length || lines.length > 3 || raw.length > 300 || lines.some(line => forbiddenFieldCharacter.test(line))) return null;
  const normalized = fieldLabel(raw);
  return normalized.length <= 300 && !forbiddenFieldCharacter.test(normalized) ? normalized : null;
}
function canonicalBaselineAtoms(baseline: Baseline, atoms: NativePartyAtom[]): NativePartyAtom[] | null {
  const members: NativePartyAtom[] = [];
  for (const fragment of baseline.fragments) {
    const matches = atoms.filter(atom => atom.baselineId === baseline.id && atom.parentRegionId === fragment.regionId
      && atom.itemIds.length === fragment.itemIds.length && atom.itemIds.every((id, index) => id === fragment.itemIds[index]));
    if (matches.length !== 1 || members.some(atom => atom.atomId === matches[0]!.atomId)) return null;
    members.push(matches[0]!);
  }
  return members.length === atoms.filter(atom => atom.baselineId === baseline.id).length ? members : null;
}
function strictBankKind(text: string): "iban" | "bic" | null {
  const field = text.match(/^ *([^:]+) *: *(.*?) *$/u);
  if (!field) return null;
  const name = fieldLabel(field[1]!);
  const value = field[2]!; // Never fold, repair or remove spaces before validating source values.
  if (name === "iban") {
    if (!/^(?:[A-Z0-9]+|(?:[A-Z0-9]{4} )+[A-Z0-9]{1,4})$/.test(value)) return null;
    return /^(?:FR\d{12}[A-Z0-9]{11}\d{2}|ES\d{22})$/.test(value.replaceAll(" ", "")) ? "iban" : null;
  }
  return (name === "bic" || name === "swift") && /^[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(value) ? "bic" : null;
}
/** Structural labels deliberately include empty/malformed identifier values. */
function bankLabelled(text: string): boolean {
  return text.split(/[;|]/).some(part => /^(?:iban|bic|swift) *:/.test(fieldLabel(part)));
}
function strictPayment(lines: string[]): "field" | "bank" | null {
  const normalized = boundedFieldText(lines);
  if (normalized === null) return null;
  if (/^(?:notes *: +)?attention changement de banque pour les virements$/.test(normalized)
    || /^pour les prelevements,? vous n'avez rien a faire$/.test(normalized)
    || /^moyen de reglement *: *virement bancaire *, *prelevement$/.test(normalized)) return "field";
  const raw = lines.join(" ");
  const date = raw.match(/^ *([^:]+) *: *(\d{2})([/.-])(\d{2})\3(\d{4}) *$/u);
  if (date && fieldLabel(date[1]!) === "date limite de reglement") {
    const day = Number(date[2]), month = Number(date[4]), year = Number(date[5]);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]!) return "field";
  }
  // A bank value never wraps: exactly two complete clauses on one baseline,
  // or exactly two complete labelled source baselines.
  const parts = lines.length === 1 ? lines[0]!.split(/[;|]/) : lines.length === 2 && lines.every(line => !/[;|]/.test(line)) ? lines : [];
  if (parts.length !== 2) return null;
  const kinds = parts.map(strictBankKind);
  return kinds.includes("iban") && kinds.includes("bic") ? "bank" : null;
}
function adjacentFieldRows(catalog: NativePartyCatalog, upper: Baseline, lower: Baseline): boolean {
  const distance = gap(upper, lower);
  return distance >= 0 && distance <= 1.5 * Math.max(glyphHeight(catalog, upper.itemIds), glyphHeight(catalog, lower.itemIds));
}
/** Inspect original complete occurrences in both directions, including identifiers
 * already consumed by the legacy reader. A shared parent extends a split-parent
 * pair; it cannot become a fresh record merely because some atoms were claimed. */
function completeBankRun(catalog: NativePartyCatalog, rows: NativePartyAtom[][], roles: Map<string, string>,
  first: number, last: number, members: NativePartyAtom[]): boolean {
  const parents = new Set(members.map(atom => atom.parentRegionId));
  const extension = (index: number, neighbor: number) => {
    const row = rows[index]!;
    const upper = catalog.baselineRows[Math.min(index, neighbor)]!;
    const lower = catalog.baselineRows[Math.max(index, neighbor)]!;
    return row.length > 0 && row.every(atom => roles.get(atom.atomId) === "payment")
      && row.some(atom => parents.has(atom.parentRegionId))
      // Overlap cannot separate an original identifier run. It vetoes the pair
      // even though the unchanged cross-row construction gate forbids joining it.
      && (gap(upper, lower) < 0 || adjacentFieldRows(catalog, upper, lower))
      && bankLabelled(row.map(atom => atom.text).join(" "));
  };
  // The accepted candidate already contains exactly two identifiers. Any original
  // adjacent labelled occurrence makes it a duplicate/partial extended run.
  return !(first > 0 && extension(first - 1, first)) && !(last + 1 < rows.length && extension(last + 1, last));
}

/** Positive ownership is atom-exhaustive. Whole buyer/shipping records and every
 * full shared baseline remain contextual evidence, never selectable snippets. */
export function nativePartyAtomAssignmentsSupported(catalog: NativePartyCatalog, selection: NativePartySelectionMercurial,
  invoice: ExtractedInvoice, record: BuyerPostalIdentity): boolean {
  if (!nativePartySelectionMercurialSchema.safeParse(selection).success || selection.conflicts.length || selection.issues.length
    || selection.judgments.recipientRole !== "billing" || selection.judgments.legalIssuerRelation !== "same_issuer"
    || selection.judgments.nativeRemainder !== "accounted" || selection.judgments.imageNativeAgreement !== "agrees"
    || selection.judgments.nonNativeContent !== "no_relevant_text" || !invoice.seller.name || !invoice.buyer.name || !invoice.number || !invoice.date) return false;
  const atoms = nativePartyAtoms(catalog);
  if (!atoms || selection.assignments.length !== atoms.length) return false;
  const canonicalRows = catalog.baselineRows.map(baseline => canonicalBaselineAtoms(baseline, atoms));
  if (canonicalRows.some(row => row === null)) return false;
  const sourceRows = canonicalRows as NativePartyAtom[][];
  const roles = new Map(selection.assignments.map(item => [item.atomId, item.role]));
  if (selection.assignments.some(item => !atoms.some(atom => atom.atomId === item.atomId) || ["unknown", "other_party"].includes(item.role))) return false;
  const buyer = atoms.filter(atom => atom.parentRegionId === selection.billingRegionId);
  if (!buyer.length || atoms.some(atom => (roles.get(atom.atomId) === "billing") !== (atom.parentRegionId === selection.billingRegionId))) return false;
  const buyerIds = wholeBuyerFields(buyer.map(atom => atom.text), record, false, invoice.buyer.name.value);
  if (!buyerIds || !buyerLegalFieldsAgree(buyerIds, record)
    || invoice.buyer.taxId && !buyerIds.some(id => id.value === compact(invoice.buyer.taxId!.value))) return false;
  const scope = (ids: string[], role: string, exclusive = true) => ids.length > 0
    && ids.every(id => roles.get(id) === role && atoms.some(atom => atom.atomId === id))
    && (!exclusive || atoms.every(atom => roles.get(atom.atomId) !== role || ids.includes(atom.atomId)));
  if (!scope(selection.issuerNameAddressAtomIds, "issuer_header") || !scope(selection.issuerLegalAtomIds, "legal_issuer")
    || !scope(selection.invoiceAnchorAtomIds, "invoice_metadata", false)) return false;
  const pick = (ids: string[]) => atoms.filter(atom => ids.includes(atom.atomId));
  if (!issuerSupported(pick(selection.issuerNameAddressAtomIds), pick(selection.issuerLegalAtomIds), invoice, record)) return false;
  const anchor = pick(selection.invoiceAnchorAtomIds);
  if (!anchor.every(atom => metadata(atom.text, invoice)) || !anchor.some(atom => frameHeading.test(atom.text))
    || !anchor.some(atom => /^date\b/i.test(atom.text) || frameHeading.test(atom.text) && /\bdu\s+/i.test(atom.text)) || !invoiceFramesAgree(anchor.map(atom => atom.text).join("\n"), invoice.number.value, true, invoice.date.value)
    || !invoiceFramesAgree(catalog.nativeText, invoice.number.value, false, invoice.date.value)) return false;
  if (!tableSupported(catalog, selection, atoms, roles, invoice, record)) return false;
  // Count all fragments in canonical left-to-right baseline order, independently
  // of PDF drawing/region order and prior consumption or assigned role.
  const siteOccurrences = catalog.baselineRows.reduce((count, baseline) => count
    + [...siteBaselineText(baseline)
      .normalize("NFKC").matchAll(/\bsite +de +production *:/giu)].length, 0);
  if (siteOccurrences > 1) return false;
  const consumed = new Set([...buyer, ...pick(selection.issuerNameAddressAtomIds), ...pick(selection.issuerLegalAtomIds),
    ...anchor, ...atoms.filter(atom => ["merchandise", "totals"].includes(roles.get(atom.atomId)!))].map(atom => atom.atomId));
  const claim = (group: NativePartyAtom[]) => {
    if (group.some(atom => consumed.has(atom.atomId))) return false;
    group.forEach(atom => consumed.add(atom.atomId)); return true;
  };
  for (const region of catalog.regions) {
    const group = atoms.filter(atom => atom.parentRegionId === region.id);
    const shipping = group.filter(atom => roles.get(atom.atomId) === "shipping");
    if (shipping.length && (shipping.length !== group.length || !shippingAddress(group.map(atom => atom.text), record) || !claim(group))) return false;
  }
  for (const atom of atoms.filter(atom => roles.get(atom.atomId) === "invoice_metadata" && !consumed.has(atom.atomId))) {
    if (!metadata(atom.text, invoice) || !claim([atom])) return false;
  }
  // Full same-role baseline fields may join disjoint fragments. Across baselines,
  // joining requires one parent, one role, adjacency, and <=1.5 glyph heights.
  for (let index = 0; index < catalog.baselineRows.length; index++) {
    const baseline = catalog.baselineRows[index]!;
    const members = atoms.filter(atom => atom.baselineId === baseline.id && !consumed.has(atom.atomId));
    if (!members.length) continue;
    const role = roles.get(members[0]!.atomId)!;
    if (!["payment", "contact", "administrative"].includes(role) || members.some(atom => roles.get(atom.atomId) !== role)) return false;
    const joined = [...members];
    const lines = [members.map(atom => atom.text).join(" ")];
    if (role === "administrative" && members.length === atoms.filter(atom => atom.baselineId === baseline.id).length
      && members.every(atom => atom.parentRegionId === members[0]!.parentRegionId)
      && productionSiteField(siteBaselineText(baseline), invoice, record)) {
      if (!claim(members)) return false;
      continue;
    }
    if (ancillary(lines, invoice, record)) { if (!claim(joined)) return false; continue; }
    let previous = baseline;
    for (let nextIndex = index + 1; nextIndex < catalog.baselineRows.length; nextIndex++) {
      const next = catalog.baselineRows[nextIndex]!;
      const nextAtoms = atoms.filter(atom => atom.baselineId === next.id);
      if (nextAtoms.some(atom => consumed.has(atom.atomId) || roles.get(atom.atomId) !== role
        || atom.parentRegionId !== members[0]!.parentRegionId) || members.some(atom => atom.parentRegionId !== members[0]!.parentRegionId)
        || gap(previous, next) > 1.5 * Math.max(glyphHeight(catalog, previous.itemIds), glyphHeight(catalog, next.itemIds))) break;
      joined.push(...nextAtoms); lines.push(nextAtoms.map(atom => atom.text).join(" ")); previous = next;
      if (ancillary(lines, invoice, record)) break;
    }
    if (ancillary(lines, invoice, record)) { if (!claim(joined)) return false; continue; }
    // Legacy input/complete groups above remain unchanged. Canonical recovery is
    // one contact field only; payment never retries the wider legacy bank reader.
    const canonical = sourceRows[index]!.filter(atom => !consumed.has(atom.atomId));
    const text = canonical.map(atom => atom.text).join(" ");
    if (role === "contact" && boundedFieldText([text]) !== null && boundedContact(text) && ancillary([text], invoice, record)) {
      if (!claim(canonical)) return false;
      continue;
    }
    if (role !== "payment") return false;
    const candidate = [...canonical];
    const paymentLines = [text];
    let accepted = false;
    for (let end = index; end < Math.min(index + 3, sourceRows.length); end++) {
      if (end > index) {
        const next = sourceRows[end]!;
        if (!next.length || next.some(atom => consumed.has(atom.atomId) || roles.get(atom.atomId) !== role)
          || [...candidate, ...next].some(atom => atom.parentRegionId !== canonical[0]!.parentRegionId)
          || !adjacentFieldRows(catalog, catalog.baselineRows[end - 1]!, catalog.baselineRows[end]!)) break;
        candidate.push(...next); paymentLines.push(next.map(atom => atom.text).join(" "));
      }
      const payment = strictPayment(paymentLines);
      if (payment && (payment !== "bank" || completeBankRun(catalog, sourceRows, roles, index, end, candidate))) {
        if (!claim(candidate)) return false;
        accepted = true; break;
      }
    }
    if (!accepted) return false;
  }
  // Inspect every atom, parent, and shared baseline around the buyer. Independently
  // consumed seller/frame/shipping fields may close context; bare continuations
  // cannot disappear by receiving a different role or a separate component.
  const buyerRegion = catalog.regions.find(region => region.id === selection.billingRegionId)!;
  const neighborhood = catalog.baselineRows.filter(row => row.bounds.y1 >= buyerRegion.bounds.y0 && row.bounds.y0 <= buyerRegion.bounds.y1
    || Math.max(row.bounds.y0 - buyerRegion.bounds.y1, buyerRegion.bounds.y0 - row.bounds.y1) <= 1.5 * Math.max(glyphHeight(catalog, row.itemIds), glyphHeight(catalog, buyer.flatMap(atom => atom.itemIds))));
  if (neighborhood.some(row => atoms.filter(atom => atom.baselineId === row.id).some(atom => !consumed.has(atom.atomId)))) return false;
  return consumed.size === atoms.length;
}
