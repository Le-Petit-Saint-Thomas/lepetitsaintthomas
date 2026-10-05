import { describe, expect, it, vi } from 'vitest';
import type { AssessedInvoice, ExtractionResult, PdfSource } from './contracts';
import { syntheticInvoice } from './test-fixtures/mercurial';
import { evaluateCorpus } from './evaluation-mercurial-runner';
import type { LoadedCorpus, LoadedRawTranscription } from './evaluation-mercurial-corpus';

const invoice = syntheticInvoice();
const corpus: LoadedCorpus = { role: 'sealed-validation', checksum: 'checksum', paths: ['/synthetic.pdf'], documents: [{ id: 'synthetic', sha256: 'hash', invoices: [{ number: 'SYN-2026-001', classification: 'purchase', lines: [{ id: 'line', label: 'Café synthétique', printed: { quantity: '8', unitPrice: '30.52', lineTotal: '195.36' }, baseQuantity: '8', baseUnit: 'kg', normalizedPrice: '24.42' }] }] }] };
const accepted: AssessedInvoice = { id: invoice.id, documentId: invoice.documentId, status: 'accepted', reasons: [], supplierKey: 'synthetic', supplierName: 'Fournisseur synthétique', invoiceNumber: 'SYN-2026-001', invoiceDate: '2026-09-01', currency: 'EUR', lines: [{ id: 'line', position: 1, description: 'Café synthétique', supplierReference: null, variantKey: 'coffee', unit: 'kg', baseQuantity: '8', netAmount: '195.36', unitPrice: '24.42', status: 'ready', reasons: [], printed: invoice.lines[0]! }], reconciliation: 'matched', extracted: invoice };
const raw: LoadedRawTranscription = { checksum: 'raw-checksum', documents: [{ id: 'synthetic', sha256: 'hash', invoices: [{ number: 'SYN-2026-001', classification: 'purchase', lines: [{ id: 'raw-line', label: 'Café synthétique', printed: { quantity: '8', unitPrice: '30.52', lineTotal: '195.36' }, baseQuantity: null, baseUnit: null, normalizedPrice: null }] }] }] };

describe('evaluateCorpus', () => {
  it('passes only the supplied trusted identity as extraction context, without reference answers', async () => {
    const identity = { buyerNames: ['Restaurant synthétique'], buyerTaxIds: ['FR-SYNTHETIC'] };
    const extractInvoices = vi.fn(async (source: PdfSource): Promise<ExtractionResult> => ({
      documentId: source.id, invoices: [invoice], pageCount: 1, complete: true, issues: [],
    }));
    await evaluateCorpus(corpus, { identity, readBytes: async () => Buffer.from('%PDF synthetic'), extractInvoices, assessInvoice: () => accepted });
    expect(extractInvoices).toHaveBeenCalledWith({
      id: 'synthetic', hash: 'hash',
      origin: { kind: 'archive', externalId: null, connectionId: null },
      readBytes: expect.any(Function),
    }, { trustedIdentity: identity });
  });

  it('runs extraction and assessment with trusted identity, then scores the resulting price', async () => {
    const report = await evaluateCorpus(corpus, {
      identity: { buyerNames: ['Restaurant synthétique'], buyerTaxIds: [] },
      readBytes: async () => Buffer.from('%PDF synthetic'),
      extractInvoices: async (source): Promise<ExtractionResult> => {
        const bytes = await source.readBytes();
        if (source.hash !== 'hash' || bytes.toString() === '') throw new Error('source not passed');
        return { documentId: source.id, invoices: [invoice], pageCount: 1, complete: true, issues: [] };
      },
      assessInvoice: (_invoice, identity) => identity.buyerNames.includes('Restaurant synthétique') ? accepted : { ...accepted, status: 'indeterminate' },
    });
    expect(report.score.prices).toEqual({ expected: 1, correct: 1, incorrectAdmitted: 0, abstained: 0 });
    expect(report.failures).toEqual([]);
  });

  it('records an incomplete extractor response as a failure with missing reference lines', async () => {
    const report = await evaluateCorpus(corpus, {
      identity: { buyerNames: ['Restaurant synthétique'], buyerTaxIds: [] },
      readBytes: async () => Buffer.from('%PDF synthetic'),
      extractInvoices: async (source) => ({ documentId: source.id, invoices: [], pageCount: 1, complete: false, issues: ['truncated'] }),
      assessInvoice: () => accepted,
    });
    expect(report.failures).toEqual([{ id: 'synthetic', kind: 'incomplete' }]);
    expect(report.score.lines.missing).toBe(1);
    expect(report.score.printed.absent).toBe(3);
  });

  it('scores foreign-buyer raw lines even when assessment rejects their admission', async () => {
    const foreignCorpus: LoadedCorpus = { ...corpus, documents: [{ ...corpus.documents[0]!, invoices: [{ number: 'SYN-2026-001', classification: 'excluded', lines: [] }] }] };
    const report = await evaluateCorpus(foreignCorpus, {
      identity: { buyerNames: ['Restaurant synthétique'], buyerTaxIds: [] },
      readBytes: async () => Buffer.from('%PDF synthetic'),
      extractInvoices: async (source) => ({ documentId: source.id, invoices: [invoice], pageCount: 1, complete: true, issues: [] }),
      assessInvoice: () => ({ ...accepted, status: 'excluded', lines: [] }),
    }, raw);
    expect(report.score.lines.expected).toBe(0);
    expect(report.score.prices.expected).toBe(0);
    expect(report.rawTranscription?.score.lines).toEqual({ expected: 1, found: 1, missing: 0, extra: 0 });
    expect(report.rawTranscription?.score.printed.correct).toBe(3);
    expect(report.rawTranscription?.referenceChecksum).toBe('raw-checksum');
  });

  it('retains raw transcription when assessment fails after extraction', async () => {
    const report = await evaluateCorpus(corpus, {
      identity: { buyerNames: ['Restaurant synthétique'], buyerTaxIds: [] },
      readBytes: async () => Buffer.from('%PDF synthetic'),
      extractInvoices: async (source) => ({ documentId: source.id, invoices: [invoice], pageCount: 1, complete: true, issues: [] }),
      assessInvoice: () => { throw new Error('synthetic assessment failure'); },
    }, raw);
    expect(report.failures).toEqual([{ id: 'synthetic', kind: 'assessment_error' }]);
    expect(report.rawTranscription?.score.printed.correct).toBe(3);
  });
});
