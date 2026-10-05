import { randomUUID } from "node:crypto";
import { digest, LIMITS, SHADOW_VERSION, type Evidence, type Extract } from "./evidence";
import { interpret, validateJudgment, type Judge, type Judgment, type JudgmentRequest, type ShadowDraft } from "./interpret";
import type { InvoiceDocument, Ledger } from "../types";

export const SHADOW_TASK_KIND = "invoice-shadow-v1";
export const LEASE_MS = 110_000;
export type Source = { tenantId: string; documentId: string; contentHash: string; sourceRevision: string; expectedBuyer: string; engineRevision: string };
export type Job = {
  id: string; source: Source; version: number; pipeline: typeof SHADOW_VERSION;
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled" | "superseded";
  attempts: number; createdAt: string; lease?: { token: string; until: number }; error?: string;
  evidence?: Evidence;
  calls: Record<string, { request: JudgmentRequest; response?: Judgment }>;
  draft?: ShadowDraft;
};
export interface JobStore {
  get(tenantId: string, id: string): Promise<Job | undefined>;
  create(job: Job): Promise<Job>;
  /** Atomic CAS against tenant + id + version. Never a read/modify/unconditional write. */
  swap(before: Job, after: Job): Promise<boolean>;
}
export function sourceFor(ledger: Ledger, document: InvoiceDocument, expectedBuyer: string, engineRevision: string): Source {
  if (!ledger.establishmentId || ledger.demo || !/^[a-f0-9]{64}$/.test(document.contentHash)) throw new Error("invalid_shadow_source");
  return { tenantId: ledger.establishmentId, documentId: document.id, contentHash: document.contentHash,
    sourceRevision: digest(JSON.stringify({ document, lines: ledger.lines.filter((l) => l.documentId === document.id) })), expectedBuyer, engineRevision };
}
export function newJob(source: Source, now = new Date()): Job {
  if (!source.tenantId || !source.documentId || source.expectedBuyer.length > 200 || !source.engineRevision || source.engineRevision.length > 200) throw new Error("invalid_job_source");
  const id = digest(JSON.stringify({ pipeline: SHADOW_VERSION, source }));
  return { id, source, pipeline: SHADOW_VERSION, status: "queued", version: 0, attempts: 0, createdAt: now.toISOString(), calls: {} };
}
export class LostLease extends Error { constructor() { super("shadow_lease_lost"); } }
class ContinueBatch extends Error {}
const SAFE_ERRORS = new Set([
  "element_limit", "empty_response", "evidence_https_required", "evidence_identity_mismatch", "evidence_not_configured",
  "invalid_bbox", "invalid_cell", "invalid_element", "invalid_engines", "invalid_object", "invalid_page", "invalid_pages", "invalid_table",
  "response_limit", "text_limit", "unsupported_or_oversize_original", "invalid_judgment", "judgment_request_limit", "model_version_mismatch",
  "typesafe_not_configured", "invalid_shadow_source", "original_byte_limit", "original_identity_mismatch", "shadow_artifact_limit",
  "shadow_scope_mismatch", "uncertain_judgment_requires_operator",
]);

export async function cancelJob(store: JobStore, tenantId: string, id: string): Promise<Job | undefined> {
  const job = await store.get(tenantId, id);
  if (!job || ["succeeded", "cancelled", "superseded"].includes(job.status)) return job;
  const next: Job = { ...job, version: job.version + 1, status: "cancelled", lease: undefined, error: "cancelled" };
  if (!await store.swap(job, next)) throw new LostLease();
  return next;
}

/** No Ledger writer is a dependency of this runner. Results live ONLY in shadow tasks. */
export async function runJob(store: JobStore, tenantId: string, id: string, deps: {
  readOriginal: (source: Source, signal: AbortSignal) => Promise<Buffer>;
  currentSource: (source: Source) => Promise<Source | undefined>;
  extract: Extract; judge: Judge; signal: AbortSignal; now?: () => number; callsPerPass?: number;
}): Promise<Job | undefined> {
  const now = deps.now ?? Date.now;
  let job = await store.get(tenantId, id);
  if (!job || ["succeeded", "cancelled", "superseded"].includes(job.status)) return job;
  if (job.source.tenantId !== tenantId || job.pipeline !== SHADOW_VERSION) throw new Error("shadow_scope_mismatch");
  if (job.lease && job.lease.until > now()) return job;
  if (job.attempts >= 12) return job;
  const claimed: Job = { ...job, version: job.version + 1, attempts: job.attempts + 1, status: "running", error: undefined,
    lease: { token: randomUUID(), until: now() + LEASE_MS } };
  if (!await store.swap(job, claimed)) return store.get(tenantId, id);
  job = claimed;
  const signal = AbortSignal.any([deps.signal, AbortSignal.timeout(95_000)]);
  const save = async (patch: Partial<Job>) => {
    if (!job!.lease || job!.lease.until <= now()) throw new LostLease();
    const next = { ...job!, ...patch, version: job!.version + 1 };
    // Leave headroom under serverless response limits for the private evidence export.
    if (Buffer.byteLength(JSON.stringify(next)) > 3 * 1024 * 1024) throw new Error("shadow_artifact_limit");
    if (!await store.swap(job!, next)) throw new LostLease();
    job = next;
  };
  const fresh = async () => {
    const current = await deps.currentSource(job!.source);
    return current !== undefined && JSON.stringify(current) === JSON.stringify(job!.source);
  };
  let calls = 0;
  const judge: Judge = async (request, callSignal) => {
    callSignal.throwIfAborted();
    if (Buffer.byteLength(JSON.stringify(request)) > LIMITS.requestBytes) throw new Error("judgment_request_limit");
    const key = digest(JSON.stringify(request)); const cached = job!.calls[key];
    if (cached?.response) return validateJudgment(cached.response, request);
    // An interrupted request may already have been billed. Never silently issue it twice.
    if (cached) throw new Error("uncertain_judgment_requires_operator");
    if (calls >= (deps.callsPerPass ?? 8)) throw new ContinueBatch();
    calls += 1;
    await save({ calls: { ...job!.calls, [key]: { request } } });
    const answer = validateJudgment(await deps.judge(request, callSignal), request);
    callSignal.throwIfAborted();
    await save({ calls: { ...job!.calls, [key]: { request, response: answer } } });
    return answer;
  };
  try {
    signal.throwIfAborted();
    if (!await fresh()) { await save({ status: "superseded", lease: undefined }); return job; }
    if (!job.evidence) {
      const bytes = await deps.readOriginal(job.source, signal);
      if (bytes.length > LIMITS.bytes || digest(bytes) !== job.source.contentHash) throw new Error("original_identity_mismatch");
      const evidence = await deps.extract(bytes, job.source.contentHash, job.source.engineRevision, signal);
      signal.throwIfAborted();
      await save({ evidence });
    }
    const draft = await interpret(job.evidence!, job.source.expectedBuyer, judge, signal, job.createdAt.slice(0, 10));
    signal.throwIfAborted();
    if (!await fresh()) await save({ status: "superseded", lease: undefined });
    else await save({ status: "succeeded", draft, lease: undefined });
  } catch (error) {
    if (error instanceof LostLease) return store.get(tenantId, id);
    const status = deps.signal.aborted ? "cancelled" : error instanceof ContinueBatch ? "queued" : "failed";
    // Never persist provider bodies, document text, credentials or arbitrary exception messages as errors.
    const known = error instanceof Error && (SAFE_ERRORS.has(error.message) || /^upstream_[45][0-9]{2}$/.test(error.message)) ? error.message : "shadow_processing_failed";
    try { await save({ status, error: error instanceof ContinueBatch ? undefined : known, lease: undefined }); }
    catch (failure) { if (!(failure instanceof LostLease)) throw failure; }
  }
  return store.get(tenantId, id);
}
