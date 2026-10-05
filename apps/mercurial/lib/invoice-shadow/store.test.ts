import { beforeEach, describe, expect, test, vi } from "vitest";
import { newJob, SHADOW_TASK_KIND } from "./jobs";
const db = vi.hoisted(() => ({ findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() }));
vi.mock("@repo/database", () => ({ database: { durableTask: db } }));
import { shadowStore } from "./store";
const source = { tenantId: "tenant-a", documentId: "doc-a", contentHash: "a".repeat(64), sourceRevision: "r1", expectedBuyer: "Synthetic", engineRevision: "test-engine" };
beforeEach(() => vi.clearAllMocks());

describe("Postgres shadow CAS adapter", () => {
  test("every read and write is scoped by tenant AND task kind AND immutable id", async () => {
    const job = newJob(source);
    db.findFirst.mockResolvedValue({ progress: job, cursor: { version: 0 }, status: "queued" });
    expect(await shadowStore.get(source.tenantId, job.id)).toEqual(job);
    expect(db.findFirst).toHaveBeenCalledWith({ where: { id: job.id, establishmentId: source.tenantId, kind: SHADOW_TASK_KIND } });
    db.updateMany.mockResolvedValue({ count: 1 });
    expect(await shadowStore.swap(job, { ...job, version: 1, status: "running" })).toBe(true);
    expect(db.updateMany.mock.calls[0]![0].where).toEqual({ id: job.id, establishmentId: source.tenantId, kind: SHADOW_TASK_KIND, cursor: { equals: { version: 0 } } });
    db.updateMany.mockResolvedValue({ count: 0 });
    expect(await shadowStore.swap(job, { ...job, version: 1 })).toBe(false);
  });
  test("rejects cross-tenant or skipped revision updates before database access", async () => {
    const job = newJob(source);
    await expect(shadowStore.swap(job, { ...job, source: { ...source, tenantId: "tenant-b" }, version: 1 })).rejects.toThrow("cas");
    await expect(shadowStore.swap(job, { ...job, version: 2 })).rejects.toThrow("cas");
    expect(db.updateMany).not.toHaveBeenCalled();
  });
  test("adopts an existing same-scope job after concurrent enqueue without overwriting progress", async () => {
    const job = newJob(source); const completed = { ...job, status: "succeeded", version: 5 };
    db.create.mockRejectedValue({ code: "P2002" });
    db.findFirst.mockResolvedValue({ progress: completed, status: "succeeded", cursor: { version: 5 } });
    expect(await shadowStore.create(job)).toEqual(completed);
    expect(db.updateMany).not.toHaveBeenCalled();
  });
  test("refuses corrupt or mismatched persisted metadata", async () => {
    const job = newJob(source);
    db.findFirst.mockResolvedValue({ progress: { ...job, source: { ...source, tenantId: "other" } }, cursor: { version: 0 }, status: "queued" });
    await expect(shadowStore.get(source.tenantId, job.id)).rejects.toThrow("invalid_shadow_record");
  });
});
