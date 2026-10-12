import type { AccessContext } from '../../contracts';
import type { CodexGmailClient, CodexInferenceClient } from '../../codex/contracts';
import { requireCodexOwner } from '../../codex/bindings';
import { withMercurialTransaction } from '../../mercurial/data';
import { drainImports, type ImportDependencies } from '../index';
import { collectCodexMailbox } from './collector';
import { latestCodexCollectionCutoff } from './cutoff';
export interface CodexDailyOptions extends ImportDependencies {
  deadline: number; maxDownloads: number; maxAttempts: number; gmail: CodexGmailClient; infer: CodexInferenceClient;
  mode?: 'collect' | 'drain' | 'daily';
  collectionUntil?: Date;
}
export async function runCodexDaily(context: AccessContext, options: CodexDailyOptions): Promise<{ downloaded: number; attempted: number; pending: number; failures: number; suspended: boolean }> {
  if (!Number.isFinite(options.deadline) || !Number.isSafeInteger(options.maxDownloads) || options.maxDownloads < 0 || !Number.isSafeInteger(options.maxAttempts) || options.maxAttempts < 0) throw new Error('Invalid daily limits');
  const deadline = Math.min(options.deadline, Date.now()+7200000), maxDownloads = Math.min(50,options.maxDownloads), maxAttempts = Math.min(6,options.maxAttempts);
  const mode = options.mode ?? 'daily';
  const now = new Date();
  const collectionUntil = options.collectionUntil ?? latestCodexCollectionCutoff(now);
  if (!Number.isFinite(collectionUntil.getTime()) || collectionUntil.getTime()<0 || collectionUntil>now || collectionUntil.getTime()%1000!==0) throw new Error('Invalid collection cutoff');
  const initial = await withMercurialTransaction(context, async tx => {
    await requireCodexOwner(tx,context);
    return { mailboxes: await tx.codexMailbox.findMany({ where: { establishmentId: context.establishmentId, ownerUserId: context.userId }, orderBy: { id: 'asc' } }), pendingSources: await tx.codexMessage.findMany({ where: { establishmentId: context.establishmentId, status: 'queued', nextAttemptAt: { lte: now } }, distinct: ['mailboxId'], select: { mailboxId: true } }), suspended: (await tx.mercurialImportTask.count({where:{establishmentId:context.establishmentId,status:'suspended'}}))>0 };
  }, options.db);
  const mailboxes=initial.mailboxes;
  const pendingMailboxes=new Set(initial.pendingSources.map(source=>source.mailboxId));
  let downloaded=0, attempted=0, failures=0, suspended=initial.suspended || mailboxes.some(m => m.status === 'suspended');
  const collectionDeadline = mode === 'collect' ? deadline : deadline-Math.min(maxAttempts*925000+35000, Math.max(0,deadline-Date.now()-1000));
  if (mode !== 'drain' && !suspended) for (const mailbox of mailboxes) {
    if (options.signal?.aborted || downloaded >= maxDownloads || Date.now() >= collectionDeadline || suspended) break;
    if (mailbox.status !== 'connected') continue;
    if (!mailbox.windowStart && !mailbox.windowEnd && mailbox.completedUntil && (mailbox.completedUntil > collectionUntil || mailbox.completedUntil.getTime() === collectionUntil.getTime() && !pendingMailboxes.has(mailbox.id))) continue;
    try {
      const result=await collectCodexMailbox(context,mailbox.id,{...options,collectionUntil,deadline:collectionDeadline,maxDownloads:maxDownloads-downloaded});
      downloaded+=result.downloaded;failures+=result.failures;suspended||=result.suspended;
    } catch { failures++; }
  }
  // Non-authorization collection failures do not block originals already in R2.
  if (mode !== 'collect' && !options.signal?.aborted && !suspended && maxAttempts>0) {
    const result=await drainImports(context,{...options,provider:'codex-subscription',model:'gpt-6.1-sol',reasoningEffort:'max',codexInfer:options.infer,maxTasks:maxAttempts,budgetMs:Math.max(0,deadline-Date.now()),onAttempt:receipt=>{if(['failed','suspended','queued'].includes(receipt.status))failures++;}});
    attempted=result.processed;suspended||=result.suspended;
  }
  const pending=await withMercurialTransaction(context,tx=>tx.mercurialImportTask.count({where:{establishmentId:context.establishmentId,status:{in:['queued','processing']}}}),options.db);
  return {downloaded,attempted,pending,failures,suspended};
}
