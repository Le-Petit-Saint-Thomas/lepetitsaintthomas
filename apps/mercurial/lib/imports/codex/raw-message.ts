import { createHash } from 'node:crypto';
import { simpleParser } from 'mailparser';
import { CODEX_MAX_RAW_MESSAGE_BYTES, decodeCodexRawMessage, isCodexAttachmentId } from '../../codex/contracts';
import { isRecord } from '../../codex/tool-events';
import { ExtractionError } from '../../extraction/errors';
import { readPdf } from '../../extraction/pdf';
import { codexMimePartIdentity } from './attachment-identity';
import { codexPdfAttachments } from './attachment-metadata';

export type RawCodexPdfCandidate = { attachmentId: string; previousMetadataId: string; filename: string; byteSize: number; messageHeaderId: string; mimePartCount: number };
const invalid = () => new ExtractionError('invalid_response', 'Original email does not establish one complete PDF attachment');
const messageHeaderId = (value: unknown): value is string => typeof value === 'string' && /^<[^<>\s\x00-\x1f\x7f]{1,500}>$/.test(value);

/** Only an unambiguous single refused attachment can use bounded raw email. */
export function rawCodexPdfCandidate(payload: unknown): RawCodexPdfCandidate | null {
  let pdfs: ReturnType<typeof codexPdfAttachments>;
  try { pdfs = codexPdfAttachments(payload); } catch { return null; }
  if (pdfs.length !== 1 || pdfs[0]!.supported || !isRecord(payload) || !Array.isArray(payload.headers)) return null;
  const ids = payload.headers.filter(h => isRecord(h) && typeof h.name === 'string' && h.name.toLowerCase() === 'message-id');
  if (ids.length !== 1 || !isRecord(ids[0]) || !messageHeaderId(ids[0].value)) return null;
  const attachments: Record<string, unknown>[] = [];
  let nested = false;
  function walk(part: unknown) {
    if (!isRecord(part)) return;
    const body = isRecord(part.body) ? part.body : {};
    if (typeof part.filename === 'string' && part.filename.length > 0 || isCodexAttachmentId(body.attachment_id)
      || typeof part.mime_type === 'string' && /^(?:image\/|application\/)/.test(part.mime_type)) attachments.push(part);
    if (Array.isArray(part.parts)) for (const child of part.parts) {
      if (isRecord(child) && Array.isArray(child.parts) && child.parts.length) nested = true;
      walk(child);
    }
  }
  walk(payload);
  if (attachments.length !== 1 || nested) return null;
  const part = attachments[0]!, identity = codexMimePartIdentity(part.part_id);
  if (!identity || part.read_attachment_supported !== false || typeof part.filename !== 'string' || part.filename.length > 200
    || !/\.pdf$/i.test(part.filename) || /[\x00-\x1f\x7f]/.test(part.filename)
    || pdfs[0]!.size < 5 || pdfs[0]!.size > CODEX_MAX_RAW_MESSAGE_BYTES) return null;
  return { attachmentId: identity, previousMetadataId: pdfs[0]!.id, filename: part.filename, byteSize: pdfs[0]!.size, messageHeaderId: ids[0].value, mimePartCount: Array.isArray(payload.parts) ? payload.parts.length : 0 };
}

function rawPart(raw: Buffer): { headers: string[]; body: Buffer } {
  const end = raw.indexOf('\r\n\r\n'), lfEnd = raw.indexOf('\n\n');
  const offset = end < 0 ? lfEnd : lfEnd < 0 ? end : Math.min(end, lfEnd);
  if (offset < 0 || offset > 64000) throw invalid();
  const headers: string[] = [];
  for (const line of raw.subarray(0, offset).toString('latin1').split(/\r?\n/)) {
    if (/^[ \t]/.test(line)) {
      if (!headers.length) throw invalid();
      headers[headers.length - 1] += ' ' + line.trim();
    } else {
      if (!/^[^\x00-\x20:\x7f]{1,200}:[^\x00\r\n]*$/.test(line)) throw invalid();
      headers.push(line);
    }
  }
  return { headers, body: raw.subarray(offset + (offset === end ? 4 : 2)) };
}
function field(headers: string[], name: string, required = true): string | null {
  const values = headers.filter(h => h.slice(0, h.indexOf(':')).toLowerCase() === name).map(h => h.slice(h.indexOf(':') + 1).trim());
  if (values.length > 1 || required && values.length !== 1) throw invalid();
  return values[0] ?? null;
}
function strictMimePdf(raw: Buffer, candidate: RawCodexPdfCandidate): Buffer {
  const root = rawPart(raw);
  if (field(root.headers, 'message-id') !== candidate.messageHeaderId) throw invalid();
  const type = field(root.headers, 'content-type')!;
  let parts: ReturnType<typeof rawPart>[], index: number;
  if (/^multipart\//i.test(type)) {
    const boundary = /^multipart\/mixed\s*;\s*boundary=(?:"([A-Za-z0-9'()+_,.\/:=?-]{1,70})"|([A-Za-z0-9'()+_,.\/:=?-]{1,70}))\s*$/i.exec(type);
    if (!boundary) throw invalid();
    const escaped = (boundary[1] ?? boundary[2]!).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const body = root.body.toString('latin1');
    const markers = [...body.matchAll(new RegExp(`(^|\\r?\\n)--${escaped}(--)?[ \\t]*(?:\\r?\\n|$)`, 'g'))];
    if (markers.length < 2 || !markers[markers.length - 1]![2] || markers.slice(0,-1).some(m => !!m[2])
      || body.slice(markers[markers.length - 1]!.index! + markers[markers.length - 1]![0].length).trim()) throw invalid();
    parts = markers.slice(0,-1).map((m,i) => rawPart(root.body.subarray(m.index! + m[0].length, markers[i+1]!.index! + markers[i+1]![1]!.length)));
    const path = /^gmail-part:(0|[1-9][0-9]*)$/.exec(candidate.attachmentId);
    if (!path || parts.length !== candidate.mimePartCount) throw invalid();
    index = Number(path[1]);
    if (!Number.isSafeInteger(index) || index >= parts.length) throw invalid();
  } else {
    if (candidate.mimePartCount !== 0 || candidate.attachmentId !== 'gmail-part:') throw invalid();
    parts = [root]; index = 0;
  }
  if (parts.some(p => /^multipart\//i.test(field(p.headers, 'content-type', false) ?? 'text/plain'))) throw invalid();
  const selected = parts[index]!;
  if (field(selected.headers, 'content-transfer-encoding')?.toLowerCase() !== 'base64') throw invalid();
  const encoded = selected.body.toString('latin1').replace(/[\r\n \t]/g, '');
  if (!encoded.length || encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw invalid();
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded || bytes.length !== candidate.byteSize) throw invalid();
  return bytes;
}

export async function readCodexRawPdf(data: Record<string, unknown>, messageId: string, candidate: RawCodexPdfCandidate, signal?: AbortSignal): Promise<{ bytes: Buffer; hash: string; filename: string; pages: number }> {
  const active = () => { if (signal?.aborted) throw new ExtractionError('timeout', 'Original email processing cancelled'); };
  active();
  const raw = decodeCodexRawMessage(data.raw);
  if (data.id !== messageId || !raw) throw invalid();
  const completeBytes = strictMimePdf(raw, candidate);
  const parsed = await simpleParser(raw, { skipHtmlToText: true });
  active();
  if (parsed.messageId !== candidate.messageHeaderId || parsed.attachments.length !== 1) throw invalid();
  const attachment = parsed.attachments[0]!;
  if (attachment.filename !== candidate.filename || !Buffer.isBuffer(attachment.content) || !attachment.content.equals(completeBytes)) throw invalid();
  // Mailparser reports one-based MIME paths; Gmail's immutable part paths are
  // zero-based, with the empty path reserved for the message's root body.
  let part = '';
  if (attachment.partId != null) {
    if (!/^[1-9][0-9]*$/.test(attachment.partId)) throw invalid();
    const ordinal = Number(attachment.partId);
    if (!Number.isSafeInteger(ordinal) || ordinal > 500) throw invalid();
    part = String(ordinal - 1);
  }
  if (candidate.attachmentId !== codexMimePartIdentity(part)) throw invalid();
  const pages = await readPdf(attachment.content, signal);
  active();
  return { bytes: attachment.content, hash: createHash('sha256').update(attachment.content).digest('hex'), filename: attachment.filename, pages: pages.length };
}
