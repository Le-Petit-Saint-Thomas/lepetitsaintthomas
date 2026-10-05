import { describe, expect, it } from 'vitest';
import { scoreDocument, type BenchmarkDocument } from './evaluation-mercurial';

const expected: BenchmarkDocument = {
  id: 'synthetic-1', sha256: 'synthetic', invoices: [{
    number: 'A1', classification: 'purchase', lines: [
      { id: 'a', label: 'Cafe 1 kg', printed: { quantity: '8', unitPrice: '30.52', lineTotal: '195.36' }, baseQuantity: '8', baseUnit: 'kg', normalizedPrice: '24.42' },
      { id: 'b', label: 'The vert', printed: { quantity: '1', unitPrice: '5', lineTotal: '5' }, baseQuantity: null, baseUnit: null, normalizedPrice: null },
      { id: 'c', label: 'The vert', printed: { quantity: '1', unitPrice: '5', lineTotal: '5' }, baseQuantity: null, baseUnit: null, normalizedPrice: null },
    ],
  }],
};

describe('scoreDocument', () => {
  it('counts repeated lines separately and reports missing lines', () => {
    const actual: BenchmarkDocument = { ...expected, invoices: [{ ...expected.invoices[0]!, lines: [expected.invoices[0]!.lines[0]!, expected.invoices[0]!.lines[1]!] }] };
    const result = scoreDocument(expected, actual);
    expect(result.lines).toEqual({ expected: 3, found: 2, missing: 1, extra: 0 });
    expect(result.missingLines).toEqual(['A1:c']);
    expect(result.printed).toEqual({ expected: 9, correct: 6, wrong: 0, absent: 3 });
  });

  it('scores printed figures, conversion, wrong admitted price and abstention independently', () => {
    const actual: BenchmarkDocument = { ...expected, invoices: [{ ...expected.invoices[0]!, lines: [
      { ...expected.invoices[0]!.lines[0]!, printed: { quantity: '8.0', unitPrice: '30.52', lineTotal: '195.30' }, baseQuantity: '8', normalizedPrice: '30.52' },
      { ...expected.invoices[0]!.lines[1]!, normalizedPrice: null },
      { ...expected.invoices[0]!.lines[2]!, normalizedPrice: '5' },
    ] }] };
    const result = scoreDocument(expected, actual);
    expect(result.printed).toEqual({ expected: 9, correct: 8, wrong: 1, absent: 0 });
    expect(result.conversions).toEqual({ expected: 1, correct: 1, wrong: 0, absent: 0 });
    expect(result.prices).toEqual({ expected: 1, correct: 0, incorrectAdmitted: 2, abstained: 1 });
  });

  it('matches harmless description suffixes without merging distinct variants', () => {
    const actual: BenchmarkDocument = { ...expected, invoices: [{ ...expected.invoices[0]!, lines: [
      { ...expected.invoices[0]!.lines[0]!, label: 'Cafe 1 kg arabica' },
      { ...expected.invoices[0]!.lines[1]!, label: 'The vert' },
      { ...expected.invoices[0]!.lines[2]!, label: 'The noir' },
    ] }] };
    const result = scoreDocument(expected, actual);
    expect(result.lines).toEqual({ expected: 3, found: 2, missing: 1, extra: 1 });
  });

  it('reserves exact normalized variants before matching a shorter prefix', () => {
    const short = { id: 'short', label: 'Cafe grains', printed: { quantity: '1', unitPrice: '2', lineTotal: '2' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const long = { id: 'long', label: 'Cafe grains decafeine', printed: { quantity: '3', unitPrice: '4', lineTotal: '12' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'variants', sha256: 'variants', invoices: [{ number: 'V', classification: 'purchase', lines: [short, long] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [long, short] }] };
    const score = scoreDocument(reference, observed);
    expect(score.lines).toEqual({ expected: 2, found: 2, missing: 0, extra: 0 });
    expect(score.printed).toEqual({ expected: 6, correct: 6, wrong: 0, absent: 0 });
  });

  it('keeps a substituted variant missing and extra after exact assignment', () => {
    const short = { id: 'short', label: 'Cafe grains', printed: { quantity: '1', unitPrice: '2', lineTotal: '2' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const long = { id: 'long', label: 'Cafe grains decafeine', printed: { quantity: '3', unitPrice: '4', lineTotal: '12' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const substituted = { ...long, label: 'Cafe grains caramel' };
    const reference: BenchmarkDocument = { id: 'variants', sha256: 'variants', invoices: [{ number: 'V', classification: 'purchase', lines: [short, long] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [substituted, short] }] };
    const score = scoreDocument(reference, observed);
    expect(score.lines).toEqual({ expected: 2, found: 1, missing: 1, extra: 1 });
    expect(score.missingLines).toEqual(['V:long']);
  });

  it('uses an evidenced supplier reference to bridge OCR noise but rejects conflicting references', () => {
    const line = { id: 'first', label: 'Ceramic blue vase North Ridge', supplierReference: 'SKU-482', printed: { quantity: '7', unitPrice: '1.23', lineTotal: '8.61' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'codes', sha256: 'codes', invoices: [{ number: 'V', classification: 'purchase', lines: [line] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...line, label: 'Ceramic blu vase North Ridge warehouse note', supplierReference: 'SKU-482' }] }] };
    expect(scoreDocument(reference, observed).lines.found).toBe(1);
    const conflict: BenchmarkDocument = { ...observed, invoices: [{ ...observed.invoices[0]!, lines: [{ ...observed.invoices[0]!.lines[0]!, label: line.label, supplierReference: 'SKU-999' }] }] };
    expect(scoreDocument(reference, conflict).lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
  });

  it('keeps distinct labels with the same supplier code paired by exact text', () => {
    const north = { id: 'north', label: 'Ceramic lantern north', supplierReference: 'COLLECTION-7', printed: { quantity: '1', unitPrice: '3', lineTotal: '3' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const south = { ...north, id: 'south', label: 'Ceramic lantern south', printed: { quantity: '2', unitPrice: '4', lineTotal: '8' } } as const;
    const reference: BenchmarkDocument = { id: 'codes', sha256: 'codes', invoices: [{ number: 'V', classification: 'purchase', lines: [north, south] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [south, north] }] };
    expect(scoreDocument(reference, observed).printed).toEqual({ expected: 6, correct: 6, wrong: 0, absent: 0 });
  });

  it('does not use a reused code to replace a missing variant', () => {
    const north = { id: 'north', label: 'Ceramic lantern north', supplierReference: 'COLLECTION-7', printed: { quantity: '1', unitPrice: '3', lineTotal: '3' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const south = { ...north, id: 'south', label: 'Ceramic lantern south' } as const;
    const east = { ...north, id: 'east', label: 'Ceramic lantern east' } as const;
    const reference: BenchmarkDocument = { id: 'codes', sha256: 'codes', invoices: [{ number: 'V', classification: 'purchase', lines: [north, south] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [north, east] }] };
    expect(scoreDocument(reference, observed).lines).toEqual({ expected: 2, found: 1, missing: 1, extra: 1 });
  });

  it('matches a visually transcribed row label under a shared table heading with multiplicity', () => {
    const row = { id: 'first', label: 'Workshop Series Compass', rowLabel: 'Compass', printed: { quantity: '2', unitPrice: '4', lineTotal: '8' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'heading', sha256: 'heading', invoices: [{ number: 'V', classification: 'purchase', lines: [row, { ...row, id: 'gift', label: 'Workshop Series Compass gift', printed: { quantity: '1', unitPrice: null, lineTotal: '0' } }] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...row, label: 'Compass' }, { ...row, id: 'gift', label: 'Compass', printed: { quantity: '1', unitPrice: null, lineTotal: '0' } }] }] };
    expect(scoreDocument(reference, observed).lines).toEqual({ expected: 2, found: 2, missing: 0, extra: 0 });
    const oneRow: BenchmarkDocument = { ...observed, invoices: [{ ...observed.invoices[0]!, lines: observed.invoices[0]!.lines.slice(0, 1) }] };
    expect(scoreDocument(reference, oneRow).lines).toEqual({ expected: 2, found: 1, missing: 1, extra: 0 });
  });

  it('matches full observed descriptions when a short printed row label is also recorded', () => {
    const tumbler = { id: 'tumbler', label: 'Atlas Studio Tumbler', rowLabel: 'Tumbler', printed: { quantity: '7', unitPrice: '13', lineTotal: '91' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const beaker = { id: 'beaker', label: 'Atlas Studio Beaker', rowLabel: 'Beaker', printed: { quantity: '4', unitPrice: '17', lineTotal: '68' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'full-heading', sha256: 'full-heading', invoices: [{ number: 'F', classification: 'purchase', lines: [tumbler, beaker] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [
      { ...beaker, rowLabel: undefined, label: 'Atlas Studio Beaker handmade carton of six' },
      { ...tumbler, rowLabel: undefined, label: 'Atlas Studio Tumbler handmade carton of six' },
    ] }] };
    const score = scoreDocument(reference, observed);
    expect(score.lines).toEqual({ expected: 2, found: 2, missing: 0, extra: 0 });
    expect(score.printed).toEqual({ expected: 6, correct: 6, wrong: 0, absent: 0 });
  });

  it('keeps repeated short row labels aligned to distinct full variants without numeric matching', () => {
    const regular = { id: 'regular', label: 'Atlas Studio Cup', rowLabel: 'Cup', printed: { quantity: '7', unitPrice: '13', lineTotal: '91' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const breakage = { id: 'breakage', label: 'Atlas Studio Cup gift breakage', rowLabel: 'Cup', printed: { quantity: '1', unitPrice: null, lineTotal: '0' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'same-row', sha256: 'same-row', invoices: [{ number: 'F', classification: 'purchase', lines: [regular, breakage] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [
      { ...breakage, label: 'Atlas Studio Cup handmade carton of six breakage', sourceText: 'Atlas Studio Cup gift breakage' },
      { ...regular, label: 'Atlas Studio Cup handmade carton of six' },
    ] }] };
    const score = scoreDocument(reference, observed);
    expect(score.lines).toEqual({ expected: 2, found: 2, missing: 0, extra: 0 });
    expect(score.printed).toEqual({ expected: 5, correct: 5, wrong: 0, absent: 0 });
    const onlyBreakage: BenchmarkDocument = { ...observed, invoices: [{ ...observed.invoices[0]!, lines: observed.invoices[0]!.lines.slice(0, 1) }] };
    const missingRegular = scoreDocument(reference, onlyBreakage);
    expect(missingRegular.lines).toEqual({ expected: 2, found: 1, missing: 1, extra: 0 });
    expect(missingRegular.missingLines).toEqual(['F:regular']);
    expect(missingRegular.printed).toEqual({ expected: 5, correct: 2, wrong: 0, absent: 3 });
  });

  it('does not let a row-label alternative replace a different variant or foreign supplier code', () => {
    const blue = { id: 'blue', label: 'Atlas Studio Beaker blue', rowLabel: 'Beaker blue', supplierReference: 'AS-73', printed: { quantity: '2', unitPrice: '9', lineTotal: '18' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'guard', sha256: 'guard', invoices: [{ number: 'F', classification: 'purchase', lines: [blue] }] };
    const red: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...blue, rowLabel: undefined, supplierReference: null, label: 'Atlas Studio Beaker red' }] }] };
    expect(scoreDocument(reference, red).lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
    const foreign: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...blue, rowLabel: undefined, label: 'Atlas Studio Beaker blue', supplierReference: 'OTHER-73' }] }] };
    expect(scoreDocument(reference, foreign).lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
  });

  it('rejects a substituted final variant even when a long shared heading dominates tokens', () => {
    const blue = { id: 'blue', label: 'Atlas Studio hand blown Cup blue', rowLabel: 'Cup blue', printed: { quantity: '2', unitPrice: '9', lineTotal: '18' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'long-variant', sha256: 'long-variant', invoices: [{ number: 'F', classification: 'purchase', lines: [blue] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...blue, rowLabel: undefined, label: 'Atlas Studio hand blown Cup red' }] }] };
    expect(scoreDocument(reference, observed).lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
  });

  it('does not credit a middle variant substitution that shares a generic final noun and prices', () => {
    const blue = { id: 'blue', label: 'Orion Studio handmade blown blue cup', rowLabel: 'blue cup', printed: { quantity: '3', unitPrice: '14', lineTotal: '42' }, baseQuantity: '3', baseUnit: 'piece', normalizedPrice: '14' } as const;
    const reference: BenchmarkDocument = { id: 'middle-variant', sha256: 'middle-variant', invoices: [{ number: 'F', classification: 'purchase', lines: [blue] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...blue, rowLabel: undefined, label: 'Orion Studio handmade blown red cup' }] }] };
    const score = scoreDocument(reference, observed);
    expect(score.lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
    expect(score.printed).toEqual({ expected: 3, correct: 0, wrong: 0, absent: 3 });
    expect(score.prices).toEqual({ expected: 1, correct: 0, incorrectAdmitted: 1, abstained: 1 });
    const genericRowLabel: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...blue, rowLabel: 'blown cup' }] }] };
    expect(scoreDocument(genericRowLabel, observed).lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
  });

  it('uses words printed on the same source row to identify a shortened description', () => {
    const gift = { id: 'gift', label: 'Orion Studio cup gift breakage', rowLabel: 'cup', printed: { quantity: '1', unitPrice: null, lineTotal: '0' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'source-words', sha256: 'source-words', invoices: [{ number: 'F', classification: 'purchase', lines: [gift] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...gift, rowLabel: undefined, label: 'Orion Studio cup handmade breakage', sourceText: 'Orion Studio cup gift breakage 1 0' }] }] };
    expect(scoreDocument(reference, observed).lines).toEqual({ expected: 1, found: 1, missing: 0, extra: 0 });
    const noGiftEvidence: BenchmarkDocument = { ...observed, invoices: [{ ...observed.invoices[0]!, lines: [{ ...observed.invoices[0]!.lines[0]!, sourceText: 'Orion Studio cup handmade breakage 1 0' }] }] };
    expect(scoreDocument(reference, noGiftEvidence).lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
  });

  it('does not use a printed number to rescue a different numeric product variant', () => {
    const model = { id: 'model', label: 'Orion Studio model 7 cup', printed: { quantity: '7', unitPrice: '11', lineTotal: '77' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'numbered-variant', sha256: 'numbered-variant', invoices: [{ number: 'F', classification: 'purchase', lines: [model] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...model, label: 'Orion Studio model 8 cup', sourceText: 'Orion Studio model 8 cup 7 11 77' }] }] };
    expect(scoreDocument(reference, observed).lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
  });

  it('matches an explicit numeric degree sign with its spelled-out notation in either direction', () => {
    const product = { id: 'product', label: 'Orion botanical spirit 47 DEGRES 70CL', printed: { quantity: '2', unitPrice: '19', lineTotal: '38' }, baseQuantity: '1.4', baseUnit: 'L', normalizedPrice: '27.14285714' } as const;
    const reference: BenchmarkDocument = { id: 'degree-notation', sha256: 'degree-notation', invoices: [{ number: 'F', classification: 'purchase', lines: [product] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...product, label: 'Orion botanical spirit 47° 70CL' }] }] };
    expect(scoreDocument(reference, observed).lines).toEqual({ expected: 1, found: 1, missing: 0, extra: 0 });
    expect(scoreDocument(reference, observed).printed.correct).toBe(3);
    const spelled: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...product, label: 'Orion botanical spirit 47 degrés 70CL' }] }] };
    expect(scoreDocument(observed, spelled).lines).toEqual({ expected: 1, found: 1, missing: 0, extra: 0 });
  });

  it('keeps changed degree numbers and other products distinct even with identical prices', () => {
    const product = { id: 'product', label: 'Orion botanical spirit 47 DEGRES 70CL', printed: { quantity: '2', unitPrice: '19', lineTotal: '38' }, baseQuantity: '1.4', baseUnit: 'L', normalizedPrice: '27.14285714' } as const;
    const reference: BenchmarkDocument = { id: 'degree-guard', sha256: 'degree-guard', invoices: [{ number: 'F', classification: 'purchase', lines: [product] }] };
    for (const label of ['Orion botanical spirit 48° 70CL', 'Nova botanical spirit 47° 70CL', 'Orion botanical spirit 47 70CL']) {
      const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...product, label, sourceText: `${label} 47 2 19 38` }] }] };
      const score = scoreDocument(reference, observed);
      expect(score.lines).toEqual({ expected: 1, found: 0, missing: 1, extra: 1 });
      expect(score.prices).toEqual({ expected: 1, correct: 0, incorrectAdmitted: 1, abstained: 1 });
    }
  });

  it('accepts alternate quantities printed in another labelled source column', () => {
    const line = { id: 'tiles', label: 'Ceramic tiles', printed: { quantity: '84', unitPrice: '9.13', lineTotal: '766.92' }, printedQuantityAlternates: ['7', '63'], baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
    const reference: BenchmarkDocument = { id: 'alternates', sha256: 'alternates', invoices: [{ number: 'V', classification: 'purchase', lines: [line] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...line, printed: { ...line.printed, quantity: '7' } }] }] };
    expect(scoreDocument(reference, observed).printed).toEqual({ expected: 3, correct: 3, wrong: 0, absent: 0 });
    const wrong: BenchmarkDocument = { ...observed, invoices: [{ ...observed.invoices[0]!, lines: [{ ...observed.invoices[0]!.lines[0]!, printed: { ...line.printed, quantity: '6' } }] }] };
    expect(scoreDocument(reference, wrong).printed).toEqual({ expected: 3, correct: 2, wrong: 1, absent: 0 });
  });

  it('flags excluded documents admitted as purchases', () => {
    const excluded: BenchmarkDocument = { id: 'synthetic-2', sha256: 'synthetic2', invoices: [{ number: 'X', classification: 'excluded', lines: [] }] };
    const actual: BenchmarkDocument = { ...excluded, invoices: [{ number: 'X', classification: 'purchase', lines: [] }] };
    expect(scoreDocument(excluded, actual).classification).toEqual({ expected: 1, correct: 0, incorrect: 1, excludedAdmitted: 1 });
    const split: BenchmarkDocument = { ...excluded, invoices: [excluded.invoices[0]!, actual.invoices[0]!] };
    expect(scoreDocument(excluded, split).classification.excludedAdmitted).toBe(1);
  });
});

describe('scoreCorpus', () => {
  it('preserves denominator and document failures across files', async () => {
    const { scoreCorpus } = await import('./evaluation-mercurial');
    const missing: BenchmarkDocument = { ...expected, invoices: [] };
    const excluded: BenchmarkDocument = { id: 'synthetic-2', sha256: 'synthetic2', invoices: [{ number: 'X', classification: 'excluded', lines: [] }] };
    const report = scoreCorpus([expected, excluded], [missing, excluded]);
    expect(report.classification).toEqual({ expected: 2, correct: 1, incorrect: 1, excludedAdmitted: 0 });
    expect(report.lines).toEqual({ expected: 3, found: 0, missing: 3, extra: 0 });
    expect(report.printed).toEqual({ expected: 9, correct: 0, wrong: 0, absent: 9 });
    expect(report.documents).toHaveLength(2);
  });
});

describe('acceptanceFailures', () => {
  it.each(['initial', 'holdout'] as const)('rejects an extra purchase on an excluded document in the %s set', async (set) => {
    const { acceptanceFailures, scoreCorpus } = await import('./evaluation-mercurial');
    const excluded: BenchmarkDocument = { id: 'excluded', sha256: 'synthetic', invoices: [{ number: 'BL', classification: 'excluded', lines: [] }] };
    const observed: BenchmarkDocument = { ...excluded, invoices: [...excluded.invoices, { number: 'invented', classification: 'purchase', lines: [] }] };
    const score = scoreCorpus([excluded], [observed]);
    expect(score.classification.correct).toBe(score.classification.expected);
    expect(acceptanceFailures(set, score, [])).toContain('excluded documents admitted');
  });

  it('keeps abstentions separate while rejecting unsafe admitted holdout prices', async () => {
    const { acceptanceFailures, scoreCorpus } = await import('./evaluation-mercurial');
    const score = scoreCorpus([expected], [{ ...expected, invoices: [{ ...expected.invoices[0]!, lines: [
      { ...expected.invoices[0]!.lines[0]!, normalizedPrice: null },
      expected.invoices[0]!.lines[1]!,
      { ...expected.invoices[0]!.lines[2]!, normalizedPrice: '5' },
    ] }] }]);
    expect(score.prices.abstained).toBe(2);
    expect(acceptanceFailures('holdout', score, [])).toContain('incorrect admitted prices');
  });
});


describe('unsafe price boundaries', () => {
  it('compares eight decimal digit prices without binary floating point collapse', () => {
    const reference: BenchmarkDocument = { id: 'large', sha256: 'large', invoices: [{ number: 'L', classification: 'purchase', lines: [{ id: 'l', label: 'Product', printed: { quantity: '1', unitPrice: '1', lineTotal: '1' }, baseQuantity: '1', baseUnit: 'kg', normalizedPrice: '12345678901234567890.12345678' }] }] };
    const observed: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [{ ...reference.invoices[0]!.lines[0]!, normalizedPrice: '12345678901234567890.12345679' }] }] };
    expect(scoreDocument(reference, observed).prices.incorrectAdmitted).toBe(1);
  });
  it('rejects a numerically equal price in the wrong base unit', () => {
    const observed: BenchmarkDocument = { ...expected, invoices: [{ ...expected.invoices[0]!, lines: [{ ...expected.invoices[0]!.lines[0]!, baseUnit: 'L' }, ...expected.invoices[0]!.lines.slice(1)] }] };
    expect(scoreDocument(expected, observed).prices.incorrectAdmitted).toBe(1);
  });
  it('counts an extra ready-priced line as an unsafe admission', () => {
    const extra = { ...expected.invoices[0]!.lines[0]!, id: 'extra', label: 'Unknown product' };
    const observed: BenchmarkDocument = { ...expected, invoices: [{ ...expected.invoices[0]!, lines: [...expected.invoices[0]!.lines, extra] }] };
    expect(scoreDocument(expected, observed).prices.incorrectAdmitted).toBe(1);
  });
});
