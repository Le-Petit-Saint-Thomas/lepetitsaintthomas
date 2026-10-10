import type { PrismaClient } from '@lpst/mercurial-database';
import { createHash } from 'node:crypto';
import type { AccessContext } from '../contracts';
import { MercurialAccessError, withMercurialTransaction, type MercurialTransaction } from '../mercurial/data';
import type { CodexMailboxBinding } from './contracts';

export async function codexDatabase(db?: PrismaClient): Promise<PrismaClient> {
  return db ?? (await import('@lpst/mercurial-database')).database;
}
/** Lock the membership as well as checking it: removal must serialize with commits. */
export async function requireCodexOwner(tx: MercurialTransaction, context: AccessContext, ownerUserId = context.userId): Promise<void> {
  if (ownerUserId !== context.userId) throw new MercurialAccessError();
  const members = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM establishment_member WHERE "establishmentId"=${context.establishmentId} AND "userId"=${ownerUserId} AND role='owner' FOR SHARE`;
  if (members.length !== 1) throw new MercurialAccessError();
}
export function mailboxBinding(row: { id: string; establishmentId: string; ownerUserId: string; googleAccountId: string; emailAddress: string; linkId: string }): CodexMailboxBinding {
  return { mailboxId: row.id, establishmentId: row.establishmentId, ownerUserId: row.ownerUserId, googleAccountId: row.googleAccountId, emailAddress: row.emailAddress, linkId: row.linkId };
}
/** Operator-only registration follows a successful selected-account profile check. */
export async function registerCodexMailbox(context: AccessContext, binding: CodexMailboxBinding, db?: PrismaClient): Promise<void> {
  if (binding.establishmentId !== context.establishmentId || binding.ownerUserId !== context.userId
    || ![binding.mailboxId, binding.googleAccountId].every(id => typeof id === 'string' && id.length > 0 && id.length <= 200)
    || !/^link_[a-zA-Z0-9_]+$/.test(binding.linkId)
    || !['david.bourmaud@gmail.com', 'admin@lepetitsaintthomas.com'].includes(binding.emailAddress)) throw new MercurialAccessError();
  await withMercurialTransaction(context, async tx => {
    await requireCodexOwner(tx, context);
    const previous = await tx.codexMailbox.findUnique({ where: { id: binding.mailboxId } });
    if (previous && (previous.establishmentId !== context.establishmentId || previous.ownerUserId !== context.userId
      || previous.googleAccountId !== binding.googleAccountId || previous.emailAddress !== binding.emailAddress)) throw new MercurialAccessError();
    const data = { establishmentId: binding.establishmentId, ownerUserId: binding.ownerUserId, googleAccountId: binding.googleAccountId, emailAddress: binding.emailAddress, linkId: binding.linkId };
    if (!previous) await tx.codexMailbox.create({ data: { id: binding.mailboxId, ...data } });
    else await tx.$executeRaw`UPDATE codex_mailbox SET "linkId"=${binding.linkId},status='connected',"syncState"='idle',"lastErrorCode"=NULL,"leaseToken"=NULL,"leaseUntil"=NULL,"bindingRevision"="bindingRevision"+1,revision=revision+1,"updatedAt"=NOW() WHERE id=${binding.mailboxId} AND "establishmentId"=${context.establishmentId} AND "ownerUserId"=${context.userId}`;
  }, db);
}
export async function disconnectCodexMailbox(context: AccessContext, mailboxId: string, db?: PrismaClient): Promise<boolean> {
  return withMercurialTransaction(context, async tx => {
    await requireCodexOwner(tx, context);
    return (await tx.$executeRaw`UPDATE codex_mailbox SET status='disconnected',"syncState"='idle',"bindingRevision"="bindingRevision"+1,revision=revision+1,"leaseToken"=NULL,"leaseUntil"=NULL,"updatedAt"=NOW() WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND "ownerUserId"=${context.userId}`) === 1;
  }, db);
}
/** Explicit operator repair after a verified profile; preserve attempts, windows and receipts. */
export async function resumeCodexMailbox(context: AccessContext, mailboxId: string, db?: PrismaClient, expected?: { revision: number; bindingRevision: number }): Promise<boolean> {
  return withMercurialTransaction(context, async tx => {
    const rows = await tx.$queryRaw<Array<{ ownerUserId: string; googleAccountId: string; status: string; revision: number; bindingRevision: number }>>`SELECT "ownerUserId","googleAccountId",status,revision,"bindingRevision" FROM codex_mailbox WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND "ownerUserId"=${context.userId} FOR UPDATE`;
    if (rows.length !== 1) throw new MercurialAccessError();
    await requireCodexOwner(tx,context,rows[0]!.ownerUserId);
    const row = rows[0]!;
    if (row.status !== 'suspended' || expected && (expected.revision !== row.revision || expected.bindingRevision !== row.bindingRevision)) return false;
    const changed = await tx.$executeRaw`UPDATE codex_mailbox SET status='connected',"syncState"='idle',"lastErrorCode"=NULL,"nextAttemptAt"=NOW(),"leaseToken"=NULL,"leaseUntil"=NULL,"bindingRevision"="bindingRevision"+1,revision=revision+1,"updatedAt"=NOW() WHERE id=${mailboxId} AND "establishmentId"=${context.establishmentId} AND status='suspended' AND revision=${row.revision} AND "bindingRevision"=${row.bindingRevision}`;
    if (changed !== 1) return false;
    await tx.$executeRaw`UPDATE codex_message SET status='queued',"lastErrorCode"=NULL,"nextAttemptAt"=NOW(),revision=revision+1,"updatedAt"=NOW() WHERE "mailboxId"=${mailboxId} AND "establishmentId"=${context.establishmentId} AND status='suspended'`;
    const prefix=`codex-gmail:${createHash('sha256').update(rows[0]!.googleAccountId).digest('hex')}:%`;
    await tx.$executeRaw`UPDATE import_task t SET status='queued',"lastErrorCode"=NULL,"nextAttemptAt"=NOW(),revision=revision+1,"updatedAt"=NOW() WHERE t."establishmentId"=${context.establishmentId} AND t.status='suspended' AND t.attempts<3 AND EXISTS(SELECT 1 FROM document_origin o WHERE o."documentId"=t."documentId" AND o."establishmentId"=t."establishmentId" AND o.kind='gmail' AND o."connectionId" IS NULL AND o."externalId" LIKE ${prefix})`;
    await tx.$executeRaw`UPDATE document d SET status='queued',"updatedAt"=NOW() WHERE d."establishmentId"=${context.establishmentId} AND d.status='suspended' AND EXISTS(SELECT 1 FROM import_task t JOIN document_origin o ON o."establishmentId"=t."establishmentId" AND o."documentId"=t."documentId" WHERE t."establishmentId"=d."establishmentId" AND t."documentId"=d.id AND t.status='queued' AND o."externalId" LIKE ${prefix})`;
    return true;
  },db);
}
