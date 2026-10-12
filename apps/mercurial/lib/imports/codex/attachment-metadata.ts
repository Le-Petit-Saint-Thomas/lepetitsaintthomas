import { createHash } from 'node:crypto';
import { isCodexAttachmentId } from '../../codex/contracts';
import { isRecord } from '../../codex/tool-events';
import { ExtractionError } from '../../extraction/errors';
import { codexMimePartIdentity } from './attachment-identity';
const invalid = () => new ExtractionError('invalid_response', 'Invalid mailbox source response');
export type CodexPdfAttachment = { id: string; locator: string | null; supported: boolean; size: number };
export function codexPdfAttachments(payload: unknown): CodexPdfAttachment[] {
  const result: CodexPdfAttachment[] = [], partIdentities = new Set<string>(); let nodes = 0;
  function walk(part: unknown, depth: number) {
    if (++nodes > 500 || depth > 20 || !isRecord(part)) throw invalid();
    if (part.mime_type === 'application/pdf' || typeof part.filename === 'string' && /\.pdf$/i.test(part.filename)) {
      const body = isRecord(part.body) ? part.body : {};
      const identity = codexMimePartIdentity(part.part_id);
      // Reject duplicate immutable parts even if one has unsupported locator metadata.
      if (identity !== null) {
        if (partIdentities.has(identity)) throw invalid();
        partIdentities.add(identity);
      }
      const locator = isCodexAttachmentId(body.attachment_id) ? body.attachment_id : null;
      const supported = part.read_attachment_supported === true && identity !== null && locator !== null;
      const id = supported ? identity! : `unsupported-${createHash('sha256').update(JSON.stringify([nodes,part.part_id])).digest('hex')}`;
      result.push({ id, locator, supported, size: Number.isSafeInteger(body.size) ? body.size as number : -1 });
    }
    if (part.parts != null) {
      if (!Array.isArray(part.parts)) throw invalid();
      for (const child of part.parts) walk(child, depth+1);
    }
  }
  walk(payload, 0);
  const locators = result.flatMap(a => a.supported ? [a.locator] : []);
  if (result.length > 200 || new Set(result.map(a => a.id)).size !== result.length || new Set(locators).size !== locators.length) throw invalid();
  return result;
}
