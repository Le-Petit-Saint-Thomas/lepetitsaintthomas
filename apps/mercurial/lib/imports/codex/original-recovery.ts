import { isDeepStrictEqual } from 'node:util';
import type { CodexMailbox, CodexMessage, PrismaClient } from '@lpst/mercurial-database';
import type { AccessContext } from '../../contracts';
import type { CodexGmailClient, CodexGmailOperation, CodexToolEvent } from '../../codex/contracts';
import { mailboxBinding, requireCodexOwner } from '../../codex/bindings';
import { isRecord, parseCodexToolEvent } from '../../codex/tool-events';
import { downloadCodexOriginal } from '../../codex/download';
import { ExtractionError } from '../../extraction/errors';
import { readPdf } from '../../extraction/pdf';
import { MercurialAccessError, MercurialConflictError, withMercurialTransaction } from '../../mercurial/data';
import { codexPdfAttachments } from './attachment-metadata';
import { isCodexMimePartIdentity } from './attachment-identity';
import { codexExternalId } from './source-authorization';
import { MAX_PDF_BYTES } from '../index';
import { rawCodexPdfCandidate, readCodexRawPdf } from './raw-message';

export type OriginalRetryRequest = { gmail: CodexGmailClient; messageId: string; signal?: AbortSignal } & ({ originalHash: string; originalHashes?: never } | { originalHash?: never; originalHashes: { attachmentId: string; hash: string }[] });
const invalid = () => new ExtractionError('invalid_response', 'Rejected original could not be independently verified');

/** Explicitly selected, unacknowledged originals; no queue reset or inferred source bytes. */
export async function retryCodexSourceOriginal(context: AccessContext, expected: CodexMailbox, options: OriginalRetryRequest, db?: PrismaClient): Promise<number> {
  if (expected.ownerUserId !== context.userId || expected.establishmentId !== context.establishmentId) throw new MercurialAccessError();
  const selected = options.originalHashes;
  if (!options.messageId || options.messageId.length > 200 || (options.originalHash === undefined) === (selected === undefined)
    || options.originalHash !== undefined && !/^[a-f0-9]{64}$/.test(options.originalHash)
    || selected !== undefined && (!Array.isArray(selected) || selected.length < 1 || selected.length > 200
      || !selected.every(item => isRecord(item) && isCodexMimePartIdentity(item.attachmentId) && typeof item.hash === 'string' && /^[a-f0-9]{64}$/.test(item.hash))
      || new Set(selected.map(item => item.attachmentId)).size !== selected.length)) throw invalid();
  const binding = mailboxBinding(expected);
  async function snapshot(): Promise<CodexMessage | null> {
    return withMercurialTransaction(context, async tx => {
      await requireCodexOwner(tx, context, expected.ownerUserId);
      const mailbox = await tx.codexMailbox.findFirst({ where: { id: expected.id, establishmentId: context.establishmentId, ownerUserId: context.userId } });
      if (!mailbox || mailbox.status !== 'connected' || mailbox.leaseToken !== null || mailbox.leaseUntil !== null
        || mailbox.revision !== expected.revision || mailbox.bindingRevision !== expected.bindingRevision
        || !isDeepStrictEqual(mailboxBinding(mailbox), binding)) throw new MercurialConflictError();
      return tx.codexMessage.findFirst({ where: { establishmentId: context.establishmentId, mailboxId: expected.id, gmailMessageId: options.messageId } });
    }, db);
  }
  const first = await snapshot();
  if (!first || first.status !== 'failed' || first.lastErrorCode !== 'source_failed' || first.attempts >= 3) return 0;
  const { expectedAttachments, acknowledgments, recoveryHistory: history } = first;
  if (!Array.isArray(expectedAttachments) || expectedAttachments.length < 1 || expectedAttachments.length > 200
    || new Set(expectedAttachments).size !== expectedAttachments.length || !Array.isArray(acknowledgments)
    || !Array.isArray(history) || history.length >= 3
    || !history.every(entry => isRecord(entry) && entry.version === 1 && ['attachment_metadata_retry', 'attachment_identity_upgrade', 'original_pdf_retry'].includes(String(entry.reason)))) return 0;
  const rawMetadataRecovery = options.originalHash !== undefined && expectedAttachments.length === 1
    && typeof expectedAttachments[0] === 'string' && /^unsupported-[a-f0-9]{64}$/.test(expectedAttachments[0])
    && acknowledgments.length === 1 && isRecord(acknowledgments[0]) && acknowledgments[0].attachmentId === expectedAttachments[0]
    && acknowledgments[0].status === 'failed' && acknowledgments[0].documentId === null && acknowledgments[0].errorCode === 'invalid_response'
    && acknowledgments[0].externalId === codexExternalId(binding, options.messageId, expectedAttachments[0]);
  const acceptedAcknowledgments = rawMetadataRecovery ? [] : acknowledgments;
  if (!rawMetadataRecovery && (!expectedAttachments.every(isCodexMimePartIdentity)
    || !acceptedAcknowledgments.every(ack => isRecord(ack) && typeof ack.attachmentId === 'string'
      && expectedAttachments.includes(ack.attachmentId) && ['queued', 'duplicate'].includes(String(ack.status))
      && typeof ack.documentId === 'string' && ack.documentId.length > 0 && ack.errorCode === undefined
      && ack.externalId === codexExternalId(binding, options.messageId, ack.attachmentId))
    || new Set(acceptedAcknowledgments.map(ack => (ack as { attachmentId: string }).attachmentId)).size !== acceptedAcknowledgments.length)) return 0;
  let pending = expectedAttachments.filter(id => !acceptedAcknowledgments.some(ack => isRecord(ack) && ack.attachmentId === id));
  if (!pending.length || options.originalHash !== undefined && (pending.length !== 1 || expectedAttachments.length !== 1)
    || selected !== undefined && (pending.length !== selected.length || !pending.every(id => selected.some(item => item.attachmentId === id)))) return 0;
  await withMercurialTransaction(context, async tx => {
    await requireCodexOwner(tx, context, expected.ownerUserId);
    for (const ack of acceptedAcknowledgments) {
      if (!isRecord(ack) || !await tx.mercurialDocumentOrigin.findFirst({ where: { establishmentId: context.establishmentId, kind: 'gmail', externalId: ack.externalId as string, documentId: ack.documentId as string, connectionId: null } })) throw invalid();
    }
  }, db);
  const unchanged = async () => { if (!isDeepStrictEqual(await snapshot(), first)) throw new MercurialConflictError(); };
  async function request(operation: CodexGmailOperation, consume?: (event: CodexToolEvent) => Promise<void>) {
    options.signal?.throwIfAborted(); await unchanged();
    let result: Record<string, unknown> | undefined;
    await options.gmail(binding, operation, async event => {
      if (result || !parseCodexToolEvent({ type: 'item.completed', item: { type: 'mcp_tool_call', status: 'completed', ...event } }, binding, operation)
        || !isRecord(event.result) || !isRecord(event.result.structured_content)) throw invalid();
      await unchanged(); result = event.result.structured_content; await consume?.(event);
    }, options.signal);
    if (!result) throw invalid(); return result;
  }
  await request({ kind: 'profile' });
  const message = await request({ kind: 'message', messageId: options.messageId });
  const rawCandidate = rawCodexPdfCandidate(message.payload);
  const parts = codexPdfAttachments(message.payload).map(part => rawCandidate && part.id === rawCandidate.previousMetadataId ? { ...part, id: rawCandidate.attachmentId } : part);
  if (rawMetadataRecovery) {
    if (!rawCandidate || rawCandidate.previousMetadataId !== expectedAttachments[0] || parts.length !== 1) throw invalid();
    pending = [rawCandidate.attachmentId];
  } else if (parts.length !== expectedAttachments.length || !parts.every((part, i) => part.id === expectedAttachments[i] && (part.supported && !!part.locator || rawCandidate?.attachmentId === part.id))) throw invalid();
  const originals: { attachmentId: string; hash: string; byteSize: number; pages: number }[] = [];
  for (const part of parts) {
    if (!pending.includes(part.id)) continue;
    if (part.size < 5 || part.size > MAX_PDF_BYTES) throw invalid();
    const expectedHash = options.originalHash ?? selected!.find(item => item.attachmentId === part.id)!.hash;
    async function verify(downloaded: { bytes: Uint8Array; hash: string }) {
      if (downloaded.bytes.byteLength !== part.size || downloaded.hash !== expectedHash) throw invalid();
      const pages = await readPdf(downloaded.bytes, options.signal);
      originals.push({ attachmentId: part.id, hash: downloaded.hash, byteSize: downloaded.bytes.byteLength, pages: pages.length });
    }
    if (rawCandidate?.attachmentId === part.id) await request({ kind: 'message', messageId: options.messageId, format: 'raw' }, async event => {
      if (!isRecord(event.result) || !isRecord(event.result.structured_content)) throw invalid();
      await verify(await readCodexRawPdf(event.result.structured_content, options.messageId, rawCandidate, options.signal));
    });
    else await request({ kind: 'attachment', messageId: options.messageId, attachmentId: part.locator! }, async event => verify(await downloadCodexOriginal(event, binding, options.signal)));
  }
  if (originals.length !== pending.length) throw invalid();
  options.signal?.throwIfAborted();
  return withMercurialTransaction(context, async tx => {
    const mailboxes = await tx.$queryRaw<CodexMailbox[]>`SELECT * FROM codex_mailbox WHERE id=${expected.id} AND "establishmentId"=${context.establishmentId} AND "ownerUserId"=${context.userId} FOR UPDATE`;
    const mailbox = mailboxes[0];
    await requireCodexOwner(tx, context, expected.ownerUserId);
    if (mailboxes.length !== 1 || !mailbox || mailbox.status !== 'connected' || mailbox.leaseToken !== null || mailbox.leaseUntil !== null
      || mailbox.revision !== expected.revision || mailbox.bindingRevision !== expected.bindingRevision || !isDeepStrictEqual(mailboxBinding(mailbox), binding)) throw new MercurialConflictError();
    const rows = await tx.$queryRaw<CodexMessage[]>`SELECT * FROM codex_message WHERE id=${first.id} AND "establishmentId"=${context.establishmentId} AND "mailboxId"=${expected.id} FOR UPDATE`;
    if (rows.length !== 1 || !isDeepStrictEqual(rows[0], first)) throw new MercurialConflictError();
    for (const ack of acceptedAcknowledgments) {
      if (!isRecord(ack)) throw invalid();
      const retained = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM document_origin WHERE "establishmentId"=${context.establishmentId} AND kind='gmail' AND "externalId"=${ack.externalId as string} AND "documentId"=${ack.documentId as string} AND "connectionId" IS NULL FOR UPDATE`;
      if (retained.length !== 1) throw invalid();
    }
    const audit = { version: 1, reason: 'original_pdf_retry', actorUserId: context.userId, at: new Date().toISOString(), bindingRevision: mailbox.bindingRevision, binding, originals, previous: { status: first.status, attempts: first.attempts, revision: first.revision, expectedAttachments: first.expectedAttachments, acknowledgments: first.acknowledgments, lastErrorCode: first.lastErrorCode, nextAttemptAt: first.nextAttemptAt.toISOString(), updatedAt: first.updatedAt.toISOString() } };
    const manifest = rawMetadataRecovery ? [rawCandidate!.attachmentId] : expectedAttachments;
    const retainedAcknowledgments = rawMetadataRecovery ? [] : acknowledgments;
    const changed = await tx.$executeRaw`UPDATE codex_message SET status='queued',"lastErrorCode"=NULL,"nextAttemptAt"=NOW(),"expectedAttachments"=${JSON.stringify(manifest)}::jsonb,acknowledgments=${JSON.stringify(retainedAcknowledgments)}::jsonb,"recoveryHistory"=${JSON.stringify([...history, audit])}::jsonb,revision=revision+1,"updatedAt"=NOW() WHERE id=${first.id} AND "establishmentId"=${context.establishmentId} AND "mailboxId"=${expected.id} AND revision=${first.revision} AND status='failed'`;
    if (changed !== 1) throw new MercurialConflictError();
    const fenced = await tx.$executeRaw`UPDATE codex_mailbox SET "syncState"='idle',"lastErrorCode"=NULL,"nextAttemptAt"=NOW(),revision=revision+1,"updatedAt"=NOW() WHERE id=${expected.id} AND "establishmentId"=${context.establishmentId} AND "ownerUserId"=${context.userId} AND revision=${expected.revision} AND "bindingRevision"=${expected.bindingRevision} AND "leaseToken" IS NULL AND "leaseUntil" IS NULL`;
    if (fenced !== 1) throw new MercurialConflictError();
    return 1;
  }, db);
}
