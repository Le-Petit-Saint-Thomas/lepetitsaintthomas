import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BenchmarkDocument, BenchmarkLine } from './evaluation-mercurial';

export type CorpusSet = 'initial' | 'holdout';
export type LoadedCorpus = { documents: BenchmarkDocument[]; paths: string[]; role: string; checksum: string };
export type LoadedRawTranscription = { documents: BenchmarkDocument[]; checksum: string };
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** Refuses changed answers and changed source PDFs before any extractor invocation. */
export function loadCorpus(root: string, set: CorpusSet): LoadedCorpus {
  const manifestPath = join(root, `${set}-reference.json`);
  const manifestBytes = readFileSync(manifestPath);
  const checksum = readFileSync(join(root, `${set}-reference.sha256`), 'utf8').trim().split(/\s+/)[0];
  if (digest(manifestBytes) !== checksum) throw new Error(`${set} reference checksum mismatch`);
  const parsed: unknown = JSON.parse(manifestBytes.toString('utf8'));
  if (!parsed || typeof parsed !== 'object' || !('version' in parsed) || parsed.version !== 1 || !('documents' in parsed) || !Array.isArray(parsed.documents)) {
    throw new Error(`${set} reference format invalid`);
  }
  const manifest = parsed as { role?: string; documents: BenchmarkDocument[] };
  const ids = new Set<string>();
  const paths = manifest.documents.map((document) => {
    if (!document || typeof document.id !== 'string' || typeof document.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(document.sha256) || !Array.isArray(document.invoices)) {
      throw new Error(`${set} document reference malformed`);
    }
    if (ids.has(document.id)) throw new Error(`${set} document ID duplicated`);
    ids.add(document.id);
    const subdir = 'rasterized' in document && document.rasterized ? 'raster' : 'pdf';
    const path = join(root, subdir, `${document.sha256}.pdf`);
    if (digest(readFileSync(path)) !== document.sha256) throw new Error(`${document.id} PDF hash mismatch`);
    return path;
  });
  return { documents: manifest.documents, paths, role: manifest.role ?? 'unknown', checksum };
}

/** The raw reference has its own frozen checksum and must cover the same PDF identities. */
export function loadRawTranscription(path: string, corpus: LoadedCorpus): LoadedRawTranscription {
  if (!path.endsWith('.json')) throw new Error('Raw reference must be a JSON file');
  const bytes = readFileSync(path);
  const checksum = readFileSync(path.replace(/\.json$/, '.sha256'), 'utf8').trim().split(/\s+/)[0];
  if (digest(bytes) !== checksum) throw new Error('Raw reference checksum mismatch');
  const parsed: unknown = JSON.parse(bytes.toString('utf8'));
  if (!parsed || typeof parsed !== 'object' || !('version' in parsed) || parsed.version !== 1 || !('role' in parsed) || parsed.role !== 'raw-transcription-independent-of-admission' || !('documents' in parsed) || !Array.isArray(parsed.documents)) {
    throw new Error('Raw reference format invalid');
  }
  const raw = parsed as { documents: Array<{ id: string; sha256: string; invoices: Array<{ number: string | null; printedLines: BenchmarkLine[] }> }> };
  const expected = new Map(corpus.documents.map(document => [document.id, document.sha256]));
  const seen = new Set<string>();
  const documents: BenchmarkDocument[] = raw.documents.map(document => {
    if (!document || typeof document.id !== 'string' || typeof document.sha256 !== 'string' || seen.has(document.id) || expected.get(document.id) !== document.sha256 || !Array.isArray(document.invoices)) {
      throw new Error('Raw reference document identity mismatch');
    }
    seen.add(document.id);
    return {
      id: document.id, sha256: document.sha256,
      invoices: document.invoices.map(invoice => {
        if (!invoice || (invoice.number !== null && typeof invoice.number !== 'string') || !Array.isArray(invoice.printedLines)) throw new Error('Raw reference invoice malformed');
        return {
          number: invoice.number, classification: 'purchase',
          lines: invoice.printedLines.map(line => {
            if (!line || typeof line.id !== 'string' || typeof line.label !== 'string' || !line.printed || !(['quantity', 'unitPrice', 'lineTotal'] as const).every(key => line.printed[key] === null || typeof line.printed[key] === 'string')) {
              throw new Error('Raw reference line malformed');
            }
            return {
              id: line.id, label: line.label, printed: line.printed,
              ...(line.supplierReference ? { supplierReference: line.supplierReference } : {}),
              ...(line.rowLabel ? { rowLabel: line.rowLabel } : {}),
              ...(line.printedQuantityAlternates ? { printedQuantityAlternates: line.printedQuantityAlternates } : {}),
              baseQuantity: null, baseUnit: null, normalizedPrice: null,
            };
          }),
        };
      }),
    };
  });
  if (seen.size !== expected.size) throw new Error('Raw reference document identity mismatch');
  return { documents, checksum };
}
