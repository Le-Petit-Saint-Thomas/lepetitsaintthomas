import Decimal from 'decimal.js';
export type BenchmarkClass = 'purchase' | 'excluded' | 'indeterminate';
export type PrintedNumbers = { quantity: string | null; unitPrice: string | null; lineTotal: string | null };
export type BenchmarkLine = {
  id: string;
  label: string;
  /** Text printed on this observed row, used only as identity evidence. */
  sourceText?: string;
  /** Optional values transcribed from the PDF, never inferred from expected prices. */
  supplierReference?: string | null;
  rowLabel?: string;
  printed: PrintedNumbers;
  printedQuantityAlternates?: readonly string[];
  baseQuantity: string | null;
  baseUnit: 'kg' | 'L' | 'piece' | null;
  normalizedPrice: string | null;
};
export type BenchmarkInvoice = { number: string | null; classification: BenchmarkClass; lines: BenchmarkLine[] };
export type BenchmarkDocument = { id: string; sha256: string; invoices: BenchmarkInvoice[] };
export type Tally = { expected: number; correct: number; wrong: number; absent: number };
export type BenchmarkScore = {
  classification: { expected: number; correct: number; incorrect: number; excludedAdmitted: number };
  lines: { expected: number; found: number; missing: number; extra: number };
  printed: Tally;
  conversions: Tally;
  prices: { expected: number; correct: number; incorrectAdmitted: number; abstained: number };
  missingLines: string[];
  issues: string[];
};

function equalDecimal(left: string | null, right: string | null): boolean {
  if (left === null || right === null) return left === right;
  try { return new Decimal(left.replace(',', '.')).equals(new Decimal(right.replace(',', '.'))); }
  catch { return false; }
}
function labelKey(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/(\d)\s*°/g, '$1 degre ')
    .replace(/\bdegres\b/g, 'degre')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function labelAlternatives(line: BenchmarkLine): string[] {
  return [...new Set([line.label, line.rowLabel].filter((value): value is string => !!value).map(labelKey).filter(Boolean))];
}
function compatibleReference(expected: BenchmarkLine, actual: BenchmarkLine): boolean {
  return !expected.supplierReference || !actual.supplierReference || labelKey(expected.supplierReference) === labelKey(actual.supplierReference);
}
function labelSimilarity(left: string, right: string): number {
  const a = new Set(labelKey(left).split(' ').filter(Boolean));
  const b = new Set(labelKey(right).split(' ').filter(Boolean));
  const common = [...a].filter(token => b.has(token)).length;
  return common / (a.size + b.size - common || 1);
}
function fuzzyLabelScore(expected: BenchmarkLine, actual: BenchmarkLine): number {
  // Exact printed-row alternatives are assigned earlier. A fuzzy match must
  // preserve every word of the full expected identity, including a variant
  // in the middle of a shared heading. The observed row's source text may
  // supply a word omitted from its summarized description; pure numeric
  // tokens cannot be supplied that way.
  const expectedTerms = new Set(labelKey(expected.label).split(' ').filter(Boolean));
  if (expectedTerms.size < 2) return 0;
  const actualTerms = new Set(labelKey(actual.label).split(' ').filter(Boolean));
  const sourceWords = new Set(labelKey(actual.sourceText ?? '').split(' ').filter(term => /[a-z]/.test(term)));
  if (![...expectedTerms].every(term => actualTerms.has(term) || sourceWords.has(term))) return 0;
  const common = [...expectedTerms].filter(term => actualTerms.has(term)).length;
  if (common < 2) return 0;
  return common / expectedTerms.size + labelSimilarity(expected.label, actual.label);
}
function blankTally(): Tally { return { expected: 0, correct: 0, wrong: 0, absent: 0 }; }
function scoreValue(tally: Tally, expected: string | null, actual: string | null, issue: string, issues: string[], alternates: readonly string[] = []): void {
  if (expected === null) return;
  tally.expected++;
  if (actual === null) { tally.absent++; issues.push(`${issue}: absent`); }
  else if ([expected, ...alternates].some(value => equalDecimal(value, actual))) tally.correct++;
  else { tally.wrong++; issues.push(`${issue}: wrong`); }
}

export function scoreDocument(expected: BenchmarkDocument, actual: BenchmarkDocument): BenchmarkScore {
  if (expected.sha256 !== actual.sha256 || expected.id !== actual.id) throw new Error('Document identity mismatch');
  const result: BenchmarkScore = {
    classification: { expected: 0, correct: 0, incorrect: 0, excludedAdmitted: 0 },
    lines: { expected: 0, found: 0, missing: 0, extra: 0 },
    printed: blankTally(), conversions: blankTally(),
    prices: { expected: 0, correct: 0, incorrectAdmitted: 0, abstained: 0 },
    missingLines: [], issues: [],
  };
  const remaining = [...actual.invoices];
  for (const invoice of expected.invoices) {
    result.classification.expected++;
    let index = remaining.findIndex(candidate => invoice.number && candidate.number === invoice.number);
    if (index < 0) index = 0;
    const observed = remaining.splice(index, 1)[0];
    if (!observed || observed.classification !== invoice.classification) {
      result.classification.incorrect++;
      result.issues.push(`${invoice.number ?? 'unknown'}: classification`);
      if (invoice.classification === 'excluded' && observed?.classification === 'purchase') result.classification.excludedAdmitted++;
    } else result.classification.correct++;
    if (invoice.classification !== 'purchase') {
      if (observed?.classification === 'purchase') {
        result.lines.extra += observed.lines.length;
        result.prices.incorrectAdmitted += observed.lines.filter(line => line.normalizedPrice !== null).length;
      }
      continue;
    }
    result.lines.expected += invoice.lines.length;
    const unused = [...(observed?.lines ?? [])];
    const matches: Array<BenchmarkLine | undefined> = Array.from({ length: invoice.lines.length });
    // Reserve exact full descriptions before shorter row-label alternatives.
    // A prefix or shared row heading must not consume another variant's exact row.
    for (let lineIndex = 0; lineIndex < invoice.lines.length; lineIndex++) {
      if (matches[lineIndex]) continue;
      const line = invoice.lines[lineIndex]!;
      const key = labelKey(line.label);
      const matchIndex = unused.findIndex(candidate => compatibleReference(line, candidate) && labelKey(candidate.label) === key);
      if (matchIndex >= 0) matches[lineIndex] = unused.splice(matchIndex, 1)[0];
    }
    for (let lineIndex = 0; lineIndex < invoice.lines.length; lineIndex++) {
      if (matches[lineIndex]) continue;
      const line = invoice.lines[lineIndex]!;
      const keys = labelAlternatives(line);
      const matchIndex = unused.findIndex(candidate => compatibleReference(line, candidate)
        && labelAlternatives(candidate).some(key => keys.includes(key)
          && (key === labelKey(line.label) || key === labelKey(candidate.label))));
      if (matchIndex >= 0) matches[lineIndex] = unused.splice(matchIndex, 1)[0];
    }
    // A printed article code can bridge OCR noise only when it identifies a
    // unique row on each complete invoice side. Some suppliers reuse one code
    // for several named variants; exact matches must not make a reused code
    // appear unique among the remaining rows.
    for (let lineIndex = 0; lineIndex < invoice.lines.length; lineIndex++) {
      if (matches[lineIndex]) continue;
      const reference = invoice.lines[lineIndex]!.supplierReference;
      if (!reference) continue;
      const key = labelKey(reference);
      const expectedCount = invoice.lines.filter(line => line.supplierReference && labelKey(line.supplierReference) === key).length;
      const actualCount = (observed?.lines ?? []).filter(line => line.supplierReference && labelKey(line.supplierReference) === key).length;
      if (expectedCount !== 1 || actualCount !== 1) continue;
      const matchIndex = unused.findIndex(line => line.supplierReference && labelKey(line.supplierReference) === key);
      if (matchIndex >= 0) matches[lineIndex] = unused.splice(matchIndex, 1)[0];
    }
    const remainingExpected = invoice.lines.map((line, index) => ({ line, index })).filter(({ index }) => !matches[index]);
    const candidates = remainingExpected.map(({ line, index }) => ({
      index,
      count: unused.filter(candidate => compatibleReference(line, candidate) && fuzzyLabelScore(line, candidate) > 0).length,
      specificity: labelKey(line.label).split(' ').length,
    })).sort((a, b) => a.count - b.count || b.specificity - a.specificity || a.index - b.index);
    for (const { index } of candidates) {
      const line = invoice.lines[index]!;
      let matchIndex = -1;
      let best = 0;
      for (let candidateIndex = 0; candidateIndex < unused.length; candidateIndex++) {
        const candidate = unused[candidateIndex]!;
        if (!compatibleReference(line, candidate)) continue;
        const score = fuzzyLabelScore(line, candidate);
        if (score > best) { best = score; matchIndex = candidateIndex; }
      }
      if (matchIndex >= 0) matches[index] = unused.splice(matchIndex, 1)[0];
    }
    for (let lineIndex = 0; lineIndex < invoice.lines.length; lineIndex++) {
      const line = invoice.lines[lineIndex]!;
      const found = matches[lineIndex];
      const location = `${invoice.number ?? 'unknown'}:${line.id}`;
      if (!found) {
        result.lines.missing++; result.missingLines.push(location);
        for (const field of ['quantity', 'unitPrice', 'lineTotal'] as const)
          scoreValue(result.printed, line.printed[field], null, `${location}:${field}`, result.issues);
        if (line.baseQuantity !== null && line.baseUnit !== null) { result.conversions.expected++; result.conversions.absent++; }
        if (line.normalizedPrice !== null) { result.prices.expected++; result.prices.abstained++; }
        continue;
      }
      result.lines.found++;
      for (const field of ['quantity', 'unitPrice', 'lineTotal'] as const) {
        scoreValue(result.printed, line.printed[field], found.printed[field], `${location}:${field}`, result.issues, field === 'quantity' ? line.printedQuantityAlternates : []);
      }
      if (line.baseQuantity !== null && line.baseUnit !== null) {
        result.conversions.expected++;
        if (found.baseQuantity === null || found.baseUnit === null) { result.conversions.absent++; result.issues.push(`${location}: conversion absent`); }
        else if (found.baseUnit === line.baseUnit && equalDecimal(line.baseQuantity, found.baseQuantity)) result.conversions.correct++;
        else { result.conversions.wrong++; result.issues.push(`${location}: conversion wrong`); }
      }
      if (line.normalizedPrice !== null) result.prices.expected++;
      if (found.normalizedPrice === null) result.prices.abstained++;
      else if (line.normalizedPrice !== null && equalDecimal(line.normalizedPrice, found.normalizedPrice) && line.baseUnit === found.baseUnit && equalDecimal(line.baseQuantity, found.baseQuantity)) result.prices.correct++;
      else { result.prices.incorrectAdmitted++; result.issues.push(`${location}: price incorrect admitted`); }
    }
    result.lines.extra += unused.length;
    result.prices.incorrectAdmitted += unused.filter(line => line.normalizedPrice !== null).length;
  }
  if (expected.invoices.every(invoice => invoice.classification === 'excluded')) {
    for (const invoice of remaining) {
      if (invoice.classification === 'purchase') {
        result.classification.excludedAdmitted++;
        result.issues.push(`${invoice.number ?? 'unknown'}: unexpected purchase in excluded PDF`);
      }
    }
  }
  result.lines.extra += remaining.reduce((count, invoice) => count + invoice.lines.length, 0);
  result.prices.incorrectAdmitted += remaining.reduce((count, invoice) => count + (invoice.classification === 'purchase' ? invoice.lines.filter(line => line.normalizedPrice !== null).length : 0), 0);
  return result;
}

export type CorpusScore = Omit<BenchmarkScore, 'missingLines' | 'issues'> & {
  documents: Array<{ id: string; score: BenchmarkScore }>;
};

export function scoreCorpus(expected: BenchmarkDocument[], actual: BenchmarkDocument[]): CorpusScore {
  const observed = new Map(actual.map(document => [document.id, document]));
  const report: CorpusScore = {
    classification: { expected: 0, correct: 0, incorrect: 0, excludedAdmitted: 0 },
    lines: { expected: 0, found: 0, missing: 0, extra: 0 },
    printed: blankTally(), conversions: blankTally(),
    prices: { expected: 0, correct: 0, incorrectAdmitted: 0, abstained: 0 },
    documents: [],
  };
  for (const reference of expected) {
    const result = scoreDocument(reference, observed.get(reference.id) ?? { id: reference.id, sha256: reference.sha256, invoices: [] });
    report.documents.push({ id: reference.id, score: result });
    for (const key of ['classification', 'lines', 'printed', 'conversions', 'prices'] as const) {
      for (const [metric, value] of Object.entries(result[key])) {
        (report[key] as unknown as Record<string, number>)[metric] += value as number;
      }
    }
  }
  return report;
}

export function acceptanceFailures(set: 'initial' | 'holdout', score: CorpusScore, failures: ReadonlyArray<unknown>): string[] {
  const failed: string[] = [];
  if (failures.length) failed.push('failed or incomplete documents');
  if (score.prices.incorrectAdmitted) failed.push('incorrect admitted prices');
  if (score.classification.excludedAdmitted) failed.push('excluded documents admitted');
  if (set === 'initial') {
    if (score.classification.correct !== score.classification.expected) failed.push('incorrect classifications');
    if (score.lines.found !== score.lines.expected) failed.push('missing product lines');
    if (score.printed.correct !== score.printed.expected) failed.push('printed numeric errors');
  } else {
    if (score.lines.expected === 0 || score.lines.found / score.lines.expected < 0.98) failed.push('line recall below 98%');
  }
  return failed;
}
