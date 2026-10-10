import { createHash } from 'node:crypto';
import type { AccessContext } from '../../contracts';
import type { CodexMailboxBinding } from '../../codex/contracts';
import { requireCodexOwner } from '../../codex/bindings';
import type { MercurialTransaction } from '../../mercurial/data';
import { ExtractionError } from '../../extraction/errors';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export function codexExternalId(binding: CodexMailboxBinding, messageId: string, attachmentId: string): string {
  return `codex-gmail:${hash(binding.googleAccountId)}:${hash(JSON.stringify([messageId, attachmentId]))}`;
}
export type SourceAuthorization = Array<{ mailboxId: string; bindingRevision: number }>;
/** The origin namespace binds a durable original even if collection crashes before acknowledgment. */
export async function authorizeCodexDocument(tx: MercurialTransaction, context: AccessContext, documentId: string, expected?: SourceAuthorization): Promise<SourceAuthorization> {
  const origins = await tx.mercurialDocumentOrigin.findMany({ where: { establishmentId: context.establishmentId, documentId } });
  const selected = origins.filter(o => o.kind === 'gmail' && o.externalId?.startsWith('codex-gmail:'));
  if (!selected.length) { if (expected?.length) throw new ExtractionError('suspended', 'Source binding changed'); return []; }
  const rows = await tx.$queryRaw<Array<{ id: string; googleAccountId: string; ownerUserId: string; bindingRevision: number; status: string }>>`SELECT id,"googleAccountId","ownerUserId","bindingRevision",status FROM codex_mailbox WHERE "establishmentId"=${context.establishmentId} ORDER BY id FOR SHARE`;
  const matches = rows.filter(r => selected.some(o => o.externalId!.split(':')[1] === hash(r.googleAccountId)));
  if (!matches.length || selected.some(o => o.connectionId !== null || !/^codex-gmail:[a-f0-9]{64}:[a-f0-9]{64}$/.test(o.externalId!) || !matches.some(r => o.externalId!.split(':')[1] === hash(r.googleAccountId)))
    || matches.some(r => r.status !== 'connected' || r.ownerUserId !== context.userId || expected && !expected.some(e => e.mailboxId === r.id && e.bindingRevision === r.bindingRevision))
    || expected && expected.some(e => !matches.some(r => r.id === e.mailboxId && r.bindingRevision === e.bindingRevision))) throw new ExtractionError('suspended', 'Source binding changed');
  for (const row of matches) await requireCodexOwner(tx, context, row.ownerUserId);
  return matches.map(r => ({ mailboxId: r.id, bindingRevision: r.bindingRevision }));
}
