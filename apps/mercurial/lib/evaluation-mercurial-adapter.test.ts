import { describe, expect, it } from 'vitest';
import type { AssessedInvoice } from './contracts';
import { syntheticInvoice, syntheticLine } from './test-fixtures/mercurial';
import { benchmarkFromAssessments } from './evaluation-mercurial-adapter';

const invoice = syntheticInvoice({ lines: [syntheticLine(), syntheticLine({ id: 'fee', position: 2, kind: 'fee', description: { value: 'Port', evidence: [{ page: 1, text: 'Port' }] } })] });
const assessed: AssessedInvoice = {
  id: invoice.id, documentId: invoice.documentId, status: 'accepted', reasons: [],
  supplierKey: 'synthetic', supplierName: 'Fournisseur synthétique', invoiceNumber: 'SYN-2026-001', invoiceDate: '2026-09-01', currency: 'EUR',
  lines: [
    { id: 'line-coffee', position: 1, description: 'Café synthétique', supplierReference: 'COF-01', variantKey: 'variant-coffee', unit: 'kg', baseQuantity: '8', netAmount: '195.36', unitPrice: '24.42', status: 'ready', reasons: [], printed: invoice.lines[0]! },
    { id: 'fee', position: 2, description: 'Port', supplierReference: null, variantKey: 'variant-fee', unit: null, baseQuantity: null, netAmount: null, unitPrice: null, status: 'excluded', reasons: [], printed: invoice.lines[1]! },
  ], reconciliation: 'matched', extracted: invoice,
};

describe('benchmarkFromAssessments', () => {
  it('keeps printed numbers separate from admitted price and ignores charges', () => {
    const actual = benchmarkFromAssessments('synthetic-1', 'hash', [assessed]);
    expect(actual.invoices[0]?.classification).toBe('purchase');
    expect(actual.invoices[0]?.lines).toEqual([{
      id: 'line-coffee', label: 'Café synthétique', sourceText: invoice.lines[0]!.rawText, supplierReference: invoice.lines[0]!.supplierReference?.value ?? null, printed: { quantity: '8', unitPrice: '30.52', lineTotal: '195.36' },
      baseQuantity: '8', baseUnit: 'kg', normalizedPrice: '24.42',
    }]);
  });

  it('never treats a ready line in an indeterminate invoice as admitted', () => {
    const actual = benchmarkFromAssessments('synthetic-1', 'hash', [{ ...assessed, status: 'indeterminate' }]);
    expect(actual.invoices[0]?.lines[0]?.normalizedPrice).toBeNull();
  });

  it('treats an incomplete assessed price as an abstention', () => {
    const actual = benchmarkFromAssessments('synthetic-1', 'hash', [{ ...assessed, lines: [{ ...assessed.lines[0]!, status: 'incomplete', unitPrice: '24.42' }] }]);
    expect(actual.invoices[0]?.lines[0]?.normalizedPrice).toBeNull();
  });

  it('carries the printed supplier code into line identity matching', () => {
    const coded = syntheticLine({ supplierReference: { value: 'SKU-482', evidence: [{ page: 1, text: 'SKU-482' }] } });
    const observed = benchmarkFromAssessments('synthetic-1', 'hash', [{ ...assessed, lines: [{ ...assessed.lines[0]!, printed: coded }] }]);
    expect(observed.invoices[0]?.lines[0]?.supplierReference).toBe('SKU-482');
  });
});
