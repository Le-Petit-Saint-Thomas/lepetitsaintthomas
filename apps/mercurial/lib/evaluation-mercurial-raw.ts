import type { ExtractedInvoice } from './contracts';
import { scoreCorpus, type BenchmarkDocument, type CorpusScore } from './evaluation-mercurial';

export type RawTranscriptionScore = Pick<CorpusScore, 'lines' | 'printed'> & {
  documents: Array<{ id: string; lines: CorpusScore['lines']; printed: CorpusScore['printed']; missingLines: string[]; issues: string[] }>;
};

/** Printed rows are measured before assessment, including invoices for foreign buyers. */
export function benchmarkFromExtraction(id: string, sha256: string, invoices: ExtractedInvoice[]): BenchmarkDocument {
  return {
    id, sha256,
    invoices: invoices.map(invoice => ({
      number: invoice.number?.value ?? null,
      classification: 'purchase',
      lines: invoice.lines.filter(line => line.kind === 'product' || line.kind === 'unknown').map(line => ({
        id: line.id,
        label: line.description.value,
        supplierReference: line.supplierReference?.value ?? null,
        printed: {
          quantity: line.quantity?.value ?? null,
          unitPrice: line.unitPrice?.value ?? null,
          lineTotal: line.netAmount?.value ?? null,
        },
        baseQuantity: null, baseUnit: null, normalizedPrice: null,
      })),
    })),
  };
}

/** Reuses invoice/line matching and exact-decimal comparison without pricing semantics. */
export function scoreRawTranscription(expected: BenchmarkDocument[], actual: BenchmarkDocument[]): RawTranscriptionScore {
  const score = scoreCorpus(expected, actual);
  return {
    lines: score.lines,
    printed: score.printed,
    documents: score.documents.map(({ id, score: document }) => ({ id, lines: document.lines, printed: document.printed, missingLines: document.missingLines, issues: document.issues })),
  };
}

export function rawTranscriptionFailures(score: RawTranscriptionScore, required?: { lines: number; printed: number }): string[] {
  const failed: string[] = [];
  if (required && (score.lines.expected !== required.lines || score.printed.expected !== required.printed)) failed.push('raw reference denominators incorrect');
  if (score.lines.found !== score.lines.expected) failed.push('raw product lines missing');
  if (score.printed.correct !== score.printed.expected) failed.push('raw printed numeric errors');
  return failed;
}
