import { normalizeIssuer, parseDate, parseEuropeanNumber, parseInvoiceText, parsePackaging } from "../importer/parser";
import type { DocumentKind, InvoiceDocument, InvoiceLine, SemanticEvidence, SourceEvidence } from "../types";

export const STRUCTURE_TEXT_LIMIT = 80_000;
export const STRUCTURE_MAX_ROWS = 48;
export const STRUCTURE_NONE = "none";
export const PURCHASE_LINE_MIN_NOUL = 0.72;
export const STRUCTURE_CHOICE_MIN_CONFIDENCE = 0.62;

const LEGAL_FORM = String.raw`(?:SASU|SAS|SARL|EURL|GAEC|EARL|SCEA|SELARL)`;
const MONEY_PATTERN = /-?(?<![\w/])(?:\d{1,3}(?:[ .]\d{3})+|\d+)(?:[,\.]\d{1,4})(?!\d)(?!\s*%)/g;
const NUMBER_PATTERN = /(?<![\w/])-?(?:\d{1,3}(?:[ .]\d{3})+|\d+)(?:[,\.]\d{1,4})?/g;
const HEADER_OR_TOTAL = /^(?:fournisseur|supplier|vendeur|émetteur|issuer|facture|invoice|date|total|tva|vat|sous-total|remise|discount|adresse|iban|siret|siren|loi|client|destinataire)\b/i;
const SKIP_ROW = /^(?:page\s+\d+|iban|bic|siret|siren|www\.|http)/i;
const SMASHED_ROW_PATTERN =
  /(?:^|[\s;|])([A-ZÀÂÄÉÈÊËÏÎÔÙÛÜÇ][A-Za-zÀ-ÿ0-9'’./%-]{1,40}(?:\s+[A-Za-zÀ-ÿ0-9'’./%-]{1,24}){0,8}?)\s+(\d+(?:[,.]\d+)?(?:\s*(?:kg|g|l|ml|cl|pcs?|u|pi[eè]ces?|carton|caisse|colis|sac|bidon|bouteille)\b)?(?:\s*[x×]\s*\d+(?:[,.]\d+)?)?)\s+(\d+(?:[,.]\d+)?)\s+(-?\d{1,3}(?:[ .]\d{3})*(?:[,.]\d{2}))\s+(-?\d{1,3}(?:[ .]\d{3})*(?:[,.]\d{2}))(?:\s+(\d+(?:[,.]\d+)?)\s*%)?/giu;

export interface StructureNumber {
  id: string;
  raw: string;
  value: number;
  kind: "amount" | "qty" | "percent";
}

export interface StructureCandidateRow {
  id: string;
  text: string;
  numbers: StructureNumber[];
  packaging: StructureSpanCandidate[];
}

export interface StructureSpanCandidate {
  id: string;
  raw: string;
  value?: number;
  iso?: string;
}

export interface StructureCandidates {
  text: string;
  rows: StructureCandidateRow[];
  suppliers: StructureSpanCandidate[];
  dates: StructureSpanCandidate[];
  amounts: StructureSpanCandidate[];
}

export interface StructuredInvoiceRecovery {
  lines: InvoiceLine[];
  supplier?: string;
  invoiceDate?: string;
  totals?: { ht?: number; vat?: number; ttc?: number };
  evidence?: SemanticEvidence;
}

export interface StructureJudgment {
  purchaseNoul: Record<string, number>;
  roleChoice: Record<string, { choice?: string; confidence?: number }>;
  quantityChoice: Record<string, { choice?: string; confidence?: number }>;
  packagingChoice: Record<string, { choice?: string; confidence?: number }>;
  unitPriceChoice: Record<string, { choice?: string; confidence?: number }>;
  lineHtChoice: Record<string, { choice?: string; confidence?: number }>;
  supplier?: { choice?: string; confidence?: number };
  invoiceDate?: { choice?: string; confidence?: number };
  totalHt?: { choice?: string; confidence?: number };
  totalVat?: { choice?: string; confidence?: number };
  totalTtc?: { choice?: string; confidence?: number };
  model?: string;
}

function finiteNumber(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isVintageYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1900 && value <= 2099;
}

function folded(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr-FR");
}

function moneyCount(text: string): number {
  return [...text.matchAll(new RegExp(MONEY_PATTERN.source, "g"))].length;
}

function extractNumbers(text: string, rowId: string): StructureNumber[] {
  const numbers: StructureNumber[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(new RegExp(NUMBER_PATTERN.source, "g"))) {
    const raw = match[0];
    const index = match.index ?? 0;
    const following = text.slice(index + raw.length, index + raw.length + 2);
    const value = parseEuropeanNumber(raw);
    if (!finiteNumber(value)) continue;
    const kind: StructureNumber["kind"] = following.includes("%") ? "percent" : MONEY_PATTERN.test(raw) ? "amount" : "qty";
    MONEY_PATTERN.lastIndex = 0;
    if (kind === "qty" && (isVintageYear(value) || value <= 0 || value > 100000)) continue;
    if (kind === "percent") continue;
    const id = `${rowId}n${numbers.length}`;
    const key = `${kind}:${raw}:${index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    numbers.push({ id, raw, value, kind });
  }
  return numbers.slice(0, 8);
}

function extractPackagingSpans(text: string, rowId: string): StructureSpanCandidate[] {
  const spans: StructureSpanCandidate[] = [];
  const seen = new Set<string>();
  const patterns = [
    /\d+(?:[,.]\d+)?\s*[x×]\s*\d+(?:[,.]\d+)?\s*(?:kg|g|l|ml|cl)\b/gi,
    /\d+(?:[,.]\d+)?\s*(?:kg|g|l|ml|cl)\b/gi,
    /\b(?:carton|caisse|colis|sac|bidon|bouteille|bo[iî]te|pack)s?\b/gi,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const raw = match[0].replace(/\s+/g, " ").trim();
      const key = folded(raw);
      if (!raw || seen.has(key)) continue;
      seen.add(key);
      spans.push({ id: `${rowId}p${spans.length}`, raw });
    }
  }
  const parsed = parsePackaging(text);
  if (parsed.packNotation) {
    const key = folded(parsed.packNotation);
    if (!seen.has(key)) spans.push({ id: `${rowId}p${spans.length}`, raw: parsed.packNotation });
  }
  return spans.slice(0, 6);
}

function looksLikePurchaseRow(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 6 || SKIP_ROW.test(trimmed) || HEADER_OR_TOTAL.test(trimmed)) return false;
  return moneyCount(trimmed) >= 2 || (/\b(?:kg|g|l|ml|cl|carton|caisse|colis|sac|bidon|bouteille)\b/i.test(trimmed) && moneyCount(trimmed) >= 1);
}

function splitSmashedLine(line: string): string[] {
  if (line.length < 80 || moneyCount(line) < 4) return looksLikePurchaseRow(line) ? [line] : [];
  const rows: string[] = [];
  for (const match of line.matchAll(SMASHED_ROW_PATTERN)) {
    const text = match[0].trim();
    if (looksLikePurchaseRow(text)) rows.push(text);
  }
  return rows.length > 0 ? rows : looksLikePurchaseRow(line) ? [line] : [];
}

function uniqueTexts(values: string[], preferShortContained = false): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const ordered = preferShortContained ? [...values].sort((left, right) => left.length - right.length) : values;
  for (const value of ordered) {
    const trimmed = value.trim();
    const key = folded(trimmed).replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    if (preferShortContained && result.some((kept) => folded(trimmed).includes(folded(kept)) && kept.length + 8 < trimmed.length)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function collectStructureCandidates(text: string): StructureCandidates {
  const sliced = text.slice(0, STRUCTURE_TEXT_LIMIT);
  const physical = sliced.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const expanded: string[] = [];
  for (const line of physical) {
    const smashed = splitSmashedLine(line);
    if (smashed.length > 0) expanded.push(...smashed);
    else if (looksLikePurchaseRow(line)) expanded.push(line);
  }
  const rows = uniqueTexts(expanded, true)
    .slice(0, STRUCTURE_MAX_ROWS)
    .map((rowText, index) => {
      const id = `R${index.toString().padStart(2, "0")}`;
      return { id, text: rowText, numbers: extractNumbers(rowText, id), packaging: extractPackagingSpans(rowText, id) };
    });

  const suppliers: StructureSpanCandidate[] = [];
  const labelledSupplier = sliced.match(/(?:^|\n)[ \t]*(?:fournisseur|supplier|vendeur|émetteur|issuer)(?:[ \t]+|[:#-][ \t]*)([^\n\r]+)/i)?.[1];
  const labelled = normalizeIssuer(labelledSupplier);
  if (labelled) suppliers.push({ id: "S00", raw: labelled });
  const companyName = String.raw`[A-ZÀÂÄÉÈÊËÏÎÔÙÛÜÇ0-9][A-ZÀÂÄÉÈÊËÏÎÔÙÛÜÇ0-9'’.-]*(?:\s+(?:DU|DE|DES|LA|LE|ET|D|[A-ZÀÂÄÉÈÊËÏÎÔÙÛÜÇ0-9][A-ZÀÂÄÉÈÊËÏÎÔÙÛÜÇ0-9'’.-]*)){0,4}`;
  for (const match of sliced.matchAll(new RegExp(`\\b(${LEGAL_FORM})\\s+(?!au\\s+capital)(${companyName})`, "gu"))) {
    const cleaned = normalizeIssuer(`${match[1]} ${match[2]}`.replace(/\s+/g, " ").trim());
    if (cleaned) suppliers.push({ id: `S${suppliers.length.toString().padStart(2, "0")}`, raw: cleaned });
  }
  for (const line of physical.slice(0, 15)) {
    const cleaned = normalizeIssuer(line);
    if (cleaned) suppliers.push({ id: `S${suppliers.length.toString().padStart(2, "0")}`, raw: cleaned });
  }

  const dates: StructureSpanCandidate[] = [];
  const labelledDate = parseDate(sliced);
  if (labelledDate) dates.push({ id: "D00", raw: labelledDate, iso: labelledDate });
  for (const match of sliced.matchAll(/\b(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})\b/g)) {
    const iso = parseDate(`Date de facture : ${match[1]}`);
    if (iso) dates.push({ id: `D${dates.length.toString().padStart(2, "0")}`, raw: match[1], iso });
  }

  const amounts: StructureSpanCandidate[] = [];
  const labelledAmount = (label: string, expression: RegExp): void => {
    const match = sliced.match(expression);
    const value = parseEuropeanNumber(match?.[1]);
    if (!match || !finiteNumber(value)) return;
    amounts.push({ id: `A${amounts.length.toString().padStart(2, "0")}`, raw: match[1], value });
  };
  labelledAmount("ht", /(?:total\s+ht|sous[- ]total\s+ht|total\s+hors\s+taxe)\s*[:=]?\s*(-?\d[\d .]*(?:[,.]\d{1,2}))/i);
  labelledAmount("vat", /(?:total\s+tva|\btva\b)\s*[:=]?\s*(-?\d[\d .]*(?:[,.]\d{1,2}))/i);
  labelledAmount("ttc", /(?:total\s+ttc|net\s+(?:a|à)\s+payer)\s*[:=]?\s*(-?\d[\d .]*(?:[,.]\d{1,2}))/i);

  return {
    text: sliced,
    rows,
    suppliers: uniqueTexts(suppliers.map((item) => item.raw)).map((raw, index) => ({ id: `S${index.toString().padStart(2, "0")}`, raw })),
    dates: uniqueTexts(dates.map((item) => item.iso ?? item.raw)).map((iso, index) => ({ id: `D${index.toString().padStart(2, "0")}`, raw: iso, iso })),
    amounts: amounts.slice(0, 12),
  };
}

export function isUnusablePurchaseLine(line: InvoiceLine): boolean {
  return line.status === "failed" || line.quantity <= 0 || (!finiteNumber(line.unitPriceHT) && !finiteNumber(line.totalHT));
}

export function isHighConfidencePurchaseLine(line: InvoiceLine): boolean {
  return line.status === "confirmed" && finiteNumber(line.normalizedUnitPriceHT) && line.quantity > 0;
}

function lineKey(line: InvoiceLine): string {
  return `${folded(line.originalDescription).replace(/[^a-z0-9]+/g, " ").trim()}|${line.quantity}|${line.unitPriceHT ?? ""}|${line.totalHT ?? ""}`;
}

export function mergePurchaseLines(deterministic: InvoiceLine[], recovered: InvoiceLine[]): InvoiceLine[] {
  if (recovered.length === 0) return deterministic;
  const keep = deterministic.filter(isHighConfidencePurchaseLine);
  if (keep.length === 0) return recovered;
  const used = new Set(keep.map(lineKey));
  const merged = [...keep];
  for (const line of recovered) {
    const key = lineKey(line);
    if (used.has(key)) continue;
    merged.push(line);
    used.add(key);
  }
  return merged;
}

export function shouldRecoverInvoiceStructure(input: {
  extractionState?: InvoiceDocument["extractionState"];
  kind: DocumentKind;
  lines: InvoiceLine[];
  text: string;
}): boolean {
  if (!input.text.trim()) return false;
  if (input.kind !== "invoice" && input.kind !== "credit_note" && input.kind !== "unknown") return false;
  const emptyOrUnusable = input.lines.length === 0 || input.lines.every(isUnusablePurchaseLine);
  const ocrLike = input.extractionState === "ocr" || input.extractionState === "ocr_rotated" || input.extractionState === "sparse_text";
  if (ocrLike) return emptyOrUnusable || input.lines.some(isUnusablePurchaseLine);
  return emptyOrUnusable;
}

function chosenNumber(row: StructureCandidateRow, answer: { choice?: string; confidence?: number } | undefined): { raw: string; value: number; index: number } | undefined {
  if (!answer?.choice || answer.choice === STRUCTURE_NONE || (answer.confidence ?? 0) < STRUCTURE_CHOICE_MIN_CONFIDENCE) return undefined;
  const match = row.numbers.find((number) => number.id === answer.choice);
  if (!match || match.value <= 0) return undefined;
  return { raw: match.raw, value: match.value, index: row.text.indexOf(match.raw) };
}

function chosenSpan<T extends StructureSpanCandidate>(candidates: T[], answer: { choice?: string; confidence?: number } | undefined): T | undefined {
  if (!answer?.choice || answer.choice === STRUCTURE_NONE || (answer.confidence ?? 0) < STRUCTURE_CHOICE_MIN_CONFIDENCE) return undefined;
  return candidates.find((candidate) => candidate.id === answer.choice);
}

function formatInvoiceNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  const [integer, fraction] = value.toFixed(2).split(".");
  return `${integer},${fraction}`;
}

function isoToFrenchDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

function rowRole(judgment: StructureJudgment, rowId: string): "product" | "fee" | undefined {
  const role = judgment.roleChoice[rowId];
  if (role?.choice === "product" && (role.confidence ?? 0) >= STRUCTURE_CHOICE_MIN_CONFIDENCE) return "product";
  if (role?.choice === "fee" && (role.confidence ?? 0) >= STRUCTURE_CHOICE_MIN_CONFIDENCE) return "fee";
  if ((judgment.purchaseNoul[rowId] ?? 0) >= PURCHASE_LINE_MIN_NOUL && (!role?.choice || role.choice === STRUCTURE_NONE)) return "product";
  return undefined;
}

export function rebuildInvoicePipeText(input: {
  candidates: StructureCandidates;
  judgment: StructureJudgment;
  document?: Partial<InvoiceDocument>;
}): string {
  const supplier = chosenSpan(input.candidates.suppliers, input.judgment.supplier)?.raw ?? input.document?.supplier;
  const invoiceDate = chosenSpan(input.candidates.dates, input.judgment.invoiceDate)?.iso ?? input.document?.invoiceDate;
  const totals = {
    ht: chosenSpan(input.candidates.amounts, input.judgment.totalHt)?.value,
    vat: chosenSpan(input.candidates.amounts, input.judgment.totalVat)?.value,
    ttc: chosenSpan(input.candidates.amounts, input.judgment.totalTtc)?.value,
  };
  const pipes: string[] = [];
  for (const row of input.candidates.rows) {
    if (!rowRole(input.judgment, row.id)) continue;
    const quantity = chosenNumber(row, input.judgment.quantityChoice[row.id]);
    const unitPrice = chosenNumber(row, input.judgment.unitPriceChoice[row.id]);
    const lineHt = chosenNumber(row, input.judgment.lineHtChoice[row.id]);
    if (!quantity || (!unitPrice && !lineHt)) continue;
    const packaging = chosenSpan(row.packaging, input.judgment.packagingChoice[row.id]);
    const packText = packaging?.raw ?? "";
    const parsedPack = packText ? parsePackaging(packText) : parsePackaging(row.text);
    const unit = parsedPack.packSizeUnit ?? (parsedPack.printedUnit === "unknown" ? "" : parsedPack.printedUnit);
    const cutIndexes = [quantity.index, unitPrice?.index ?? Number.POSITIVE_INFINITY, lineHt?.index ?? Number.POSITIVE_INFINITY, packText ? row.text.indexOf(packText) : Number.POSITIVE_INFINITY].filter((index) => index >= 0);
    const description = row.text.slice(0, Math.min(...cutIndexes)).replace(/[|;]+$/g, "").trim() || row.text;
    pipes.push(`${description} | ${formatInvoiceNumber(quantity.value)} | ${packText} | ${unit} | ${formatInvoiceNumber(unitPrice?.value ?? lineHt!.value)} | ${formatInvoiceNumber(lineHt?.value ?? unitPrice!.value)}`);
  }
  if (pipes.length === 0) return "";
  const header = [
    "FACTURE",
    supplier ? `Fournisseur: ${supplier}` : undefined,
    input.document?.reference ? `Facture: ${input.document.reference}` : undefined,
    invoiceDate ? `Date de facture : ${isoToFrenchDate(invoiceDate)}` : undefined,
  ].filter((line): line is string => Boolean(line));
  const footer = [
    finiteNumber(totals.ht) ? `Total HT: ${formatInvoiceNumber(totals.ht)}` : undefined,
    finiteNumber(totals.vat) ? `TVA: ${formatInvoiceNumber(totals.vat)}` : undefined,
    finiteNumber(totals.ttc) ? `Total TTC: ${formatInvoiceNumber(totals.ttc)}` : undefined,
  ].filter((line): line is string => Boolean(line));
  return [...header, ...pipes, ...footer].join("\n");
}

export function assembleStructuredInvoice(input: {
  candidates: StructureCandidates;
  judgment: StructureJudgment;
  document: Partial<InvoiceDocument>;
  evidenceSource: SourceEvidence["source"];
}): StructuredInvoiceRecovery {
  const reconstructed = rebuildInvoicePipeText(input);
  if (!reconstructed) {
    return { lines: [], supplier: input.document.supplier, invoiceDate: input.document.invoiceDate };
  }
  const parsed = parseInvoiceText(reconstructed, {
    ...input.document,
    extractionSource: input.evidenceSource,
  });
  return {
    lines: parsed.lines,
    supplier: parsed.supplier ?? input.document.supplier,
    invoiceDate: parsed.invoiceDate ?? input.document.invoiceDate,
    totals: parsed.totals,
    evidence: {
      provider: "typesafe",
      model: input.judgment.model,
      confidence: parsed.lines.length > 0 ? PURCHASE_LINE_MIN_NOUL : 0,
      questions: { recovered_lines: parsed.lines.length },
    },
  };
}
