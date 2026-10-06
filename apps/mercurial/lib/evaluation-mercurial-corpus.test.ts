import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { loadCorpus, loadRawTranscription } from './evaluation-mercurial-corpus';

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'benchmark-mercurial-')); roots.push(root);
  mkdirSync(join(root, 'pdf'));
  const bytes = Buffer.from('%PDF-1.4 synthetic\n');
  const hash = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(root, 'pdf', `${hash}.pdf`), bytes);
  const manifest = JSON.stringify({ version: 1, role: 'sealed-validation', documents: [{ id: 'synthetic', sha256: hash, invoices: [{ number: null, classification: 'excluded', lines: [] }] }] });
  writeFileSync(join(root, 'holdout-reference.json'), manifest);
  writeFileSync(join(root, 'holdout-reference.sha256'), `${createHash('sha256').update(manifest).digest('hex')}  holdout-reference.json\n`);
  return { root, hash };
}

describe('loadCorpus', () => {
  it('accepts a frozen manifest and verifies every source byte hash', () => {
    const { root, hash } = fixture();
    const loaded = loadCorpus(root, 'holdout');
    expect(loaded.documents[0]?.sha256).toBe(hash);
    expect(loaded.paths[0]).toBe(join(root, 'pdf', `${hash}.pdf`));
  });
  it('rejects a changed answer file even when its PDFs still match', () => {
    const { root } = fixture();
    writeFileSync(join(root, 'holdout-reference.json'), '{}');
    expect(() => loadCorpus(root, 'holdout')).toThrow(/checksum/i);
  });
  it('rejects a changed PDF even when its answer file is frozen', () => {
    const { root, hash } = fixture();
    writeFileSync(join(root, 'pdf', `${hash}.pdf`), '%PDF-1.4 changed\n');
    expect(() => loadCorpus(root, 'holdout')).toThrow(/PDF hash/i);
  });
});

describe('loadRawTranscription', () => {
  it('requires a frozen raw reference with the same document identities as the admission reference', () => {
    const { root, hash } = fixture();
    const admission = loadCorpus(root, 'holdout');
    const path = join(root, 'initial-raw-transcription.json');
    const raw = JSON.stringify({ version: 1, role: 'raw-transcription-independent-of-admission', documents: [{ id: 'synthetic', sha256: hash, invoices: [{ number: 'F-1', printedLines: [{ id: 'l', label: 'Product', printed: { quantity: '1', unitPrice: '2', lineTotal: '2' } }] }] }] });
    writeFileSync(path, raw);
    writeFileSync(join(root, 'initial-raw-transcription.sha256'), `${createHash('sha256').update(raw).digest('hex')}  initial-raw-transcription.json\n`);
    const loaded = loadRawTranscription(path, admission);
    expect(loaded.documents[0]?.invoices[0]?.lines).toEqual([{ id: 'l', label: 'Product', printed: { quantity: '1', unitPrice: '2', lineTotal: '2' }, baseQuantity: null, baseUnit: null, normalizedPrice: null }]);
    writeFileSync(path, `${raw} `);
    expect(() => loadRawTranscription(path, admission)).toThrow(/checksum/i);
    writeFileSync(path, raw.replace(hash, 'wrong-hash'));
    writeFileSync(join(root, 'initial-raw-transcription.sha256'), `${createHash('sha256').update(raw.replace(hash, 'wrong-hash')).digest('hex')}  initial-raw-transcription.json\n`);
    expect(() => loadRawTranscription(path, admission)).toThrow(/identity/i);
  });
});
