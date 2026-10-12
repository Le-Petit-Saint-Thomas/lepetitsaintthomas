import type { CodexMailbox, PrismaClient } from '@lpst/mercurial-database';
import type { AccessContext } from '../../contracts';
import { MercurialAccessError, MercurialConflictError, withMercurialTransaction } from '../../mercurial/data';
import { mailboxBinding, requireCodexOwner } from '../../codex/bindings';
import { isRecord } from '../../codex/tool-events';
import { codexExternalId } from './source-authorization';
import { retryCodexSourceOriginal, type OriginalRetryRequest } from './original-recovery';

/** Explicit profile-verified repair of unsupported attachment metadata only. */
export async function retryCodexSourceMetadata(context: AccessContext, mailboxId: string, expected: CodexMailbox, db?: PrismaClient, original?: OriginalRetryRequest): Promise<number> {
  if (expected.id !== mailboxId || expected.establishmentId !== context.establishmentId || expected.ownerUserId !== context.userId) throw new MercurialAccessError();
  if (original) return retryCodexSourceOriginal(context, expected, original, db);
  return withMercurialTransaction(context, async tx => {
    const rows = await tx.$queryRaw<CodexMailbox[]>`SELECT * FROM codex_mailbox WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND "ownerUserId"=${context.userId} FOR UPDATE`;
    if (rows.length !== 1) throw new MercurialAccessError();
    const mailbox = rows[0]!;
    await requireCodexOwner(tx, context, mailbox.ownerUserId);
    if (mailbox.status !== 'connected' || mailbox.leaseToken !== null || mailbox.leaseUntil !== null
      || mailbox.revision !== expected.revision || mailbox.bindingRevision !== expected.bindingRevision
      || mailbox.googleAccountId !== expected.googleAccountId || mailbox.emailAddress !== expected.emailAddress || mailbox.linkId !== expected.linkId) throw new MercurialConflictError();
    const binding = mailboxBinding(mailbox);
    let retried = 0;
    let cursor: { createdAt: Date; id: string } | undefined;
    while (retried < 100) {
      const candidates = await tx.codexMessage.findMany({ where: { establishmentId: context.establishmentId, mailboxId, status: 'failed', lastErrorCode: 'source_failed', ...(cursor ? { OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] } : {}) }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 100 });
      if (!candidates.length) break;
      const last = candidates[candidates.length - 1]!;
      cursor = { createdAt: last.createdAt, id: last.id };
      for (const row of candidates) {
        const manifest = row.expectedAttachments, acknowledgments = row.acknowledgments, history = row.recoveryHistory;
        if (row.attempts >= 3 || !Array.isArray(manifest) || !manifest.length || manifest.length > 200 || !manifest.every((id): id is string => typeof id === 'string' && /^unsupported-[a-f0-9]{64}$/.test(id)) || new Set(manifest).size !== manifest.length
          || !Array.isArray(acknowledgments) || acknowledgments.length !== manifest.length
          || !manifest.every(id => acknowledgments.filter(a => isRecord(a) && a.attachmentId === id && a.status === 'failed' && a.documentId === null && a.errorCode === 'invalid_response' && a.externalId === codexExternalId(binding, row.gmailMessageId, id)).length === 1)
          || !Array.isArray(history) || history.length >= 3 || !history.every(entry => isRecord(entry) && entry.version === 1 && entry.reason === 'attachment_metadata_retry')) continue;
        const audit = { version: 1, reason: 'attachment_metadata_retry', actorUserId: context.userId, at: new Date().toISOString(), bindingRevision: mailbox.bindingRevision, binding,
          previous: { status: row.status, attempts: row.attempts, revision: row.revision, expectedAttachments: manifest, acknowledgments, lastErrorCode: row.lastErrorCode, nextAttemptAt: row.nextAttemptAt.toISOString(), updatedAt: row.updatedAt.toISOString() } };
        const changed = await tx.$executeRaw`UPDATE codex_message SET status='queued',"expectedAttachments"=NULL,acknowledgments='[]'::jsonb,"lastErrorCode"=NULL,"nextAttemptAt"=NOW(),"recoveryHistory"=${JSON.stringify([...history,audit])}::jsonb,revision=revision+1,"updatedAt"=NOW() WHERE id=${row.id} AND "establishmentId"=${context.establishmentId} AND "mailboxId"=${mailboxId} AND revision=${row.revision} AND status='failed'`;
        if (changed !== 1) throw new MercurialConflictError();
        retried++;
        if (retried === 100) break;
      }
    }
    if (retried) {
      const changed = await tx.$executeRaw`UPDATE codex_mailbox SET "syncState"='idle',"lastErrorCode"=NULL,"nextAttemptAt"=NOW(),revision=revision+1,"updatedAt"=NOW() WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND "ownerUserId"=${context.userId} AND status='connected' AND revision=${mailbox.revision} AND "bindingRevision"=${mailbox.bindingRevision} AND "leaseToken" IS NULL AND "leaseUntil" IS NULL`;
      if (changed !== 1) throw new MercurialConflictError();
    }
    return retried;
  }, db);
}
