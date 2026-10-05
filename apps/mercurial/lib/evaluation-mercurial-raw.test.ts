import { describe, expect, it } from 'vitest';
import { benchmarkFromExtraction, rawTranscriptionFailures, scoreRawTranscription } from './evaluation-mercurial-raw';
import { syntheticInvoice, syntheticLine, printed } from './test-fixtures/mercurial';
import type { BenchmarkDocument } from './evaluation-mercurial';

const line = { id: 'raw-1', label: 'Café synthétique', printed: { quantity: '8', unitPrice: '30.52', lineTotal: '195.36' }, baseQuantity: null, baseUnit: null, normalizedPrice: null } as const;
const reference: BenchmarkDocument = { id: 'document', sha256: 'hash', invoices: [{ number: 'F-1', classification: 'purchase', lines: [line] }] };

describe('raw transcription scoring', () => {
  it('measures printed fields directly from extraction regardless of buyer admission', () => {
    const invoice = syntheticInvoice({ number: printed('F-1'), buyer: { name: printed('Foreign buyer'), taxId: null, address: null } });
    const observed = benchmarkFromExtraction('document', 'hash', [invoice]);
    const score = scoreRawTranscription([reference], [observed]);
    expect(score.lines).toEqual({ expected: 1, found: 1, missing: 0, extra: 0 });
    expect(score.printed).toEqual({ expected: 3, correct: 3, wrong: 0, absent: 0 });
    expect(rawTranscriptionFailures(score)).toEqual([]);
    expect(score).not.toHaveProperty('prices');
    expect(rawTranscriptionFailures(score, { lines: 39, printed: 117 })).toEqual(['raw reference denominators incorrect']);
  });

  it('keeps missing repeated lines and printed numbers in their denominators', () => {
    const repeated: BenchmarkDocument = { ...reference, invoices: [{ ...reference.invoices[0]!, lines: [line, { ...line, id: 'raw-2' }] }] };
    const observed = benchmarkFromExtraction('document', 'hash', [syntheticInvoice({ number: printed('F-1'), lines: [syntheticLine({ unitPrice: printed('31.00') })] })]);
    const score = scoreRawTranscription([repeated], [observed]);
    expect(score.lines).toEqual({ expected: 2, found: 1, missing: 1, extra: 0 });
    expect(score.printed).toEqual({ expected: 6, correct: 2, wrong: 1, absent: 3 });
    expect(score.documents[0]?.missingLines).toEqual(['F-1:raw-2']);
    expect(score.documents[0]?.issues).toContain('F-1:raw-1:unitPrice: wrong');
    expect(rawTranscriptionFailures(score)).toEqual(['raw product lines missing', 'raw printed numeric errors']);
  });

  it('does not turn fees or prices into raw product lines or admitted prices', () => {
    const invoice = syntheticInvoice({ number: printed('F-1'), lines: [syntheticLine({ kind: 'fee' })] });
    const score = scoreRawTranscription([reference], [benchmarkFromExtraction('document', 'hash', [invoice])]);
    expect(score.lines.missing).toBe(1);
    expect(score.printed.absent).toBe(3);
    expect(score).not.toHaveProperty('prices');
  });

  it('carries a supplier code from extraction into raw line matching', () => {
    const invoice = syntheticInvoice({ lines: [syntheticLine({ supplierReference: printed('SKU-482') })] });
    expect(benchmarkFromExtraction('document', 'hash', [invoice]).invoices[0]?.lines[0]?.supplierReference).toBe('SKU-482');
  });
});
