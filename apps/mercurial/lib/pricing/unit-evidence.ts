import Decimal from "decimal.js";
import type { ExtractedLine, NonContentMeasurement, PackFactor, QuantityUnit } from "../contracts";

type Evidence = PackFactor["evidence"];
const D = Decimal.clone({ precision: 120 });
const normalize = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const words = (aliases: string) => new RegExp(`(?:^|[^a-z])(?:${aliases})(?:$|[^a-z])`);
const metricAliases: Record<string, RegExp> = {
  kg: words("kg|kilos?|kilogrammes?|kilograms?"),
  g: words("g|grs?|grammes?|grams?"),
  mg: words("mg|milligrammes?|milligrams?"),
  l: words("l(?!['’])|litres?|liters?"),
  dl: words("dl|decilitres?|deciliters?"),
  cl: words("cl|centilitres?|centiliters?"),
  ml: words("ml|millilitres?|milliliters?"),
};
const pieceAliases = words("pieces?|pces?|pcs?|unites?|units?|u|each|ea|bottes?|bunch(?:es)?");
const containers = words("packs?|cartons?|colis|caisses?|lots?|sacs?|sachets?|poches?|coffrets?|boites?|barquettes?|briques?|bidons?|futs?|pots?|bouteilles?|flacons?|bt|btl|nb\\.?\\s*bout\\.?");
const countPack = /\bc\s*\/\s*(\d+(?:[.,]\d+)?(?:\s*[x×*]\s*\d+(?:[.,]\d+)?)*)(?![\d.,]|\s*[x×*])/;
const parCountPack = /\bpar\s+(\d+(?:[.,]\d+)?(?:\s*[x×*]\s*\d+(?:[.,]\d+)?)*)(?![\d.,]|\s*[x×*])/;
const hasParCount = (text: string) => /\bpar\s+\d/.test(text);
const texts = (evidence: Evidence) => evidence.map((item) => normalize(item.text));
const numbers = (text: string) => [...text.matchAll(/(?<![a-z\d.,−-])(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[.,]\d+)?(?![\d.,])/g)];
const numberValue = (text: string) => text.replace(/[ \u00a0\u202f]/g, "").replace(",", ".");
const priceHeading = /\b(?:p\s*\.?\s*u\b|prix|price)\b|[€$£]\s*\//;
const quantityHeading = /\b(?:quantite|quantites|qte|poids|quantity|qty|weight)\b/;
const quantityEvidence = (evidence: Evidence) => evidence.filter(({ text }) => {
  const normalized = normalize(text);
  return !priceHeading.test(normalized) || normalized.split(/[|\n]/).some((cell) =>
    quantityHeading.test(cell) && !priceHeading.test(cell));
});
/** A complete header and one aligned row identify the quantity's own cell.
 * Description contents and neighboring monetary cells cannot supply its scalar.
 * These temporary cell spans never replace the retained original evidence. */
function quantityCellEvidence(evidence: Evidence): { evidence: Evidence; aligned: boolean } | null {
  const scoped: Evidence = [];
  let aligned = false;
  for (const quote of evidence) {
    const rows = quote.text.split(/\r?\n/u).map(row => row.trim()).filter(Boolean);
    const header = (rows[0] ?? "").split("|").map(cell => cell.trim());
    const columns = header.flatMap((cell, column) =>
      /^(?:quantites?|qte|quantity|qty|poids|weight)$/u.test(normalize(cell)) ? [column] : []);
    if (header.length < 2 || !columns.length || header.some(cell => /\d/u.test(cell))) { scoped.push(quote); continue; }
    aligned = true;
    if (columns.length !== 1 || header.filter(cell => quantityHeading.test(normalize(cell))).length !== 1) return null;
    const values = rows.slice(1).filter(row => row.includes("|"));
    // A product heading or complete dated order caption can precede its row.
    // Competing quantities, malformed rows and second products remain visible.
    if (values.length !== 1 || rows.slice(1).some(row => !row.includes("|") && /\d/u.test(row)
      && (quantityHeading.test(normalize(row)) || !/^commande(?: [a-z]+)? du \d{2}\/\d{2}\/\d{4}$/u.test(normalize(row))))) return null;
    const cells = values[0]!.split("|").map(cell => cell.trim());
    const column = columns[0]!;
    const unitHeader = /^(?:unites?|units?|uom|unit of measure)$/u.test(normalize(header[column + 1] ?? ""));
    const combined = normalize(cells[column] ?? "").match(/^\d+(?:[.,]\d+)?\s+([a-z]+)\.?$/u)?.[1];
    // The native reader may join the numeric Qté and Unité columns into one
    // complete measurement. Only that explicit heading pair permits a shift.
    const joined = cells.length === header.length - 1 && unitHeader && combined
      && (pieceAliases.test(combined) || containers.test(combined)
        || Object.values(metricAliases).some(pattern => pattern.test(combined)));
    if (cells.length !== header.length && !joined) return null;
    const adjacent = joined ? "" : cells[column + 1] ?? "";
    const unit = normalize(adjacent).match(/^([a-z]+)\.?$/u)?.[1];
    const known = unit && unitHeader
      && (pieceAliases.test(unit) || containers.test(unit)
      || Object.values(metricAliases).some(pattern => pattern.test(unit)));
    const cell = [cells[column]!, ...(known ? [adjacent] : [])].join(" | ");
    scoped.push({ page: quote.page, text: `${header[column]}\n${cell}` });
  }
  return { evidence: scoped, aligned };
}
const measurements = (evidence: Evidence) => evidence.flatMap(({ page, text: source }) => {
  const text = normalize(source);
  return numbers(text).flatMap((match) => {
    const unit = text.slice(match.index + match[0].length).match(/^\s*([a-z]+)(?![a-z'’])/)?.[1];
    return unit ? [{ page, value: numberValue(match[0]), unit }] : [];
  });
});
/** A contents heading and one value cell form a scoped measurement. Do not
 * search a whole table for a number that happens to match the model factor. */
const contentsHeaderMeasurements = (evidence: Evidence) => evidence.flatMap(({ page, text: source }) => {
  const match = normalize(source).trim().match(/^(?:cont\.?|contenance|contenu|contents?)\s*\(\s*([a-z]+)\s*\)\s*(?:[|:]\s*)?([\s\S]+)$/);
  if (!match) return [];
  const cell = match[2].trim();
  const values = numbers(cell);
  return values.length === 1 && values[0][0] === cell
    ? [{ page, value: numberValue(cell), unit: match[1] }] : [];
});
const quantityColumns = (evidence: Evidence) => evidence.flatMap(({ page, text }) =>
  normalize(text).split(/\r?\n/).flatMap((row) => {
    const cells = row.split("|").map((cell) => cell.trim());
    let priceColumn = false;
    return cells.slice(0, -1).flatMap((cell, index) => {
      if (priceHeading.test(cell)) priceColumn = true;
      else if (quantityHeading.test(cell)) priceColumn = false;
      if (priceColumn) return [];
      const value = numbers(cell);
      const unit = cells[index + 1].match(/^([a-z]+)\.?$/)?.[1];
      // Only a whole numeric cell beside a whole unit cell establishes this
      // relationship. Never skip a column or borrow a price/header measurement.
      return value.length === 1 && value[0][0] === cell && unit
        ? [{ page, value: numberValue(cell), unit }] : [];
    });
  }));
const metricUnit = (word: string) => Object.entries(metricAliases).find(([, pattern]) => pattern.test(word))?.[0];
const metricMeasurements = (evidence: Evidence) => [...measurements(evidence), ...contentsHeaderMeasurements(evidence)].flatMap((measurement) => {
  const unit = metricUnit(measurement.unit);
  return unit ? [{ ...measurement, unit }] : [];
});
const sourceText = (text: string) => normalize(text).trim().replace(/\s+/g, " ");

function containsSourceSpan(source: string, quote: string): boolean {
  for (let index = source.indexOf(quote); index >= 0; index = source.indexOf(quote, index + 1)) {
    if (!/[a-z0-9]/.test(source[index - 1] ?? "") && !/[a-z0-9]/.test(source[index + quote.length] ?? "")) return true;
  }
  return false;
}

function supportedNonContents(line: ExtractedLine): NonContentMeasurement[] | null {
  const sources = [...line.description.evidence, ...(line.packaging?.evidence ?? [])];
  const roles = line.nonContentMeasurements ?? [];
  for (const role of roles) {
    for (const cited of role.evidence) {
      const quote = sourceText(cited.text);
      // Keep contextual source words: a bare measurement cannot establish its
      // role as an object's capacity/dimension rather than purchased contents.
      const contextual = (quote.match(/[a-z]{2,}/g) ?? []).some((word) =>
        !metricUnit(word) && !/^(?:de|du|des|un|une|et|par|pour|the|of)$/.test(word));
      if (!contextual || !sources.some((source) => source.page === cited.page && containsSourceSpan(sourceText(source.text), quote))) return null;
      if (!metricMeasurements([cited]).some((measurement) => measurement.unit === role.unit.toLowerCase()
        && new D(measurement.value).eq(role.value))) return null;
    }
  }
  return roles;
}

function usesNonContent(value: string, unit: QuantityUnit, roles: NonContentMeasurement[]): boolean {
  return roles.some((role) => role.unit.toLowerCase() === unit.toLowerCase() && new D(role.value).eq(value));
}

const metricScales: Record<string, string> = { kg: "1000", g: "1", mg: "0.001", l: "1000", dl: "100", cl: "10", ml: "1" };
// The label must govern the next measurement in the same bounded clause:
// another number, sentence or table cell breaks that association.
const nonContentPrefix = /\b(?:capacite|capacity|dimensions?)\b[^\d;|\n.!?]{0,64}$/;
const nonContentSuffix = /^\s*\(?\s*(?:de\s+)?(?:capacite|capacity|dimensions?)\b/;
const emptyObjects = "(?:recipients?|bouteilles?|bidons?|flacons?|pots?|cuves?|reservoirs?|conteneurs?|verres?|sacs?|barquettes?|bottles?|containers?|jars?|tanks?|glasses?|cups?)";
const emptyObjectPrefix = new RegExp(`\\b(?:${emptyObjects}\\s+vides?|empty\\s+${emptyObjects})\\s*(?:de\\s+)?[:,(-]?\\s*$`);

/** An omitted model role cannot erase a printed capacity/dimension. Associate
 * the role with this measurement, never every metric in the same description.
 * This only vetoes consumption; it never invents a role to admit piece pricing. */
function usesPrintedNonContent(value: string, unit: QuantityUnit, line: ExtractedLine): boolean {
  const targetUnit = unit.toLowerCase();
  if (!metricScales[targetUnit]) return false;
  const matches = (printedValue: string, printedUnit: string) => {
    const sourceUnit = metricUnit(printedUnit);
    return sourceUnit && dimension(sourceUnit as QuantityUnit) === dimension(unit)
      && new D(printedValue).mul(metricScales[sourceUnit]).eq(new D(value).mul(metricScales[targetUnit]));
  };
  // Preserve negative context even when the provider narrows a field's quote.
  // These row sources can veto a role; they never supply positive factor proof.
  const observations = [line.description, line.supplierReference, line.packaging,
    line.quantity, line.quantityUnit, line.unitPrice, line.unitPriceColumn, line.netAmount];
  const evidence = [...line.packFactors, ...line.discounts,
    ...(line.priceBasis ? [line.priceBasis] : []), ...(line.nonContentMeasurements ?? [])]
    .flatMap((item) => item.evidence);
  const sources = [line.rawText, ...observations.flatMap((observation) => observation
    ? [observation.value, ...observation.evidence.map(({ text }) => text)] : []),
    ...evidence.map(({ text }) => text)];
  return sources.some((source) => {
    const text = normalize(source);
    for (const header of text.matchAll(/\b(?:capacite|capacity|dimensions?)\s*\(\s*([a-z]+)\s*\)\s*(?:[|:]\s*)?/g)) {
      // Only the immediately adjacent cell belongs to this role/unit header.
      const cell = text.slice(header.index! + header[0].length).split(/[|\n;]/, 1)[0].trim();
      const values = numbers(cell);
      if (values.length === 1 && values[0][0] === cell && matches(numberValue(cell), header[1])) return true;
    }
    return numbers(text).some((number) => {
      const after = number.index! + number[0].length;
      const printedUnit = text.slice(after).match(/^\s*([a-z]+)(?![a-z'’])/);
      if (!printedUnit || !matches(numberValue(number[0]), printedUnit[1])) return false;
      const prefix = text.slice(0, number.index), suffix = text.slice(after + printedUnit[0].length);
      return nonContentPrefix.test(prefix) || emptyObjectPrefix.test(prefix) || nonContentSuffix.test(suffix);
    });
  });
}

function pieceMeasurementsAccountedFor(line: ExtractedLine, roles: NonContentMeasurement[]): boolean {
  const observations = [line.description, ...(line.packaging ? [line.packaging] : [])];
  const sources = [...observations.flatMap((observation) => observation.evidence),
    ...(line.quantity?.evidence ?? []), ...(line.quantityUnit?.evidence ?? [])];
  const covered = (measurement: { value: string; unit: string; page?: number }) => roles.some((role) =>
    role.unit.toLowerCase() === measurement.unit && new D(role.value).eq(measurement.value)
    && (measurement.page === undefined || role.evidence.some((cited) => cited.page === measurement.page)));
  return metricMeasurements(sources).every(covered)
    && observations.every((observation) => metricMeasurements([{ page: 1, text: observation.value }])
      .every(({ value, unit }) => covered({ value, unit })));
}

function supportsUnit(unit: QuantityUnit, evidence: Evidence, intermediate = false): boolean {
  return texts(evidence).some((source) => {
    // The U in P.U. belongs to a price heading, not a counted unit.
    const text = source.replace(/\bp\s*\.\s*u(?:\s*\.)?(?![a-z])/g, "");
    if (unit === "piece") return pieceAliases.test(text) || (intermediate && containers.test(text));
    if (unit === "pack") return containers.test(text) || countPack.test(text);
    return metricAliases[unit.toLowerCase()].test(text);
  });
}

function countNotation(factor: PackFactor): string[] | null {
  if (factor.toUnit !== "piece" && factor.toUnit !== "pack") return null;
  for (const text of texts(factor.evidence)) {
    if (factor.fromUnit === "pack" && factor.toUnit === "piece") {
      // A whole outer box/coffret can explicitly count the contained sachets.
      // The bare word sachet remains a container, never a piece-unit alias.
      const contained = [...text.matchAll(/\b(?:boites?|coffrets?)\b(?:\s+[a-z]+){0,6}\s+(\d+)\s+sachets?\b/gu)];
      if (contained.length) {
        // Finite positive packaging syntax. Unknown labels are not a brand
        // witness. DAMMANN and Palace are literal product labels documented at
        // https://www.dammann.fr/fr/c/thes-glaces and
        // https://www.dammann.fr/fr/coffrets-accessoires/coffrets-cadeaux/ .
        // Every count still comes solely from the printed observation; catalog
        // quantities, dimensions, prices and empty-coffret contents are never used.
        const countField = /^(?:(?:the (?:glace|vert|noir|blanc) (?:touareg|exotic) )?boites? de \d+ sachets?(?: dammann(?: freres)?)?|coffrets? palace bois \d+ sachets? cristal(?: suremballes?)?(?: dammann(?: freres)?)?)$/u;
        if (contained.length !== 1 || text.match(/\b\d+\s+sachets?\b/gu)?.length !== 1
          || !countField.test(text.trim())
          || !/^[a-z '’.-]*\b(?:boites?|coffrets?)\b(?:\s+[a-z]+){0,6}\s+\d+\s+sachets?\b[a-z '’.-]*$/u.test(text.trim())
          || text.match(/\b(?:packs?|lots?|cartons?|colis|caisses?|sacs?|poches?|coffrets?|boites?)\b/gu)?.length !== 1
          || /\b(?:sans|sauf|hors|moins|plus|ne|pas|non|inclus|offerts?|gratuits?|bonus|supplements?|double|triple|without|except)\b/u.test(text)
          || priceHeading.test(text) || /[€$£]/u.test(text) || countPack.test(text) || hasParCount(text)
          || !new D(contained[0]![1]!).gt(0)) return null;
        return [new D(contained[0]![1]!).toFixed()];
      }
    }
    if (hasParCount(text)) {
      // PAR is a count pack only within one container-description cell. A bare
      // number, pricing expression, second count or metric suffix is ambiguous.
      const cells = text.split(/[|\n]/).filter(hasParCount);
      if (cells.length !== 1 || text.match(/\bpar\s+\d/g)?.length !== 1 || countPack.test(text)) return null;
      const cell = cells[0];
      const match = cell.match(parCountPack);
      if (!match || !containers.test(cell.slice(0, match.index)) || priceHeading.test(text) || /\b(?:tarifs?|couts?|costs?)\b|[€$£]/.test(text)) return null;
      const tail = cell.slice(match.index! + match[0].length).trim();
      if (tail && !/^(?:pieces?|pces?|pcs?|unites?|units?)\.?$/.test(tail)) return null;
      const parts = match[1].split(/\s*[x×*]\s*/).map((value) => new D(value.replace(",", ".")));
      return parts.every((value) => value.isInteger() && value.gt(0)) ? parts.map((value) => value.toFixed()) : null;
    }
    const match = text.match(countPack);
    if (!match) continue;
    // A following product word does not erase a count, but an adjacent metric
    // unit makes this a contents measurement rather than a piece count.
    const adjacent = text.slice(match.index! + match[0].length).match(/^\s*([a-z]+)/)?.[1];
    if (adjacent && metricUnit(adjacent)) continue;
    return match[1].split(/\s*[x×*]\s*/).map((value) => new D(value.replace(",", ".")).toFixed());
  }
  return null;
}

function supportsFactor(factor: PackFactor): boolean {
  const notation = countNotation(factor);
  if (notation) return notation.some((value) => new D(value).eq(factor.factor))
    || notation.reduce((value, part) => value.mul(part), new D(1)).eq(factor.factor);
  // Do not rescue rejected PAR context from an incidental "number pieces" span.
  if ((factor.toUnit === "piece" || factor.toUnit === "pack") && texts(factor.evidence).some(hasParCount)) return false;
  // Check a numeric measurement and its adjacent unit, never an unrelated price
  // or reference number elsewhere in a quote. This does not create a factor.
  return [...measurements(factor.evidence), ...contentsHeaderMeasurements(factor.evidence)].some(({ value, unit }) => new D(value).eq(factor.factor)
    && supportsUnit(factor.toUnit, [{ page: 1, text: unit }]));
}

function completeCountNotations(factors: PackFactor[]): boolean {
  const groups = new Map<string, { expected: Decimal; supplied: Decimal }>();
  for (const factor of factors) {
    const notation = countNotation(factor);
    if (!notation) continue;
    const key = notation.join("x");
    const group = groups.get(key) ?? { expected: notation.reduce((value, part) => value.mul(part), new D(1)), supplied: new D(1) };
    group.supplied = group.supplied.mul(factor.factor);
    groups.set(key, group);
  }
  return [...groups.values()].every(({ expected, supplied }) => expected.eq(supplied));
}

function dimension(unit: QuantityUnit): string | null {
  if (unit === "pack") return null;
  if (unit === "piece") return "piece";
  return ["kg", "g", "mg"].includes(unit) ? "kg" : "L";
}

function supportsConversion(start: QuantityUnit, evidence: Evidence, line: ExtractedLine, countedPieceBasis = false): boolean {
  const roles = supportedNonContents(line);
  if (!roles) return false;
  let current = start;
  let converted = false;
  const applied: PackFactor[] = [];
  for (let index = 0; index < line.packFactors.length; index++) {
    const factor = line.packFactors[index];
    if (index > 0 && line.packFactors[index - 1].toUnit !== factor.fromUnit) return false;
    if (factor.fromUnit === current) {
      if (!supportsFactor(factor) || usesNonContent(factor.factor, factor.toUnit, roles) || usesPrintedNonContent(factor.factor, factor.toUnit, line)) return false;
      current = factor.toUnit;
      converted = true;
      applied.push(factor);
    } else if (converted) return false;
  }
  if ((!supportsUnit(start, evidence, converted) && !(start === "piece" && !converted && countedPieceBasis)) || current === "pack") return false;
  if (!completeCountNotations(applied)) return false;
  if (!converted && line.packFactors.length && dimension(current) !== dimension(line.packFactors.at(-1)!.toUnit)) return false;
  // Counts do not resolve metric contents. A separately evidenced non-content
  // interpretation is required regardless of field placement or applied factors.
  if (current === "piece" && !pieceMeasurementsAccountedFor(line, roles)) return false;
  return true;
}

/** Model enum values are not evidence. Keep unestablished quantity semantics
 * visible and unpriced, even when dividing the amount by the number reconciles. */
export function hasSupportedQuantityEvidence(line: ExtractedLine): boolean {
  if (!line.quantity || !line.quantityUnit) return false;
  if (usesNonContent(line.quantity.value, line.quantityUnit.value, line.nonContentMeasurements ?? []) || usesPrintedNonContent(line.quantity.value, line.quantityUnit.value, line)) return false;
  const ownQuantity = quantityCellEvidence(quantityEvidence(line.quantity.evidence));
  const unitQuantity = quantityCellEvidence(quantityEvidence(line.quantityUnit.evidence));
  if (!ownQuantity || !unitQuantity) return false;
  const ownEvidence = ownQuantity.evidence;
  const value = new D(line.quantity.value);
  if (!texts(ownEvidence).some((text) => numbers(text).some((number) => value.eq(numberValue(number[0]))))) return false;
  const knownUnit = ({ unit }: { unit: string }) =>
    pieceAliases.test(unit) || containers.test(unit) || Object.values(metricAliases).some((pattern) => pattern.test(unit));
  const agreesWithQuantity = (measurement: { value: string; unit: string }) => value.eq(measurement.value)
    && supportsUnit(line.quantityUnit!.value, [{ page: 1, text: measurement.unit }], line.packFactors.length > 0);
  // Separate unit evidence may contain both a bottle count and its contents.
  // A matching explicit count must agree with the observed raw quantity unit.
  if (ownQuantity.aligned && measurements(unitQuantity.evidence).filter(knownUnit)
    .some(measurement => value.eq(measurement.value) && !agreesWithQuantity(measurement))) return false;
  const columns = quantityColumns(ownEvidence).filter(knownUnit);
  // Competing unlabeled number/unit cells do not identify which is quantity.
  // Withhold rather than choosing whichever happens to match the model value.
  if (columns.some((measurement) => !agreesWithQuantity(measurement))) return false;
  const ownMeasurements = [...measurements(ownEvidence), ...columns].filter(knownUnit);
  // A carton count cannot borrow kg from a price column; g and kg are distinct
  // raw observations even though they eventually normalize to the same dimension.
  if (ownMeasurements.length && !ownMeasurements.some(agreesWithQuantity)) return false;
  return supportsConversion(line.quantityUnit.value,
    [...unitQuantity.evidence, ...ownEvidence], line);
}

function supportsCountedPieceBasis(line: ExtractedLine, count: string): boolean {
  if (line.quantityUnit?.value !== "pack") return false;
  let unit: QuantityUnit = "pack";
  let amount = new D(1);
  const applied: PackFactor[] = [];
  for (const factor of line.packFactors) {
    if (unit === "piece") break;
    if (factor.fromUnit !== unit || !supportsFactor(factor)) return false;
    amount = amount.mul(factor.factor);
    unit = factor.toUnit;
    applied.push(factor);
  }
  return unit === "piece" && completeCountNotations(applied) && amount.eq(count);
}

export function hasSupportedPriceBasis(line: ExtractedLine): boolean {
  const basis = line.priceBasis;
  if (!basis) return false;
  const basisFactor: PackFactor = {
    factor: basis.quantity, fromUnit: basis.unit, toUnit: basis.unit, evidence: basis.evidence,
  };
  const count = basis.unit === "piece" ? countNotation(basisFactor) : null;
  const completeCount = count !== null
    && count.reduce((value, part) => value.mul(part), new D(1)).eq(basis.quantity);
  // Conversion chains may record individual count terms; a price denominator
  // must own their whole product. That same printed count establishes pieces
  // without requiring an extra noun absent from a contextual container cell.
  if (count && !completeCount) return false;
  const countedPieceBasis = completeCount && supportsCountedPieceBasis(line, basis.quantity);
  // An explicit piece noun cannot make conflicting package contents coherent.
  // Ordinary price-per-piece evidence has no contextual pack notation here.
  if (count && line.quantityUnit?.value === "pack" && !countedPieceBasis) return false;
  if (usesNonContent(basis.quantity, basis.unit, line.nonContentMeasurements ?? []) || usesPrintedNonContent(basis.quantity, basis.unit, line)
    || !supportsConversion(basis.unit, basis.evidence, line, countedPieceBasis)) return false;
  // A plain /kg denotes one kg; a per-hundred basis requires that printed count.
  return new D(basis.quantity).eq(1) || supportsFactor(basisFactor);
}
