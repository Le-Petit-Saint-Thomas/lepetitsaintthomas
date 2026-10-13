import type { AccessContext } from '../../contracts';
import type { CodexGmailClient, CodexGmailOperation, CodexToolEvent } from '../../codex/contracts';
import { isRecord, parseCodexToolEvent } from '../../codex/tool-events';
import { downloadCodexOriginal } from '../../codex/download';
import { ExtractionError } from '../../extraction/errors';
import { enqueuePdf, MAX_PDF_BYTES, type ImportDependencies } from '../index';
import { withCodexMailboxLease, type CodexAttachmentAcknowledgment } from './checkpoints';
import { codexExternalId } from './source-authorization';
import { codexPdfAttachments } from './attachment-metadata';
import { rawCodexPdfCandidate, readCodexRawPdf } from './raw-message';
const invalid = () => new ExtractionError('invalid_response', 'Invalid mailbox source response');
class CollectionBudgetExpired extends Error {}
export async function collectCodexMailbox(context: AccessContext, mailboxId: string, options: ImportDependencies & { gmail: CodexGmailClient; deadline: number; maxDownloads: number; collectionUntil?: Date }): Promise<{ downloaded: number; failures: number; suspended: boolean }> {
  let downloaded = 0, failures = 0, suspended = false;
  const cap = Math.max(0, Math.min(50, options.maxDownloads));
  if (!Number.isFinite(options.deadline) || !Number.isSafeInteger(cap)) throw invalid();
  return withCodexMailboxLease(context, mailboxId, async lease => {
    const available = () => !options.signal?.aborted && Date.now() < options.deadline - 1000;
    const signal = (ms: number) => options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(Math.max(1,ms))]) : AbortSignal.timeout(Math.max(1,ms));
    async function request(op: CodexGmailOperation, consume?: (event: CodexToolEvent) => Promise<void>): Promise<Record<string, unknown>> {
      await lease.assertActive();
      if (!available()) throw new CollectionBudgetExpired();
      let data: Record<string, unknown> | undefined;
      const remaining = options.deadline-Date.now();
      const requestSignal = signal(Math.min(480000, remaining));
      try { await options.gmail(lease.binding, op, async event => {
        if (data || !isRecord(event.result) || !parseCodexToolEvent({ type: 'item.completed', item: { type: 'mcp_tool_call', status: 'completed', ...event } }, lease.binding, op)) throw invalid();
        data = event.result.structured_content as Record<string, unknown>;
        await lease.assertActive(); await consume?.(event);
      }, requestSignal); } catch (error) {
        if (!options.signal?.aborted && remaining <= 480000 && (requestSignal.aborted || Date.now()>=options.deadline) && error instanceof ExtractionError && error.retry === 'later') throw new CollectionBudgetExpired();
        throw error;
      }
      if (!data) throw invalid(); return data;
    }
    try {
      if (!available() || !cap) return { downloaded, failures, suspended };
      await request({ kind: 'profile' });
      let tokenRestarted = false;
      while (available() && downloaded < cap) {
        if (!lease.enumerationDone) {
          // Unix seconds preserve the frozen half-open range, independently of Gmail's date zone.
          // A one-second search overlap includes messages exactly on the boundary;
          // durable message/part receipts prevent older originals being reimported.
          const after = lease.window.start.getTime() === 0 ? '' : ` after:${Math.max(0,Math.floor(lease.window.start.getTime()/1000)-1)}`;
          const query = `in:anywhere has:attachment filename:pdf${after} before:${Math.ceil(lease.window.end.getTime()/1000)}`;
          let page: Record<string, unknown>;
          try { page = await request({ kind: 'search', query, ...(lease.pageToken ? { pageToken: lease.pageToken } : {}) }); }
          catch (error) {
            if (error instanceof CollectionBudgetExpired || options.signal?.aborted) throw error;
            // Transient failures retain the cursor and use the ordinary mailbox backoff.
            // The existing nonretryable cursor fallback stays bounded to one restart.
            if (!lease.pageToken || tokenRestarted || error instanceof ExtractionError && error.retry !== 'never') throw error;
            await lease.restartSearch(); tokenRestarted = true; continue;
          }
          if (!Array.isArray(page.emails) || page.emails.length > 100 || !page.emails.every(e => isRecord(e) && typeof e.id === 'string' && e.id.length > 0 && e.id.length <= 200)
            || page.next_page_token != null && typeof page.next_page_token !== 'string') throw invalid();
          await lease.persistSearchPage(page.emails.map(e => (e as { id: string }).id), page.next_page_token as string | null ?? null);
        }
        const pending = await lease.pendingMessages();
        for (const message of pending) {
          if (!available() || downloaded >= cap) return { downloaded, failures, suspended };
          const id = message.gmailMessageId;
          try {
            const data = await request({ kind: 'message', messageId: id });
            const acknowledgments = await lease.messageAcknowledgments(id);
            let rawCandidate = rawCodexPdfCandidate(data.payload);
            // A crash can leave the old unsupported manifest's failed receipt queued.
            // Finish that exact receipt before an owner-audited original recovery.
            if (rawCandidate && acknowledgments.some(a => a.attachmentId === rawCandidate!.previousMetadataId && a.status === 'failed'
              && a.documentId === null && a.errorCode === 'invalid_response' && a.externalId === codexExternalId(lease.binding, id, a.attachmentId))) rawCandidate = null;
            const pdfs = codexPdfAttachments(data.payload).map(pdf => rawCandidate && pdf.id === rawCandidate.previousMetadataId ? { ...pdf, id: rawCandidate.attachmentId } : pdf);
            let rawSource: Awaited<ReturnType<typeof readCodexRawPdf>> | undefined;
            if (rawCandidate && !acknowledgments.some(a => a.attachmentId === rawCandidate!.attachmentId)) await request({ kind: 'message', messageId: id, format: 'raw' }, async event => {
              if (!isRecord(event.result) || !isRecord(event.result.structured_content)) throw invalid();
              rawSource = await readCodexRawPdf(event.result.structured_content, id, rawCandidate, signal(Math.min(480000, options.deadline-Date.now())));
            });
            await lease.beginMessage(id, pdfs.map(p => p.id), rawCandidate && rawSource ? { attachmentId: rawCandidate.attachmentId, previousMetadataId: rawCandidate.previousMetadataId, hash: rawSource.hash, byteSize: rawSource.bytes.byteLength, pages: rawSource.pages } : undefined);
            const recovered = await lease.recoveredOriginal(id);
            for (const pdf of pdfs) {
              const prior = acknowledgments.find(a => a.attachmentId === pdf.id);
              if (prior) { if (prior.status === 'failed') failures++; continue; }
              if (!available() || downloaded >= cap) return { downloaded, failures, suspended };
              const externalId = codexExternalId(lease.binding, id, pdf.id);
              const useRaw = rawCandidate?.attachmentId === pdf.id;
              if ((!pdf.supported || !pdf.locator) && !useRaw || pdf.size < 5 || pdf.size > MAX_PDF_BYTES) {
                const acknowledgment: CodexAttachmentAcknowledgment = { attachmentId: pdf.id, externalId, documentId: null, status: 'failed', errorCode: pdf.size > MAX_PDF_BYTES ? 'pdf_too_large' : 'invalid_response' };
                await lease.recordAttachment(id, acknowledgment); acknowledgments.push(acknowledgment); failures++; continue;
              }
              let receipt: Awaited<ReturnType<typeof enqueuePdf>> | undefined;
              async function persist(source: { bytes: Uint8Array; hash: string; filename: string }) {
                const verified = recovered?.find(original => original.attachmentId === pdf.id);
                if (recovered && (!verified || verified.hash !== source.hash || verified.byteSize !== source.bytes.byteLength)) throw new ExtractionError('corrupt_pdf', 'Recovered original changed before collection');
                await lease.assertActive();
                receipt = await enqueuePdf({ context, bytes: source.bytes, filename: source.filename, origin: { kind: 'gmail', externalId, connectionId: null } }, { ...options, beforeEnqueueCommit: async tx => { await lease.assertActive(tx); await options.beforeEnqueueCommit?.(tx); } });
                downloaded++;
                const acknowledgment: CodexAttachmentAcknowledgment = { attachmentId: pdf.id, externalId, documentId: receipt.documentId, status: receipt.status === 'duplicate' ? 'duplicate' : 'queued' };
                await lease.recordAttachment(id, acknowledgment); acknowledgments.push(acknowledgment);
              }
              if (useRaw) { if (!rawSource) throw invalid(); await persist(rawSource); }
              else await request({ kind: 'attachment', messageId: id, attachmentId: pdf.locator! }, async event => {
                if (!isRecord(event.result)) throw invalid();
                const data = event.result.structured_content;
                if (!isRecord(data) || data.size_bytes !== pdf.size) throw invalid();
                await persist(await downloadCodexOriginal(event, lease.binding, signal(Math.min(25000, options.deadline-Date.now()))));
              });
              if (!receipt) throw invalid();

            }
            await lease.acknowledgeMessage(id, acknowledgments);
          } catch (error) {
            if (options.signal?.aborted) throw error;
            if (error instanceof CollectionBudgetExpired) return { downloaded, failures, suspended };
            const denial = error instanceof ExtractionError && error.retry === 'suspended';
            const retryable = error instanceof ExtractionError ? error.retry === 'later' : true;
            await lease.failMessage(id, denial, retryable); failures++;
            if (denial) throw error;
          }
        }
        if (lease.enumerationDone) { await lease.completeWindow(); break; }
      }
    } catch (error) {
      if (options.signal?.aborted || error instanceof CollectionBudgetExpired) return { downloaded, failures, suspended };
      suspended = error instanceof ExtractionError && error.retry === 'suspended'; failures++;
      // Revocation itself may have fenced this lease. Never overwrite the newer state.
      await lease.failWindow(suspended).catch(() => undefined);
    }
    return { downloaded, failures, suspended };
  }, { db: options.db, leaseMs: Math.max(1, options.deadline-Date.now()+60000), collectionUntil: options.collectionUntil });
}
