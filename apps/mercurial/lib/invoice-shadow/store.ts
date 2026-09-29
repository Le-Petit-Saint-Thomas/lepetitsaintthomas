import { database } from "@repo/database";
import { SHADOW_VERSION } from "./evidence";
import { SHADOW_TASK_KIND, type Job, type JobStore } from "./jobs";

/** Reuses the existing durable_task table; no ledger/catalogue/stock mutation or new backend. */
export const shadowStore: JobStore = {
  async get(tenantId, id) {
    const row = await database.durableTask.findFirst({ where: { id, establishmentId: tenantId, kind: SHADOW_TASK_KIND } });
    if (!row) return undefined;
    const job = row.progress as unknown as Job;
    const cursor = row.cursor as { version?: number } | null;
    if (!job || job.id !== id || job.source?.tenantId !== tenantId || job.pipeline !== SHADOW_VERSION
      || !Number.isInteger(job.version) || job.version !== cursor?.version || row.status !== job.status) throw new Error("invalid_shadow_record");
    return job;
  },
  async create(job) {
    try {
      await database.durableTask.create({ data: {
        id: job.id, establishmentId: job.source.tenantId, kind: SHADOW_TASK_KIND, status: job.status,
        cursor: { version: job.version }, progress: JSON.parse(JSON.stringify(job)),
      } });
      return job;
    } catch (error) {
      if (!error || typeof error !== "object" || !("code" in error) || error.code !== "P2002") throw error;
      const existing = await this.get(job.source.tenantId, job.id);
      if (!existing) throw new Error("shadow_identity_collision");
      return existing;
    }
  },
  async swap(before, after) {
    if (before.id !== after.id || before.source.tenantId !== after.source.tenantId || after.version !== before.version + 1
      || JSON.stringify(before.source) !== JSON.stringify(after.source)) throw new Error("invalid_shadow_cas");
    const result = await database.durableTask.updateMany({
      where: { id: before.id, establishmentId: before.source.tenantId, kind: SHADOW_TASK_KIND, cursor: { equals: { version: before.version } } },
      data: { status: after.status, cursor: { version: after.version }, progress: JSON.parse(JSON.stringify(after)),
        lastError: after.error ?? null, finishedAt: ["succeeded", "cancelled", "superseded", "failed"].includes(after.status) ? new Date() : null },
    });
    return result.count === 1;
  },
};
