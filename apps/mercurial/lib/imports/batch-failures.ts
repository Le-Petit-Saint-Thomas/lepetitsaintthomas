import type { AccessContext } from "../contracts";
import { Prisma } from "@lpst/mercurial-database/generated/client";
import { withMercurialTransaction } from "../mercurial/data";
import type { ImportDependencies } from ".";

interface FailureState { id: string; revision: number; status: string; }
interface FailureSnapshot { revisions: Map<string, number>; suspended: Set<string>; observed: Set<string>; }

/** Historical file errors stay visible, but do not poison every later cron
 * batch. Revision fencing also notices a retained row explicitly retried and
 * failed again during this window; suspension always remains blocking. */
export async function batchFailureSnapshot(context: AccessContext, deps: ImportDependencies, connectionId?: string, observed: ReadonlySet<string> = new Set()): Promise<FailureSnapshot> {
  return withMercurialTransaction(context, async tx => {
    const taskIds = [...observed].filter(id => id.startsWith("task:")).map(id => id.slice(5));
    const messageIds = [...observed].filter(id => id.startsWith("message:")).map(id => id.slice(8));
    const observedTasks = taskIds.length ? Prisma.sql`OR t.id IN (${Prisma.join(taskIds)})` : Prisma.empty;
    const observedMessages = messageIds.length ? Prisma.sql`OR id IN (${Prisma.join(messageIds)})` : Prisma.empty;
    const tasks = connectionId === undefined ? await tx.mercurialImportTask.findMany({
      where: { establishmentId: context.establishmentId, OR: [{ status: { in: ["failed", "suspended"] } }, { id: { in: taskIds } }] },
      select: { id: true, revision: true, status: true },
    }) : await tx.$queryRaw<FailureState[]>`SELECT t.id,t.revision,t.status FROM import_task t WHERE t."establishmentId"=${context.establishmentId} AND (t.status IN ('failed','suspended') ${observedTasks}) AND EXISTS (SELECT 1 FROM document_origin o WHERE o."establishmentId"=${context.establishmentId} AND o."documentId"=t."documentId" AND o."connectionId"=${connectionId})`;
    let messages: FailureState[] = [];
    if (connectionId !== undefined) {
      const checkpoint = await tx.mercurialGmailCheckpoint.findFirst({
        where: { establishmentId: context.establishmentId, connectionId }, select: { id: true },
      });
      if (checkpoint) messages = await tx.$queryRaw<FailureState[]>`SELECT id,revision,status FROM gmail_message WHERE "establishmentId"=${context.establishmentId} AND "checkpointId"=${checkpoint.id} AND (status IN ('failed','suspended') OR jsonb_array_length(issues)>0 ${observedMessages})`;
    }
    const revisions = new Map<string, number>([...tasks.map(row => [`task:${row.id}`, row.revision] as const), ...messages.map(row => [`message:${row.id}`, row.revision] as const)]);
    return {
      revisions,
      suspended: new Set([...tasks.filter(row => row.status === "suspended").map(row => `task:${row.id}`), ...messages.filter(row => row.status === "suspended").map(row => `message:${row.id}`)]),
      observed: new Set([...observed].filter(id => revisions.has(id))),
    };
  }, deps.db);
}

export function currentBatchFailures(before: FailureSnapshot, after: FailureSnapshot): number {
  const changed = new Set([...after.revisions].filter(([id, revision]) => before.revisions.get(id) !== revision).map(([id]) => id));
  for (const id of after.suspended) changed.add(id);
  for (const id of after.observed) changed.add(id);
  return changed.size;
}
