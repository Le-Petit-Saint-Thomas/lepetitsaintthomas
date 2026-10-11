import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { CodexMailbox, PrismaClient } from '@lpst/mercurial-database';
import type { AccessContext } from '../../contracts';
import type { CodexMailboxBinding } from '../../codex/contracts';
import { isCodexAttachmentId } from '../../codex/contracts';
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
  beginMessage(messageId: string, attachmentIds: readonly string[]): Promise<void>;
  messageAcknowledgments(messageId: string): Promise<CodexAttachmentAcknowledgment[]>;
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
export async function withCodexMailboxLease<T>(context: AccessContext, mailboxId: string, work: (lease: CodexMailboxLease) => Promise<T>, options: { db?: PrismaClient; now?: Date; leaseMs?: number } = {}): Promise<T> {
  const db = await codexDatabase(options.db), token = randomUUID();
  const now = options.now ?? new Date();
  const leaseMs = Math.min(7_260_000, options.leaseMs ?? 7_260_000);
  if (!Number.isFinite(leaseMs) || leaseMs <= 0) throw lost();
  const state = await withMercurialTransaction(context, async tx => {
    const rows = await tx.$queryRaw<CodexMailbox[]>`SELECT * FROM codex_mailbox WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} FOR UPDATE`;
    const row = rows[0];
    if (!row || row.status !== 'connected' || row.ownerUserId !== context.userId || row.nextAttemptAt > now || row.leaseUntil && row.leaseUntil > now) throw lost();
    await requireCodexOwner(tx, context, row.ownerUserId);
    const establishment = await tx.$queryRaw<Array<{ historyMonths: number }>>`SELECT "historyMonths" FROM establishment WHERE id=${context.establishmentId}`;
    const months = establishment[0]?.historyMonths;
    if (!Number.isSafeInteger(months) || months < 1 || months > 120) throw lost();
    if (!row.windowStart || !row.windowEnd) {
      const earliest = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1));
      const month = now.toISOString().slice(0, 7);
      row.windowStart = !row.completedUntil || row.rescanMonth !== month ? earliest : new Date(Math.max(earliest.getTime(), row.completedUntil.getTime() - 7 * 86_400_000));
      row.windowEnd = now; row.pageToken = null; row.enumerationDone = false;
    }
    const count = await tx.$executeRaw`UPDATE codex_mailbox SET "leaseToken"=${token},"leaseUntil"=${new Date(now.getTime()+leaseMs)},revision=revision+1,attempts=attempts+1,"syncState"='running',"lastAttemptedSyncAt"=${now},"windowStart"=${row.windowStart},"windowEnd"=${row.windowEnd},"pageToken"=${row.pageToken},"enumerationDone"=${row.enumerationDone},"updatedAt"=NOW() WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND revision=${row.revision}`;
    if (count !== 1) throw lost();
    return { ...row, revision: row.revision + 1 };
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
    window: { start: state.windowStart!, end: state.windowEnd! },
    get pageToken() { return state.pageToken; }, get enumerationDone() { return state.enumerationDone; }, assertActive,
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
    async beginMessage(messageId, attachmentIds) {
      if (!validId(messageId) || attachmentIds.length > 200 || !attachmentIds.every(isCodexAttachmentId) || new Set(attachmentIds).size !== attachmentIds.length) throw new Error('Invalid attachment manifest');
      await mutate(async tx => {
        const row = await tx.codexMessage.findUniqueOrThrow({ where: { establishmentId_mailboxId_gmailMessageId: { establishmentId: context.establishmentId, mailboxId, gmailMessageId: messageId } } });
        if (row.status !== 'queued') throw lost();
        let history = row.recoveryHistory;
        if (row.expectedAttachments !== null && JSON.stringify(row.expectedAttachments) !== JSON.stringify(attachmentIds)) {
          // There is no safe mapping from an accepted legacy locator to a MIME part.
          // Upgrade only an entirely unacknowledged, complete legacy manifest once.
          const previous = row.expectedAttachments;
          if (!Array.isArray(previous) || !previous.length || previous.length !== attachmentIds.length
            || !previous.every(id => isCodexAttachmentId(id) && isLegacyCodexLocator(id)) || new Set(previous).size !== previous.length
            || !attachmentIds.every(isCodexMimePartIdentity) || !Array.isArray(row.acknowledgments) || row.acknowledgments.length !== 0 || row.attempts >= 3
            || !Array.isArray(history) || history.length >= 3 || !history.every(entry => isRecord(entry) && entry.version === 1 && entry.reason === 'attachment_metadata_retry')) throw lost();
          history = [...history, { version: 1, reason: 'attachment_identity_upgrade', actorUserId: context.userId, at: new Date().toISOString(), bindingRevision: state.bindingRevision, binding: mailboxBinding(state),
            previous: { status: row.status, attempts: row.attempts, revision: row.revision, expectedAttachments: previous, acknowledgments: row.acknowledgments, lastErrorCode: row.lastErrorCode, nextAttemptAt: row.nextAttemptAt.toISOString(), updatedAt: row.updatedAt.toISOString() } }];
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
        if (!state.enumerationDone || await tx.codexMessage.count({ where: { establishmentId: context.establishmentId, mailboxId, status: { in: ['queued','suspended'] } } })) throw new Error('Pending source work');
        const failed = (await tx.codexMessage.count({ where: { establishmentId: context.establishmentId, mailboxId, status: 'failed' } })) > 0;
        await tx.$executeRaw`UPDATE codex_mailbox SET "completedUntil"=${state.windowEnd},"rescanMonth"=${state.windowEnd!.toISOString().slice(0,7)},"windowStart"=NULL,"windowEnd"=NULL,"pageToken"=NULL,"enumerationDone"=FALSE,"syncState"=${failed ? 'error' : 'idle'},"lastErrorCode"=${failed ? 'source_failed' : null},"lastSuccessfulSyncAt"=CASE WHEN ${failed} THEN "lastSuccessfulSyncAt" ELSE NOW() END WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId}`;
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
