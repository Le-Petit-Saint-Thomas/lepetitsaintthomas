import { persistedProviderModel } from "./model-profile";
import Decimal from "decimal.js";
import { assessmentIdentitySchema, visualPartyObservationSchema,
  type AssessmentIdentity, type BuyerLegalIdentifier, type BuyerPostalIdentity, type ExtractedInvoice, type VisualPartyReview } from "../contracts";
import { billingIdentityEvidence, nativeCustomerBoxBilling } from "./billing";
import { sourceRoleConflicts } from "./source-role";
import { hasVisualSourceOwnership, invoiceCustomerBox, invoiceDateField, invoiceFramesAgree, nativeJoinedInvoiceHeader, nativePaymentCoupon } from "./visual-source";
import { buyerLegalField, buyerLegalFieldsAgree, buyerLocality, sameBuyerLegalIdentity } from "./buyer-legal-fields";
import { matchesBuyerName } from "../buyer-name";
import { pairedPartyMetadata, pairedPartyRegistrationsAgree } from "./paired-party-metadata";

type Panel = VisualPartyReview["panels"][number];
type Result = { supported: boolean; identityVersion?: string; reasons: string[] };
const no = (reason: string): Result => ({ supported: false, reasons: [reason] });
const normalized = (text: string) => text.normalize("NFKC").toLocaleLowerCase("fr").replace(/[’‘]/g, "'").replace(/[.,:;()[\]–—-]/g, " ").replace(/\s+/g, " ").trim();
export const label = (text: string) => normalized(text).normalize("NFKD").replace(/\p{M}/gu, "");
const exactName = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const rows = (text: string) => text.split(/\r?\n/).map(text => text.trim()).filter(Boolean);
const unique = <T>(values: readonly T[]) => new Set(values).size === values.length;
const D = Decimal.clone({ precision: 120, rounding: Decimal.ROUND_HALF_UP });
export const street = (text: string) => /^(?:\d+[a-z]?\s+(?:(?:bis|ter)\s+)?(?:grand[' ]rue|rue|avenue|av|boulevard|bd|route|chemin|impasse|place|allee|quai|street|road|lane)\b|(?:rue|avenue|boulevard|route|chemin|impasse|allee|quai|lieu dit)\s)/u.test(label(text));
export const locality = (text: string) => /^\d{5}\s+\p{L}[\p{L}\s'-]*$/u.test(label(text));
const billingRoles = "adresse (?:de )?facturation|facture a|facturation|bill(?:ed)? to|billing (?:address|recipient)|client|acheteur|buyer|customer";
const shippingRoles = "adresse (?:de )?livraison|livraison|livree? a|ship(?:ped)? to|delivery address";
const billingHeading = new RegExp(`^(?:${billingRoles})(?:\\s*:\\s*|\\s*$)`, "i");
const shippingHeading = new RegExp(`^(?:${shippingRoles})(?:\\s*:\\s*|\\s+|\\s*$)`, "i");
const nestedRole = new RegExp(`\\b(?:${billingRoles}|${shippingRoles}|fournisseur|vendeur|supplier|seller|issuer|emetteur|beneficiaire|titulaire|payee|account holder)\\b`, "i");
const buyerLegalLabel = /\b(?:tva|vat|siren|siret|uti|rcs|ape)(?=\s|:|\d|$)/iu;
const postalLooking = (text: string) => /(?:^|\s)(?:(?:[a-z]{2}[ -]*)?\d{3,6}|[a-z]{1,2}\d[a-z\d]? ?\d[a-z]{2}|[a-z]\d[a-z] ?\d[a-z]\d)\s+\p{L}/u.test(label(text));
const headingText = (text: string) => text.normalize("NFKC").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("’", "'").trim();
export const payment = (text: string) => /\b(?:beneficiaire|titulaire du compte|coordonnees bancaires|virement|iban|bic|swift|bank|banque|reglement|payee|account holder)\b/.test(label(text));
// Named contacts/attention values cannot contain another labelled field.
const contactValue = (text: string) => !!text.trim() && !/[:|;]/.test(text) && !nestedRole.test(headingText(text));
export const attention = (text: string) => {
  const plain = headingText(text);
  const match = plain.match(/^(?:a l'attention (?:de\s+)?|attention\s+(?:de\s+)?|attn\.?\s*:?\s*|contact\s*:\s*)(.+)$/);
  return !!match && contactValue(match[1]!) && !payment(match[1]!);
};

const sameBuyerPostalLine = (actual: string, expected: string, record?: BuyerPostalIdentity) =>
  normalized(buyerLocality(actual)) === normalized(buyerLocality(expected))
  || locality(expected) && Boolean(record?.countryNames.some(country =>
    normalized(actual) === normalized(`${expected} ${country}`)));

/** Match every literal line; model tags and cropped rectangles do not partition names. */
export function wholeBuyerFields(lines: string[], record: BuyerPostalIdentity, allowShipping = false, observedName?: string): BuyerLegalIdentifier[] | null {
  const content = [...lines];
  const prefix = headingText(content[0] ?? "").match(billingHeading)
    ?? (allowShipping ? headingText(content[0] ?? "").match(shippingHeading) : null);
  if (prefix) {
    const rest = content[0]!.slice(prefix[0].length).trim();
    if (rest) content[0] = rest; else content.shift();
  }
  // Preserve all recipient name lines. The configured St Thomas identity
  // permits co-addressees; explicit role, postal and payment fields remain
  // separate and cannot disappear into a permissive name match.
  let recipientLines = 0;
  for (let count = 1; count <= Math.min(content.length, 8); count++) {
    const line = content[count - 1]!;
    if (street(line) || locality(line) || postalLooking(line) || attention(line) || payment(line) || buyerLegalLabel.test(headingText(line))
      || nestedRole.test(headingText(line)) || /[:|;]/u.test(line)
      || record.countryNames.some(country => normalized(country) === normalized(line))) break;
    const candidate = normalized(content.slice(0, count).join(" "));
    if (matchesBuyerName(candidate, record.buyerNames)) recipientLines = count;
  }
  if (!recipientLines) return null;
  if (observedName !== undefined && exactName(content.slice(0, recipientLines).join(" ")) !== exactName(observedName)) return null;
  content.splice(0, recipientLines);
  let contactSeen = false;
  let countrySeen = false;
  const postal: string[] = [];
  const ids: BuyerLegalIdentifier[] = [];
  for (let index = 0; index < content.length; index++) {
    const line = content[index]!;
    if (attention(line)) { if (contactSeen) return null; contactSeen = true; continue; }
    const id = buyerLegalField(line);
    if (id && postal.length === record.addressLines.length) { ids.push(id); continue; }
    // A split legal label consumes exactly its own adjacent complete value.
    // The whole-field parser retains every prefix/suffix and rejects bare IDs.
    const splitId = !id && postal.length === record.addressLines.length && index + 1 < content.length
      ? buyerLegalField(`${line}\n${content[index + 1]}`) : null;
    if (splitId) { ids.push(splitId); index++; continue; }
    if (record.countryNames.some(country => normalized(country) === normalized(line))
      && postal.length === record.addressLines.length && !countrySeen && !ids.length) { countrySeen = true; continue; }
    const expected = record.addressLines[postal.length];
    // A country may share its own complete locality row. Consume the whole
    // configured field; a street, unknown suffix or second country stays held.
    if (expected && !sameBuyerPostalLine(line, expected) && sameBuyerPostalLine(line, expected, record)) {
      if (countrySeen || ids.length) return null;
      countrySeen = true;
    }
    postal.push(line);
  }
  return postal.length === record.addressLines.length && postal.every((line, index) => sameBuyerPostalLine(line, record.addressLines[index]!, record))
    && buyerLegalFieldsAgree(ids, record) ? ids : null;
}
const wholeBuyer = (lines: string[], record: BuyerPostalIdentity, allowShipping = false) => wholeBuyerFields(lines, record, allowShipping) !== null;

function legalIds(text: string): Array<{ kind: string; value: string }> {
  return rows(text).flatMap(line => {
    const plain = line.toUpperCase();
    // Keep delimiters: compacting the entire row would join one ID to the next
    // label and let a later compatible ID hide the earlier contradiction.
    const vat = [...plain.matchAll(/\b(?:TVA|VAT)(?:\s+INTRACOM(?:MUNAUTAIRE)?)?\s*:?\s*([A-Z]{2}[ .-]*[A-Z0-9]{2}[ .-]*\d(?:[ .-]*\d){8})(?![A-Z0-9])/g)];
    const registration = [...plain.matchAll(/\b(SIRET|SIREN)\s*:?\s*(\d(?:[ .-]*\d){8}(?:(?:[ .-]*\d){5})?)(?![A-Z0-9])/g)];
    const registry = [...plain.matchAll(/\bRCS\s*:?\s*(\d{9})(?![A-Z0-9])|\bRCS(?:\s+DE)?\s+[\p{L} '’-]+\s+(\d{9})(?![A-Z0-9])/gu)];
    return [...vat.map(match => ({ kind: "vat", value: taxValue(match[1]!) })),
      ...registry.map(match => ({ kind: "siren", value: match[1] ?? match[2]! })),
      ...registration.filter(match => taxValue(match[2]!).length === (match[1] === "SIRET" ? 14 : 9))
        .map(match => ({ kind: match[1]!.toLowerCase(), value: taxValue(match[2]!) }))];
  });
}
const taxValue = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Split an observed street/postal row only at its complete postal suffix.
 * A comma-delimited France suffix stays a separate required country field.
 * This is issuer address formatting, never a way to discard buyer panel text. */
function issuerPostalRows(lines: string[]): string[] {
  return lines.flatMap(line => {
    const source = line.normalize("NFKC").trim();
    const country = source.match(/,\s*(France)$/iu);
    const formatted = label(country ? source.slice(0, country.index) : source);
    const postal = formatted.match(/\s+(\d{5}\s+\p{L}[\p{L}\s'-]*)$/u);
    if (!postal || !street(line)) return [line];
    const address = formatted.slice(0, postal.index).trim();
    return street(address) ? [address, postal[1]!, ...(country ? [country[1]!] : [])] : [line];
  });
}

const postalValue = (text: string) => label(text).replace(/[^\p{L}\d]/gu, "");
const email = (text: string) => /^[^\s@<>]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(text);
const phone = (text: string) => /^\+?[\d ().-]{6,}$/.test(text) && (text.match(/\d/g)?.length ?? 0) >= 6;
export const contactLine = (text: string) => {
  if (email(text)) return true;
  const fax = text.trim().match(/^Fax\s*:\s*(\+?[\d ().-]+)$/iu);
  if (fax) return phone(fax[1]!);
  const website = text.trim().match(/^Site web\s*:\s*(\S+)$/iu)?.[1];
  if (website) return trackingUrl(/^www\./iu.test(website) ? `https://${website}` : website);
  const match = headingText(text).match(/^(votre contact|contact|sav|commande|tel(?:ephone)?\.?(?: fixe| mobile| portable)?|e-?mail|mail)\s*:\s*(.*)$/);
  if (!match) return false;
  if (/contact/.test(match[1]!)) return contactValue(match[2]!);
  if (/^tel/.test(match[1]!)) return Boolean(match[2]) && match[2]!.split(/\s+\/\s+/u).every(phone);
  if (/^(?:e-?mail|mail)$/.test(match[1]!)) return email(match[2]!);
  return email(match[2]!) || phone(match[2]!);
};
export const legalClause = (text: string) => {
  const value = label(text).replace(/^(?:sarl|sas|sasu|eurl|sa)(?:\s+|$)/, "");
  return !value || /^(?:au )?capital (?:de )?\d[\d ]*\s*(?:eur|euros?|€)(?: enregistre au rcs (?:de )?[\p{L} '-]+)?$/u.test(value)
    || /^(?:tva|vat)(?: intracom(?:munautaire)?)? (?:[a-z]{2}\s*)?[a-z0-9]{0,2}[\d ]+$/.test(value)
    || /^(?:siren|siret) [\d ]+$/.test(value)
    || /^rcs (?:de )?[\p{L} '-]+(?: \d{9})?$/u.test(value);
};
const businessParts = (lines: string[]) => lines.flatMap(line => contactLine(line) || /^(?:Fax|N[°o.]?\s*SIRET)\s*:/iu.test(line.trim()) ? [line] : line.split(/\s+[|/;]\s+|\s*;\s*/));

/** Consume complete registry clauses without dropping a neighbouring field.
 * Every printed registration must bind to the current issuer's business number. */
function issuerLegalLine(text: string, invoice: ExtractedInvoice): boolean {
  const source = text.normalize("NFKC").trim();
  const tax = taxValue(invoice.seller.taxId?.value ?? "");
  const business = /^FR[A-Z\d]{2}\d{9}$/u.test(tax) ? tax.slice(-9) : tax.length === 14 ? tax.slice(0, 9) : tax;
  const standalone = source.match(/^N[°o.]?\s*SIRET\s*:\s*([\d ]+)$/iu);
  if (standalone) return taxValue(standalone[1]!).length === 14 && taxValue(standalone[1]!).slice(0, 9) === business;
  const combined = source.match(/^SIRET\s*:?\s*([\d ]+)\s+(?:\|\s*)?N[°o.]?\s*TVA\s*:?\s*(FR[A-Z\d]{2}\d{9})$/iu);
  if (combined) return taxValue(combined[1]!).length === 14 && taxValue(combined[1]!).slice(0, 9) === business
    && taxValue(combined[2]!) === tax;
  const fields = source.split(/\s+-\s+/u);
  if (fields.length < 2 || fields.some(field => !field.trim())) return false;
  return fields.every(field => {
    const siret = field.match(/^SIRET\s*:\s*([\d ]+)$/iu)?.[1];
    if (siret) return taxValue(siret).length === 14 && taxValue(siret).slice(0, 9) === business;
    const vat = field.match(/^N[°o.]?\s*TVA\s+intracom(?:munautaire)?\s*:\s*(FR[A-Z\d]{2}\d{9})$/iu)?.[1];
    if (vat) return taxValue(vat) === tax;
    const rcs = field.match(/^RCS\s*:\s*(\d{9})\s+RCS\s+(?:DE\s+)?[\p{L} '’-]+$/iu)?.[1];
    if (rcs) return rcs === business;
    return /^APE\s*:\s*\d{4}[A-Z]$/iu.test(field) || legalClause(field);
  });
}
const metadataHeading = /^(?:facture|invoice|document parent|en date du|date|devise|currency)(?:\s|:|$)/i;

/** Whole invoice fields have no party, postal or legal-ID authority. The frame
 * reader still decides reference agreement; this grammar only bounds the row. */
export function neutralInvoiceMetadata(line: string, invoice: ExtractedInvoice): boolean {
  const text = line.normalize("NFKC").trim();
  const reference = text.match(/^(facture|invoice|document parent)\s*:?\s+([\p{L}\d][\p{L}\d/_.-]{0,127})$/iu);
  if (reference) return /\d/.test(reference[2]!) && (reference[1]!.toLowerCase() === "document parent"
    || !!invoice.number && invoiceFramesAgree(text, invoice.number.value, true));
  const currency = text.match(/^(?:devise|currency)\s*:\s*([A-Z]{3})$/i);
  if (currency) return currency[1]!.toUpperCase() === invoice.currency;
  return invoiceDateField(text, invoice.date?.value);
}

export function issuerName(line: string, name: string): boolean {
  const value = label(line);
  if (value === name) return true;
  const business = value.replace(/^(?:sarl|sas|sasu|eurl|sa|societe|fournisseur|vendeur|supplier|seller)\s+/, "");
  return business === name || (business.startsWith(`${name} `)
    && business.slice(name.length).trim().split(/\s*[|/;]\s*/).every(legalClause));
}

// Supported formats from SWIFT IBAN Registry release 103 (Sep 2026), §2.23/2.27:
// https://www.swift.com/fr/swift-resource/9606/download
// ES: 24 characters, numeric BBAN; FR: 27, BBAN 5!n5!n11!c2!n.
// Other country formats withhold until their full structure is supported.
const ibanStructures: Readonly<Record<string, RegExp>> = {
  ES: /^ES\d{22}$/,
  FR: /^FR\d{12}[A-Z0-9]{11}\d{2}$/,
};

/** Consume the entire printed bank identifier, including ordinary IBAN groups.
 * This checks syntax only; it neither verifies an account nor supplies party proof. */
function bankIdentifier(text: string): boolean {
  const field = text.trim().match(/^(iban|bic|swift)\s*:?\s+(.+)$/i);
  if (!field) return false;
  const value = field[2]!;
  if (field[1]!.toLowerCase() !== "iban") return /^[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(value);
  if (!/^(?:[A-Z]{2}\d{2}[A-Z0-9]+|[A-Z]{2}\d{2}(?: [A-Z0-9]{4})+(?: [A-Z0-9]{1,4})?)$/.test(value)) return false;
  const compact = value.replaceAll(" ", "");
  return ibanStructures[compact.slice(0, 2)]?.test(compact) ?? false;
}

/** A wholly numeric, explicitly labelled account observation is harmless
 * metadata even when its transcription has an invalid national length. This
 * accounts for the field only: it does not validate, repair or prove ownership
 * of an account. Alphabetic account groups retain the strict structures above
 * so an appended person or party can never enter through this alternative. */
function neutralBankField(text: string): boolean {
  return bankIdentifier(text) || /^iban\s*:?\s+FR\d{13,32}$/i.test(text.trim());
}

const bankName = (text: string) => /^(?:banque|bank|caisse(?: d'| de )|credit)\b[\p{L} ' -]*(?:compte courant)?$/u.test(label(text));
function trackingUrl(text: string): boolean {
  if (!/^https?:\/\/[^\s<>]+$/i.test(text)) return false;
  try {
    const url = new URL(text);
    return !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

/** A recognised label owns one complete value, inline or on the next row. */
function fieldValidator(name: string): ((value: string) => boolean) | undefined {
  if (/^(?:tel(?:ephone)?(?: fixe| mobile)?)$/.test(name)) return phone;
  if (/^(?:e ?mail|email)$/.test(name)) return email;
  if (/^(?:votre contact|contact|sav|commande)$/.test(name)) return value => contactLine(`${name} : ${value}`);
  if (name === "moyen de reglement") return value => /^(?:virement bancaire(?: prelevement)?|prelevement)$/.test(label(value));
  if (name === "delai de reglement") return value => /^a \d+ jours$/.test(label(value));
  if (name === "date limite de reglement") return value => /^\d{2}[/.-]\d{2}[/.-]\d{4}$/.test(value);
  if (name === "numero de suivi") return value => /^(?=[A-Z0-9-]*\d)[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(value);
  if (name === "url de suivi") return trackingUrl;
  if (/^(?:banque|bank)$/.test(name)) return value => !nestedRole.test(headingText(value)) && bankName(value);
  if (/^(?:iban|bic|swift)$/.test(name)) return value => neutralBankField(`${name} : ${value}`);
  if (name === "rib") return value => /^\d{23}$/u.test(value);
  return undefined;
}
function consumeFields(lines: string[]): { rest: string[]; count: number } | null {
  const rest: string[] = [];
  let count = 0;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const colon = line.indexOf(":");
    const validate = fieldValidator(label(colon < 0 ? line : line.slice(0, colon)));
    if (!validate) { rest.push(line); continue; }
    const inline = colon < 0 ? "" : line.slice(colon + 1).trim();
    const value = inline || lines[++index];
    if (!value || (!inline && fieldValidator(label(value.split(":")[0]!))) || !validate(value)) return null;
    count++;
  }
  return { rest, count };
}

/** Every field and remaining literal row must be accounted for. Explicit
 * contacts need no bank context; unexplained names and roles still veto. */
export function neutralPayment(lines: string[]): boolean {
  if (settlementTerms(lines)) return true;
  if (lines.length === 4) {
    const certification = lines[0]!.match(/^Nos produits sont tous issus de l'agriculture biologique certifi[eé] par [\p{L} ]{1,64} FR BIO \d{2}\. Retrouvez notre certification sur (https?:\/\/[^\s<>]+)$/u);
    const bank = lines[2]!.match(/^(IBAN\s*:\s*[^\n]+?)\s+(?:-|\/)\s+(BIC\s*:\s*[A-Z\d]{8,11})$/u);
    if (certification && trackingUrl(certification[1]!)
      && /^modalites de paiement\s*:\s*virement bancaire ou cheque bancaire a \d{1,3} jours\.?$/u.test(headingText(lines[1]!))
      && bank && neutralBankField(bank[1]!) && neutralBankField(bank[2]!.replace(/\s*:\s*/u, ": "))
      && /^en cas de retard de paiement, indemnite forfaitaire pour frais de recouvrement\s*:\s*\d{1,3} euros$/u.test(headingText(lines[3]!))) return true;
  }
  const fields = consumeFields(lines);
  if (!fields || (!fields.count && !lines.some(line => /\b(?:banque|bank|iban|bic|reglement)\b/.test(label(line))))) return false;
  return fields.rest.every(line => {
    if (nestedRole.test(headingText(line)) && !contactLine(line)) return false;
    const value = label(line);
    return value === "notes" || neutralBankField(line) || bankName(line)
      || /^coordonnees bancaires societe\s*:$/.test(headingText(line))
      || /^(?:(?:objet si vous n'etes pas en mandat sepa )?attention changement de banque pour les virements|pour les prelevements vous n'avez rien a faire)$/.test(value)
      || contactLine(line);
  });
}

/** The whole standard settlement notice has no recipient or bank ownership
 * authority. Any appended identity or unexplained clause remains unsupported. */
function settlementTerms(lines: string[]): boolean {
  const source = lines.join(" ");
  if (/^Escompte pour règlement anticipé : \d+(?:[.,]\d+)?% En cas de retard de paiement, une pénalité égale à \d+ fois le taux d'intérêt légal sera exigible \(Décret \d{4}-\d+ du \d{1,2} [\p{L}]+ \d{4}\)\. Pour les professionnels, une indemnité minimum forfaitaire de \d+ euros pour frais de recouvrement sera exigible \(Décret \d{4}-\d+ du \d{1,2} [\p{L}]+ \d{4}\)\.$/u.test(source)) return true;
  const value = headingText(source).replace(/\s+/gu, " ");
  if (value.length > 1200) return false;
  const months = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
  const date = `(?<day>0?[1-9]|[12]\\d|3[01]) (?<month>${months.join("|")}) (?<year>(?:18|19|20)\\d{2})`;
  const article = "article [lrd]\\.\\s*\\d{1,4}-\\d{1,3} du code de commerce";
  // This separate complete form retains the order and both commerce-code
  // citations. Neither statutory amount supplies goods-price evidence.
  const match = new RegExp(`^escompte pour reglement anticipe : \\d+(?:[.,]\\d+)?\\s*% en cas de retard de paiement, une penalite egale a \\d+ fois le taux d'interet legal sera exigible \\(\\s*arrete du ${date} - ${article}\\s*\\)\\.? pour les professionnels, une indemnite (?:minimum )?forfaitaire de \\d+(?:[.,]\\d+)?\\s*(?:euros|€) pour frais de recouvrement sera exigible \\(\\s*${article}\\s*\\)\\.?$`, "u").exec(value);
  if (!match?.groups) return false;
  const day = Number(match.groups.day), month = months.indexOf(match.groups.month!), year = Number(match.groups.year);
  const calendar = new Date(Date.UTC(year, month, day));
  return calendar.getUTCFullYear() === year && calendar.getUTCMonth() === month && calendar.getUTCDate() === day;
}

export function shippingAddress(lines: string[], record: BuyerPostalIdentity): boolean {
  if (!shippingHeading.test(headingText(lines[0] ?? ""))) return false;
  const content = [...lines];
  content[0] = content[0]!.slice(headingText(content[0]!).match(shippingHeading)![0].length).trim();
  if (!content[0]) content.shift();
  return wholeBuyer(street(content[0] ?? "") ? [record.buyerNames[0]!, ...content] : content, record);
}

/** A standalone billing heading can end an issuer paragraph without a blank
 * line. Nested contact/shipping scopes and mixed rows cannot establish that
 * boundary. Keep the entire remaining block: a repeated unmarked seller name
 * inside it must not reopen a clean issuer scope or hide any legal conflict. */
function splitNativeBillingScope(block: string[]): string[][] {
  const boundary = block.findIndex(line => {
    const text = headingText(line);
    const heading = text.match(billingHeading);
    return heading?.[0] === text;
  });
  if (boundary <= 0) return [block];
  const prefix = block.slice(0, boundary);
  // Inspect every supported separator cell, retaining the prior unspaced pipe
  // guard. These cells only veto partitioning; original rows still own all IDs.
  if (prefix.flatMap(line => businessParts(line.split("|"))).some(cell => shippingHeading.test(headingText(cell))
    || billingHeading.test(headingText(cell))
    || /^(?:contact|votre contact|attention|a l'attention|attn)(?:\b|:)/.test(headingText(cell)))) return [block];
  return [prefix, block.slice(boundary)];
}

/** A closed product-attribute/history phrase is ancillary context, not a
 * billed percentage, party name or legal identifier. Consume every token. */
function productAttributeCaption(text: string): boolean {
  if (text.length > 120) return false;
  const producer = "(?:producteurs?|cultivateurs?|agriculteurs?|agriculture|produits?|artisans?|fabrication|production|producers?|growers?|products?|manufacturing)";
  const attribute = "(?:bio|biologiques?|local(?:e|es|s)?|locaux|naturel(?:le)?s?|organic|natural|artisanal(?:e|es|s)?|artisanaux)";
  const percentage = "(?:100|[1-9]?\\d)\\s*%";
  const history = "(?:depuis|since) (?:18|19|20)\\d{2}";
  const value = headingText(text).replace(/\s+/gu, " ");
  return new RegExp(`^${producer} (?:(?:${percentage} )?${attribute} ${history}|${percentage} ${attribute})$`, "u").test(value);
}

/** A brand caption cannot establish issuer identity. It is accounted for only
 * alongside the separate full name, postal and legal checks in issuerSupported. */
function issuerBrandPanel(panel: Panel, invoice: ExtractedInvoice, buyerNames: readonly string[]): boolean {
  const content = panel.lines.map(line => line.text);
  const caption = panel.lines.at(-1)!;
  const hasCaption = content.length >= 2 && ["issuer", "unknown"].includes(panel.roleHypothesis)
    && caption.tag === "other" && productAttributeCaption(caption.text)
    && !matchesBuyerName(caption.text, buyerNames);
  if (!content.length || content.length > 3 || content.some((line, index) =>
    !(hasCaption && index === content.length - 1) && !/^[\p{L} &'’.-]+$/u.test(line)
    || nestedRole.test(headingText(line)) || payment(line) || buyerNames.some(name => label(name) === label(line)))) return false;
  const words = (text: string) => label(text).replaceAll("&", " ").replace(/\s+/gu, " ").trim();
  // A known buyer phrase remains competing identity even when it is wrapped
  // across brand lines or appears inside an otherwise closed caption.
  const complete = ` ${words(content.join(" "))} `;
  if (buyerNames.some(name => {
    const known = words(name);
    return !!known && complete.includes(` ${known} `);
  })) return false;
  // Keep the entire caption in the observation. Only its separate whole native
  // brand can bind this panel; caption attributes/years never supply proof.
  const brand = words((hasCaption ? content.slice(0, -1) : content).join(" "));
  if (brand.split(" ").length < 2) return false;
  // Read the complete literal native company heading. Only its whole business
  // name (legal-form formatting aside) or its explicitly separated trade name
  // can account for a caption. A personal/company substring is never enough.
  return (invoice.sourceContext?.nativePages ?? []).some(page => {
    if (hasCaption && page.page !== panel.page) return false;
    const source = rows(page.text);
    for (let end = 1; end <= Math.min(source.length, 3); end++) {
      const heading = source.slice(0, end).join(" ");
      if (label(heading) !== label(invoice.seller.name!.value)) continue;
      const business = heading.replace(/^(?:SARL|SASU?|EURL|SA|GAEC|EARL)\s+/iu, "");
      const trade = heading.match(/\s+-\s+([^\n]+)$/u)?.[1];
      if (words(business) === brand || trade && words(trade) === brand) return true;
    }
    return false;
  });
}

/** These are exact fields from a fully validated native customer form, never
 * a new identity interpretation or a way to discard a neighbouring name. */
function nativeCustomerMetadataPanel(panel: Panel, invoice: ExtractedInvoice): boolean {
  const page = invoice.sourceContext?.nativePages.find(page => page.page === panel.page);
  if (!page || !invoiceCustomerBox(page.text, invoice.number!.value, invoice.date?.value)) return false;
  const source = rows(page.text), start = source.findIndex(line => /^num[eé]ro$/iu.test(line));
  const cells = (line: string) => line.split("|").map(value => value.trim());
  const allowed = [source[start]!, source[start + 1]!, cells(source[start + 2]!)[0]!, source[start + 4]!,
    ...cells(source[start + 6]!).slice(0, 3), ...cells(source[start + 7]!),
    cells(source[start + 8]!).join(" "), source[start + 9]!, source[start + 10]!].map(label);
  const legal = cells(source[start + 8]!);
  if (!panel.lines.length) return false;
  for (let index = 0; index < panel.lines.length; index++) {
    const line = label(panel.lines[index]!.text);
    if (allowed.includes(line)) continue;
    // Separate visual lines may serialize the same adjacent native legal
    // cells. Bind the entire own label/value pair; neither cell stands alone.
    if (legal.length === 2 && line === label(legal[0]!) && index + 1 < panel.lines.length
      && panel.lines[index + 1]!.text.normalize("NFKC").trim().toUpperCase()
        === legal[1]!.normalize("NFKC").trim().toUpperCase()) { index++; continue; }
    return false;
  }
  return true;
}

/** A complete verified customer form can account for its own payment table.
 * Match every literal dated cell and the whole ordered column headings; this
 * ancillary metadata establishes no party identity or financial value. */
function nativeCustomerSchedulePanel(panel: Panel, invoice: ExtractedInvoice): boolean {
  const page = invoice.sourceContext?.nativePages.find(page => page.page === panel.page);
  const box = page && invoiceCustomerBox(page.text, invoice.number!.value, invoice.date?.value);
  if (!box) return false;
  const source = box.suffix, starts = source.flatMap((line, index) => label(line) === "recapitulatif des echeances" ? [index] : []);
  if (starts.length !== 1) return false;
  const start = starts[0]!, cells = (line: string) => line.split("|").map(value => value.trim());
  if (label(source[start + 1] ?? "") !== "montant de"
    || cells(source[start + 2] ?? "").map(label).join("|") !== "date d'echeance|mode de paiement|solde du"
    || label(source[start + 3] ?? "") !== "l'echeance") return false;
  const headings = cells(source[start + 2]!);
  const expected = [source[start]!, headings[0]!, headings[1]!, `${source[start + 1]} ${source[start + 3]}`, headings[2]!];
  let index = start + 4;
  for (; index < source.length; index++) {
    const fields = cells(source[index]!);
    if (fields.length !== 4 || !/^\d{2}\/\d{2}\/\d{4}$/u.test(fields[0]!)) break;
    expected.push(...fields);
  }
  const literal = (value: string) => value.normalize("NFKC").toLocaleLowerCase("fr").replace(/\s+/gu, " ").trim();
  if (index <= start + 4 || panel.lines.length < expected.length
    || !panel.lines.slice(0, expected.length).every((line, index) => index < 5 ? label(line.text) === label(expected[index]!)
      : literal(line.text) === literal(expected[index]!))) return false;
  // A single observed panel may contain both complete neighbouring blocks.
  // Keep every schedule cell and require the entire remainder to be a closed
  // settlement notice; neither block can supply party or goods-price proof.
  const remainder = panel.lines.slice(expected.length).map(line => line.text);
  return !remainder.length || settlementTerms(remainder);
}

/** A counter inside a whole legal footer is metadata only when its complete
 * literal row and invoice-relative position match that same native page. */
function nativeIssuerPageCounter(text: string, page: number, invoice: ExtractedInvoice): boolean {
  const counter = text.trim().match(/^(?:Page\s*)?(\d+)\s*(?:\/|sur|of)\s*(\d+)$/iu);
  if (!counter || Number(counter[1]) !== invoice.pages.indexOf(page) + 1 || Number(counter[2]) !== invoice.pages.length) return false;
  return Boolean(invoice.sourceContext?.exclusivePages.includes(page)
    && invoice.sourceContext.nativePages.some(native => native.page === page && rows(native.text).some(line => label(line) === label(text))));
}

function issuerSupported(panels: Panel[], invoice: ExtractedInvoice, buyerNames: readonly string[], nativeIssuerRows?: string[]): boolean {
  const name = label(invoice.seller.name!.value);
  const named = (line: string) => issuerName(line, name);
  const lines = panels.flatMap(panel => panel.lines.map(line => line.text));
  const metadata = (line: string) => neutralInvoiceMetadata(line, invoice);
  const wrappedNames = new Set<string>();
  for (const panel of panels) {
    const content = panel.lines.map(line => line.text);
    for (let end = 2; end <= Math.min(content.length, 4); end++) {
      const header = content.slice(0, end);
      if (label(header.join(" ")) !== name || header.some(line => payment(line) || metadata(line)
        || nestedRole.test(headingText(line)) || buyerNames.some(buyer => label(buyer) === label(line)))) continue;
      header.forEach(line => wrappedNames.add(label(line)));
      break;
    }
  }
  if (!wrappedNames.size && !lines.some(line => named(line) && !payment(line) && !metadata(line))) return false;
  // A mixed row must not gain acceptance by splitting a metadata field from
  // an appended name, role or even a compatible actual legal field.
  if (lines.some(line => businessParts([line]).some(part => metadataHeading.test(part.trim())) && !metadata(line))) return false;
  // The complete native issuer scope remains authoritative even when the
  // financial observation omitted its optional address. A conflicting image
  // street/locality must not borrow the native address to become admissible.
  const currentPostal = nativeIssuerRows ? issuerPostalRows(nativeIssuerRows).filter(line => street(line) || locality(line) || label(line) === "france")
    : invoice.seller.address ? issuerPostalRows(rows(invoice.seller.address.value)) : [];
  if (nativeIssuerRows && invoice.seller.address) {
    for (let index = 0; index + 1 < nativeIssuerRows.length; index++) {
      const pair = nativeIssuerRows.slice(index, index + 2);
      if (locality(pair[1]!) && postalValue(pair.join(" ")) === postalValue(invoice.seller.address.value)) {
        currentPostal.splice(0, currentPostal.length, ...pair); break;
      }
    }
  }
  const address = nativeIssuerRows ? currentPostal.join(" ") : invoice.seller.address?.value;
  const boundAddress = new Set<string>();
  if (address) for (const panel of panels) {
    const content = panel.lines.map(line => line.text);
    for (let start = 0; start < content.length; start++) for (let end = start + 1; end <= Math.min(content.length, start + 5); end++) {
      const group = content.slice(start, end);
      if (postalValue(group.join(" ")) === postalValue(address) && group.some(locality)
        && group.some(line => !locality(line) && label(line) !== "france")
        && !group.some(line => nestedRole.test(headingText(line)) || payment(line))) group.forEach(line => boundAddress.add(label(line)));
    }
  }
  const addressLine = (line: string) => (street(line) || locality(line)) && (!currentPostal.length
    || issuerPostalRows([line]).every(part => currentPostal.some(expected => postalValue(part) === postalValue(expected))));
  const businessLine = (line: string) => named(line) || wrappedNames.has(label(line)) || boundAddress.has(label(line)) || addressLine(line)
    || contactLine(line) || /^tel\.? portable\s*:$/.test(headingText(line)) || legalClause(line) || issuerLegalLine(line, invoice) || metadata(line) || /^(?:france|www\.[a-z0-9.-]+|https?:\/\/\S+)$/.test(label(line));
  const supportedBusinessLine = (line: string) => businessLine(line)
    || Boolean(nativeIssuerRows?.some(source => label(source) === label(line)));
  const postal = issuerPostalRows(businessParts(lines));
  // A legal identity plus repeated full postal context can bind its abbreviated
  // brand header. Only one sentence-case caption is permitted before its address;
  // known buyer names and printed competing roles remain vetoes.
  const branded = (panel: Panel) => {
    const content = panel.lines.map(line => line.text);
    const brand = label(content[0] ?? "");
    if (!brand || !name.startsWith(`${brand} `) || content.some(line =>
      buyerNames.some(buyerName => label(line) === label(buyerName)) || (nestedRole.test(headingText(line)) && !contactLine(line)))) return false;
    if (!currentPostal.length || !currentPostal.every(part => issuerPostalRows(content).some(line => postalValue(part) === postalValue(line)))) return false;
    return content.slice(1).every((line, index) => {
      if (businessParts([line]).every(supportedBusinessLine)) return true;
      if (index !== 0 || !/^(?:Le|La|Les|Un|Une|Votre) [\p{Ll} '’-]+$/u.test(line)) return false;
      return true;
    });
  };
  if (!panels.every(panel => panel.lines.every(line => nativeIssuerPageCounter(line.text, panel.page, invoice)
    || businessParts([line.text]).every(supportedBusinessLine)) || branded(panel) || issuerBrandPanel(panel, invoice, buyerNames))) return false;
  const nativeNamedBlocks = nativeIssuerRows ? [nativeIssuerRows] : (invoice.sourceContext?.nativePages ?? []).flatMap(page => page.text.split(/\n\s*\n/)
    .flatMap(text => splitNativeBillingScope(rows(text))).filter(block => block.some(named)));
  // Positive native support is narrower than source contradiction checking.
  const nativeBusiness = nativeNamedBlocks.filter(block => businessParts(block).every(supportedBusinessLine) && !block.some(payment)).flat();
  const context = [...postal, ...issuerPostalRows(businessParts(nativeBusiness))];
  if ((!context.some(street) && !boundAddress.size) || !context.some(locality)) return false;
  if (!boundAddress.size && !currentPostal.every(line => context.some(source => postalValue(source) === postalValue(line)))) return false;
  const ids = legalIds([...lines, ...nativeNamedBlocks.flat()].filter(line => !metadata(line)).join("\n"));
  if (["vat", "siret", "siren"].some(kind => new Set(ids.filter(id => id.kind === kind).map(id => id.value)).size > 1)) return false;
  const tax = taxValue(invoice.seller.taxId?.value ?? "");
  // Untyped current taxId must first match a complete labelled observation.
  // With no complete IDs, the independent full name/postal fallback still applies.
  if (ids.length && !ids.some(id => id.value === tax)) return false;
  if (new Set(ids.map(id => id.kind)).size > 1) {
    const businessNumbers = ids.map(id => id.kind === "vat"
      ? (/^FR[A-Z0-9]{2}\d{9}$/.test(id.value) ? id.value.slice(-9) : null)
      : id.value.slice(0, 9));
    if (businessNumbers.includes(null) || new Set(businessNumbers).size > 1) return false;
  }
  return true;
}

type InterleavedHeader = { end: number; metadata: string[]; pairedMetadata?: string[]; brand?: string; buyerIds: BuyerLegalIdentifier[] };

/** A single-page labelled layout interleaves complete issuer fields with the
 * recipient's own postal/legal cells. Consume the whole ordered header; no
 * convenient legal line is removed from an otherwise unrecognized scope. */
function nativeLabelledPartyHeader(invoice: ExtractedInvoice, record: BuyerPostalIdentity) {
  const context = invoice.sourceContext;
  if (invoice.pages.length !== 1 || context?.nativePages.length !== 1 || context.exclusivePages.length !== 1
    || context.exclusivePages[0] !== invoice.pages[0] || context.nativePages[0]!.page !== invoice.pages[0]) return null;
  const page = context.nativePages[0]!;
  if (page.text.length > 8192) return null;
  const source = rows(page.text);
  const c = (i: number) => source[i] ?? "";
  if (!/^Page 1 \/ 1$/iu.test(c(0)) || !invoiceFramesAgree(c(1), invoice.number!.value, true, invoice.date?.value)
    || !/^FACTURE N[°o.] /iu.test(c(1)) || !issuerName(c(2), label(invoice.seller.name!.value))
    || postalValue(`${c(3)} ${c(4)}`) !== postalValue(invoice.seller.address?.value ?? "")
    || !locality(c(4)) || /[:|;]/u.test(c(3)) || nestedRole.test(headingText(c(3))) || payment(c(3))
    || label(c(5)) !== "facture a" || !/^Tel\s*:/iu.test(c(6)) || !contactLine(c(6))
    || !/^Fax\s*:/iu.test(c(8)) || !contactLine(c(8)) || !/^Email\s*:/iu.test(c(10)) || !contactLine(c(10))
    || !/^N[°o.]?\s*SIRET\s*:\s*[\d ]+$/iu.test(c(12)) || !issuerLegalLine(c(12), invoice) || !/^TVA\s*:\s*FR[A-Z\d]{2}\d{9}$/iu.test(c(14))
    || taxValue(c(14).slice(c(14).indexOf(":") + 1)) !== taxValue(invoice.seller.taxId?.value ?? "")
    || label(c(16)) !== "livre a"
    || c(21) !== "NB | POIDS | NB DE | PRIX | C MONTANT" || c(22) !== "DESIGNATION DE L'ARTICLE"
    || c(23) !== "COLIS | NET | PIECES | UNITE | UNITAIRE | T | HT") return null;
  const buyer = wholeBuyerFields([c(5), c(7), c(9), c(11), c(13), c(15)], record, false, invoice.buyer.name?.value);
  const shipping = wholeBuyerFields(source.slice(16, 21), record, true, invoice.buyer.name?.value);
  const ancillary = labelledAncillaryBlocks(source, invoice);
  if (buyer === null || shipping === null || !buyerLegalField(c(15)) || !ancillary) return null;
  return { issuerRows: [c(2), c(3), c(4), c(6), c(8), c(10), c(12), c(14)],
    buyerIds: [...buyer, ...shipping], ends: new Map([[page.page, page.text.split(/\r?\n/u).findIndex(line => line.trim() === c(23)) + 1]]),
    labelled: { buyerVat: c(15), ancillary, goods: source.slice(24, source.findIndex(line => /^Mode de règlement :/iu.test(line))), page: page.page } };
}

/** The whole intervening native table is consumed before any party scopes are
 * sliced away. Matching observations account for complete printed rows; rawText
 * and arbitrary source equality never make an unexplained row neutral. */
function labelledGoodsSupported(invoice: ExtractedInvoice, source: string[]): boolean {
  if (source.length < 4 || (source.length - 2) % 2 !== 0
    || source.at(-1) !== "C: colis / P: pièce / K: kilo / Pa: palette") return false;
  const delivery = source[0]!.match(/^BL n° \d+ Exp\. le (\d{2}\/\d{2}\/\d{4}) Client [A-Z\d_-]{1,40} Transporteur Non renseigné Départ$/u);
  const date = delivery?.[1];
  if (!date || !invoiceDateField(`Date : ${date}`, `${date.slice(6)}-${date.slice(3, 5)}-${date.slice(0, 2)}`)) return false;
  const products = invoice.lines.filter(line => line.kind === "product");
  if (!products.length || products.length !== invoice.lines.length || invoice.charges.length) return false;
  const decimal = (value: string) => /^-?\d+(?:[.,]\d+)?$/u.test(value) ? new D(value.replace(",", ".")) : null;
  const amount = (cell: string, observed?: string | null) => {
    if (cell === "") return observed == null;
    const actual = decimal(cell), expected = observed == null ? null : decimal(observed);
    return actual !== null && expected !== null && actual.eq(expected);
  };
  const count = (cell: string) => cell === "" || /^\d+(?:[.,]\d+)?$/u.test(cell);
  const used = new Set<number>();
  for (let index = 1; index < source.length - 1; index += 2) {
    // Do not filter empty cells: a blank carton/piece cell cannot move the own
    // billed weight, unit, rate or net amount into a neighbouring column.
    const cells = source[index]!.split("|").map(cell => cell.trim());
    const certificate = source[index + 1]!;
    if (cells.length !== 7 || !count(cells[1]!) || !count(cells[3]!) || cells[4] !== "K"
      || nestedRole.test(headingText(cells[0]!)) || payment(cells[0]!)
      // As in the native customer body, a legal-labelled field is not goods
      // merely because a model repeats it as a description. Keep malformed,
      // own and foreign identifiers, including appended whole fields, held.
      || /(?:^|[^\p{L}\p{N}_])(?:n[°.]|no(?=\s|:|$)|(?:tva|vat|siret|siren|rcs|ape|uti)\b)/u.test(headingText(cells[0]!))
      || /\b(?:factoring|affacturage|debiteur|debtor)\b/u.test(label(cells[0]!))
      || !/^Certifié GLOBALG\.A\.P\. GGN : \d{13} \/ Exploitation certifiée HVE niveau [123]$/u.test(certificate)) return false;
    const rate = cells[5] === "" ? "" : cells[5]!.match(/^(-?\d+(?:[.,]\d+)?) \d+$/u)?.[1];
    if (rate === undefined) return false;
    const candidate = products.findIndex((product, position) => !used.has(position)
      && literalAncillary(product.description.value) === literalAncillary(cells[0]!)
      && product.quantityUnit?.value === "kg" && !product.discounts.length
      && amount(cells[2]!, product.quantity?.value) && amount(rate, product.unitPrice?.value)
      && amount(cells[6]!, product.netAmount?.value));
    if (candidate < 0) return false;
    used.add(candidate);
  }
  // The native K/POIDS cells corroborate an already observed kg quantity.
  // No quantity, unit, pack factor or price is derived or assigned here.
  return used.size === products.length;
}

/** Ancillary evidence from the validated labelled layout has no party or
 * price authority. Preserve every literal clause and every interleaved total. */
function labelledAncillaryPanel(panel: Panel, header: NonNullable<ReturnType<typeof nativeLabelledPartyHeader>>): boolean {
  if (panel.page !== header.labelled.page) return false;
  const content = panel.lines.map(line => line.text);
  const known = [[header.labelled.buyerVat], [header.issuerRows[0]!.replace(/^(?:SASU?|SARL|EURL|SA)\s+/iu, "")], ...header.labelled.ancillary];
  return content.length > 0 && known.some(lines => literalAncillary(content.join(" ")) === literalAncillary(lines.join(" ")));
}
const literalAncillary = (text: string) => text.normalize("NFKC").replace(/[’‘]/gu, "'").replace(/\s+/gu, " ").trim().toLocaleLowerCase("fr");

function labelledAncillaryBlocks(source: string[], invoice: ExtractedInvoice): string[][] | null {
  const starts = source.flatMap((line, index) => /^Mode de règlement :/iu.test(line) ? [index] : []);
  if (starts.length !== 1) return null;
  const start = starts[0]!, block = source.slice(start, start + 14);
  const numeric = "[-+]?\\d+(?:[.,]\\d+)?";
  const patterns = [
    /^Mode de règlement : VIREMENT \d+J DECADE \/ DATE LIVRAISON$/iu,
    new RegExp(`^TOTAL COLIS \\| \\d+ \\| TOTAL MONTANT BRUT \\| ${numeric} EUR$`, "u"),
    new RegExp(`^Date d'échéance : \\| \\d{2}/\\d{2}/\\d{4} \\| TOTAL POIDS NET \\| ${numeric} \\| TOTAL REMISE PIED ${numeric}% \\| ${numeric} EUR$`, "u"),
    /^DETAIL TVA \| Base$/u, /^CC [\p{L} '’-]+$/u,
    new RegExp(`^COMMISSION ${numeric}% \\| ${numeric} \\| ${numeric} EUR$`, "u"),
    /^BASE \| % \| TVA$/u, /^RIB : \d{23}$/u,
    new RegExp(`^${numeric} \\| ${numeric}% \\| ${numeric} \\| TOTAL HT$`, "u"),
    new RegExp(`^${numeric} EUR$`, "u"), /^IBAN : [A-Z]{2}\d{2}(?: ?[A-Z\d]){11,30}$/u,
    new RegExp(`^TOTAL TVA \\| ${numeric} EUR$`, "u"),
    new RegExp(`^SWIFT : [A-Z\\d]{8}(?:[A-Z\\d]{3})? \\| TOTAL CONSIGNE \\| ${numeric} EUR$`, "u"),
    new RegExp(`^NET A PAYER \\| ${numeric} EUR$`, "u"),
  ];
  if (block.length !== patterns.length || block.some((line, index) => !patterns[index]!.test(line))) return null;
  if (nestedRole.test(headingText(block[4]!)) || /\b(?:factoring|affacturage|debiteur|debtor)\b/u.test(label(block[4]!))) return null;
  const paymentRows = [block[0]!, `Date d'échéance : ${block[2]!.split("|")[1]!.trim()}`, block[4]!, block[7]!, block[10]!, block[12]!.split("|")[0]!.trim()];
  const footer = source.slice(start + 14), text = literalAncillary(footer.join(" "));
  // Closed complete statutory/packaging notice. The final certification must
  // name the already proven issuer, never a new or conflicting party.
  const certificate = footer.at(-1)?.match(/^La (.+) est certifiée GLOBALG\.A\.P\. COC (\d{13})$/iu);
  if (!certificate || label(certificate[1]!) !== label(invoice.seller.name!.value)) return null;
  const notice = literalAncillary(footer.slice(0, -1).join(" "));
  const closed = /^conditions generales de vente : conformément aux dispositions de la loi n°\d+-\d+ du \d{1,2}-\d{1,2}-\d{2,4}, les marchandises vendues demeurent propriété du vendeur jusqu'au paiement intégral du prix\. en cas de retard de paiement, des pénalités seront calculées sur la base de \d+ fois le taux d'intérêt légal \(c\.com\. art l \d+-\d+, al\.\d+ modifié par la loi du \d{1,2}-\d{1,2}-\d{4}\)\. versement d'une indemnité de \d+(?:[.,]\d+)?€ pour frais de recouvrement \(loi \d+-\d+ du \d{1,2}-\d{1,2}-\d{4}\)\. pas d'escompte\. tous les litiges sont exclusivement du ressort du tribunal de commerce de (?<court>[\p{L} '-]{1,80})\. en application de l'accord interprofessionnel interfel du \d{1,2} [\p{L}]+ \d{4}, l'utilisation des palettes autres que celles visées à l'article iv de cet accord sera facturé au client selon les modalités suivantes : \d+(?:[.,]\d+)? €\/palette\.$/u;
  const match = closed.exec(notice), court = match?.groups?.court;
  return text.length <= 2000 && court && !nestedRole.test(headingText(court)) && !payment(court)
    && !/\b(?:factoring|affacturage|debiteur|debtor)\b/u.test(label(court)) ? [paymentRows, footer] : null;
}

/** The complete two-column header owns every issuer/recipient cell. Derive
 * scopes from those native rows only; the original source stays unchanged. */
function nativePairedPartyHeaders(invoice: ExtractedInvoice, record: BuyerPostalIdentity): {
  issuerRows: string[]; buyerIds: BuyerLegalIdentifier[]; ends: Map<number, number>;
  labelled?: { buyerVat: string; ancillary: string[][]; goods: string[]; page: number };
} | null {
  const labelled = nativeLabelledPartyHeader(invoice, record);
  if (labelled) return labelled;
  const context = invoice.sourceContext;
  if (!context || context.nativePages.length !== invoice.pages.length || !unique(invoice.pages)
    || !unique(context.nativePages.map(page => page.page)) || context.exclusivePages.length !== invoice.pages.length) return null;
  const ends = new Map<number, number>(), buyerIds: BuyerLegalIdentifier[] = [];
  let issuerRows: string[] | undefined;
  for (const page of context.nativePages) {
    const position = invoice.pages.indexOf(page.page);
    if (position < 0 || !context.exclusivePages.includes(page.page) || page.text.length > 8192) return null;
    const joined = nativeJoinedInvoiceHeader(page.text, invoice.number!.value, invoice.date?.value);
    const source = page.text.split(/\r?\n/u).map(line => line.trim());
    if (!joined || joined.startLine !== 13 || joined.ordinal !== position + 1
      || label(source[joined.endLine] ?? "") !== "designation | quantite | pu ht | montant ht | tx") return null;
    const cells = source.slice(0, 13).map(row => row.split("|").map(cell => cell.trim()));
    if (cells.some((row, index) => row.length !== ([4, 6, 7, 8, 9, 10].includes(index) ? 2 : 1))) return null;
    const c = (row: number, column = 0) => cells[row]![column]!;
    const vat = c(9).match(/^TVA\s*:\s*(FR[A-Z\d]{2}\d{9})$/iu)?.[1];
    const siret = c(8).match(/^SIRET\s*:\s*([\d ]+)$/iu)?.[1];
    const rcs = c(10).match(/^RCS\s*:\s*(\d(?: *\d){8})\s+R\.C\.S\.\s+[\p{L} '’-]+$/iu)?.[1];
    const recipient = [c(6, 1), c(7, 1), c(9, 1), c(10, 1)];
    const fields = wholeBuyerFields(recipient, record, false, invoice.buyer.name?.value);
    if (!issuerName(c(0), label(invoice.seller.name!.value)) && !issuerName(c(2), label(invoice.seller.name!.value))
      || !/^(?:SARL|SASU?|EURL|SA) au capital social de \d[\d ,.]*\s*€$/iu.test(c(1))
      || !/^(?:SARL|SASU?|EURL|SA) [\p{L}\d &'’.-]+$/u.test(c(2)) || nestedRole.test(headingText(c(2)))
      || !street(c(3)) || !/^\d{5}$/u.test(c(4)) || !locality(`${c(4)} ${c(4, 1)}`)
      || !contactLine(c(5)) || !/^e-mail\s*:/iu.test(c(6)) || !contactLine(c(6))
      || !/^Site\s*:\s*(?:www\.)[a-z\d.-]+\.[a-z]{2,}\/?$/iu.test(c(7))
      || !siret || taxValue(siret).length !== 14 || !/^APE\s*:\s*\d{4}[A-Z]$/iu.test(c(8, 1))
      || !vat || taxValue(vat) !== taxValue(invoice.seller.taxId?.value ?? "")
      || taxValue(siret).slice(0, 9) !== taxValue(vat).slice(-9)
      || !rcs || taxValue(rcs) !== taxValue(siret).slice(0, 9)
      || !/^ACCISE\s*:\s*FR[A-Z\d]+\s+-\s+EORI\s*:\s*FR[A-Z\d]+$/iu.test(c(11))
      || !/^FDA\s*:\s*\d+\s+-\s+REX\s*:\s*FRREX[A-Z\d]+$/iu.test(c(12)) || fields === null) return null;
    const left = [c(0), c(1), c(2), c(3), `${c(4)} ${c(4, 1)}`, c(5), c(6), c(7),
      `${c(8)} ${c(8, 1)}`, c(9), c(10), c(11), c(12)];
    if (issuerRows && (issuerRows.length !== left.length || issuerRows.some((row, index) => label(row) !== label(left[index]!)))) return null;
    issuerRows = left; buyerIds.push(...fields); ends.set(page.page, joined.endLine + 1);
  }
  return issuerRows ? { issuerRows, buyerIds, ends } : null;
}

/** Whole source-bound ancillary blocks can account for their literal visual
 * columns. They supply no party or price evidence; the legal account holder
 * must already be the independently validated issuer. */
function nativePairedAncillaryPanel(panel: Panel, invoice: ExtractedInvoice, issuerRows?: string[]): boolean {
  if (!issuerRows) return false;
  if (pairedPartyMetadata(panel, invoice, issuerRows)) return true;
  const native = invoice.sourceContext?.nativePages.find(page => page.page === panel.page);
  if (!native) return false;
  const lines = panel.lines.map(line => line.text);
  // Visual wrapping may differ, but every literal clause must survive in order.
  const same = (known: string[]) => lines.length > 0 && label(known.join(" ")) === label(lines.join(" "));
  const coupon = nativePaymentCoupon(native.text.normalize("NFKC").replace(/\r\n/gu, "\n"), invoice.number!.value, invoice.date?.value);
  if (coupon && (same(coupon.terms) || same(coupon.coupon))) return true;
  const source = native.text.split(/\r?\n/u).map(line => line.trim());
  const starts = source.flatMap((line, index) => /^1 échéance\(s\) 1\)/u.test(line) ? [index] : []);
  if (starts.length !== 1) return false;
  const start = starts[0]!, joined = nativeJoinedInvoiceHeader(native.text, invoice.number!.value, invoice.date?.value);
  const due = source[start]!.match(/^1 échéance\(s\) 1\) (\d{2}\/\d{2}\/\d{2})\s*\|\s*(\d+(?:[.,]\d{2})?) Virement$/u);
  const bank = source[start + 1]?.match(/^Notre (IBAN\s*:\s*[^\n]+?)\s*(BIC\s*:\s*[A-Z\d]{8,11})$/u);
  const holder = source[start + 2]?.match(/^Domiciliation\s*:\s*[\p{L}\d &'’.-]{1,80} Titulaire du compte\s*:\s*([^\n|:;]+)$/u);
  if (!joined || !due || due[1] !== `${joined.dueDate.slice(0, 6)}${joined.dueDate.slice(-2)}`
    || !invoice.totals.gross || !new D(due[2]!.replace(",", ".")).eq(invoice.totals.gross.value)
    || !bank || !neutralBankField(bank[1]!) || !neutralBankField(bank[2]!)
    || !holder || label(holder[1]!) !== label(issuerRows[2]!)) return false;
  const settlement = source[start]!.replace("|", " ");
  const bankHeading = source[start + 1]!;
  const accounts = [[bankHeading, source[start + 2]!],
    [bankHeading.replace(/^Notre IBAN/u, "Note IBAN"), source[start + 2]!]];
  // The single native row already binds the full due date, amount and issuer
  // account. Its enumeration and neutral bank heading supply no party proof;
  // every account identifier, domiciliation and holder remains source-exact.
  return accounts.some(account => same([settlement, ...account])
    || same([settlement.replace(/^1 échéance\(s\) 1\) /u, "1 échéance(s) "), ...account]));
}

/** Consume a complete bounded source layout, not a selection of convenient
 * cells. The visual issuer is independently checked before this is used.
 * Source text and every later recipient scope remain unchanged. */
function nativeInterleavedHeader(invoice: ExtractedInvoice, record: BuyerPostalIdentity, issuers: Panel[]): InterleavedHeader | null {
  const context = invoice.sourceContext;
  if (!context || !invoice.pages.length || context.exclusivePages.length !== invoice.pages.length
    || context.nativePages.length !== invoice.pages.length || !unique(invoice.pages)
    || !unique(context.nativePages.map(page => page.page))
    || context.nativePages.some((page, index) => page.page !== invoice.pages[index]
      || !context.exclusivePages.includes(page.page) || page.text.length > 8192)) return null;
  const source = context.nativePages[0]!.text.split(/\r?\n/u).map(line => line.trim());
  const cells = (line: string) => line.split("|").map(value => value.trim());
  const sameIssuer = (lines: string[]) => issuers.some(panel => panel.lines.length === lines.length
    && panel.lines.every((line, index) => label(line.text) === label(lines[index]!)));
  const validDate = (value: string) => /^\d{2}\/\d{2}\/\d{4}$/u.test(value)
    && invoiceDateField(`Date : ${value}`, `${value.slice(6)}-${value.slice(3, 5)}-${value.slice(0, 2)}`);
  const table = (line: string) => /^(?:code \| description \| qte \| p u ht \| montant ht \| tva \| % rem|ref \| designation \| bio \| prix ht \| quantite \| montant € ht tva)$/u.test(label(line));
  const start = source.findIndex(line => label(line) === "numero");
  if (start > 0 && start <= 12 && source.length > start + 10 && sameIssuer(source.slice(0, start))) {
    const deliveryPresent = !table(source[start + 10]!);
    const tableIndex = start + (deliveryPresent ? 11 : 10);
    if (tableIndex >= source.length) return null;
    const header = source.slice(start, tableIndex);
    const datePostal = cells(header[5]!), controls = cells(header[8]!);
    const vat = buyerLegalField(header[9]!);
    const buyerIds = wholeBuyerFields([header[1]!, header[4]!, datePostal[1] ?? "", ...(vat ? [header[9]!] : [])], record);
    if (label(header[2]!) !== "facture" || !invoiceFramesAgree(`Facture ${header[3]}`, invoice.number!.value, true, invoice.date?.value)
      || datePostal.length !== 2 || !invoiceDateField(datePostal[0]!, invoice.date?.value) || !email(header[6]!)
      || label(header[7]!) !== "code client | date d'echeance | mode de reglement" || controls.length !== 3
      || !/^[a-z\d][a-z\d._/-]{0,63}$/iu.test(controls[0]!) || !validDate(controls[1]!)
      || !/^(?:cheque|virement)$/u.test(label(controls[2]!)) || buyerIds === null
      || (!vat && (!/^n[°o]\s*de tva intracom\s*:\s*$/iu.test(header[9]!) || invoice.buyer.taxId))
      || deliveryPresent && (!/^date de livraison\s*:\s*\d{2}\/\d{2}\/\d{4}$/u.test(headingText(header[10]!))
        || !validDate(header[10]!.slice(header[10]!.indexOf(":") + 1).trim())) || !table(source[tableIndex]!)) return null;
    return { end: tableIndex, buyerIds, metadata: [header[0]!, header[2]!, header[3]!, datePostal[0]!, header[7]!, ...cells(header[7]!), ...controls,
      header[9]!, ...(deliveryPresent ? [header[10]!] : [])], pairedMetadata: [`Numéro : ${header[3]}`, `Code client : ${controls[0]}`,
      `Date d'échéance : ${controls[1]}`, `Mode de règlement : ${controls[2]}`] };
  }
  if (source.length < 14 || !table(source[13]!)) return null;
  const names = cells(source[1]!), localities = cells(source[5]!), terms = cells(source[11]!);
  const running = source[0]!.match(/^([^\n]+) - (\d{2}\/\d{2}\/\d{4}) - FC_([\p{L}\d/_.-]+)$/u);
  const issuer = [names[0] ?? "", source[2]!, source[4]!, localities[0] ?? "", source[6]!, source[7]!];
  const buyerIds = wholeBuyerFields([names[1] ?? "", source[3]!, localities[1] ?? ""], record);
  const months = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
  const month = invoice.date?.value && Number(invoice.date.value.slice(5, 7));
  const due = headingText(terms[0] ?? "").match(/^echeance\s*:\s*(\d{2}\/\d{2}\/\d{4})$/u);
  // The typed supplier heading and full postal block must be the same whole
  // visual issuer, including both trade and legal names.
  if (names.length !== 2 || localities.length !== 2 || !sameIssuer(issuer)
    || label(issuer.slice(0, 2).join(" ")) !== label(invoice.seller.name!.value) || buyerIds === null
    || !running || label(running[1]!) !== label(names[1]!) || label(running[3]!) !== label(invoice.number!.value)
    || !invoiceDateField(`Date : ${running[2]}`, invoice.date?.value)
    || !invoiceFramesAgree(source[8]!, invoice.number!.value, true, invoice.date?.value) || !invoiceDateField(source[9]!, invoice.date?.value)
    || !month || label(source[10]!) !== `facture ${months[month - 1]} ${invoice.date!.value.slice(0, 4)}`
    || terms.length !== 2 || !due || !validDate(due[1]!) || label(terms[1]!) !== "envoie des factures par courrier"
    || !/^bon de livraison concerne\s*:\s*n[°o]\s*\d{1,32}$/u.test(headingText(source[12]!))) return null;
  return { end: 13, buyerIds, brand: names[0], metadata: [source[0]!, source[8]!, source[9]!, source[10]!, ...terms, source[12]!] };
}

/** Only complete known rows partition the native financial remainder. A raw
 * quote, a coincident number, or a person-like spelling never proves row role. */
function nativeInterleavedRemainder(invoice: ExtractedInvoice, header: InterleavedHeader, issuers: Panel[], ancillary: Panel[]): boolean {
  const pages = invoice.sourceContext!.nativePages;
  const sources: string[][] = [];
  for (const [index, page] of pages.entries()) {
    const lines = rows(page.text);
    if (pages.length > 1) {
      const counters = lines.filter(line => /^(?:page\s*)?\d+\s*(?:\/|sur|of)\s*\d+$/iu.test(line));
      if (counters.length !== 1 || !new RegExp(`^(?:page\\s*)?${index + 1}\\s*(?:/|sur|of)\\s*${pages.length}$`, "iu").test(counters[0]!)) return false;
    }
    if (index > 0) {
      // A continuation owns a complete invoice frame and repeats the goods
      // table. A matching number elsewhere cannot hide an unrelated page.
      if (!/^(?:facture|invoice)\s+(?:n[°o.]\s*)?[\p{L}\d/_.-]+$/iu.test(lines[0] ?? "")
        || !invoiceFramesAgree(lines[0]!, invoice.number!.value, true, invoice.date?.value)
        || label(lines[1] ?? "") !== label(rows(pages[0]!.text)[header.end] ?? "")) return false;
    }
    sources.push(index === 0 ? page.text.split(/\r?\n/u).map(line => line.trim()).slice(header.end) : lines.slice(2));
  }
  const cells = (line: string) => line.split("|").map(value => value.trim());
  const decimal = (text: string) => {
    const match = text.trim().match(/^(-?\d+)(?:[.,](\d+))?(?:\s*€)?$/u);
    return match ? `${match[1]!.replace(/^(-?)0+(?=\d)/u, "$1")}${match[2]?.replace(/0+$/u, "") ? `.${match[2].replace(/0+$/u, "")}` : ""}` : null;
  };
  const amount = (text: string, expected?: string | null) => expected != null && decimal(text) === decimal(expected);
  const date = (value: string) => /^\d{2}\/\d{2}\/\d{4}$/u.test(value)
    && invoiceDateField(`Date : ${value}`, `${value.slice(6)}-${value.slice(3, 5)}-${value.slice(0, 2)}`);
  const known = [...issuers, ...ancillary.filter(panel => neutralPayment(panel.lines.map(line => line.text)))].flatMap(panel => panel.lines.map(line => line.text));
  const products = invoice.lines.filter(line => line.kind === "product");
  const farmQuantity = (text: string, product: ExtractedInvoice["lines"][number]) => {
    const field = text.match(/^(\d+(?:[.,]\d+)?)\s+(\d+(?:[.,]\d+)?)\s*(kg|g|l|piece)$/iu);
    if (!field || !product.quantity || !product.quantityUnit) return false;
    if (label(product.quantityUnit.value) === label(field[3]!))
      return new D(decimal(field[1]!)!).mul(decimal(field[2]!)!).eq(product.quantity.value);
    return product.quantityUnit.value === "pack" && amount(field[1]!, product.quantity.value)
      && product.packFactors.length === 1 && product.packFactors[0]!.fromUnit === "pack"
      && label(product.packFactors[0]!.toUnit) === label(field[3]!) && amount(field[2]!, product.packFactors[0]!.factor);
  };
  const used = new Set<string>();
  const tableHeading = label(sources[0]?.[0] ?? "");
  const codeTable = tableHeading === "code | description | qte | p u ht | montant ht | tva | % rem";
  const farmTable = tableHeading === "ref | designation | bio | prix ht | quantite | montant € ht tva";
  if (!codeTable && !farmTable) return false;
  // Wrapped fields own only rows printed on their page. Stripping a repeated
  // frame must not give an unmarked continuation a label from another page.
  for (const source of sources) {
    let closed = false;
    for (let index = 0; index < source.length; index++) {
      const line = source[index]!;
      if (!line) continue;
      const fields = cells(line), value = label(line);
      if (index === 0 && /^(?:code \| description \| qte \| p u ht \| montant ht \| tva \| % rem|ref \| designation \| bio \| prix ht \| quantite \| montant € ht tva)$/u.test(value)) continue;
      if (!closed && fields.length >= 5 && products.some(product => product.supplierReference?.value === fields[0])) {
        const candidate = products.find(product => !used.has(product.id) && product.supplierReference?.value === fields[0]
          && (codeTable && (fields.length === 6 || fields.length === 7)
            ? amount(fields[2]!, product.quantity?.value) && amount(fields[3]!, product.unitPrice?.value) && amount(fields[4]!, product.netAmount?.value)
              && decimal(fields[5]!) !== null && (fields.length === 6 || fields[6] === "" ? !product.discounts.length
                : product.discounts.length === 1 && product.discounts[0]!.kind === "percent" && amount(fields[6]!, product.discounts[0]!.value))
            : farmTable && fields.length === 5 && /^(?:oui|non)$/u.test(label(fields[1]!))
              && /^\d+(?:[.,]\d+)?\s*€\s*\/\s*(?:kg|g|l|piece)$/u.test(headingText(fields[2]!))
              && amount(fields[2]!.split("€")[0]!, product.unitPrice?.value)
              && farmQuantity(fields[3]!, product)
              && /^\d+(?:[.,]\d+)?\s+\d+(?:[.,]\d+)?$/u.test(fields[4]!)
              && amount(fields[4]!.split(/\s/u)[0]!, product.netAmount?.value)));
        if (!candidate) return false;
        let description = fields.length === 5 ? source[++index] ?? "" : fields[1]!;
        for (let continuation = 0; label(description) !== label(candidate.description.value) && continuation < 3; continuation++) {
          if (!label(candidate.description.value).startsWith(`${label(description)} `) || !source[index + 1] || source[index + 1]!.includes("|")) return false;
          description += ` ${source[++index]}`;
        }
        if (label(description) !== label(candidate.description.value)) return false;
        used.add(candidate.id);
        continue;
      }
      if (!closed && /^livraison du\s+\d{2}\/\d{2}\/\d{4}$/u.test(headingText(line)) && date(line.slice(-10))) continue;
      if (!closed && fields.length === 5 && /^transforme de\s*:\s*bon de livraison n[°o]\s+[a-z\d._/-]+ du$/u.test(headingText(fields[0]!))
        && fields.slice(1).every(field => decimal(field) === "0") && date((source[index + 1] ?? "").replace(/\.$/u, ""))) { index++; continue; }
      closed = true;
      if (neutralPayment(source.slice(index, index + 4))) { index += 3; continue; }
      if (known.some(observed => label(observed) === value) || issuerLegalLine(line, invoice)) continue;
      if (/^(?:page\s*1\s*\/\s*1|1 sur 1|document cree par \| logiciels de gestion d'entreprise|base ht \| taux \| tva)$/u.test(value)
        || pages.length > 1 && /^(?:page\s*)?\d+\s*(?:\/|sur|of)\s*\d+$/iu.test(line)) continue;
      if (fields.length === 5 && label(fields[0]!) === "sous total" && [fields[1], fields[2], fields[4]].every(field => decimal(field!) === "0")
        && amount(fields[3]!, products.filter(product => used.has(product.id)).reduce((sum, product) => sum.plus(product.netAmount!.value), new D(0)).toFixed())) continue;
      if (fields.length === 3 && fields.every(field => decimal(field.replace(/%$/u, "")) !== null)) continue;
      if (fields.length === 5 && value.startsWith("taux | base ht | montant tva | total ht |") && amount(fields[4]!, invoice.totals.net?.value)) continue;
      if (fields.length === 2 && /^(?:total ht|total net ht)$/u.test(label(fields[0]!)) && amount(fields[1]!, invoice.totals.net?.value)) continue;
      if (fields.length === 2 && /^(?:tva|total tva)$/u.test(label(fields[0]!)) && amount(fields[1]!, invoice.totals.tax?.value)) continue;
      if (fields.length === 2 && /^(?:total ttc|net a payer)$/u.test(label(fields[0]!)) && amount(fields[1]!, invoice.totals.gross?.value)) continue;
      // Explicit zero summaries have no financial or party value to recover.
      // Consume only their complete neutral labels; never synthesize charges.
      if (fields.length === 2 && /^(?:remise 0(?:[.,]0+)?%|port ht)$/u.test(headingText(fields[0]!))
        && decimal(fields[1]!) === "0") continue;
      if (fields.length === 2 && /^sous.total livraison \d+ \d+(?:[.,]\d+)? (?:kg|g|l|piece)$/u.test(headingText(fields[0]!)) && decimal(fields[1]!) !== null) continue;
      if (fields.length === 2 && /^(?:remise \d+(?:[.,]\d+)?%|port ht)$/u.test(headingText(fields[0]!))
        && invoice.charges.some(charge => label(charge.description.value).startsWith(label(fields[0]!)) && amount(fields[1]!, charge.netAmount?.value))) continue;
      const notice = `${line} ${source[index + 1] ?? ""}`;
      if (settlementTerms([notice])) { index++; continue; }
      const quality = line.match(/^L'ensemble des cafés torréfiés par ([\p{L} &]+) sont des cafés de spécialité \(\d+% de la production mondiale, cafés traçables, qualité gustative riche\)$/u);
      if (quality && label(quality[1]!) === label(invoice.seller.name!.value).replace(/^(?:sarl|sas|sasu|eurl|sa)\s+/u, "")) continue;
      return false;
    }
  }
  return products.length > 0 && used.size === products.length;
}

function nativeRecipientsAgree(invoice: ExtractedInvoice, record: BuyerPostalIdentity, issuers: Panel[], ancillary: Panel[], observedIds: BuyerLegalIdentifier[] = [], requireNativeBilling = false): boolean {
  let nativeBillingFound = false;
  const issuerLines = issuers.flatMap(panel => panel.lines.map(line => line.text));
  const ancillaryLines = ancillary.filter(panel => neutralPayment(panel.lines.map(line => line.text)))
    .flatMap(panel => panel.lines.map(line => line.text));
  const accounted = (line: string) => [...issuerLines, ...ancillaryLines].some(known => label(line) === label(known))
    // Inside a native recipient candidate, a legal-labelled row keeps its own
    // scope even when identical text was also observed in an issuer panel.
    // Preserve malformed and unknown legal fields too, so wholeBuyer rejects
    // them rather than silently discarding an incompatible buyer observation.
    && !(record.legalIds?.length && /^(?:(?:n[°o.]?\s*)?(?:id\s+)?)?(?:tva|vat|siren|siret|uti)(?:\s|:|$)/i.test(headingText(line)))
    && !matchesBuyerName(line, record.buyerNames)
    && !record.addressLines.some(part => sameBuyerPostalLine(line, part, record))
    && !record.countryNames.some(country => label(line) === label(country));
  const metadata = (line: string) => neutralInvoiceMetadata(line, invoice)
    || /^site de production [\p{L}\d '-]+$/u.test(label(line));
  const paired = requireNativeBilling ? null : nativePairedPartyHeaders(invoice, record);
  if (paired?.labelled && !labelledGoodsSupported(invoice, paired.labelled.goods)) return false;
  if (paired) observedIds.push(...paired.buyerIds);
  const pages = invoice.sourceContext!.nativePages.map(page => paired
    ? { ...page, text: page.text.split(/\r?\n/u).slice(paired.ends.get(page.page)).join("\n") } : page);
  const allEvidence = [...invoice.evidence, ...pages, ...pages.flatMap(page => page.text.split(/\n\s*\n/).filter(Boolean)
    .map(text => ({ page: page.page, text })))];
  const inspected = { ...invoice, sourceContext: { ...invoice.sourceContext!, nativePages: pages }, evidence: allEvidence };
  const unsupported = billingIdentityEvidence(inspected).unsupportedBlocks;
  for (const block of unsupported) {
    if (block.sourceKind !== "other_role_placeholder" || block.recipient.length) return false;
    // Empty parser placeholders mean no positive proof. Their literal content still
    // matters: a nested Client line or an extra unmarked person must not disappear.
    const lines = rows(block.text);
    if (lines.some(line => billingHeading.test(headingText(line)))) return false;
    if (lines.some(line => !accounted(line) && !attention(line) && !street(line) && !locality(line)
      && !shippingHeading.test(headingText(line))
      && !matchesBuyerName(line, record.buyerNames)
      && !record.countryNames.some(country => normalized(country) === normalized(line)))) return false;
  }
  const header = requireNativeBilling || paired ? null : nativeInterleavedHeader(invoice, record, issuers);
  if (header && !nativeInterleavedRemainder(invoice, header, issuers, ancillary)) return false;
  if (header) observedIds.push(...header.buyerIds);
  for (const [pageIndex, page] of pages.entries()) {
    if (!invoiceFramesAgree(page.text, invoice.number!.value, false, invoice.date?.value)) return false;
    // Literal printed scope boundaries work even when a PDF has no blank
    // paragraphs. Table rows are never used as party proof, but every later
    // buyer/shipping scope is still inspected, including its trailing names.
    const goods = (line: string) => /^(?:description|designation|reference|quantite|qte)(?:\s|$)/.test(label(line))
      || /^montant$/.test(label(line))
      || line.split("|").some(cell => /^(?:description|designation)$/.test(label(cell)));
    const sections: string[][] = [];
    let section: string[] = [];
    for (const line of page.text.split(/\r?\n/).slice(pageIndex === 0 ? header?.end ?? 0 : 0)) {
      const boundary = !line.trim() || goods(line) || shippingHeading.test(headingText(line)) || billingHeading.test(headingText(line))
        || issuerName(line, label(invoice.seller.name!.value))
        || /^(?:notes|objet|moyen de reglement|banque)\s*:/.test(headingText(line));
      if (boundary && section.length) { sections.push(section); section = []; }
      if (line.trim()) section.push(line.trim());
    }
    if (section.length) sections.push(section);
    const total = (line: string) => /^(?:tva \d+(?:[.,]\d+)?\s*%|(?:montant )?total(?: net| a regler)?(?: ht| ttc)?|net a payer)\s*[|:]\s*[-\d .,]+\s*€?$/i.test(headingText(line));
    for (const lines of sections) {
      const postalCells = lines.flatMap(line => line.split("|").map(cell => cell.trim()));
      const hasName = postalCells.some(line => matchesBuyerName(line, record.buyerNames));
      const hasAddress = record.addressLines.every(address => postalCells.some(line => sameBuyerPostalLine(line, address, record)));
      const explicitBilling = lines.some(line => billingHeading.test(headingText(line)));
      if (!explicitBilling && !hasName && !hasAddress) continue;
      const recipient = lines.flatMap(line => {
        // An address cell can share its baseline with a separately labelled VAT
        // total. Consume that whole total, never an arbitrary neighbouring cell.
        const parts = line.split("|").map(cell => cell.trim());
        if (parts.length === 3 && total(parts.slice(1).join(" | "))) return [parts[0]!];
        return [line];
      }).filter(line => !accounted(line) && !metadata(line) && !total(line)
        && !(paired && pageIndex < pages.length - 1 && /^Suite page suivante\.{3}$/u.test(line)));
      const countries = recipient.filter(line => record.countryNames.some(country => label(line) === label(country)));
      if (countries.length === 2 && issuerLines.some(line => label(line) === label(countries[0]!)))
        recipient.splice(recipient.indexOf(countries[0]!), 1);
      const fields = wholeBuyerFields(recipient, record, true);
      if (fields === null && !shippingAddress(recipient, record)) return false;
      if (fields) {
        observedIds.push(...fields);
        if (explicitBilling && !shippingHeading.test(headingText(recipient[0] ?? ""))) nativeBillingFound = true;
      }
    }
  }
  if ((requireNativeBilling && !nativeBillingFound) || !buyerLegalFieldsAgree(observedIds, record) || (record.legalIds?.length && invoice.buyer.taxId
    && !observedIds.some(id => id.value === taxValue(invoice.buyer.taxId!.value)))) return false;
  return !sourceRoleConflicts(inspected, { buyerNames: record.buyerNames, buyerTaxIds: [] }).length
    && !allEvidence.some(quote => rows(quote.text).some(line => {
      const value = label(line);
      return /^(?:fournisseur|vendeur|supplier|seller|emetteur|beneficiaire|titulaire du compte|coordonnees bancaires de|payee|account holder)\s*:?\s*/.test(value)
        && record.buyerNames.some(name => value.endsWith(label(name)));
    }));
}

/** Extra configured legal facts cannot be bypassed by the native-only positive
 * billing path. Reuse the same whole recipient reader and conflict checks. */
export function nativeBuyerLegalCorroboration(invoice: ExtractedInvoice, identity?: AssessmentIdentity): boolean {
  const matches = identity?.buyerPostalIdentities?.filter(record => matchesBuyerName(invoice.buyer.name?.value, record.buyerNames)) ?? [];
  const exact = matches.filter(record => record.buyerNames.some(name => exactName(name) === exactName(invoice.buyer.name?.value ?? "")));
  const candidates = matches.length > 1 && sameBuyerLegalIdentity(matches) ? matches : exact.length ? exact : matches;
  if (!candidates.some(record => record.legalIds?.length)) return true;
  if (!invoice.number?.value || !invoice.sourceContext || !invoice.pages.length
    || !invoice.pages.every(page => invoice.sourceContext!.exclusivePages.includes(page)
      && invoice.sourceContext!.nativePages.some(native => native.page === page && native.text.trim()))) return false;
  const records = candidates.length > 1 && sameBuyerLegalIdentity(candidates)
    ? candidates.filter(record => nativeRecipientsAgree(invoice, record, [], [], [], true)) : candidates;
  if (records.length !== 1) return false;
  return nativeRecipientsAgree(invoice, records[0]!, [], [], [], true);
}

/** Candidate corroboration only. Server adapters own byte/hash verification;
 * complete=true and exclusive assignment cannot prove image-only omission absent.
 * Never copy visual text into native provenance or mutate financial observations. */
export function visualBillingCorroboration(invoice: ExtractedInvoice, identity: AssessmentIdentity): Result {
  const parsed = visualPartyObservationSchema.safeParse(invoice.visualPartyObservation);
  const configured = assessmentIdentitySchema.safeParse(identity);
  if (!parsed.success || !configured.success) return no("visual_billing_invalid_contract");
  const observation = parsed.data;
  const review = observation.review;
  if (observation.model !== persistedProviderModel(invoice) || !observation.complete || observation.issues.length
    || review.issues.length || review.panels.some(panel => panel.issues.length)) return no("visual_billing_uncertain");
  if (!hasVisualSourceOwnership(invoice, observation)) return no("visual_billing_source_ownership");
  const selected = [...review.selectedBillingPanelIds, ...review.selectedIssuerPanelIds];
  if (!review.selectedBillingPanelIds.length || !review.selectedIssuerPanelIds.length || !unique(selected)
    || !unique(review.panels.map(panel => panel.id)) || selected.some(id => !review.panels.some(panel => panel.id === id))) return no("visual_billing_panel_selection");
  const buyerName = exactName(invoice.buyer.name?.value ?? "");
  const sellerName = exactName(invoice.seller.name?.value ?? "");
  if (invoice.kind !== "purchase_invoice" || !buyerName || !sellerName || buyerName === sellerName
    || !matchesBuyerName(buyerName, identity.buyerNames)
    || matchesBuyerName(sellerName, identity.buyerNames)
    || (invoice.buyer.taxId && identity.buyerTaxIds.length && !identity.buyerTaxIds.some(id => taxValue(id) === taxValue(invoice.buyer.taxId!.value)))
    || sourceRoleConflicts(invoice, identity).length) return no("visual_billing_current_party_conflict");
  const billing = review.panels.filter(panel => review.selectedBillingPanelIds.includes(panel.id));
  const matches = configured.data.buyerPostalIdentities?.filter(record => matchesBuyerName(buyerName, record.buyerNames)) ?? [];
  const exact = matches.filter(record => record.buyerNames.some(name => exactName(name) === buyerName));
  const candidates = matches.length > 1 && sameBuyerLegalIdentity(matches) ? matches : exact.length ? exact : matches;
  // Overlapping configured aliases do not make two confirmed spellings the
  // same address. The complete printed recipient must select exactly one.
  const records = candidates.length > 1 && sameBuyerLegalIdentity(candidates)
    ? candidates.filter(record => billing.every(panel => wholeBuyer(panel.lines.map(line => line.text), record))) : candidates;
  if (records.length !== 1 || !records[0]!.addressLines.some(street) || !records[0]!.addressLines.some(locality)) return no("visual_billing_postal_configuration");
  const record = records[0]!;
  // A validated whole customer form supplies exact native scope boundaries.
  // Its customer VAT must not enter the legal issuer's otherwise unbroken page.
  // This does not waive any visual ownership, selection or remainder check.
  const nativeCustomer = nativeCustomerBoxBilling(invoice, identity);
  if (nativeCustomer === false) return no("visual_billing_native_conflict");
  const customerBox = nativeCustomer === true ? invoiceCustomerBox(invoice.sourceContext!.nativePages[0]!.text,
    invoice.number!.value, invoice.date?.value) : null;
  const pairedHeader = customerBox ? null : nativePairedPartyHeaders(invoice, record);
  if (pairedHeader && !pairedHeader.labelled && !pairedPartyRegistrationsAgree(invoice, pairedHeader.issuerRows)) return no("visual_billing_native_conflict");
  // The native activity code occupies its own right-hand cell. A repeated
  // visual issuer panel may leave that cell outside its bounds, while every
  // identity, address and contact field still matches the complete source.
  const repeatedIssuerRows = pairedHeader ? [pairedHeader.issuerRows,
    pairedHeader.issuerRows.map(row => row.replace(/ APE\s*:\s*\d{4}[A-Z]$/iu, ""))] : [];
  const nativeIssuerRows = customerBox ? [...customerBox.prefix, ...customerBox.suffix.filter(line => /^(?:Siret\s*:|Produits issus de l'agriculture biologique\b)/iu.test(line))]
    : pairedHeader?.issuerRows;
  if (!billing.every(panel => wholeBuyerFields(panel.lines.map(line => line.text), record, false, invoice.buyer.name!.value) !== null)) return no("visual_billing_whole_recipient");
  const buyerIds = review.panels.flatMap(panel => wholeBuyerFields(panel.lines.map(line => line.text), record, true) ?? []);
  if (!buyerLegalFieldsAgree(buyerIds, record)) return no("visual_billing_whole_recipient");
  const issuers = review.panels.filter(panel => review.selectedIssuerPanelIds.includes(panel.id));
  // A complete source-bound registration repeat may be selected as issuer
  // context. It cannot replace the name, postal and legal issuer proof.
  const identityPanels = issuers.filter(panel => !pairedHeader
    || pairedPartyMetadata(panel, invoice, pairedHeader.issuerRows) !== "export_registry");
  if (!issuerSupported(identityPanels, invoice, identity.buyerNames, nativeIssuerRows)) return no("visual_billing_issuer_unproven");
  const interleaved = nativeInterleavedHeader(invoice, record, issuers);
  if (nativeCustomer !== true && !nativeRecipientsAgree(invoice, record, issuers, review.panels.filter(panel => !selected.includes(panel.id)), buyerIds)) return no("visual_billing_native_conflict");
  for (const panel of review.panels) {
    const lines = panel.lines.map(line => line.text);
    const text = lines.join("\n");
    if (payment(text) && lines.some(line => normalized(line).includes(normalized(invoice.buyer.name!.value)))) return no("visual_billing_payment_conflict");
    if (selected.includes(panel.id)) continue;
    // An unselected panel is still evidence. Require a whole known party,
    // explicitly marked contact/payment field, or complete matching metadata.
    if (wholeBuyer(lines, record, true) || shippingAddress(lines, record) || neutralPayment(lines)
      || pairedHeader?.labelled && labelledAncillaryPanel(panel, { ...pairedHeader, labelled: pairedHeader.labelled })
      || nativePairedAncillaryPanel(panel, invoice, pairedHeader?.issuerRows)
      // Repetition accounts for the whole corroborated header only. Native
      // legal fields cannot substitute for different or malformed visual IDs.
      || lines.length > 0 && repeatedIssuerRows.some(known => label(lines.join(" ")) === label(known.join(" ")))
      || issuerBrandPanel(panel, invoice, identity.buyerNames)
      || nativeCustomer === true && nativeCustomerMetadataPanel(panel, invoice)
      || nativeCustomer === true && nativeCustomerSchedulePanel(panel, invoice)
      || interleaved && lines.length > 0 && lines.every(line => interleaved.metadata.some(source => label(source) === label(line)))
      // The complete native header binds these labels to their adjacent values.
      // Joined visual fields remain metadata only on that header's own page.
      || interleaved && panel.page === invoice.pages[0] && lines.length > 0
        && lines.every(line => [...interleaved.metadata, ...interleaved.pairedMetadata ?? []].some(source => label(source) === label(line)))
      // The complete remainder already checked this page's repeated frame.
      // It accounts for metadata only on that continuation, never a new party.
      || interleaved && panel.page !== invoice.pages[0] && lines.length === 1
        && invoice.sourceContext!.nativePages.some(page => page.page === panel.page && label(rows(page.text)[0]!) === label(lines[0]!))
      || interleaved?.brand && lines.length === 1 && label(lines[0]!) === label(interleaved.brand)
      || lines.length > 0 && lines.every(line => neutralInvoiceMetadata(line, invoice))
      || lines.every(line => attention(line) || contactLine(line)) || issuerSupported([panel], invoice, identity.buyerNames)) continue;
    return no("visual_billing_competing_panel");
  }
  return { supported: true, identityVersion: record.version, reasons: [] };
}
