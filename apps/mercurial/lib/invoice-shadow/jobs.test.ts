import { describe, expect, test, vi } from "vitest";
import { digest } from "./evidence";
import { cancelJob, LEASE_MS, newJob, runJob, type Source } from "./jobs";
import { MemoryJobStore, syntheticEvidence, syntheticJudge } from "./test-fixtures";

const original = Buffer.from("%PDF-synthetic-only");
const source: Source = { tenantId: "tenant-a", documentId: "doc-a", contentHash: digest(original), sourceRevision: "revision-a", expectedBuyer: "Example Restaurant", engineRevision: "test-engine" };
async function setup() {
  const store = new MemoryJobStore(); const job = await store.create(newJob(source, new Date("2026-09-22")));
  const deps = { readOriginal: vi.fn(async () => original), currentSource: vi.fn(async () => source as Source | undefined),
    extract: vi.fn(async () => syntheticEvidence(source.contentHash)), judge: vi.fn(syntheticJudge), signal: new AbortController().signal };
  return { store, job, deps };
}
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; }

describe("durable shadow execution", () => {
  test("persists evidence/judgments and replay is a no-op; no ledger writer exists", async () => {
    const { store, job, deps } = await setup();
    const first = await runJob(store, source.tenantId, job.id, deps);
    const callCount = deps.judge.mock.calls.length;
    expect(first).toMatchObject({ status: "succeeded", draft: { admission: "blocked", blockers: ["shadow_only"] } });
    expect(Object.values(first!.calls).every((c) => c.request && c.response)).toBe(true);
    expect(await runJob(store, source.tenantId, job.id, deps)).toEqual(first);
    expect(deps.judge).toHaveBeenCalledTimes(callCount); expect(deps.extract).toHaveBeenCalledTimes(1);
    expect(Object.keys(first!)).not.toContain("products"); expect(Object.keys(first!)).not.toContain("stocks");
  });
  test("checkpointed bounded passes resume without re-extraction or repeated model calls", async () => {
    const { store, job, deps } = await setup();
    let result;
    for (let i = 0; i < 8; i++) {
      result = await runJob(store, source.tenantId, job.id, { ...deps, callsPerPass: 1 });
      if (result?.status === "succeeded") break;
      expect(result?.status).toBe("queued");
    }
    expect(result?.status).toBe("succeeded");
    expect(result!.attempts).toBeGreaterThan(1); expect(deps.extract).toHaveBeenCalledTimes(1);
    expect(deps.judge.mock.calls.length).toBe(Object.keys(result!.calls).length);
  });
  test("isolates tenant, revision, engine and recipient context", async () => {
    const { store, job, deps } = await setup();
    expect(await runJob(store, "tenant-b", job.id, deps)).toBeUndefined();
    expect(deps.extract).not.toHaveBeenCalled();
    for (const change of [{ tenantId: "tenant-b" }, { sourceRevision: "next" }, { expectedBuyer: "Different restaurant" }, { engineRevision: "next-engine" }]) expect(newJob({ ...source, ...change }).id).not.toBe(job.id);
    deps.currentSource.mockResolvedValue({ ...source, sourceRevision: "corrected" });
    expect((await runJob(store, source.tenantId, job.id, deps))?.status).toBe("superseded");
    expect(deps.readOriginal).not.toHaveBeenCalled();
  });
  test("source corrections during inference cannot publish a draft", async () => {
    const { store, job, deps } = await setup();
    deps.judge.mockImplementation(async (request, signal) => {
      deps.currentSource.mockResolvedValue({ ...source, sourceRevision: "review-correction" });
      return syntheticJudge(request, signal);
    });
    const result = await runJob(store, source.tenantId, job.id, deps);
    expect(result?.status).toBe("superseded"); expect(result?.draft).toBeUndefined();
  });
  test("concurrent cancellation wins over a late extraction", async () => {
    const { store, job, deps } = await setup(); const entered = deferred<void>(), release = deferred<void>();
    deps.extract.mockImplementation(async () => { entered.resolve(); await release.promise; return syntheticEvidence(source.contentHash); });
    const running = runJob(store, source.tenantId, job.id, deps); await entered.promise;
    await cancelJob(store, source.tenantId, job.id); release.resolve();
    expect((await running)?.status).toBe("cancelled"); expect(deps.judge).not.toHaveBeenCalled();
  });
  test("expired lease can be recovered, but its stale worker cannot overwrite the winner", async () => {
    const { store, job, deps } = await setup(); const entered = deferred<void>(), release = deferred<void>(); let clock = 1000;
    deps.extract.mockImplementationOnce(async () => { entered.resolve(); await release.promise; return syntheticEvidence(source.contentHash); });
    const first = runJob(store, source.tenantId, job.id, { ...deps, now: () => clock }); await entered.promise;
    clock += LEASE_MS + 1;
    const winner = await runJob(store, source.tenantId, job.id, { ...deps, now: () => clock });
    expect(winner?.status).toBe("succeeded"); release.resolve();
    expect(await first).toEqual(winner);
  });
  test("aborts before work and rejects original hash substitution", async () => {
    const { store, job, deps } = await setup(); const controller = new AbortController(); controller.abort();
    expect((await runJob(store, source.tenantId, job.id, { ...deps, signal: controller.signal }))?.status).toBe("cancelled");
    expect(deps.readOriginal).not.toHaveBeenCalled();
    const next = await setup(); next.deps.readOriginal.mockResolvedValue(Buffer.from("other"));
    expect(await runJob(next.store, source.tenantId, next.job.id, next.deps)).toMatchObject({ status: "failed", error: "original_identity_mismatch" });
    expect(next.deps.extract).not.toHaveBeenCalled();
  });
  test("uncertain paid calls are recorded and never silently rebilled after retry", async () => {
    const { store, job, deps } = await setup(); deps.judge.mockRejectedValue(new Error("a_private_secret_or_document_word"));
    expect(await runJob(store, source.tenantId, job.id, deps)).toMatchObject({ status: "failed", error: "shadow_processing_failed" });
    const retry = await runJob(store, source.tenantId, job.id, deps);
    expect(retry?.error).toBe("uncertain_judgment_requires_operator");
    expect(deps.judge).toHaveBeenCalledTimes(1); expect(deps.extract).toHaveBeenCalledTimes(1);
  });
});
