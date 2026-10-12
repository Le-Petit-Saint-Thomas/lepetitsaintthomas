import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { CodexMailbox, PrismaClient } from '@lpst/mercurial-database';
import type { AccessContext } from '../../contracts';
import type { CodexMailboxBinding } from '../../codex/contracts';
import { CODEX_MAX_RAW_MESSAGE_BYTES, isCodexAttachmentId } from '../../codex/contracts';
import { codexDatabase, mailboxBinding, requireCodexOwner } from '../../codex/bindings';
import { withMercurialTransaction, type MercurialTransaction } from '../../mercurial/data';
import { ExtractionError } from '../../extraction/errors';
import { isRecord } from '../../codex/tool-events';
import { isCodexMimePartIdentity, isLegacyCodexLocator } from './attachment-identity';

export interface CodexAttachmentAcknowledgment {
  // New receipts use the immutable MIME part key; legacy opaque receipts remain intact.
  attachmentId: string; externalId: string; documentId: string | null;
  status: 'queued' | 'duplicate' | 'failed'; errorCode?: string;
}
export interface CodexMailboxLease {
  binding: CodexMailboxBinding; bindingRevision: number;
  window: { start: Date; end: Date }; readonly pageToken: string | null; readonly enumerationDone: boolean;
  assertActive(tx?: MercurialTransaction): Promise<void>;
  persistSearchPage(messageIds: readonly string[], nextPageToken: string | null): Promise<void>;
  beginMessage(messageId: string, attachmentIds: readonly string[], rawOriginal?: { attachmentId: string; previousMetadataId: string; hash: string; byteSize: number; pages: number }): Promise<void>;
  messageAcknowledgments(messageId: string): Promise<CodexAttachmentAcknowledgment[]>;
  recoveredOriginal(messageId: string): Promise<Array<{ attachmentId: string; hash: string; byteSize: number }> | null>;
  recordAttachment(messageId: string, attachment: CodexAttachmentAcknowledgment): Promise<void>;
  pendingMessages(): Promise<Array<{ gmailMessageId: string }>>;
  acknowledgeMessage(messageId: string, attachments: readonly CodexAttachmentAcknowledgment[]): Promise<void>;
  restartSearch(): Promise<void>;
  failMessage(messageId: string, suspended: boolean, retryable?: boolean): Promise<void>;
  failWindow(suspended: boolean): Promise<void>;
  completeWindow(): Promise<void>;
}
const lost = () => new ExtractionError('suspended', 'Mailbox authorization or lease changed');
const validId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 200 && !/[\x00-\x1f]/.test(id);
const safeErrors = new Set(['pdf_too_large','invalid_pdf','download_failed','storage_unavailable','invalid_response','source_failed','origin_conflict']);
const validAck = (a: CodexAttachmentAcknowledgment) => a && isCodexAttachmentId(a.attachmentId) && validId(a.externalId) && (a.status === 'failed' ? a.documentId === null && !!a.errorCode && safeErrors.has(a.errorCode) : ['queued','duplicate'].includes(a.status) && validId(a.documentId) && !a.errorCode);
export async function withCodexMailboxLease<T>(context: AccessContext, mailboxId: string, work: (lease: CodexMailboxLease) => Promise<T>, options: { db?: PrismaClient; now?: Date; leaseMs?: number; collectionUntil?: Date } = {}): Promise<T> {
  const db = await codexDatabase(options.db), token = randomUUID();
  const now = options.now ?? new Date();
  const until = options.collectionUntil ?? now;
  if (!Number.isFinite(until.getTime()) || until.getTime() < 0 || until > now || options.collectionUntil && until.getTime()%1000!==0) throw new ExtractionError('invalid_response','Invalid mailbox cutoff');
  const leaseMs = Math.min(7_260_000, options.leaseMs ?? 7_260_000);
  if (!Number.isFinite(leaseMs) || leaseMs <= 0) throw lost();
  const state = await withMercurialTransaction(context, async tx => {
    const rows = await tx.$queryRaw<CodexMailbox[]>`SELECT * FROM codex_mailbox WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} FOR UPDATE`;
    const row = rows[0];
    if (!row || row.status !== 'connected' || row.ownerUserId !== context.userId || row.nextAttemptAt > now || row.leaseUntil && row.leaseUntil > now) throw lost();
    await requireCodexOwner(tx, context, row.ownerUserId);
    const sourceOnly = !row.windowStart && !row.windowEnd && row.completedUntil?.getTime() === until.getTime();
    if ((!row.windowStart || !row.windowEnd) && !sourceOnly) {
      // The first source pass covers the entire mailbox. Later passes continue
      // from the durable boundary, independently of inventory display settings.
      row.windowStart = row.completedUntil ?? new Date(0);
      row.windowEnd = until; row.pageToken = null; row.enumerationDone = false;
    }
    if (!sourceOnly && (!row.windowEnd || !row.windowStart || row.windowEnd > until || row.windowStart >= row.windowEnd)) throw lost();
    const count = await tx.$executeRaw`UPDATE codex_mailbox SET "leaseToken"=${token},"leaseUntil"=${new Date(now.getTime()+leaseMs)},revision=revision+1,attempts=attempts+1,"syncState"='running',"lastAttemptedSyncAt"=${now},"windowStart"=${row.windowStart},"windowEnd"=${row.windowEnd},"pageToken"=${row.pageToken},"enumerationDone"=${row.enumerationDone},"updatedAt"=NOW() WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND revision=${row.revision}`;
    if (count !== 1) throw lost();
    return { ...row, revision: row.revision + 1, sourceOnly };
  }, db);
  async function assertActive(tx?: MercurialTransaction): Promise<void> {
    if (!tx) return withMercurialTransaction(context, inner => assertActive(inner), db);
    const rows = await tx.$queryRaw<Array<{ ownerUserId: string }>>`SELECT "ownerUserId" FROM codex_mailbox WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND status='connected' AND "leaseToken"=${token} AND revision=${state.revision} AND "bindingRevision"=${state.bindingRevision} AND "leaseUntil">NOW() FOR UPDATE`;
    if (rows.length !== 1) throw lost();
    await requireCodexOwner(tx, context, rows[0].ownerUserId);
  }
  async function mutate<T>(operation: (tx: MercurialTransaction) => Promise<T>): Promise<T> {
    const result = await withMercurialTransaction(context, async tx => {
      await assertActive(tx);
      const result = await operation(tx);
      const count = await tx.$executeRaw`UPDATE codex_mailbox SET revision=revision+1,"updatedAt"=NOW() WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${token} AND revision=${state.revision}`;
      if (count !== 1) throw lost();
      return result;
    }, db);
    state.revision++; return result;
  }
  const lease: CodexMailboxLease = {
    binding: mailboxBinding(state), bindingRevision: state.bindingRevision,
    window: { start: state.windowStart ?? until, end: state.windowEnd ?? until },
    get pageToken() { return state.pageToken; }, get enumerationDone() { return state.sourceOnly || state.enumerationDone; }, assertActive,
    async persistSearchPage(messageIds, nextPageToken) {
      if (messageIds.length > 100 || !messageIds.every(validId) || nextPageToken !== null && (!nextPageToken || nextPageToken.length > 4000)) throw new Error('Invalid search page');
      await mutate(async tx => {
        for (const gmailMessageId of new Set(messageIds)) await tx.codexMessage.upsert({ where: { establishmentId_mailboxId_gmailMessageId: { establishmentId: context.establishmentId, mailboxId, gmailMessageId } }, create: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId, gmailMessageId }, update: {} });
        await tx.$executeRaw`UPDATE codex_mailbox SET "pageToken"=${nextPageToken},"enumerationDone"=${nextPageToken === null} WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId}`;
      });
      state.pageToken = nextPageToken; state.enumerationDone = nextPageToken === null;
    },
    async pendingMessages() {
      return withMercurialTransaction(context, async tx => { await assertActive(tx); return tx.codexMessage.findMany({ where: { establishmentId: context.establishmentId, mailboxId, status: 'queued', nextAttemptAt: { lte: new Date() } }, select: { gmailMessageId: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 100 }); }, db);
    },
    async beginMessage(messageId, attachmentIds, rawOriginal) {
      if (!validId(messageId) || attachmentIds.length > 200 || !attachmentIds.every(isCodexAttachmentId) || new Set(attachmentIds).size !== attachmentIds.length) throw new Error('Invalid attachment manifest');
      await mutate(async tx => {
        const row = await tx.codexMessage.findUniqueOrThrow({ where: { establishmentId_mailboxId_gmailMessageId: { establishmentId: context.establishmentId, mailboxId, gmailMessageId: messageId } } });
        if (row.status !== 'queued') throw lost();
        let history = row.recoveryHistory;
        if (row.expectedAttachments !== null && JSON.stringify(row.expectedAttachments) !== JSON.stringify(attachmentIds)) {
          // There is no safe mapping from an accepted legacy locator to a MIME part.
          // Upgrade only an entirely unacknowledged, complete legacy manifest once.
          const previous = row.expectedAttachments;
          const rawUpgrade = rawOriginal && Array.isArray(previous) && previous.length === 1 && attachmentIds.length === 1
            && previous[0] === rawOriginal.previousMetadataId && /^unsupported-[a-f0-9]{64}$/.test(rawOriginal.previousMetadataId)
            && attachmentIds[0] === rawOriginal.attachmentId && isCodexMimePartIdentity(rawOriginal.attachmentId)
            && /^[a-f0-9]{64}$/.test(rawOriginal.hash) && Number.isSafeInteger(rawOriginal.byteSize) && rawOriginal.byteSize >= 5 && rawOriginal.byteSize <= CODEX_MAX_RAW_MESSAGE_BYTES
            && Number.isSafeInteger(rawOriginal.pages) && rawOriginal.pages > 0 && Array.isArray(row.acknowledgments) && row.acknowledgments.length === 0
            && row.attempts < 3 && Array.isArray(history) && history.length < 3
            && history.every(entry => isRecord(entry) && entry.version === 1 && ['attachment_metadata_retry','attachment_identity_upgrade','original_pdf_retry'].includes(String(entry.reason)));
          if (rawUpgrade && Array.isArray(history)) {
            history = [...history, { version: 1, reason: 'original_pdf_retry', actorUserId: context.userId, at: new Date().toISOString(), bindingRevision: state.bindingRevision, binding: mailboxBinding(state),
              originals: [{ attachmentId: rawOriginal.attachmentId, hash: rawOriginal.hash, byteSize: rawOriginal.byteSize, pages: rawOriginal.pages }],
              previous: { status: row.status, attempts: row.attempts, revision: row.revision, expectedAttachments: previous, acknowledgments: row.acknowledgments, lastErrorCode: row.lastErrorCode, nextAttemptAt: row.nextAttemptAt.toISOString(), updatedAt: row.updatedAt.toISOString() } }];
          } else {
            if (!Array.isArray(previous) || !previous.length || previous.length !== attachmentIds.length
            || !previous.every(id => isCodexAttachmentId(id) && isLegacyCodexLocator(id)) || new Set(previous).size !== previous.length
            || !attachmentIds.every(isCodexMimePartIdentity) || !Array.isArray(row.acknowledgments) || row.acknowledgments.length !== 0 || row.attempts >= 3
            || !Array.isArray(history) || history.length >= 3 || !history.every(entry => isRecord(entry) && entry.version === 1 && entry.reason === 'attachment_metadata_retry')) throw lost();
            history = [...history, { version: 1, reason: 'attachment_identity_upgrade', actorUserId: context.userId, at: new Date().toISOString(), bindingRevision: state.bindingRevision, binding: mailboxBinding(state),
              previous: { status: row.status, attempts: row.attempts, revision: row.revision, expectedAttachments: previous, acknowledgments: row.acknowledgments, lastErrorCode: row.lastErrorCode, nextAttemptAt: row.nextAttemptAt.toISOString(), updatedAt: row.updatedAt.toISOString() } }];
          }
        }
        const changed = await tx.$executeRaw`UPDATE codex_message SET "expectedAttachments"=${JSON.stringify(attachmentIds)}::jsonb,"recoveryHistory"=${JSON.stringify(history)}::jsonb,revision=revision+1,"updatedAt"=NOW() WHERE id=${row.id} AND "establishmentId"=${context.establishmentId} AND "mailboxId"=${mailboxId} AND revision=${row.revision}`;
        if (changed !== 1) throw lost();
      });
    },
    async messageAcknowledgments(messageId) {
      return withMercurialTransaction(context, async tx => {
        await assertActive(tx);
        const row = await tx.codexMessage.findUniqueOrThrow({ where: { establishmentId_mailboxId_gmailMessageId: { establishmentId: context.establishmentId, mailboxId, gmailMessageId: messageId } } });
        const values = row.acknowledgments as unknown as CodexAttachmentAcknowledgment[];
        if (!Array.isArray(values) || !values.every(validAck)) throw new Error('Invalid stored acknowledgment');
        return values;
      }, db);
    },
    async recoveredOriginal(messageId) {
      return withMercurialTransaction(context, async tx => {
        await assertActive(tx);
        const row = await tx.codexMessage.findUniqueOrThrow({ where: { establishmentId_mailboxId_gmailMessageId: { establishmentId: context.establishmentId, mailboxId, gmailMessageId: messageId } } });
        if (!Array.isArray(row.recoveryHistory)) throw new Error('Invalid source recovery history');
        const audit = [...row.recoveryHistory].reverse().find(entry => isRecord(entry) && entry.reason === 'original_pdf_retry');
        if (!audit) return null;
        if (!isRecord(audit) || audit.version !== 1 || !isRecord(audit.binding)
          || audit.binding.googleAccountId !== state.googleAccountId || audit.binding.ownerUserId !== context.userId || audit.binding.establishmentId !== context.establishmentId
          || !Array.isArray(audit.originals) || audit.originals.length < 1 || audit.originals.length > 200
          || !audit.originals.every(original => isRecord(original) && isCodexMimePartIdentity(original.attachmentId) && typeof original.hash === 'string' && /^[a-f0-9]{64}$/.test(original.hash)
            && typeof original.byteSize === 'number' && Number.isSafeInteger(original.byteSize) && original.byteSize >= 5)
          || new Set(audit.originals.map(original => isRecord(original) ? original.attachmentId : undefined)).size !== audit.originals.length) throw new Error('Invalid recovered original binding');
        return audit.originals as Array<{ attachmentId: string; hash: string; byteSize: number }>;
      }, db);
    },
    async recordAttachment(messageId, attachment) {
      if (!validId(messageId) || !validAck(attachment)) throw new Error('Invalid acknowledgment');
      await mutate(async tx => {
        const row = await tx.codexMessage.findUniqueOrThrow({ where: { establishmentId_mailboxId_gmailMessageId: { establishmentId: context.establishmentId, mailboxId, gmailMessageId: messageId } } });
        const values = row.acknowledgments as unknown as CodexAttachmentAcknowledgment[];
        if (row.status !== 'queued' || !Array.isArray(row.expectedAttachments) || !row.expectedAttachments.includes(attachment.attachmentId) || !Array.isArray(values) || !values.every(validAck)) throw new Error('Invalid attachment manifest');
        const prior = values.find(a => a.attachmentId === attachment.attachmentId);
        if (prior && !isDeepStrictEqual(prior, attachment)) throw new Error('Attachment receipt changed');
        if (attachment.documentId && !await tx.mercurialDocumentOrigin.findFirst({ where: { establishmentId: context.establishmentId, documentId: attachment.documentId, kind: 'gmail', externalId: attachment.externalId, connectionId: null } })) throw new Error('Missing durable source receipt');
        if (!prior) values.push(attachment);
        await tx.$executeRaw`UPDATE codex_message SET acknowledgments=${JSON.stringify(values)}::jsonb,revision=revision+1,"updatedAt"=NOW() WHERE id=${row.id} AND "establishmentId"=${context.establishmentId} AND revision=${row.revision}`;
      });
    },
    async acknowledgeMessage(messageId, attachments) {
      if (!validId(messageId) || attachments.length > 200 || !attachments.every(validAck)) throw new Error('Invalid acknowledgment');
      await mutate(async tx => {
        const row = await tx.codexMessage.findUniqueOrThrow({ where: { establishmentId_mailboxId_gmailMessageId: { establishmentId: context.establishmentId, mailboxId, gmailMessageId: messageId } } });
        const expected = row.expectedAttachments;
        if (row.status !== 'queued' || !Array.isArray(expected) || attachments.length !== expected.length || new Set(attachments.map(a => a.attachmentId)).size !== attachments.length || !expected.every(id => attachments.some(a => a.attachmentId === id))) throw new Error('Incomplete attachment manifest');
        const prior = row.acknowledgments as unknown as CodexAttachmentAcknowledgment[];
        if (!Array.isArray(prior) || prior.some(p => !attachments.some(a => isDeepStrictEqual(a, p)))) throw new Error('Attachment receipt changed');
        for (const a of attachments) if (a.documentId && !await tx.mercurialDocumentOrigin.findFirst({ where: { establishmentId: context.establishmentId, documentId: a.documentId, kind: 'gmail', externalId: a.externalId, connectionId: null } })) throw new Error('Missing durable source receipt');
        const failed = attachments.some(a => a.status === 'failed');
        await tx.$executeRaw`UPDATE codex_message SET status=${failed ? 'failed' : 'completed'},acknowledgments=${JSON.stringify(attachments)}::jsonb,"lastErrorCode"=${failed ? 'source_failed' : null},revision=revision+1,"updatedAt"=NOW() WHERE id=${row.id} AND "establishmentId"=${context.establishmentId} AND revision=${row.revision}`;
      });
    },
    async restartSearch() {
      await mutate(tx => tx.$executeRaw`UPDATE codex_mailbox SET "pageToken"=NULL,"enumerationDone"=FALSE WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId}`);
      state.pageToken = null; state.enumerationDone = false;
    },
    async failMessage(messageId, suspended, retryable = false) {
      // Count failed attempts, including failures before the attachment manifest.
      // Daily bounds and partial acknowledgments do not spend this retry budget.
      await mutate(tx => tx.$executeRaw`UPDATE codex_message SET status=CASE WHEN ${suspended} THEN 'suspended' WHEN ${retryable} AND attempts+1<3 THEN 'queued' ELSE 'failed' END,attempts=attempts+CASE WHEN ${suspended} THEN 0 ELSE 1 END,"nextAttemptAt"=CASE WHEN ${retryable} AND NOT ${suspended} THEN NOW()+INTERVAL '1 hour' ELSE "nextAttemptAt" END,"lastErrorCode"=${suspended ? 'codex_suspended' : 'source_failed'},revision=revision+1,"updatedAt"=NOW() WHERE "establishmentId"=${context.establishmentId} AND "mailboxId"=${mailboxId} AND "gmailMessageId"=${messageId} AND status='queued'`);
    },
    async failWindow(suspended) {
      await mutate(tx => tx.$executeRaw`UPDATE codex_mailbox SET status=${suspended ? 'suspended' : 'connected'},"syncState"='error',"lastErrorCode"=${suspended ? 'codex_suspended' : 'source_failed'},"nextAttemptAt"=NOW()+INTERVAL '1 hour' WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId}`);
      state.syncState = 'error';
    },
    async completeWindow() {
      await mutate(async tx => {
        if (!lease.enumerationDone || await tx.codexMessage.count({ where: { establishmentId: context.establishmentId, mailboxId, status: { in: ['queued','suspended'] } } })) throw new Error('Pending source work');
        const failed = (await tx.codexMessage.count({ where: { establishmentId: context.establishmentId, mailboxId, status: 'failed' } })) > 0;
        await tx.$executeRaw`UPDATE codex_mailbox SET "completedUntil"=${lease.window.end},"rescanMonth"=${lease.window.end.toISOString().slice(0,7)},"windowStart"=NULL,"windowEnd"=NULL,"pageToken"=NULL,"enumerationDone"=FALSE,"syncState"=${failed ? 'error' : 'idle'},"lastErrorCode"=${failed ? 'source_failed' : null},"lastSuccessfulSyncAt"=CASE WHEN ${failed} THEN "lastSuccessfulSyncAt" ELSE NOW() END WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId}`;
        state.syncState = failed ? 'error' : 'idle';
      });
    },
  };
  try { return await work(lease); }
  finally {
    // Release only this token. A disconnected/rebound collector cannot release its successor.
    await db.$executeRaw`UPDATE codex_mailbox SET "leaseToken"=NULL,"leaseUntil"=NULL,"syncState"=CASE WHEN "syncState"='running' THEN 'idle' ELSE "syncState" END,revision=revision+1,"updatedAt"=NOW() WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${token}`;
  }
}
