import { verifiedNativeSourceV3Amounts } from "./source-proof-receipts";
import { persistedProviderModel } from "./model-profile";
import { assessmentIdentitySchema, nativePartyObservationAnySchema, type AssessmentIdentity, type BuyerLegalIdentifier,
  type ExtractedInvoice, type NativePartyCatalog, type NativePartySelection } from "../contracts";
import { buyerLegalField, buyerLegalFieldsAgree } from "./buyer-legal-fields";
import { verifyNativePartyCatalog } from "./native-party-catalog";
import { sourceRoleConflicts } from "./source-role";
import { invoiceFramesAgree } from "./visual-source";
import { contactLine, label, legalClause, locality, neutralInvoiceMetadata, neutralPayment,
  payment, shippingAddress, street, wholeBuyerFields } from "./visual-billing";
import { nativePartyAtomAssignmentsSupported } from "./native-party-atom-billing";
import { matchesBuyerName } from "../buyer-name";

type Result = { supported: boolean; reasons: string[]; identityVersion?: string };
const no = (reason: string): Result => ({ supported: false, reasons: [reason] });
const same = (a: string, b: string) => label(a) === label(b);
const unique = (values: readonly string[]) => new Set(values).size === values.length;
const tax = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");
const legalPrefix = /^(?:TVA|VAT|SIREN|SIRET|(?:N[°O.]?\s*)?ID\s+(?:TVA|VAT))\b/i;
const counter = /^page\s*1\s*(?:\/|sur|of)\s*1$/iu;

/** The structural gate is deliberately independent of any model role. */
export function canInspectNativePartyCatalog(catalog: NativePartyCatalog): boolean {
  if (!verifyNativePartyCatalog(catalog) || !catalog.regions.length || catalog.regions.some(region => !region.positiveGeometry)) return false;
  return hasInspectableNativePartyResiduals(catalog);
}

/** Frozen residual policy shared by version-specific source gates. */
export function hasInspectableNativePartyResiduals(catalog: NativePartyCatalog): boolean {
  const residual = catalog.nativeLayout.items.filter(item => catalog.residualItemIds.includes(item.id) && item.str.trim());
  if (!residual.length) return true;
  if (residual.length > 2 || !counter.test(residual.map(item => item.str.trim()).join(" "))) return false;
  const viewport = catalog.nativeLayout.viewport;
  const [va, vb, vc, vd, vx, vy] = viewport.transform;
  const widthScale = Math.hypot(va, vb);
  const heightScale = Math.hypot(vc, vd);
  if (!Number.isFinite(widthScale) || !Number.isFinite(heightScale) || widthScale <= 0 || heightScale <= 0) return false;
  const positions = residual.map(item => {
    const [a, b, c, d, x, y] = item.transform;
    const font = catalog.nativeLayout.fonts.find(value => value.name === item.fontName);
    const left = va * x + vc * y + vx;
    const baseline = vb * x + vd * y + vy;
    const advance = va * a + vc * b;
    const width = item.width * widthScale;
    const height = item.height * heightScale;
    return { left, right: left + width, baseline, height,
      valid: item.dir === "ltr" && item.width > 0 && item.height > 0 && !!font && !font.vertical
        && font.ascent > 0 && font.descent <= 0 && font.ascent > font.descent && advance > 0
        && vb * c + vd * d < 0 && Math.abs(vb * a + vd * b) <= advance * 0.12
        && Math.abs(va * c + vc * d) <= Math.abs(vb * c + vd * d) * 0.35
        && left >= 0 && left + width <= viewport.width
        && baseline - font.ascent * height >= 0 && baseline - font.descent * height <= viewport.height };
  });
  if (positions.some(position => !position.valid)) return false;
  if (positions.length === 1) return true;
  const [first, second] = positions;
  return first!.right <= second!.left && second!.left - first!.right <= Math.max(first!.height, second!.height) * 3
    && Math.abs(first!.baseline - second!.baseline) <= Math.max(first!.height, second!.height) * 0.5;
}

function rows(catalog: NativePartyCatalog, id: string): string[] {
  return catalog.regions.find(region => region.id === id)?.rows.map(row => row.text.trim()) ?? [];
}

/** Only complete separators and a complete postal suffix partition an issuer row. */
function issuerParts(lines: string[]): string[] {
  return lines.flatMap(line => line.split(/\s+[|/;]\s+/u).flatMap(part => {
    const match = part.match(/^(.+?),\s*(\d{5}\s+[\p{L}][\p{L}\s'-]*)$/u);
    return match && street(match[1]!) && locality(match[2]!) ? [match[1]!, match[2]!] : [part];
  }));
}
const embeddedLegal = /\b(?:siren|siret|tva|vat|rcs)\b/;
const competingParty = /\b(?:mme|madame|monsieur|mr|m|facturation|facture a|billing|acheteur|buyer|customer|client|livraison|delivery|supplier|seller|vendeur|beneficiaire|titulaire)\b/;
const issuerStreet = (line: string) => street(line) && !embeddedLegal.test(label(line)) && !competingParty.test(label(line));
const partyScope = /\b(?:facturation|facture a|billing|acheteur|buyer|customer|client|livraison|delivery|supplier|seller|vendeur|fournisseur|emetteur|beneficiaire|titulaire|sarl|sas|sasu|eurl|societe|association|restaurant|entreprise|company)\b/;
const outsideEmail = (line: string) => label(line.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, " "));
const acronymContact = (line: string) => {
  const field = line.trim().match(/^(?:contact|votre contact|sav|commande)\s*:\s*(.+)$/i);
  return !!field && /^[A-Z]{2,8}$/.test(field[1]!.trim());
};
const safeContact = (line: string) => contactLine(line) && !embeddedLegal.test(outsideEmail(line))
  && !partyScope.test(outsideEmail(line)) && !acronymContact(line);
const identifierBearingSuffix = (text: string) => /\b(?:tva|vat|siren|siret)\b/.test(text)
  || /\brcs\b[^\n]*\b\d(?:[ .-]*\d){8}\b/.test(text);

/** Name matching here only splits a whole native source row. The visual grammar
 * remains unchanged; the suffix must itself be a complete legal field/clause. */
function nativeIssuerName(line: string, seller: string): { matched: boolean; id?: BuyerLegalIdentifier } {
  const value = label(line);
  const alternatives = [value, value.replace(/^(?:sarl|sas|sasu|eurl|sa|societe|fournisseur|vendeur|supplier|seller)\s+/, "")];
  for (const candidate of alternatives) {
    if (candidate === seller) return { matched: true };
    if (!candidate.startsWith(`${seller} `)) continue;
    const suffix = candidate.slice(seller.length).trim();
    const id = buyerLegalField(suffix);
    if (id) return { matched: true, id };
    if (identifierBearingSuffix(suffix)) continue;
    if (legalClause(suffix)) return { matched: true };
  }
  return { matched: false };
}

type IssuerContent = { named: boolean; streets: string[]; localities: string[]; ids: BuyerLegalIdentifier[] };
function issuerContent(lines: string[], seller: string, buyerNames: readonly string[]): IssuerContent | null {
  const content: IssuerContent = { named: false, streets: [], localities: [], ids: [] };
  for (const line of issuerParts(lines)) {
    const plain = label(line);
    if (!plain || matchesBuyerName(plain, buyerNames) || buyerNames.some(name => plain.includes(label(name)))) return null;
    const named = nativeIssuerName(line, seller);
    if (named.matched) {
      if (payment(line)) return null;
      content.named = true;
      if (named.id) content.ids.push(named.id);
      continue;
    }
    if (legalPrefix.test(line)) {
      const id = buyerLegalField(line);
      if (!id) return null;
      content.ids.push(id);
      continue;
    }
    if (issuerStreet(line)) { content.streets.push(line); continue; }
    if (locality(line)) { content.localities.push(line); continue; }
    if (same(line, "France") || /^https?:\/\/\S+$/i.test(line) || /^www\.[a-z0-9.-]+$/i.test(line)) continue;
    if (safeContact(line)) continue;
    if (legalClause(line) && !embeddedLegal.test(plain)) continue;
    return null;
  }
  return content;
}

/** A source issuer needs a whole legal record. Financial address punctuation never enters this decision. */
function legalIssuer(legalLines: string[], headerLines: string[], invoice: ExtractedInvoice, buyerNames: readonly string[]): boolean {
  const seller = invoice.seller.name?.value;
  if (!seller) return false;
  const legal = issuerContent(legalLines, label(seller), buyerNames);
  const header = issuerContent(headerLines, label(seller), buyerNames);
  if (!legal || !header || !legal.named || !legal.streets.length || !legal.localities.length || !legal.ids.length) return false;
  if (header.streets.some(line => !legal.streets.some(expected => same(expected, line)))
    || header.localities.some(line => !legal.localities.some(expected => same(expected, line)))) return false;
  const ids = [...legal.ids, ...header.ids];
  for (const id of ids) {
    if (ids.some(other => other.kind === id.kind && other.value !== id.value)) return false;
    if (id.kind === "fr_vat" && !/^FR[A-Z0-9]{2}\d{9}$/.test(id.value)) return false;
  }
  const numbers = ids.map(id => id.kind === "fr_vat" ? id.value.slice(-9) : id.value.slice(0, 9));
  if (new Set(numbers).size !== 1) return false;
  const observedTax = tax(invoice.seller.taxId?.value ?? "");
  return !observedTax || ids.some(id => id.value === observedTax);
}

function invoiceAnchor(lines: string[], invoice: ExtractedInvoice): boolean {
  const number = invoice.number?.value;
  if (!number || !invoice.date) return false;
  const text = lines.join("\n");
  if (!invoiceFramesAgree(text, number, true, invoice.date.value)) return false;
  return lines.some(line => /^(?:facture|invoice)\b/i.test(line.trim()) &&
    new RegExp(`(?:^|\\s)${number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|\\s)`, "i").test(line));
}

function sourceTable(lines: string[]): boolean {
  const first = label(lines[0] ?? "");
  return /^(?:designation|description|reference|produit|article)\b/.test(first) &&
    /\b(?:quantite|qte|prix|pu|montant|ht)\b/.test(first) && lines.length > 1
    && lines.slice(1).every(line => /\d+[.,]\d{2}\s*(?:€|EUR)?$/i.test(line.trim()));
}
function sourceTotals(lines: string[]): boolean {
  return lines.length > 0 && lines.every(line => /^(?:montant\s+)?(?:total(?:\s+(?:net\s+)?(?:ht|ttc)|\s+[aà]\s+r[eé]gler)?|net\s+a\s+payer|tva(?:\s+\d+(?:[.,]\d+)?\s*%)?)\s*[:|]?\s*[-+]?\d[\d\s]*(?:[.,]\d{2})\s*(?:€|EUR)?$/i.test(line.trim()));
}

const membership = (ids: readonly string[]) => [...ids].sort().join("\0");
function scopedLines(catalog: NativePartyCatalog, roles: ReadonlyMap<string, string>, role: string): string[] | null {
  const covered = new Set<string>();
  const result: string[] = [];
  for (const baseline of catalog.baselineRows) {
    const fragments = baseline.fragments.filter(fragment => roles.get(fragment.regionId) === role);
    if (!fragments.length) continue;
    if (fragments.length !== baseline.fragments.length) return null;
    fragments.forEach(fragment => covered.add(membership(fragment.itemIds)));
    result.push(fragments.map(fragment => fragment.text.trim()).join(" "));
  }
  const source = catalog.regions.filter(region => roles.get(region.id) === role).flatMap(region => region.rows);
  return source.every(row => covered.has(membership(row.itemIds))) ? result : null;
}

function merchandiseSupported(catalog: NativePartyCatalog, roles: ReadonlyMap<string, string>, regionIds: string[]): boolean {
  const lines = scopedLines(catalog, roles, "merchandise");
  if (!lines?.length || !regionIds.length) return false;
  const bodySupported = (line: string) => !!line.trim()
    && !/\b(?:mme|madame|monsieur|mr|m\.|factur|client|acheteur|fournisseur|vendeur|livraison|iban|siren|siret|tva|vat|rcs)\b/i.test(label(line));
  if (regionIds.length === 1 && sourceTable(rows(catalog, regionIds[0]!)))
    return rows(catalog, regionIds[0]!).slice(1).every(bodySupported);
  const heading = lines.findIndex(line => /\b(?:description|designation|produit|article)\b/.test(label(line))
    && /\b(?:quantite|qte|pu|prix|total|montant)\b/.test(label(line)));
  if (heading < 0 || !lines.slice(heading + 1).some(line => /\d+[.,]\d{2}\s*(?:€|EUR)?$/i.test(line.trim()))) return false;
  return lines.every((line, index) => index === heading || index > heading && bodySupported(line));
}

function totalsSupported(catalog: NativePartyCatalog, roles: ReadonlyMap<string, string>): boolean {
  const lines = scopedLines(catalog, roles, "totals");
  return !!lines?.length && sourceTotals(lines);
}

function sharedRoleLines(catalog: NativePartyCatalog, roles: ReadonlyMap<string, string>): string[] {
  const consumed = new Set<string>();
  const joined: string[] = [];
  const ancillary = (regionId: string) => ["payment", "contact", "administrative"].includes(roles.get(regionId) ?? "");
  for (const baseline of catalog.baselineRows) {
    if (baseline.fragments.length !== 2 || baseline.fragments.some(fragment => !ancillary(fragment.regionId))) continue;
    const [left, right] = baseline.fragments;
    const heading = label(left!.text).replace(/\s*:\s*$/, "");
    if (!/^(?:iban|bic|swift|banque|bank|e ?mail|contact|votre contact|tel(?:ephone)?(?: fixe| mobile)?|moyen de reglement|delai de reglement|date limite de reglement|numero de suivi|url de suivi)$/.test(heading)
      || !right!.text.trim()) continue;
    const leftRow = catalog.regions.find(region => region.id === left!.regionId)?.rows.find(row => membership(row.itemIds) === membership(left!.itemIds));
    const rightRow = catalog.regions.find(region => region.id === right!.regionId)?.rows.find(row => membership(row.itemIds) === membership(right!.itemIds));
    if (!leftRow || !rightRow) continue;
    consumed.add(membership(left!.itemIds)); consumed.add(membership(right!.itemIds));
    joined.push(`${left!.text.replace(/\s*:\s*$/, "")} : ${right!.text}`);
  }
  return [...joined, ...catalog.regions.filter(region => ancillary(region.id))
    .flatMap(region => region.rows.filter(row => !consumed.has(membership(row.itemIds))).map(row => row.text))];
}

function assignmentsSupported(catalog: NativePartyCatalog, selection: NativePartySelection, invoice: ExtractedInvoice,
  record: NonNullable<AssessmentIdentity["buyerPostalIdentities"]>[number]): boolean {
  const ids = catalog.regions.map(region => region.id);
  const assignments = selection.assignments;
  if (assignments.length !== ids.length || !unique(assignments.map(item => item.regionId))
    || assignments.some(item => !ids.includes(item.regionId))) return false;
  const roles = new Map(assignments.map(item => [item.regionId, item.role]));
  const assigned = (role: string) => assignments.filter(item => item.role === role).map(item => item.regionId);
  if (assigned("billing").length !== 1 || assigned("billing")[0] !== selection.billingRegionId
    || assigned("legal_issuer").length !== selection.issuerLegalRegionIds.length
    || assigned("legal_issuer").some(id => !selection.issuerLegalRegionIds.includes(id))
    || roles.get(selection.billingRegionId) !== "billing"
    || !unique(selection.issuerLegalRegionIds) || !unique(selection.invoiceAnchorRegionIds)
    || selection.issuerLegalRegionIds.some(id => roles.get(id) !== "legal_issuer")
    || selection.invoiceAnchorRegionIds.some(id => roles.get(id) !== "invoice_metadata")
    || assignments.some(item => ["other_party", "unknown"].includes(item.role))) return false;
  const billing = rows(catalog, selection.billingRegionId);
  const buyerIds = wholeBuyerFields(billing, record, false, invoice.buyer.name!.value);
  if (!buyerIds || !buyerLegalFieldsAgree(buyerIds, record)) return false;
  if (invoice.buyer.taxId && !buyerIds.some(id => id.value === tax(invoice.buyer.taxId!.value))) return false;
  const headerLines = assigned("issuer_header").flatMap(id => rows(catalog, id));
  if (!legalIssuer(selection.issuerLegalRegionIds.flatMap(id => rows(catalog, id)), headerLines, invoice, record.buyerNames)) return false;
  if (!invoiceAnchor(selection.invoiceAnchorRegionIds.flatMap(id => rows(catalog, id)), invoice)) return false;
  if (!invoiceFramesAgree(catalog.nativeText, invoice.number!.value, false, invoice.date?.value)) return false;
  const tableIds = assignments.filter(item => item.role === "merchandise").map(item => item.regionId);
  const scopedTable = merchandiseSupported(catalog, roles, tableIds);
  const anchorBottom = Math.max(...selection.invoiceAnchorRegionIds.map(id => catalog.regions.find(region => region.id === id)!.bounds.y1));
  const tableRegions = catalog.regions.filter(region => tableIds.includes(region.id));
  const totalRegions = catalog.regions.filter(region => roles.get(region.id) === "totals");
  if (!scopedTable || tableRegions.some(region => region.bounds.y0 <= anchorBottom)
    || totalRegions.some(region => region.bounds.y0 <= Math.max(...tableRegions.map(table => table.bounds.y1)))) return false;
  const ancillary = sharedRoleLines(catalog, roles);
  if (ancillary.some(line => {
    const plain = outsideEmail(line);
    return embeddedLegal.test(plain) || partyScope.test(plain) || acronymContact(line)
      || matchesBuyerName(plain, record.buyerNames) || record.buyerNames.some(name => plain.includes(label(name)))
      || plain.includes(label(invoice.seller.name!.value));
  }) || ancillary.length && !neutralPayment(ancillary)) return false;
  for (const { regionId, role } of assignments) {
    const lines = rows(catalog, regionId);
    if (!lines.length || role === "billing" || role === "legal_issuer" || role === "issuer_header") continue;
    if (role === "invoice_metadata") {
      if (!lines.every(line => neutralInvoiceMetadata(line, invoice)
        || /^date\s+facture\b/i.test(line) && invoiceFramesAgree(line, invoice.number!.value, true, invoice.date?.value))) return false;
    } else if (role === "shipping") {
      if (!shippingAddress(lines, record)) return false;
    } else if (role === "payment" || role === "contact" || role === "administrative") {
      if (lines.some(line => matchesBuyerName(line, record.buyerNames) || same(line, invoice.buyer.name!.value))) return false;
    } else if (role === "merchandise") {
      if (!scopedTable) return false;
    } else if (role === "totals") {
      if (!totalsSupported(catalog, roles)) return false;
    } else return false;
  }
  // Whole source membership wins over tags: every other appearance of the buyer
  // must be a complete, separately supported shipping or billing record.
  for (const { regionId, role } of assignments) {
    if (regionId === selection.billingRegionId) continue;
    const lines = rows(catalog, regionId);
    if (lines.some(line => matchesBuyerName(line, record.buyerNames) || record.buyerNames.some(name => same(line, name)))
      && !(role === "shipping" && shippingAddress(lines, record))) return false;
    if (lines.some(line => payment(line) && (matchesBuyerName(line, record.buyerNames) || record.buyerNames.some(name => label(line).includes(label(name)))))) return false;
  }
  return true;
}

export function nativePartyCorroboration(invoice: ExtractedInvoice, identity: AssessmentIdentity, capability?: object): Result {
  if (invoice.nativeSourceV3) return verifiedNativeSourceV3Amounts(invoice, identity, capability) ? { supported: true, reasons: [] } : no("native_v3_context_unavailable");
  const source = invoice.nativePartySource;
  const parsed = nativePartyObservationAnySchema.safeParse(invoice.nativePartyObservation);
  if (!source || !parsed.success || !assessmentIdentitySchema.safeParse(identity).success) return no("native_billing_invalid_contract");
  const observation = parsed.data;
  if (!canInspectNativePartyCatalog(source) || invoice.kind !== "purchase_invoice" || invoice.pages.length !== 1
    || !invoice.number || !invoice.date || !invoice.seller.name || !invoice.buyer.name ||
    !invoice.sourceContext || invoice.sourceContext.exclusivePages.length !== 1 ||
    invoice.sourceContext.exclusivePages[0] !== source.page ||
    invoice.sourceContext.nativePages.length !== 1 || invoice.sourceContext.nativePages[0]!.text !== source.nativeText ||
    source.sourceHash !== observation.sourceHash || source.catalogHash !== observation.catalogHash ||
    source.page !== observation.page || source.page !== invoice.pages[0] ||
    observation.documentId !== invoice.documentId || observation.invoiceId !== invoice.id ||
    observation.model !== persistedProviderModel(invoice) || !observation.complete ||
    observation.selection.issues.length || observation.selection.conflicts.length || sourceRoleConflicts(invoice, identity).length)
    return no("native_billing_source_or_role_conflict");
  const judgments = observation.selection.judgments;
  if (judgments.recipientRole !== "billing" || judgments.legalIssuerRelation !== "same_issuer"
    || judgments.nativeRemainder !== "accounted" || judgments.imageNativeAgreement !== "agrees"
    || judgments.nonNativeContent !== "no_relevant_text") return no("native_billing_semantic_conflict");
  const buyerName = invoice.buyer.name.value;
  const matches = identity.buyerPostalIdentities?.filter(record => matchesBuyerName(buyerName, record.buyerNames)) ?? [];
  const exact = matches.filter(record => record.buyerNames.some(name => same(name, buyerName)));
  const records = exact.length ? exact : matches.filter(record => wholeBuyerFields(rows(source, observation.selection.billingRegionId), record, false, buyerName) !== null);
  if (records.length !== 1 || !matchesBuyerName(buyerName, identity.buyerNames)
    || matchesBuyerName(invoice.seller.name.value, identity.buyerNames)
    || !records[0]!.addressLines.some(street) || !records[0]!.addressLines.some(locality))
    return no("native_billing_postal_configuration");
  return (observation.version === 2
    ? nativePartyAtomAssignmentsSupported(source, observation.selection, invoice, records[0]!)
    : assignmentsSupported(source, observation.selection, invoice, records[0]!))
    ? { supported: true, reasons: [], identityVersion: records[0]!.version } : no("native_billing_source_conflict");
}
