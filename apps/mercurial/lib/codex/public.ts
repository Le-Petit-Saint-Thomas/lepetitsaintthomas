import { createHash } from 'node:crypto';
import type { PrismaClient } from '@lpst/mercurial-database';
import type { AccessContext } from '../contracts';
import type { PublicGmailConnection } from '../gmail/public';
import { withMercurialTransaction } from '../mercurial/data';
export async function listCodexMailboxes(context: AccessContext, db?: PrismaClient): Promise<PublicGmailConnection[]> {
  return withMercurialTransaction(context, async tx => {
    const mailboxes = await tx.codexMailbox.findMany({ where: { establishmentId: context.establishmentId, ownerUserId: context.userId }, orderBy: { createdAt: 'asc' } });
    return Promise.all(mailboxes.map(async mailbox => {
      const messages = await tx.$queryRaw<Array<{ total: bigint; completed: bigint; failed: bigint }>>`SELECT COUNT(*) AS total,COUNT(*) FILTER(WHERE status='completed') AS completed,COUNT(*) FILTER(WHERE status IN ('failed','suspended')) AS failed FROM codex_message WHERE "establishmentId"=${context.establishmentId} AND "mailboxId"=${mailbox.id}`;
      const prefix = `codex-gmail:${createHash('sha256').update(mailbox.googleAccountId).digest('hex')}:%`;
      const documents = await tx.$queryRaw<Array<{ origins: bigint; total: bigint; completed: bigint; failed: bigint }>>`SELECT COUNT(o.id) AS origins,COUNT(DISTINCT t.id) AS total,COUNT(DISTINCT t.id) FILTER(WHERE t.status='completed') AS completed,COUNT(DISTINCT t.id) FILTER(WHERE t.status IN ('failed','suspended')) AS failed FROM document_origin o JOIN import_task t ON t."establishmentId"=o."establishmentId" AND t."documentId"=o."documentId" WHERE o."establishmentId"=${context.establishmentId} AND o.kind='gmail' AND o."connectionId" IS NULL AND o."externalId" LIKE ${prefix}`;
      const message = messages[0]!, document = documents[0]!;
      const failureCount = Number(message.failed)+Number(document.failed);
      const status: PublicGmailConnection['status'] = mailbox.status === 'suspended' ? 'reauth_required' : mailbox.status === 'disconnected' ? 'disconnected' : mailbox.status === 'error' ? 'error' : 'connected';
      return {
        id: mailbox.id, emailAddress: mailbox.emailAddress, transport: 'codex-subscription' as const, scheduleManaged: true,
        status, syncState: mailbox.leaseUntil && mailbox.leaseUntil.getTime()>Date.now() ? 'running' as const : mailbox.syncState === 'error' || failureCount ? 'error' as const : 'idle' as const,
        progress: { processedMessages: Number(message.completed), totalMessages: Number(message.total) },
        discoveredDocuments: Number(document.total), importedDocuments: Number(document.completed), duplicateDocuments: Number(document.origins)-Number(document.total),failureCount,
        lastSuccessfulSyncAt: mailbox.lastSuccessfulSyncAt?.toISOString(),lastAttemptedSyncAt: mailbox.lastAttemptedSyncAt?.toISOString(),
        lastError: mailbox.lastErrorCode ? ['source_failed','codex_suspended'].includes(mailbox.lastErrorCode) ? mailbox.lastErrorCode : 'collection_failed' : undefined,
      };
    }));
  }, db);
}
