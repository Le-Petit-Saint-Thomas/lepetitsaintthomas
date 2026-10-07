import { drainImports, IMPORT_DRAIN_RESERVE_MS, IMPORT_MIN_WORKER_BUDGET_MS, type ImportDependencies } from ".";
import { batchFailureSnapshot, currentBatchFailures } from "./batch-failures";

export interface PendingImportDependencies extends ImportDependencies {
  budgetMs?: number;
  maxEstablishments?: number;
}

/** Server cron only: stored memberships authorize the exact queued tenant. */
export async function drainPendingImports(deps: PendingImportDependencies = {}) {
  const budgetMs = deps.budgetMs ?? 480_000;
  const deadline = Date.now() + (Number.isFinite(budgetMs) ? budgetMs : Number.NaN);
  const db = deps.db ?? (await import("@lpst/mercurial-database")).database;
  const limit = Number.isSafeInteger(deps.maxEstablishments) && deps.maxEstablishments! > 0
    ? Math.min(100, deps.maxEstablishments!) : 100;
  const readyAt = new Date();
  const tenants = await db.mercurialImportTask.findMany({
    where: { OR: [
      { status: "queued", nextAttemptAt: { lte: readyAt } },
      { status: "processing", leaseUntil: { lte: readyAt } },
    ] },
    distinct: ["establishmentId"], orderBy: [{ nextAttemptAt: "asc" }, { id: "asc" }],
    select: { establishmentId: true }, take: limit + 1,
  });
  let attempted = 0, completed = 0, failed = 0, continued = 0, deferred = 0, progressed = 0;
  for (const tenant of tenants) {
    if (attempted >= limit || !Number.isFinite(deadline) || deadline - Date.now() < IMPORT_MIN_WORKER_BUDGET_MS + IMPORT_DRAIN_RESERVE_MS) {
      deferred++;
      continue;
    }
    const member = await db.establishmentMember.findFirst({
      where: { establishmentId: tenant.establishmentId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { userId: true },
    });
    // No identity/workspace is invented for orphaned stored work. The worker
    // rechecks this membership before claims, including after concurrent removal.
    if (!member) { deferred++; continue; }
    attempted++;
    try {
      const context = { userId: member.userId, establishmentId: tenant.establishmentId };
      const before = await batchFailureSnapshot(context, deps);
      const observed = new Set<string>();
      const result = await drainImports(context, {
        ...deps, budgetMs: Math.max(0, deadline - Date.now()), maxTasks: 1,
        onAttempt: receipt => { if (["queued", "failed", "suspended"].includes(receipt.status)) observed.add(`task:${receipt.taskId}`); },
      });
      progressed += result.processed;
      const failures = currentBatchFailures(before, await batchFailureSnapshot(context, deps, undefined, observed));
      if (result.suspended || failures) failed++;
      else if (result.pending) continued++;
      else completed++;
    } catch { failed++; }
  }
  return { attempted, completed, failed, continued, deferred, progressed };
}
