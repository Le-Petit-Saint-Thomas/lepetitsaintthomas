import { expect, it } from 'vitest';
import { syntheticInvoice } from '../../testing/synthetic-pdf';
import { rawCodexPdfCandidate, readCodexRawPdf } from './raw-message';

async function fixture() {
  const bytes = syntheticInvoice();
  const headerId = '<synthetic-original@example.invalid>';
  const part = { part_id: '1', filename: 'invoice.pdf', mime_type: 'file', read_attachment_supported: false, body: { size: bytes.length, attachment_id: 'opaque-unsupported-locator' } };
  const payload = { part_id: '', mime_type: 'multipart/mixed', headers: [{ name: 'Message-ID', value: headerId }], parts: [{ part_id: '0', mime_type: 'text/html', filename: '', body: { size: 4 } }, part] };
  const mime = (content = bytes, name = 'invoice.pdf', extra = '') => Buffer.from(`Message-ID: ${headerId}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="synthetic"\r\n\r\n--synthetic\r\nContent-Type: text/plain\r\n\r\nBody\r\n--synthetic\r\nContent-Type: text/plain; name="${name}"\r\nContent-Disposition: attachment; filename="${name}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${content.toString('base64')}\r\n${extra}--synthetic--\r\n`);
  return { bytes, headerId, payload, part, mime, data: { id: 'message', raw: mime().toString('base64url') } };
}

it('reads the complete real PDF from a single mislabeled MIME attachment without changing its bytes', async () => {
  const f = await fixture(), candidate = rawCodexPdfCandidate(f.payload);
  expect(candidate).toMatchObject({ attachmentId: 'gmail-part:1', filename: 'invoice.pdf', byteSize: f.bytes.length, messageHeaderId: f.headerId });
  const original = await readCodexRawPdf(f.data, 'message', candidate!);
  expect(original.bytes).toEqual(f.bytes); expect(original.filename).toBe('invoice.pdf'); expect(original.pages).toBe(1);
});

it('reads a refused PDF in the immutable empty root MIME part', async () => {
  const f = await fixture();
  const payload = { ...f.part, part_id: '', headers: f.payload.headers };
  const raw = Buffer.from(`Message-ID: ${f.headerId}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; name="invoice.pdf"\r\nContent-Disposition: attachment; filename="invoice.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n${f.bytes.toString('base64')}\r\n`).toString('base64url');
  const candidate = rawCodexPdfCandidate(payload)!;
  expect(candidate.attachmentId).toBe('gmail-part:');
  expect(await readCodexRawPdf({ id: 'message', raw }, 'message', candidate)).toMatchObject({ bytes: f.bytes, pages: 1 });
});

it('keeps missing, oversized, duplicate, supported and multi-attachment metadata ineligible for raw recovery', async () => {
  const f = await fixture();
  for (const payload of [
    { ...f.payload, headers: [] }, { ...f.payload, headers: [...f.payload.headers, ...f.payload.headers] },
    { ...f.payload, parts: [f.part, f.part] }, { ...f.payload, parts: [f.part, { ...f.part, part_id: '2', filename: 'second.pdf' }] },
    { ...f.payload, parts: [{ ...f.part, read_attachment_supported: true }] },
    { ...f.payload, parts: [{ ...f.part, part_id: null }] },
    { ...f.payload, parts: [{ ...f.part, body: { ...f.part.body, size: 750001 } }] },
    { ...f.payload, parts: [f.part, { part_id: '2', filename: 'logo.png', mime_type: 'image/png', body: { size: 10 } }] },
  ]) expect(rawCodexPdfCandidate(payload)).toBeNull();
});

it('rejects raw message, headers, filename, size, content and attachment count mismatches', async () => {
  const f = await fixture(), candidate = rawCodexPdfCandidate(f.payload)!;
  const extra = '--synthetic\r\nContent-Type: application/pdf; name="extra.pdf"\r\nContent-Disposition: attachment; filename="extra.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n'+f.bytes.toString('base64')+'\r\n';
  for (const data of [
    { ...f.data, id: 'foreign' }, { ...f.data, raw: '!invalid!' },
    { ...f.data, raw: Buffer.from(f.mime().toString().replace(f.headerId, '<foreign@example.invalid>')).toString('base64url') },
    { ...f.data, raw: Buffer.concat([Buffer.from(`Message-ID: ${f.headerId}\r\n`), f.mime()]).toString('base64url') },
    { ...f.data, raw: f.mime(f.bytes, 'other.pdf').toString('base64url') },
    { ...f.data, raw: f.mime(Buffer.from('not a PDF')).toString('base64url') },
    { ...f.data, raw: f.mime(f.bytes, 'invoice.pdf', extra).toString('base64url') },
    { ...f.data, raw: Buffer.alloc(750001).toString('base64url') },
  ]) await expect(readCodexRawPdf(data, 'message', candidate)).rejects.toMatchObject({ code: 'invalid_response' });
  await expect(readCodexRawPdf(f.data, 'message', { ...candidate, byteSize: candidate.byteSize + 1 })).rejects.toMatchObject({ code: 'invalid_response' });
  await expect(readCodexRawPdf(f.data, 'message', { ...candidate, attachmentId: 'gmail-part:9' })).rejects.toMatchObject({ code: 'invalid_response' });
  const controller = new AbortController(); controller.abort();
  await expect(readCodexRawPdf(f.data, 'message', candidate, controller.signal)).rejects.toMatchObject({ code: 'timeout' });
});

it('requires a closed flat MIME envelope and canonical complete attachment transfer encoding', async () => {
  const f = await fixture(), candidate = rawCodexPdfCandidate(f.payload)!;
  const original = f.mime().toString();
  const malformed = [
    original.replace('--synthetic--\r\n', ''),
    original.replace(f.bytes.toString('base64'), f.bytes.toString('base64').slice(0,20)+'!'+f.bytes.toString('base64').slice(20)),
    original.replace('Content-Type: text/plain; name="invoice.pdf"', 'Content-Type: multipart/mixed; boundary="nested"').replace('Content-Disposition: attachment; filename="invoice.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n', '--nested\r\nContent-Type: text/plain; name="invoice.pdf"\r\nContent-Disposition: attachment; filename="invoice.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n').replace('--synthetic--', '--nested--\r\n--synthetic--'),
  ];
  for (const [index, raw] of malformed.entries()) {
    const selection = index === 2 ? { ...candidate, attachmentId: 'gmail-part:1.0' } : candidate;
    const outcome = await readCodexRawPdf({ id: 'message', raw: Buffer.from(raw).toString('base64url') }, 'message', selection).then(() => 'accepted', error => error.code);
    expect(outcome).toBe('invalid_response');
  }
});
