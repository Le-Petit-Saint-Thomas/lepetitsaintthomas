import { applyNormalizedPrice } from "../pricing";
import type {
  DocumentKind,
  InvoiceDocument,
  InvoiceLine,
  NormalizedUnit,
  PrintedUnit,
  SourceEvidence,
} from "../types";

const amountPattern = /-?(?<![\w/])(?:\d{1,3}(?:[ .]\d{3})+|\d+)(?:[,\.]\d{1,4})(?!\d)(?!\s*%)/g;
const amountHintPattern = /-?(?<![\w/])(?:\d{1,3}(?:[ .]\d{3})+|\d+)(?:[,\.]\d{1,4})(?!\d)(?!\s*%)/;
const dateTokenPattern = /\b(?:\d{1,4}[./-]\d{1,2}[./-]\d{1,4}|\d{1,2}\s+(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre|january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{2,4})\b/giu;

const MONTHS: Record<string, number> = {
  janvier: 1,
  january: 1,
  février: 2,
  fevrier: 2,
  february: 2,
  mars: 3,
  march: 3,
  avril: 4,
  april: 4,
  mai: 5,
  may: 5,
  juin: 6,
  june: 6,
  juillet: 7,
  july: 7,
  août: 8,
  aout: 8,
  august: 8,
  septembre: 9,
  september: 9,
  octobre: 10,
  october: 10,
  novembre: 11,
  november: 11,
  décembre: 12,
  decembre: 12,
  december: 12,
};

const DOCUMENT_HEADER_LINES = 40;
const LETTERHEAD_LINES = 15;
export const LINE_PARSE_MAX_CHARS = 100_000;
export const LINE_PARSE_MAX_PAGES = 10;
const LEGAL_FORM = String.raw`(?:SASU|SAS|SARL|EURL|GAEC|EARL|SCEA|SELARL)`;
const BUYER_LABEL = /^(?:client|facture[eé]\s+[àa]|livr[eé]\s+[àa]|destinataire|acheteur|facturer\s+a|a l['']attention)\b/i;

function finiteNumber(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export interface DateParseResult {
  value?: string;
  candidates: string[];
  ambiguous: boolean;
}

export interface ParsedInvoice {
  kind: DocumentKind;
  supplier?: string;
  issuerKey?: string;
  reference?: string;
  businessKey?: string;
  invoiceDate?: string;
  dateAmbiguous?: boolean;
  dateInvalid?: boolean;
  referenceValid: boolean;
  issuerValid: boolean;
  isDuplicatePrint?: boolean;
  totals?: { ht?: number; vat?: number; ttc?: number };
  reconciliationFailures?: string[];
  lines: InvoiceLine[];
  documentStatus: InvoiceDocument["status"];
  documentReason?: string;
}

export function parseEuropeanNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const compact = value.replace(/\s/g, "");
  const comma = compact.lastIndexOf(",");
  const dot = compact.lastIndexOf(".");
  let normalized: string;
  if (comma >= 0 && dot >= 0) {
    if (comma > dot) normalized = `${compact.slice(0, comma).replace(/[.]/g, "")}.${compact.slice(comma + 1)}`;
    else normalized = `${compact.slice(0, dot).replace(/[,]/g, "")}.${compact.slice(dot + 1)}`;
  } else if (comma >= 0) {
    normalized = `${compact.slice(0, comma).replace(/[,]/g, "")}.${compact.slice(comma + 1)}`;
  } else if (dot >= 0 && compact.slice(dot + 1).length <= 4 && (compact.match(/\./g) ?? []).length === 1) {
    normalized = compact;
  } else {
    normalized = compact.replace(/[.,]/g, "");
  }
  const number = Number(normalized);
  return Number.isFinite(number) ? number : undefined;
}

function folded(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr-FR");
}

function headerLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, DOCUMENT_HEADER_LINES)
    .map(folded);
}

function hasAmountLine(text: string): boolean {
  return text.split(/\r?\n/).some((line) => {
    const amounts = [...line.matchAll(amountPattern)];
    return amounts.length >= 2 && !/^(?:total|sous[- ]total|tva|vat|remise|discount|net a payer|net a paye)\b/i.test(line.trim());
  });
}

function hasLineEvidence(text: string): boolean {
  return text.split(/\r?\n/).some((line) => looksLikeInvoiceLine(line.trim()) && hasAmountLine(line));
}

function hasTaxBlock(text: string): boolean {
  const normalized = folded(text);
  return /\b(?:tva|vat)\b/.test(normalized) && /\b(?:total|ttc|ht|net a payer|net a paye)\b/.test(normalized) && amountHintPattern.test(text);
}

function hasStrongHeader(lines: string[], expression: RegExp): boolean {
  return lines.some((line) => expression.test(line));
}

export function isTooLargeToParseLines(text: string): boolean {
  if (text.length > LINE_PARSE_MAX_CHARS) return true;
  if (text.split(/\f/).length > LINE_PARSE_MAX_PAGES) return true;
  const marker = text.match(/page\s+\d+\s*(?:\/|sur)\s*(\d+)/i);
  return Boolean(marker && Number(marker[1]) > LINE_PARSE_MAX_PAGES);
}

/** Classify using document-level evidence, never a single incidental keyword. */
export function classifyDocument(text: string): DocumentKind {
  const normalized = folded(text);
  const lines = headerLines(text);
  const titleLines = lines.slice(0, 8);
  const invoiceHeader = hasStrongHeader(lines, /^(?:duplicata\s+)?(?:n[°o]\s*)?(?:facture|invoice)\b/);
  const creditHeader = hasStrongHeader(lines, /^(?:facture\s+d[' ]?avoir|avoir|note de credit|credit note|credit memo)\b/);
  const quoteHeader = hasStrongHeader(lines, /^(?:devis|quote|proforma|pro forma)\b/);
  const deliveryHeader = hasStrongHeader(lines, /^(?:bon de livraison|delivery note|bon livraison)\b/);
  const orderHeader = hasStrongHeader(lines, /^(?:bon de commande|commande|order confirmation|purchase order)\b/);
  const ackHeader = hasStrongHeader(lines, /^(?:accuse de reception|accuse reception)\b/);
  const dunningHeader = hasStrongHeader(lines, /^(?:lettre de relance|relance|rappel d[' ]?impaye|dunning|overdue)\b/);
  const statementHeader = hasStrongHeader(lines, /^(?:releve|etat de compte|statement|account statement)\b/);
  const priceListHeader = hasStrongHeader(lines, /^(?:mercuriale|tarif|catalogue|price list|liste de prix)\b/);
  const titlePriceList = hasStrongHeader(titleLines, /^(?:mercuriale|tarif|catalogue|price list|liste de prix)\b/);
  const accountingHeader = hasStrongHeader(lines, /^(?:grand livre|balance generale|fiche de compte|journaux|journal general|cloture annuelle)\b/) || /\bgrand livre\b/.test(normalized);
  const ribHeader = hasStrongHeader(lines, /^(?:rib|releve d[' ]?identite bancaire)\b/);
  const taxReturnHeader = hasStrongHeader(lines, /^(?:ca3|declaration ca3|declaration de tva)\b/) || (/\bca3\b/.test(normalized) && /\btva\b/.test(normalized) && !invoiceHeader);
  const membershipHeader = hasStrongHeader(lines, /^(?:cotisation|membership|adhesion)\b/) || /\bcotisation annuelle\b/.test(normalized);
  const invoiceNotice = !invoiceHeader && /\bfacture\b/.test(normalized) && /\b(?:disponible|consulter|consultez|en ligne|portail|lien|télécharger|telecharger)\b/.test(normalized) && !hasLineEvidence(text);

  if (creditHeader) return "credit_note";
  if (quoteHeader) return "quote";
  if (dunningHeader) return "dunning";
  if (ribHeader) return "irrelevant";
  if (accountingHeader) return "irrelevant";
  if (taxReturnHeader) return "tax_admin";
  if (titlePriceList) return "price_list";
  if (statementHeader) return "statement";
  if (deliveryHeader && !(invoiceHeader && hasTaxBlock(text))) return "delivery_note";
  if ((orderHeader || ackHeader) && !invoiceHeader) return "order";
  if (priceListHeader && !invoiceHeader) return "price_list";
  if (invoiceNotice) return "invoice_notice";
  if (membershipHeader && !hasLineEvidence(text)) return "membership";

  const purchaseEvidence = hasLineEvidence(text) || (invoiceHeader && hasTaxBlock(text));
  if (invoiceHeader && purchaseEvidence) return "invoice";
  if (invoiceHeader || hasTaxBlock(text)) return "unknown";
  if (/\b(?:kbis|siret|urssaf|impots?|taxe|administration)\b/.test(normalized)) return "tax_admin";
  return "irrelevant";
}

function invoiceDateYearBounds(): { min: number; max: number } {
  return { min: 2020, max: new Date().getUTCFullYear() + 1 };
}

function toIsoDate(day: number, month: number, yearValue: number): string | undefined {
  const year = yearValue < 100 ? 2000 + yearValue : yearValue;
  const { min, max } = invoiceDateYearBounds();
  if (year < min || year > max || month < 1 || month > 12 || day < 1) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

function parseDateToken(token: string): string | undefined {
  const trimmed = token.trim();
  const numeric = trimmed.match(/^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})$/);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);
    const third = Number(numeric[3]);
    if (numeric[1].length === 4) return toIsoDate(third, second, first);
    return toIsoDate(first, second, third);
  }
  const named = trimmed.match(/^(\d{1,2})\s+([^\s]+)\s+(\d{2,4})$/i);
  if (!named) return undefined;
  const month = MONTHS[named[2].toLocaleLowerCase("fr-FR")];
  return month ? toIsoDate(Number(named[1]), month, Number(named[3])) : undefined;
}

function dateLineKind(text: string, index: number, length: number): "invoice" | "excluded" | "other" {
  const lineStart = Math.max(0, text.lastIndexOf("\n", index) + 1);
  const lineEnd = text.indexOf("\n", index + length);
  const line = text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd);
  const normalized = folded(line);
  if (/(?:echeance|date d[' ]?echeance|date limite|date de livraison|livre le|date de commande|due date|payable avant|\bloi\s+\d)/.test(normalized)) {
    return "excluded";
  }
  if (/(?:date\s+(?:de\s+)?facture|invoice\s+date|facture\s+du|date d[' ]?emission|emise le)/.test(normalized)) {
    return "invoice";
  }
  if (/(?:^|\s)date\s*[:#]/i.test(line) || /facture\s+n[°o].*\bdu\b/i.test(line)) {
    return "invoice";
  }
  const before = text.slice(Math.max(0, index - 80), index + length);
  if (/(?:date\s+(?:de\s+)?facture|invoice\s+date|facture\s+du)\s*[:#-]?\s*$/i.test(before)) return "invoice";
  return "other";
}

export function parseDateDetails(text: string): DateParseResult {
  const candidates: Array<{ value: string; kind: "invoice" | "excluded" | "other" }> = [];
  for (const match of text.matchAll(dateTokenPattern)) {
    const value = parseDateToken(match[0]);
    if (value) candidates.push({ value, kind: dateLineKind(text, match.index ?? 0, match[0].length) });
  }
  const distinct = [...new Set(candidates.map((candidate) => candidate.value))];
  if (candidates.length === 0) return { candidates: [], ambiguous: false };
  const labelled = candidates.filter((candidate) => candidate.kind === "invoice");
  if (labelled.length === 0) return { candidates: distinct, ambiguous: false };
  const labelledDistinct = [...new Set(labelled.map((candidate) => candidate.value))];
  return { value: labelled[0]?.value, candidates: labelledDistinct, ambiguous: labelledDistinct.length > 1 };
}

export function parseDate(text: string): string | undefined {
  return parseDateDetails(text).value;
}

function firstField(text: string, labels: string[]): string | undefined {
  const escaped = labels.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  // The value must share the label's line: a bare "FACTURE" heading must not
  // swallow the next line, which is usually another labelled field.
  const match = text.match(new RegExp(`(?:^|\\n)[ \\t]*(?:${escaped})(?:[ \\t]+|[:#-][ \\t]*)([^\\n\\r]+)`, "i"));
  return match?.[1]?.trim();
}

function letterheadIssuer(text: string): string | undefined {
  const rawLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, LETTERHEAD_LINES);
  const buyerAt = rawLines.findIndex((line) => BUYER_LABEL.test(folded(line)));
  const supplierLines = buyerAt >= 0 ? rawLines.slice(0, buyerAt) : rawLines;
  for (let index = 0; index < supplierLines.length; index += 1) {
    const line = supplierLines[index];
    const normalized = folded(line);
    if (/^(?:facture|invoice|date|siret|siren|tva|tel|e-?mail|www|http|n[°o]|ape|rcs|capital|iban|bic)\b/.test(normalized)) continue;
    if (/^\d+\s+(?:rue|route|av(?:enue)?|bd|boulevard|chemin|place|impasse|all[eé]e)\b/.test(normalized)) continue;
    if (new RegExp(`^${LEGAL_FORM}\\s+au\\s+capital\\b`, "i").test(line) && index > 0) {
      const previous = normalizeIssuer(supplierLines[index - 1]);
      if (previous) return previous;
      continue;
    }
    const prefixed = line.match(new RegExp(`^(${LEGAL_FORM})\\s+(?!au\\s+capital)(.+)$`, "i"));
    if (prefixed) {
      const cleaned = normalizeIssuer(`${prefixed[1]} ${prefixed[2]}`.replace(/\s+/g, " ").trim());
      if (cleaned) return cleaned;
    }
    const suffixed = line.match(new RegExp(`^(.+?)\\s+(${LEGAL_FORM})\\b`, "i"));
    if (suffixed && !BUYER_LABEL.test(suffixed[1])) {
      const cleaned = normalizeIssuer(`${suffixed[1]} ${suffixed[2]}`.replace(/\s+/g, " ").trim());
      if (cleaned) return cleaned;
    }
  }
  return undefined;
}

export function normalizeIssuer(value: string | undefined): string | undefined {
  const cleaned = value?.replace(/\s+/g, " ").replace(/^[\s:;,.-]+|[\s:;,.-]+$/g, "").trim();
  if (!cleaned || /^(?:fournisseur|supplier|vendeur|issuer|emetteur|facture|invoice|client|internet)$/i.test(cleaned)) return undefined;
  if (cleaned.length < 3 || cleaned.length > 80) return undefined;
  if (cleaned.split(/\s+/).length > 8) return undefined;
  if (!/[A-ZÀÂÄÉÈÊËÏÎÔÙÛÜÇ]/.test(cleaned)) return undefined;
  if (/^[a-zàâäéèêëïîôùûüç]\s/.test(cleaned)) return undefined;
  if (/\d{2,}\s+\d{2,}/.test(cleaned)) return undefined;
  if (/^S DE\b/i.test(cleaned)) return undefined;
  if (/\bFR\d{8,}\b/i.test(cleaned) && /identification|acquéreur/i.test(cleaned)) return undefined;
  if (
    /propriété des marchandises|paiement intégral|identification acquéreur|se réserve|soussigné|conditions générales|n° identification|signature|débiteurs|plateforme pdp|garantie légale|facilia/i.test(
      cleaned,
    )
  ) {
    return undefined;
  }
  return cleaned;
}

export function normalizeReference(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const candidate = value
    .replace(/\b(?:date|du|le|total|ttc|ht)\b.*$/i, "")
    .match(/(?:[A-Z]{1,8}[\s./-]*\d[\w./-]*|\d[\w./-]*[A-Z][\w./-]*)/i)?.[0]
    ?.replace(/[\s]+/g, " ")
    .replace(/^[#№\s:.-]+|[\s:;,.()-]+$/g, "")
    .trim();
  if (!candidate || candidate.length < 3 || /^(?:siret|iban|bic|tva)$/i.test(candidate)) return undefined;
  if (/^\d{8,}$/.test(candidate.replace(/\D/g, ""))) return undefined;
  return candidate;
}

export function normalizeUnit(unit: string): NormalizedUnit | undefined {
  const normalized = folded(unit).replace(/[.]$/, "");
  if (/^(?:kg|kilo|kilos|g|gramme|grammes)$/.test(normalized)) return "kg";
  if (/^(?:l|litre|litres|ml|millilitre|millilitres|cl|centilitre|centilitres)$/.test(normalized)) return "L";
  if (/^(?:pcs?|pieces?|piece|unite|unites|u)$/.test(normalized)) return "piece";
  return undefined;
}

function unitToPrintedUnit(unit: string): PrintedUnit {
  const normalized = folded(unit).replace(/[.]$/, "");
  if (normalized === "kg" || normalized.startsWith("kilo")) return "kg";
  if (normalized === "g" || normalized.startsWith("gram")) return "g";
  if (normalized === "l" || normalized.startsWith("litre")) return "L";
  if (normalized === "ml" || normalized.startsWith("millilitre")) return "ml";
  if (normalized === "cl" || normalized.startsWith("centilitre")) return "cl";
  return "piece";
}

function containerUnit(text: string): PrintedUnit {
  const normalized = folded(text);
  if (/carton/.test(normalized)) return "carton";
  if (/caisse/.test(normalized)) return "caisse";
  if (/colis/.test(normalized)) return "colis";
  if (/botte/.test(normalized)) return "botte";
  if (/pack/.test(normalized)) return "pack";
  if (/bidon/.test(normalized)) return "bidon";
  if (/bouteille/.test(normalized)) return "bouteille";
  if (/sac/.test(normalized)) return "sac";
  return "boîte";
}

function isVintageYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1900 && value <= 2099;
}

function isMinimumPhrase(text: string): boolean {
  return /\b(?:pas moins de|au moins|minimum|min\.)\b/i.test(text);
}

function convertToBaseUnit(value: number, sourceUnit: string): number {
  if (/^g$/i.test(sourceUnit)) return value / 1000;
  if (/^ml$/i.test(sourceUnit)) return value / 1000;
  if (/^cl$/i.test(sourceUnit)) return value / 100;
  return value;
}

function unitPattern(): string {
  return "kg|kilo(?:s)?|g|gram(?:me|mes)?|l|litres?|ml|millilitres?|cl|centilitres?|pcs?|pi[eè]ces?|unit[eé]s?|u";
}

function containerPattern(): string {
  return "carton|caisse|colis|bo[iî]te|botte|pack|bidon|bouteille|sac";
}

export function parsePackaging(text: string): {
  packSizeValue?: number;
  packSizeUnit?: NormalizedUnit;
  packNotation?: string;
  packagingText?: string;
  printedUnit: PrintedUnit;
} {
  const compact = text.replace(/\s+/g, " ").trim();
  const units = unitPattern();
  const containers = containerPattern();
  const skipContent = isMinimumPhrase(compact);
  const explicitContainer = new RegExp(`\\b(?:${containers})s?\\b`, "i").test(compact);
  const contentPattern = new RegExp(`(\\d+(?:[,.]\\d+)?)\\s*(${units})\\b`, "i");
  const content = skipContent ? null : compact.match(contentPattern);
  const contentValue = content ? parseEuropeanNumber(content[1]) : undefined;
  const contentUnit = content ? normalizeUnit(content[2]) : undefined;
  const xBefore = compact.match(/[x×]\s*(\d+(?:[,.]\d+)?)/i);
  const xBeforeVal = parseEuropeanNumber(xBefore?.[1]);

  const nxm = skipContent ? null : compact.match(new RegExp(`(\\d+(?:[,.]\\d+)?)\\s*[x×]\\s*(\\d+(?:[,.]\\d+)?)\\s*(${units})\\b`, "i"));
  if (nxm) {
    const count = parseEuropeanNumber(nxm[1]);
    const size = parseEuropeanNumber(nxm[2]);
    const unit = normalizeUnit(nxm[3]);
    if (count && size && unit && count > 0 && size > 0) {
      return {
        packSizeValue: convertToBaseUnit(size * count, nxm[3]),
        packSizeUnit: unit,
        packNotation: nxm[0],
        packagingText: nxm[0],
        printedUnit: explicitContainer ? containerUnit(compact) : "unknown",
      };
    }
  }

  const xSize = skipContent ? null : compact.match(new RegExp(`(?:^|\\s)[x×]\\s*(\\d+(?:[,.]\\d+)?)\\s*(${units})\\b`, "i"));
  if (xSize && content && contentValue !== undefined && parseEuropeanNumber(xSize[1]) === contentValue && contentUnit) {
    return {
      packSizeValue: convertToBaseUnit(contentValue, content[2]),
      packSizeUnit: contentUnit,
      packNotation: xSize[0].trim(),
      packagingText: xSize[0].trim(),
      printedUnit: explicitContainer ? containerUnit(compact) : "unknown",
    };
  }

  const containerSize = skipContent ? null : compact.match(new RegExp(`\\b(?:${containers})s?\\s*(?:de\\s+)?(\\d+(?:[,.]\\d+)?)\\s*(${units})\\b`, "i"));
  if (containerSize && (!xBeforeVal || xBeforeVal === parseEuropeanNumber(containerSize[1]))) {
    const size = parseEuropeanNumber(containerSize[1]);
    const unit = normalizeUnit(containerSize[2]);
    if (size && unit) {
      return {
        packSizeValue: convertToBaseUnit(size, containerSize[2]),
        packSizeUnit: unit,
        packNotation: containerSize[0],
        packagingText: containerSize[0],
        printedUnit: containerUnit(compact),
      };
    }
  }

  const countPattern = new RegExp(`(?:${containers})s?\\s*(?:de|x|×)?\\s*(\\d+(?:[,.]\\d+)?)`, "i");
  const xAfter = compact.match(/(\d+(?:[,.]\d+)?)\s*[x×](?:\s|$)/i);
  const countBeforeContainer = compact.match(new RegExp(`(\\d+(?:[,.]\\d+)?)\\s*(?:${containers})s?\\b`, "i"));
  const countMatch = compact.match(countPattern);
  const conditionMatch = compact.match(/(?:colisage|conditionnement|cond['’]?|p\.?u\.?\s*pcb|pcb)\s*[:=]?\s*(\d+(?:[,.]\d+)?)/i);
  const count = parseEuropeanNumber(xBefore?.[1] ?? xAfter?.[1] ?? countBeforeContainer?.[1] ?? countMatch?.[1] ?? conditionMatch?.[1]);
  const explicitMulti = compact.match(new RegExp(`(\\d+(?:[,.]\\d+)?\\s*[x×]\\s*\\d+(?:[,.]\\d+)?\\s*(?:${units}))`, "i"));
  const packNotation = explicitMulti?.[1] ?? compact.match(/(?:colisage|conditionnement|cond['’]?|p\.?u\.?\s*pcb|pcb|[x×])[^,;|]*/i)?.[0]?.trim();

  if (content && contentValue !== undefined && contentUnit) {
    const distinctCount = count && count > 0 && count !== contentValue && (explicitContainer || Boolean(xBefore) || Boolean(xAfter) || Boolean(conditionMatch)) ? count : 1;
    const packSizeValue = convertToBaseUnit(contentValue * distinctCount, content[2]);
    return {
      packSizeValue,
      packSizeUnit: contentUnit,
      packNotation: packNotation ?? content[0],
      packagingText: packNotation ?? content[0],
      printedUnit: explicitContainer ? containerUnit(compact) : distinctCount > 1 ? "unknown" : unitToPrintedUnit(content[2]),
    };
  }

  const implied = skipContent ? null : compact.match(new RegExp(`(?:€|eur)\\s*/\\s*(${units})\\b`, "i"));
  const impliedUnit = implied ? normalizeUnit(implied[1]) : undefined;
  if (implied && impliedUnit) {
    return { packSizeValue: 1, packSizeUnit: impliedUnit, packagingText: implied[0], packNotation: implied[0], printedUnit: unitToPrintedUnit(implied[1]) };
  }

  const container = compact.match(new RegExp(`\\b(${containers})s?\\b`, "i"));
  return { printedUnit: container ? containerUnit(compact) : "unknown", packagingText: packNotation ?? container?.[0], packNotation };
}

function parseDiscounts(text: string): Pick<InvoiceLine, "discountAmount" | "discountPercent"> {
  const discountPercent = text.match(/(?:remise|discount|rabais)\s*[:=-]?\s*(\d+(?:[,.]\d+)?)\s*%/i);
  const discountAmount = text.match(/(?:remise|discount|rabais)\s*[:=-]?\s*(-?\d[\d .]*(?:,\d{1,2}|\.\d{1,2}))\s*(?:€|eur)?/i);
  return { discountPercent: parseEuropeanNumber(discountPercent?.[1]), discountAmount: parseEuropeanNumber(discountAmount?.[1]) };
}

function feeKindFor(description: string): InvoiceLine["feeKind"] {
  const normalized = folded(description);
  if (/\b(?:transport|port|livraison|shipping|freight|frais de port)\b/.test(normalized)) return "transport";
  if (/\bconsigne\b/.test(normalized)) return "consigne";
  if (/\b(?:acompte|deposit|avance)\b/.test(normalized)) return "deposit";
  if (/\b(?:arrondi|rounding)\b/.test(normalized)) return "rounding";
  if (/\b(?:gratuit|offert|free|cadeau)\b/.test(normalized)) return "free_gift";
  if (/\b(?:escompte|eco[- ]?participation|deee|frais de dossier|frais administratifs|participation forfaitaire)\b/.test(normalized)) return "header";
  return "product";
}

function parseQuantityField(value: string): { quantity?: number; quantity2?: number } {
  const matches = [...value.matchAll(/\d+(?:[,.]\d+)?/g)]
    .map((match) => parseEuropeanNumber(match[0]))
    .filter((candidate): candidate is number => candidate !== undefined && candidate > 0 && !isVintageYear(candidate));
  return { quantity: matches[0], quantity2: matches[1] };
}

function parsePipeLine(line: string, evidence: SourceEvidence, document: Partial<InvoiceDocument>): InvoiceLine | undefined {
  const fields = line.split("|").map((field) => field.trim());
  if (fields.length < 5) return undefined;
  const quantities = parseQuantityField(fields[1] ?? "");
  const quantity = quantities.quantity;
  if (!quantity || quantity <= 0) return undefined;
  const amounts = fields.slice(2).flatMap((field) => [...field.matchAll(amountPattern)].map((match) => parseEuropeanNumber(match[0]))).filter((value): value is number => value !== undefined);
  if (amounts.length < 2) return undefined;
  const packaging = parsePackaging(`${fields[2] ?? ""} ${fields[0] ?? ""}`);
  const explicitUnit = normalizeUnit(fields[3] ?? "");
  const printedUnit = /^(kg|g|l|ml|cl|piece)$/i.test(fields[3] ?? "")
    ? unitToPrintedUnit(fields[3] ?? "")
    : /^(carton|caisse|colis|bo[iî]te|botte|pack|bidon|bouteille|sac)$/i.test(fields[3] ?? "")
      ? containerUnit(fields[3] ?? "")
    : packaging.printedUnit;
  const price = amounts.at(-2);
  const total = amounts.at(-1);
  const grossUnitPrice = fields.find((field) => /\b(?:pu\s*)?brut\b/i.test(field))?.match(amountPattern)?.[0];
  const netUnitPrice = fields.find((field) => /\b(?:pu\s*)?net\b/i.test(field))?.match(amountPattern)?.[0];
  const discounts = parseDiscounts(line);
  const parsedGross = parseEuropeanNumber(grossUnitPrice);
  const parsedNet = parseEuropeanNumber(netUnitPrice);
  const effectiveUnitPrice = parsedNet ?? price;
  const effectiveNetUnitPrice = parsedNet
    ?? (discounts.discountAmount !== undefined && price !== undefined ? (price * quantity - discounts.discountAmount) / quantity : undefined)
    ?? (discounts.discountPercent !== undefined && price !== undefined ? price * (1 - discounts.discountPercent / 100) : price);
  const lineValue: InvoiceLine = {
    id: crypto.randomUUID(),
    documentId: document.id as string,
    supplier: document.supplier,
    invoiceDate: document.invoiceDate,
    invoiceReference: document.reference,
    originalDescription: line,
    quantity,
    quantity2: quantities.quantity2,
    ...packaging,
    packSizeUnit: packaging.packSizeUnit ?? explicitUnit,
    printedUnit,
    unitPriceHT: effectiveUnitPrice,
    grossUnitPrice: parsedGross ?? price,
    netUnitPrice: effectiveNetUnitPrice,
    totalHT: total,
    lineNet: total,
    ...discounts,
    feeKind: feeKindFor(fields[0] ?? line),
    evidence,
    status: "review",
  };
  return applyNormalizedPrice(lineValue);
}

function stripPackagingForQuantity(text: string): string {
  const units = unitPattern();
  const containers = containerPattern();
  return text
    .replace(new RegExp(`\\b(?:${containers})s?\\s*(?:de\\s+)?\\d+(?:[,.]\\d+)?\\s*[x×]\\s*\\d+(?:[,.]\\d+)?\\s*(?:${units})\\b`, "gi"), " ")
    .replace(new RegExp(`\\b\\d+(?:[,.]\\d+)?\\s*[x×]\\s*\\d+(?:[,.]\\d+)?\\s*(?:${units})\\b`, "gi"), " ")
    .replace(new RegExp(`(?:^|\\s)[x×]\\s*\\d+(?:[,.]\\d+)?\\s*(?:${units})\\b`, "gi"), " ")
    .replace(new RegExp(`\\b(?:${containers})s?\\s*(?:de\\s+)?\\d+(?:[,.]\\d+)?\\s*(?:${units})\\b`, "gi"), " ");
}

function firstCountable(value: string | undefined): number | undefined {
  const parsed = parseEuropeanNumber(value);
  if (!parsed || parsed <= 0 || parsed > 100000 || isVintageYear(parsed)) return undefined;
  return parsed;
}

function looseQuantity(beforePrices: string): number | undefined {
  const safeBeforePrices = beforePrices.replace(/\b(?:pas moins de|au moins|minimum|min\.)\s*\d+(?:[,.]\d+)?\s*(?:kg|g|l|ml|cl|pcs?|pi[eè]ces?|u)\b/gi, " ");
  const stripped = stripPackagingForQuantity(safeBeforePrices);
  const containerQuantity = stripped.match(/\b(\d+(?:[,.]\d+)?)\s*(?:cartons?|caisses?|colis|bo[iî]tes?|packs?|bouteilles?|bidons?|bottes?|sacs?|pcs?|pi[eè]ces?|unit[eé]s?)\b/i);
  const fromContainer = firstCountable(containerQuantity?.[1]);
  if (fromContainer) return fromContainer;
  const unitQuantity = stripped.match(/\b(\d+(?:[,.]\d+)?)\s*(?:kg|g|l|ml|cl|pcs?|pi[eè]ces?|u)\b/i);
  const fromUnit = firstCountable(unitQuantity?.[1]);
  if (fromUnit) return fromUnit;
  for (const match of stripped.matchAll(/(?:^|\s)(\d+(?:[,.]\d+)?)(?=\s|$)/g)) {
    const value = firstCountable(match[1]);
    if (value) return value;
  }
  return undefined;
}

function parseLooseLine(line: string, evidence: SourceEvidence, document: Partial<InvoiceDocument>): InvoiceLine | undefined {
  const amounts = [...line.matchAll(amountPattern)].map((match) => ({ value: parseEuropeanNumber(match[0]), index: match.index ?? 0 })).filter((match): match is { value: number; index: number } => match.value !== undefined);
  if (amounts.length < 2) return undefined;
  const beforePrices = line.slice(0, amounts.at(-2)?.index ?? line.length);
  const quantity = looseQuantity(beforePrices);
  if (!quantity || quantity > 100000) return undefined;
  const description = line.slice(0, amounts[0].index).replace(/[|;]+$/, "").trim();
  if (description.length < 3 || /^(?:total|tva|vat|sous-total|remise|ht|ttc|net a payer|net a paye)\b/i.test(description)) return undefined;
  const packaging = parsePackaging(line);
  const lineValue: InvoiceLine = {
    id: crypto.randomUUID(),
    documentId: document.id as string,
    supplier: document.supplier,
    invoiceDate: document.invoiceDate,
    invoiceReference: document.reference,
    originalDescription: line,
    quantity,
    ...packaging,
    unitPriceHT: amounts.at(-2)?.value,
    netUnitPrice: amounts.at(-1)?.value !== undefined && quantity > 0 ? (amounts.at(-1)?.value as number) / quantity : amounts.at(-2)?.value,
    totalHT: amounts.at(-1)?.value,
    lineNet: amounts.at(-1)?.value,
    ...parseDiscounts(line),
    feeKind: feeKindFor(description),
    evidence,
    status: "review",
  };
  return applyNormalizedPrice(lineValue);
}

function looksLikeInvoiceLine(line: string): boolean {
  return line.includes("|") || /\b(?:kg|g|l|ml|cl|pcs?|u|pi[eè]ces?|carton|caisse|colis|bo[iî]te|botte|pack|bidon|bouteille|sac)\b/i.test(line) || amountHintPattern.test(line);
}

function failedInvoiceLine(line: string, evidence: SourceEvidence, document: Partial<InvoiceDocument>): InvoiceLine {
  return {
    id: crypto.randomUUID(),
    documentId: document.id as string,
    supplier: document.supplier,
    invoiceDate: document.invoiceDate,
    invoiceReference: document.reference,
    originalDescription: line,
    quantity: 0,
    printedUnit: "unknown",
    feeKind: feeKindFor(line),
    evidence,
    status: "failed",
    reviewReason: "Ligne détectée mais impossible à normaliser automatiquement.",
  };
}

function parseTotals(text: string): ParsedInvoice["totals"] {
  const total = (labels: string[]): number | undefined => {
    const expression = new RegExp(`(?:${labels.join("|")})\\s*[:=]?\\s*(-?\\d[\\d .]*(?:[,\\.]\\d{1,2}))`, "i");
    return parseEuropeanNumber(text.match(expression)?.[1]);
  };
  return {
    ht: total(["total\\s+ht", "sous[- ]total\\s+ht", "total\\s+hors\\s+taxe"]),
    vat: total(["total\\s+tva", "tva"]),
    ttc: total(["total\\s+ttc", "net\\s+(?:a|à)\\s+payer", "total\\s+taxes\\s+comprises"]),
  };
}

function hasAnyTotal(totals: ParsedInvoice["totals"]): boolean {
  return Object.values(totals ?? {}).some((value) => typeof value === "number");
}

function closeEnough(left: number, right: number): boolean {
  return Math.abs(left - right) <= 0.02;
}

function expectedLineHT(line: InvoiceLine): number | undefined {
  if (!finiteNumber(line.quantity) || !finiteNumber(line.unitPriceHT)) return undefined;
  const gross = line.quantity * line.unitPriceHT;
  if (finiteNumber(line.netUnitPrice)) return line.quantity * line.netUnitPrice;
  if (line.discountAmount !== undefined) return gross - line.discountAmount;
  if (line.discountPercent !== undefined) return gross * (1 - line.discountPercent / 100);
  return gross;
}

function lineReconciles(line: InvoiceLine): boolean {
  const expected = expectedLineHT(line);
  return finiteNumber(expected) && finiteNumber(line.totalHT) && closeEnough(expected, line.totalHT);
}

function shouldParsePurchaseLines(kind: DocumentKind, text: string): boolean {
  return (kind === "invoice" || kind === "credit_note") && !isTooLargeToParseLines(text);
}

function reconcile(lines: InvoiceLine[], totals: ParsedInvoice["totals"]): string[] {
  const failures: string[] = [];
  for (const line of lines) {
    if (line.status === "failed" || !finiteNumber(line.quantity) || !finiteNumber(line.unitPriceHT) || !finiteNumber(line.totalHT)) continue;
    if (!lineReconciles(line)) failures.push("line_reconciliation_failed");
  }

  const lineTotals = lines.filter((line) => line.status !== "failed" && finiteNumber(line.lineNet)).map((line) => line.lineNet as number);
  if (finiteNumber(totals?.ht) && lineTotals.length > 0 && !closeEnough(lineTotals.reduce((sum, value) => sum + value, 0), totals.ht)) failures.push("total_reconciliation_failed");
  if (finiteNumber(totals?.ht) && finiteNumber(totals?.vat) && finiteNumber(totals?.ttc) && !closeEnough(totals.ttc, totals.ht + totals.vat)) failures.push("vat_reconciliation_failed");
  return [...new Set(failures)];
}

export function parseInvoiceText(text: string, document: Partial<InvoiceDocument>): ParsedInvoice {
  const kind = classifyDocument(text);
  const supplier = document.supplier
    ?? normalizeIssuer(firstField(text, ["fournisseur", "supplier", "vendeur", "émetteur", "issuer"]))
    ?? letterheadIssuer(text);
  const issuerKey = supplier ? folded(supplier).replace(/[^a-z0-9]+/g, " ").trim() : undefined;
  const reference = document.reference ?? normalizeReference(firstField(text, ["facture", "invoice", "référence", "reference", "n°", "no"]));
  const dateResult = parseDateDetails(text);
  const invoiceDate = document.invoiceDate ?? dateResult.value;
  const evidenceSource: SourceEvidence["source"] = document.extractionSource ?? (document.extractionState === "ocr_rotated" ? "ocr-rotated" : document.extractionMethod === "ocr" ? "ocr" : "pdf-text");
  const lines: InvoiceLine[] = [];
  if (shouldParsePurchaseLines(kind, text)) {
    for (const rawLine of text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)) {
      if (/^(?:fournisseur|supplier|vendeur|émetteur|issuer|facture|invoice|date|total|tva|vat|sous-total|remise|discount|adresse|iban|siret|loi)\b/i.test(rawLine)) continue;
      if (!looksLikeInvoiceLine(rawLine)) continue;
      const evidence: SourceEvidence = { text: rawLine, source: evidenceSource };
      try {
        const context = { ...document, supplier, reference, invoiceDate };
        const parsed = parsePipeLine(rawLine, evidence, context) ?? parseLooseLine(rawLine, evidence, context);
        if (parsed) lines.push({ ...parsed, supplier, invoiceDate, invoiceReference: reference });
        else lines.push(failedInvoiceLine(rawLine, evidence, context));
      } catch (error) {
        lines.push({
          ...failedInvoiceLine(rawLine, evidence, { ...document, supplier, reference, invoiceDate }),
          reviewReason: `Échec isolé de lecture de ligne : ${error instanceof Error ? error.message : "erreur inconnue"}`,
        });
      }
    }
  }

  const totals = parseTotals(text);
  const isDuplicatePrint = /\bduplicata\b/i.test(text.slice(0, 3000));
  const tooLarge = isTooLargeToParseLines(text);
  const normalizedLines = lines.map((line) => {
    if (kind !== "invoice") {
      return {
        ...line,
        status: line.status === "failed" ? "failed" as const : "review" as const,
        excludedFromValuation: true,
        reviewReason: line.reviewReason ?? `Document classé « ${kind} » : aucune nouvelle ligne de prix n'a été intégrée.`,
      };
    }
    if (line.feeKind !== "product") {
      return {
        ...line,
        status: line.status === "failed" ? "failed" as const : "review" as const,
        excludedFromValuation: true,
        reviewReason: line.reviewReason ?? "Frais ou ligne non-produit, exclu de la valorisation.",
      };
    }
    return line.normalizedUnitPriceHT !== undefined && line.status === "review" && lineReconciles(line)
      ? { ...line, status: "confirmed" as const, reviewReason: undefined }
      : line.normalizedUnitPriceHT !== undefined && line.status === "review"
        ? { ...line, status: "review" as const, reviewReason: line.reviewReason ?? "line_reconciliation_failed" }
        : line;
  });
  const reconciliationFailures = reconcile(normalizedLines, totals);
  if (reconciliationFailures.length > 0) {
    for (const line of normalizedLines) {
      if (line.status === "confirmed") {
        line.status = "review";
        line.reviewReason = reconciliationFailures[0];
      }
    }
  }

  if (kind === "irrelevant") {
    return { kind, supplier, issuerKey, reference, invoiceDate, dateAmbiguous: dateResult.ambiguous, referenceValid: Boolean(reference), issuerValid: Boolean(supplier), totals, reconciliationFailures, lines: [], documentStatus: "rejected", documentReason: "Aucun indice de facture détecté." };
  }

  const reasons: string[] = [];
  if (tooLarge && (kind === "invoice" || kind === "credit_note")) reasons.push("Document trop volumineux pour extraire des lignes d'achat.");
  if (!invoiceDate && kind === "invoice") reasons.push("Date de facture absente ou invalide.");
  if (dateResult.ambiguous) reasons.push("Plusieurs dates de facture distinctes.");
  if (kind === "invoice" && !supplier) reasons.push("Émetteur/fournisseur non validé.");
  if (kind === "invoice" && !reference) reasons.push("Référence de facture non validée.");
  if (kind === "invoice" && !hasAnyTotal(totals) && normalizedLines.length === 0 && !tooLarge) reasons.push("Preuve de montant absente.");
  if (kind === "invoice" && normalizedLines.length === 0 && !tooLarge) reasons.push("Aucune ligne exploitable détectée.");
  reasons.push(...reconciliationFailures);
  if (normalizedLines.some((line) => line.status !== "confirmed")) reasons.push("Une ou plusieurs lignes nécessitent une validation.");

  const documentStatus = kind === "invoice" && normalizedLines.length > 0 && normalizedLines.every((line) => line.status === "confirmed") && reasons.length === 0
    ? "confirmed"
    : "review";
  return {
    kind,
    supplier,
    issuerKey,
    reference,
    invoiceDate,
    dateAmbiguous: dateResult.ambiguous,
    dateInvalid: dateResult.candidates.length === 0,
    referenceValid: Boolean(reference),
    issuerValid: Boolean(supplier),
    isDuplicatePrint,
    totals,
    reconciliationFailures,
    lines: normalizedLines,
    documentStatus,
    documentReason: reasons[0] ?? (kind === "unknown" ? "Classification documentaire incertaine." : kind !== "invoice" ? "Pièce conservée pour traçabilité, hors achats." : undefined),
  };
}
