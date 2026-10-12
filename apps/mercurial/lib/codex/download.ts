import { createHash } from 'node:crypto';
import { ExtractionError } from '../extraction/errors';
import { hasPdfHeader } from '../extraction/pdf-header';
import { MAX_PDF_BYTES } from '../imports';
import { isRecord, parseCodexToolEvent } from './tool-events';
import type { CodexMailboxBinding, CodexToolEvent } from './contracts';
export async function downloadCodexOriginal(event: CodexToolEvent, binding: CodexMailboxBinding, signal?: AbortSignal): Promise<{ bytes: Uint8Array; filename: string; hash: string }> {
  const messageId = event.arguments.message_id, attachmentId = event.arguments.attachment_id;
  const invalid = () => new ExtractionError('invalid_response', 'Invalid original attachment locator');
  if (typeof messageId !== 'string' || typeof attachmentId !== 'string' || !parseCodexToolEvent({ type: 'item.completed', item: { type: 'mcp_tool_call', status: 'completed', ...event } }, binding, { kind: 'attachment', messageId, attachmentId })) throw invalid();
  if (!isRecord(event.result)) throw invalid();
  const data = event.result.structured_content;
  if (!isRecord(data) || !isRecord(data.file_uri) || typeof data.file_uri.download_url !== 'string'
    || !Number.isSafeInteger(data.size_bytes) || (data.size_bytes as number) < 5 || typeof data.filename !== 'string'
    || data.mime_type !== 'application/pdf' && !/\.pdf$/i.test(data.filename)) throw invalid();
  const size = data.size_bytes as number;
  if (size > MAX_PDF_BYTES) throw new ExtractionError('limit', 'PDF exceeds the original size limit');
  let url: URL;
  try { url = new URL(data.file_uri.download_url); } catch { throw invalid(); }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.port && url.port !== '443'
    || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.oaiusercontent\.com$/.test(url.hostname)
    || !/^\/files\/[a-zA-Z0-9_/-]+\/raw$/.test(url.pathname)) throw invalid();
  const timeout = AbortSignal.timeout(25_000), bounded = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response: Response;
  try { response = await fetch(url, { signal: bounded, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }); }
  catch { throw new ExtractionError('network', 'Original download failed'); }
  if (response.status !== 200 || response.redirected || !response.body) { await response.body?.cancel(); throw invalid(); }
  const declared = response.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) !== size)) { await response.body.cancel(); throw invalid(); }
  const chunks: Uint8Array[] = []; let length = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      bounded.throwIfAborted();
      const { done, value } = await reader.read(); if (done) break;
      length += value.byteLength;
      if (length > size || length > MAX_PDF_BYTES) throw invalid();
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    if (error instanceof ExtractionError) throw error;
    throw new ExtractionError('network', 'Original download failed');
  } finally { reader.releaseLock(); }
  const bytes = Buffer.concat(chunks);
  if (length !== size || !hasPdfHeader(bytes)) throw new ExtractionError('corrupt_pdf', 'Invalid original PDF');
  const hash = createHash('sha256').update(bytes).digest('hex');
  const expected = data.sha256 ?? data.file_uri.sha256;
  if (expected !== undefined && expected !== hash) throw invalid();
  return { bytes, filename: data.filename, hash };
}
