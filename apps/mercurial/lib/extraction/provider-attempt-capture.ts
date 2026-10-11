// Server-only Node instrumentation; no logger, provider, database or network dependency.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { supportsReasoningEffort, type ModelProfile } from "./model-profile";

export type ProviderUsage = { inputTokens: number; outputTokens: number; reasoningTokens: number | null };
const stages = ["financial", "financial-recovery", "role", "native-party", "native-party-atom", "visual-party"] as const;
const finishes = ["stop", "length", "content_filter", "completed", "incomplete", "refusal", "unknown"] as const;
export const outcomes = ["dispatched", "success", "invalid_response", "incomplete", "suspended", "network", "timeout", "limit"] as const;
export type ProviderCallDiagnostic = Readonly<{
  stage: typeof stages[number]; phase: "start" | "settle";
  provider: ModelProfile["provider"]; model: ModelProfile["model"];
  wireModel: "deepseek-flash" | "deepseek-v4.1-flash" | "gpt-6-luna" | "gpt-6.1-sol";
  protocol: ModelProfile["protocol"]; effort: ModelProfile["effort"];
  allocatedBudgetMs: number; elapsedMs: number; outcome: typeof outcomes[number];
  httpStatus: number | null; finishCategory: typeof finishes[number] | null;
  responseBytes: number | null; usage: ProviderUsage | null;
}>;
export type ProviderDiagnosticObserver = (event: ProviderCallDiagnostic) => void;
export const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
// A finite ceiling prevents hostile counters and time values from escaping into logs.
const bounded = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000;
function safeUsage(input: unknown, output: unknown, reasoning: unknown): ProviderUsage | null {
  if (!bounded(input) || !bounded(output) || reasoning !== null && (!bounded(reasoning) || reasoning > output)) return null;
  return { inputTokens: input, outputTokens: output, reasoningTokens: reasoning as number | null };
}
export function readProviderUsage(envelope: unknown, protocol: ModelProfile["protocol"]): ProviderUsage | null {
  if (!record(envelope) || !record(envelope.usage)) return null;
  const usage = envelope.usage;
  const chat = protocol === "chat-completions";
  const details = usage[chat ? "completion_tokens_details" : "output_tokens_details"];
  if (details != null && !record(details)) return null;
  const reasoning = record(details) && "reasoning_tokens" in details ? details.reasoning_tokens : null;
  return safeUsage(usage[chat ? "prompt_tokens" : "input_tokens"], usage[chat ? "completion_tokens" : "output_tokens"], reasoning);
}

/** Closed runtime projection: even JS callers and hostile extra fields cannot add payload text. */
export function sanitizeProviderDiagnostic(input: unknown): ProviderCallDiagnostic | null {
  if (!record(input)) return null;
  // Read each allowed field once before validation; getters cannot swap a safe value
  // for private text between validation and the retained projection.
  const value = { stage: input.stage, phase: input.phase, provider: input.provider, model: input.model, wireModel: input.wireModel,
    protocol: input.protocol, effort: input.effort, allocatedBudgetMs: input.allocatedBudgetMs, elapsedMs: input.elapsedMs,
    outcome: input.outcome, httpStatus: input.httpStatus, finishCategory: input.finishCategory, responseBytes: input.responseBytes, usage: input.usage };
  if (!record(value) || !stages.includes(value.stage as never) || !["start", "settle"].includes(value.phase as string)
    || !outcomes.includes(value.outcome as never) || !bounded(value.allocatedBudgetMs) || !bounded(value.elapsedMs)
    || value.httpStatus !== null && (!Number.isInteger(value.httpStatus) || (value.httpStatus as number) < 100 || (value.httpStatus as number) > 599)
    || value.responseBytes !== null && !bounded(value.responseBytes)
    || value.finishCategory !== null && !finishes.includes(value.finishCategory as never)) return null;
  if (value.protocol === "codex-cli" && value.httpStatus !== null) return null;
  const validProfile = value.provider === "codex-subscription" && value.model === "gpt-6.1-sol" && value.wireModel === "gpt-6.1-sol" && value.protocol === "codex-cli" && value.effort === "max"
    || value.provider === "deepseek" && value.model === "deepseek-v4.1-flash" && value.wireModel === "deepseek-flash" && value.protocol === "chat-completions" && supportsReasoningEffort("deepseek", value.effort)
    || value.provider === "openai" && value.model === "gpt-6-luna" && value.wireModel === "gpt-6-luna" && value.protocol === "responses" && supportsReasoningEffort("openai", value.effort)
    || value.provider === "opencode-go" && value.effort === "max" && (value.model === "deepseek-v4.1-flash" && value.wireModel === "deepseek-v4.1-flash" && value.protocol === "chat-completions"
      || value.model === "gpt-6-luna" && value.wireModel === "gpt-6-luna" && value.protocol === "responses");
  if (!validProfile) return null;
  const usage = value.usage === null ? null : record(value.usage) ? safeUsage(value.usage.inputTokens, value.usage.outputTokens, value.usage.reasoningTokens) : null;
  if (value.usage !== null && !usage) return null;
  return { stage: value.stage, phase: value.phase, provider: value.provider, model: value.model, wireModel: value.wireModel,
    protocol: value.protocol, effort: value.effort, allocatedBudgetMs: value.allocatedBudgetMs, elapsedMs: value.elapsedMs,
    outcome: value.outcome, httpStatus: value.httpStatus, finishCategory: value.finishCategory, responseBytes: value.responseBytes, usage } as ProviderCallDiagnostic;
}

export type CaptureScope = Readonly<{ tenantRef: string; documentRef: string; taskRef: string }>;
type CaptureProfile = Readonly<Pick<ProviderCallDiagnostic, "provider" | "model" | "wireModel" | "protocol" | "effort">>;
export type CaptureReceipt = Readonly<{ documentAgreement: boolean; complete: boolean; pageCount: number; invoiceCount: number; issueCount: number }>;
export type CaptureEvent = Readonly<{ schema: "provider-capture-event-v1"; captureId: string; scope: CaptureScope; callId: string; eventSequence: number; diagnostic: ProviderCallDiagnostic; eventSha256: string }>;
type EventReference = Readonly<{ sequence: number; callId: string; phase: "start" | "settle"; eventSha256: string }>;
export type CaptureSummary = Readonly<{ schema: "provider-capture-summary-v1"; captureId: string; scope: CaptureScope; claimRevision: number; committedRevision: number; attempt: number; taskStatus: "completed"; documentStatus: "completed" | "conflict"; profile: CaptureProfile; callCount: number; eventCount: number; events: readonly EventReference[]; receipt: CaptureReceipt; summarySha256: string }>;
type Claim = { tenantId: string; documentId: string; taskId: string; attempt: number; claimRevision: number; scope: CaptureScope; eligible: boolean };
export type CaptureCommit = { establishmentId: string; documentId: string; id: string; attempts: number; revision: number; status: string; documentStatus: string };
const storage = new AsyncLocalStorage<ProviderAttemptCapture | undefined>();
export const currentProviderAttemptCapture = () => storage.getStore();
export const withoutProviderAttemptCapture = <T>(work: () => T): T => storage.run(undefined, work);
const uuid = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const sha = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const ref = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{24}$/.test(v);
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v), "utf8").digest("hex");
const profileOf = (v: ProviderCallDiagnostic): CaptureProfile => Object.freeze({ provider: v.provider, model: v.model, wireModel: v.wireModel, protocol: v.protocol, effort: v.effort });
function safeScope(input: unknown): CaptureScope | null {
  if (!record(input)) return null;
  const v = { tenantRef: input.tenantRef, documentRef: input.documentRef, taskRef: input.taskRef };
  if (!record(v) || !ref(v.tenantRef) || !ref(v.documentRef) || !ref(v.taskRef)) return null;
  return Object.freeze({ tenantRef: v.tenantRef, documentRef: v.documentRef, taskRef: v.taskRef });
}
function safeReceipt(input: unknown): CaptureReceipt | null {
  if (!record(input)) return null;
  const v = { documentAgreement: input.documentAgreement, complete: input.complete, pageCount: input.pageCount, invoiceCount: input.invoiceCount, issueCount: input.issueCount };
  if (!record(v) || v.documentAgreement !== true || v.complete !== true || !bounded(v.pageCount) || v.pageCount < 1 || !bounded(v.invoiceCount) || v.invoiceCount < 1 || !bounded(v.issueCount)) return null;
  return Object.freeze({ documentAgreement: true, complete: true, pageCount: v.pageCount, invoiceCount: v.invoiceCount, issueCount: v.issueCount });
}
function frozenDiagnostic(v: unknown): ProviderCallDiagnostic | null {
  const d = sanitizeProviderDiagnostic(v);
  return d ? Object.freeze({ ...d, usage: d.usage ? Object.freeze({ inputTokens: d.usage.inputTokens, outputTokens: d.usage.outputTokens, reasoningTokens: d.usage.reasoningTokens }) : null }) : null;
}
// Canonical UTF-8 JSON: key insertion order below is the versioned wire contract.
// No whitespace; nulls retained; bounded integers only. Hash excludes its own digest.
export function sanitizeCaptureEvent(input: unknown): CaptureEvent | null {
  try {
    if (!record(input)) return null;
    const v = { schema: input.schema, captureId: input.captureId, scope: input.scope, callId: input.callId, eventSequence: input.eventSequence, diagnostic: input.diagnostic, eventSha256: input.eventSha256 };
    if (!record(v) || v.schema !== "provider-capture-event-v1" || !uuid(v.captureId) || !uuid(v.callId) || !bounded(v.eventSequence) || v.eventSequence < 1 || v.eventSequence > 8) return null;
    const scope = safeScope(v.scope), diagnostic = frozenDiagnostic(v.diagnostic);
    if (!scope || !diagnostic || diagnostic.phase === "start" && diagnostic.outcome !== "dispatched" || diagnostic.phase === "settle" && diagnostic.outcome === "dispatched") return null;
    const projection = { schema: "provider-capture-event-v1" as const, captureId: v.captureId, scope, callId: v.callId, eventSequence: v.eventSequence, diagnostic };
    const eventSha256 = hash(projection);
    if (v.eventSha256 !== eventSha256) return null;
    return Object.freeze({ ...projection, eventSha256 });
  } catch { return null; }
}
export function sanitizeCaptureSummary(input: unknown): CaptureSummary | null {
  try {
    if (!record(input)) return null;
    const v = { schema: input.schema, captureId: input.captureId, scope: input.scope, claimRevision: input.claimRevision, committedRevision: input.committedRevision,
      attempt: input.attempt, taskStatus: input.taskStatus, documentStatus: input.documentStatus, profile: input.profile, callCount: input.callCount, eventCount: input.eventCount,
      events: input.events, receipt: input.receipt, summarySha256: input.summarySha256 };
    if (!record(v) || v.schema !== "provider-capture-summary-v1" || !uuid(v.captureId) || !bounded(v.claimRevision) || !bounded(v.committedRevision) || v.committedRevision <= v.claimRevision || !bounded(v.attempt) || v.attempt < 1 || v.taskStatus !== "completed" || !["completed", "conflict"].includes(v.documentStatus as string) || !bounded(v.callCount) || v.callCount < 1 || v.callCount > 4 || v.eventCount !== v.callCount * 2 || !Array.isArray(v.events) || v.events.length !== v.eventCount || !record(v.profile)) return null;
    const scope = safeScope(v.scope), receipt = safeReceipt(v.receipt);
    const d = frozenDiagnostic({ stage: "financial", phase: "start", provider: v.profile.provider, model: v.profile.model, wireModel: v.profile.wireModel, protocol: v.profile.protocol, effort: v.profile.effort, allocatedBudgetMs: 0, elapsedMs: 0, outcome: "dispatched", httpStatus: null, finishCategory: null, responseBytes: null, usage: null });
    if (!scope || !receipt || !d) return null;
    const calls = new Map<string, "start" | "settle">();
    const events: EventReference[] = [];
    for (const [index, inputEvent] of v.events.entries()) {
      if (!record(inputEvent)) return null;
      const e = { sequence: inputEvent.sequence, callId: inputEvent.callId, phase: inputEvent.phase, eventSha256: inputEvent.eventSha256 };
      if (!record(e) || e.sequence !== index + 1 || !uuid(e.callId) || !sha(e.eventSha256) || !["start", "settle"].includes(e.phase as string)) return null;
      if (e.phase === "start" ? calls.has(e.callId) : calls.get(e.callId) !== "start") return null;
      calls.set(e.callId, e.phase as "start" | "settle");
      events.push(Object.freeze({ sequence: e.sequence, callId: e.callId, phase: e.phase as "start" | "settle", eventSha256: e.eventSha256 }));
    }
    if (calls.size !== v.callCount || [...calls.values()].some(phase => phase !== "settle")) return null;
    const projection = { schema: "provider-capture-summary-v1" as const, captureId: v.captureId, scope, claimRevision: v.claimRevision, committedRevision: v.committedRevision, attempt: v.attempt, taskStatus: "completed" as const, documentStatus: v.documentStatus as "completed" | "conflict", profile: profileOf(d), callCount: v.callCount, eventCount: v.eventCount as number, events: Object.freeze(events), receipt };
    const summarySha256 = hash(projection);
    return v.summarySha256 === summarySha256 ? Object.freeze({ ...projection, summarySha256 }) : null;
  } catch { return null; }
}

/** Monotonic local inventory. No success after discard, overflow, seal-time activity or failure.
 * Publication relies on the ordinary extractor having joined all provider-producing branches.
 * Local post-publication invalidation is NOT a downstream revocation protocol. */
export class ProviderAttemptCapture {
  private state: "open" | "sealed" | "published" | "invalid";
  private readonly captureId = randomUUID();
  private readonly calls = new Map<string, { stage: ProviderCallDiagnostic["stage"]; settled: boolean }>();
  private readonly events: CaptureEvent[] = [];
  private profile: CaptureProfile | null = null;
  private receipt: CaptureReceipt | null = null;
  constructor(private readonly claim: Claim, private readonly sink: (event: CaptureEvent) => boolean) {
    this.state = claim.eligible ? "open" : "invalid";
  }
  run<T>(work: () => T): T { return storage.run(this, work); }
  discard(): void { this.state = "invalid"; }
  register(value: unknown): string | null {
    try {
      const id = randomUUID();
      if (this.state !== "open" || this.calls.size >= 4) { this.discard(); return null; }
      const diagnostic = frozenDiagnostic(value);
      if (!uuid(id) || this.calls.has(id) || !diagnostic || diagnostic.phase !== "start" || diagnostic.outcome !== "dispatched") { this.discard(); return null; }
      this.calls.set(id, { stage: diagnostic.stage, settled: false });
      this.append(id, diagnostic);
      return id;
    } catch { this.discard(); return null; }
  }
  record(callId: string | null, value: unknown): void {
    try {
      const call = callId ? this.calls.get(callId) : undefined;
      const d = frozenDiagnostic(value);
      if (this.state !== "open" || !call || call.settled || !d || d.phase !== "settle" || d.stage !== call.stage || d.outcome === "dispatched") { this.discard(); return; }
      call.settled = true;
      this.append(callId!, d);
      if (d.outcome !== "success") this.discard();
    } catch { this.discard(); }
  }
  private append(callId: string, diagnostic: ProviderCallDiagnostic): void {
    const profile = profileOf(diagnostic);
    if (this.events.length >= 8 || this.profile && JSON.stringify(this.profile) !== JSON.stringify(profile)) { this.discard(); return; }
    this.profile = profile;
    const projection = { schema: "provider-capture-event-v1" as const, captureId: this.captureId, scope: this.claim.scope, callId, eventSequence: this.events.length + 1, diagnostic };
    const event = Object.freeze({ ...projection, eventSha256: hash(projection) });
    this.events.push(event);
    // Sink delivery is synchronous and separate from detached optional observers.
    if (this.sink(event) !== true) this.discard();
  }
  seal(value: unknown): void {
    try {
      const receipt = safeReceipt(value);
      if (this.state !== "open" || !receipt || !this.calls.size || this.events.length !== 2 * this.calls.size || [...this.calls.values()].some(call => !call.settled)) { this.discard(); return; }
      this.receipt = receipt; this.state = "sealed";
    } catch { this.discard(); }
  }
  publish(commit: CaptureCommit): CaptureSummary | null {
    try {
      if (this.state !== "sealed" || !this.profile || !this.receipt || commit.id !== this.claim.taskId || commit.documentId !== this.claim.documentId || commit.establishmentId !== this.claim.tenantId || commit.attempts !== this.claim.attempt) { this.discard(); return null; }
      const projection = { schema: "provider-capture-summary-v1", captureId: this.captureId, scope: this.claim.scope, claimRevision: this.claim.claimRevision, committedRevision: commit.revision, attempt: commit.attempts, taskStatus: commit.status, documentStatus: commit.documentStatus, profile: this.profile, callCount: this.calls.size, eventCount: this.events.length,
        events: this.events.map(e => ({ sequence: e.eventSequence, callId: e.callId, phase: e.diagnostic.phase, eventSha256: e.eventSha256 })), receipt: this.receipt };
      const summary = sanitizeCaptureSummary({ ...projection, summarySha256: hash(projection) });
      this.state = summary ? "published" : "invalid";
      return summary;
    } catch { this.discard(); return null; }
  }
}
export function createProviderAttemptCapture(claim: Claim, sink: (event: CaptureEvent) => boolean): ProviderAttemptCapture | undefined {
  try {
    const scope = safeScope(claim.scope);
    if (!scope || !bounded(claim.claimRevision) || !bounded(claim.attempt) || claim.attempt < 1) return undefined;
    return new ProviderAttemptCapture(Object.freeze({ tenantId: claim.tenantId, documentId: claim.documentId, taskId: claim.taskId, attempt: claim.attempt, claimRevision: claim.claimRevision, scope, eligible: claim.eligible }), sink);
  } catch { return undefined; }
}
