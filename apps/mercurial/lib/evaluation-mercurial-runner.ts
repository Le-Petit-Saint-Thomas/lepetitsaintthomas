import type { AssessmentIdentity, AssessedInvoice, ExtractedInvoice, ExtractionResult, PdfSource } from './contracts';
import type { LoadedCorpus, LoadedRawTranscription } from './evaluation-mercurial-corpus';
import { benchmarkFromAssessments } from './evaluation-mercurial-adapter';
import { scoreCorpus, type CorpusScore } from './evaluation-mercurial';
import { benchmarkFromExtraction, scoreRawTranscription, type RawTranscriptionScore } from './evaluation-mercurial-raw';

export type EvaluationDependencies = {
  identity: AssessmentIdentity;
  readBytes: (path: string) => Promise<Uint8Array>;
  extractInvoices: (source: PdfSource, options?: { trustedIdentity?: AssessmentIdentity }) => Promise<ExtractionResult>;
  assessInvoice: (invoice: ExtractedInvoice, identity: AssessmentIdentity) => AssessedInvoice;
};
export type EvaluationReport = {
  corpusChecksum: string;
  role: string;
  score: CorpusScore;
  rawTranscription?: { referenceChecksum: string; score: RawTranscriptionScore };
  failures: Array<{ id: string; kind: 'incomplete' | 'extractor_error' | 'assessment_error' }>;
};

export async function evaluateCorpus(corpus: LoadedCorpus, deps: EvaluationDependencies, rawReference?: LoadedRawTranscription): Promise<EvaluationReport> {
  if (deps.identity.buyerNames.length === 0 && deps.identity.buyerTaxIds.length === 0) {
    throw new Error('Trusted buyer identity is required for assessment');
  }
  const actual = [];
  const rawActual = [];
  const failures: EvaluationReport['failures'] = [];
  for (let i = 0; i < corpus.documents.length; i++) {
    const reference = corpus.documents[i]!;
    const source: PdfSource = {
      id: reference.id,
      origin: { kind: 'archive', externalId: null, connectionId: null },
      hash: reference.sha256,
      readBytes: () => deps.readBytes(corpus.paths[i]!),
    };
    try {
      const extracted = await deps.extractInvoices(source, { trustedIdentity: deps.identity });
      if (!extracted.complete) {
        failures.push({ id: reference.id, kind: 'incomplete' });
        actual.push({ id: reference.id, sha256: reference.sha256, invoices: [] });
        rawActual.push({ id: reference.id, sha256: reference.sha256, invoices: [] });
        continue;
      }
      if (rawReference) rawActual.push(benchmarkFromExtraction(reference.id, reference.sha256, extracted.invoices));
      try {
        actual.push(benchmarkFromAssessments(reference.id, reference.sha256, extracted.invoices.map(invoice => deps.assessInvoice(invoice, deps.identity))));
      } catch {
        failures.push({ id: reference.id, kind: 'assessment_error' });
        actual.push({ id: reference.id, sha256: reference.sha256, invoices: [] });
      }
    } catch {
      failures.push({ id: reference.id, kind: 'extractor_error' });
      actual.push({ id: reference.id, sha256: reference.sha256, invoices: [] });
      rawActual.push({ id: reference.id, sha256: reference.sha256, invoices: [] });
    }
  }
  return {
    corpusChecksum: corpus.checksum, role: corpus.role, score: scoreCorpus(corpus.documents, actual), failures,
    ...(rawReference ? { rawTranscription: { referenceChecksum: rawReference.checksum, score: scoreRawTranscription(rawReference.documents, rawActual) } } : {}),
  };
}
