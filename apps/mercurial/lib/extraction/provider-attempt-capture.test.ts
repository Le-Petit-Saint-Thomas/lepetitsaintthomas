import { afterEach, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createProviderAttemptCapture, currentProviderAttemptCapture, sanitizeCaptureEvent, sanitizeCaptureSummary, type CaptureEvent, type CaptureSummary } from "./provider-attempt-capture";
import { providerDiagnostics, type ProviderCallDiagnostic } from "./provider-diagnostics";
import { resolveModelProfile } from "./model-profile";
vi.mock("node:crypto", async importOriginal => {
  const original = await importOriginal<typeof import("node:crypto")>();
  return { ...original, randomUUID: vi.fn(original.randomUUID) };
});
const scope = { tenantRef: "a".repeat(24), documentRef: "b".repeat(24), taskRef: "c".repeat(24) };
const claim = { tenantId: "private-tenant", documentId: "private-doc", taskId: "private-task", attempt: 1, claimRevision: 7, scope, eligible: true };
const commit = { establishmentId: claim.tenantId, documentId: claim.documentId, id: claim.taskId, attempts: 1, revision: 11, status: "completed", documentStatus: "completed" };
const receipt = { documentAgreement: true, complete: true, pageCount: 1, invoiceCount: 1, issueCount: 0 };
const profile = () => resolveModelProfile("deepseek-v4.1-flash", "deepseek", "high");
const event = (phase: "start" | "settle" = "start"): ProviderCallDiagnostic => ({ stage: "financial", phase, provider: "deepseek", model: "deepseek-v4.1-flash", wireModel: "deepseek-flash", protocol: "chat-completions", effort: "high", allocatedBudgetMs: 1000, elapsedMs: 0, outcome: phase === "start" ? "dispatched" : "success", httpStatus: null, finishCategory: null, responseBytes: null, usage: null });
function setup(eligible = true) { const events: CaptureEvent[] = []; const capture = createProviderAttemptCapture({ ...claim, eligible }, value => { events.push(value); return true; })!; return { capture, events }; }
function call(capture: ReturnType<typeof setup>["capture"], stage: ProviderCallDiagnostic["stage"] = "financial") { return capture.run(() => { const d = providerDiagnostics(stage, profile()); expect(d.dispatch(Date.now() + 1000, () => 42)).toBe(42); return d; }); }
function finish(capture: ReturnType<typeof setup>["capture"]) { capture.seal(receipt); return capture.publish(commit); }
afterEach(() => vi.restoreAllMocks());

it.each(["none", "low", "medium", "high", "xhigh", "max"] as const)("retains direct OpenAI %s diagnostics and complete attempt closure without private fields", effort => {
  const { capture, events } = setup();
  capture.run(() => {
    const d = providerDiagnostics("financial", { provider: "openai", model: "gpt-6-luna", wireModel: "gpt-6-luna", protocol: "responses", endpoint: "https://api.openai.com/v1/responses", effort, apiRegion: "global" });
    expect(d.dispatch(Date.now() + 1000, () => "actual transport value")).toBe("actual transport value");
    d.envelope({ status: "completed", usage: { input_tokens: 10, output_tokens: 5, output_tokens_details: { reasoning_tokens: 3 } } });
    d.settle();
  });
  const summary = finish(capture);
  expect(events).toHaveLength(2);
  expect(events[1]?.diagnostic).toMatchObject({ provider: "openai", wireModel: "gpt-6-luna", protocol: "responses", effort, usage: { inputTokens: 10, outputTokens: 5, reasoningTokens: 3 } });
  expect(summary).toMatchObject({ callCount: 1, profile: { provider: "openai", model: "gpt-6-luna", wireModel: "gpt-6-luna", protocol: "responses", effort } });
});

it("pairs four interleaved actual dispatches including repeated stage names with distinct IDs", () => {
  const { capture, events } = setup();
  const calls = [call(capture), call(capture, "financial-recovery"), call(capture, "financial-recovery"), call(capture, "visual-party")];
  for (const index of [2, 0, 3, 1]) calls[index]!.settle();
  const summary = finish(capture)!;
  expect(summary).toMatchObject({ callCount: 4, eventCount: 8, claimRevision: 7, committedRevision: 11 });
  expect(events.map(e => e.eventSequence)).toEqual([1,2,3,4,5,6,7,8]);
  expect(new Set(events.map(e => e.callId)).size).toBe(4);
  expect(events[4]!.callId).toBe(events[2]!.callId);
  expect(events.every(e => Object.isFrozen(e) && Object.isFrozen(e.scope))).toBe(true);
  expect(JSON.stringify(summary)).not.toContain("private-");
});
it("uses fixed canonical projections, copies nested usage, and ignores incidental object order", () => {
  const { capture, events } = setup();
  const id = capture.register(event())!;
  const usage = { inputTokens: 1, outputTokens: 2, reasoningTokens: 1 };
  capture.record(id, { ...event("settle"), usage }); usage.inputTokens = 99;
  const e = events[1]!;
  expect(e.diagnostic.usage?.inputTokens).toBe(1);
  expect(Object.isFrozen(e.diagnostic.usage)).toBe(true);
  const canonical = JSON.stringify({ schema: "provider-capture-event-v1", captureId: e.captureId, scope, callId: id, eventSequence: 2, diagnostic: { ...event("settle"), usage: { inputTokens: 1, outputTokens: 2, reasoningTokens: 1 } } });
  expect(e.eventSha256).toBe(createHash("sha256").update(canonical).digest("hex"));
  const reverse = (v: object) => Object.fromEntries(Object.entries(v).reverse());
  expect(sanitizeCaptureEvent({ ...reverse(e), scope: reverse(e.scope), diagnostic: reverse(e.diagnostic) })).toEqual(e);
  const summary = finish(capture)!;
  const { summarySha256, ...projection } = summary;
  expect(summarySha256).toBe(createHash("sha256").update(JSON.stringify(projection)).digest("hex"));
  expect(sanitizeCaptureSummary({ ...reverse(summary), scope: reverse(summary.scope), profile: reverse(summary.profile), receipt: reverse(summary.receipt), events: summary.events.map(reverse) })).toEqual(summary);
});
it.each(["missing", "duplicate", "unknown", "badphase", "badcounter", "badprofile", "changedprofile", "failed", "late", "discard", "zero", "custom", "sink"])("withholds closure on %s without interrupting work", reason => {
  const { capture } = setup(reason !== "custom");
  if (reason === "sink") { const broken = createProviderAttemptCapture(claim, () => { throw new Error("sink"); })!; call(broken).settle(); expect(finish(broken)).toBeNull(); return; }
  if (reason !== "zero") {
    const id = capture.register(event())!;
    if (reason === "unknown") capture.record("00000000-0000-4000-8000-000000000000", event("settle"));
    if (reason !== "missing") capture.record(id, { ...event("settle"), ...(reason === "badphase" ? { phase: "unknown" } : {}), ...(reason === "badcounter" ? { elapsedMs: -1 } : {}), ...(reason === "badprofile" ? { model: "raw-secret" } : {}), ...(reason === "changedprofile" ? { effort: "max" } : {}), ...(reason === "failed" ? { outcome: "network" } : {}) });
    if (reason === "duplicate") capture.record(id, event("settle"));
  }
  capture.seal(receipt);
  if (reason === "late") call(capture).settle();
  if (reason === "discard") capture.discard();
  expect(capture.publish(commit)).toBeNull();
});
it("executes the entire fifth dispatch and refuses truncated completeness", () => {
  const { capture, events } = setup(); let calls = 0;
  capture.run(() => { for (let i=0;i<5;i++) { const d = providerDiagnostics("financial", profile()); d.dispatch(Date.now()+1000, () => calls++); d.settle(); } });
  expect(calls).toBe(5); expect(events).toHaveLength(8); expect(finish(capture)).toBeNull();
});
it("keeps overlapping scopes and retained late siblings isolated after irreversible discard", async () => {
  const a = setup(), b = setup(); let release!: () => void;
  const late = a.capture.run(async () => { const d = providerDiagnostics("role", profile()); d.dispatch(Date.now()+1000, () => 1); await new Promise<void>(r => { release = r; }); d.settle(); call(a.capture).settle(); });
  a.capture.discard(); call(b.capture).settle(); release(); await late;
  expect(finish(a.capture)).toBeNull(); expect(finish(b.capture)?.callCount).toBe(1); expect(currentProviderAttemptCapture()).toBeUndefined();
});
it.each([{ revision: 6 }, { attempts: 2 }, { id: "foreign" }, { documentId: "foreign" }, { establishmentId: "foreign" }, { status: "queued" }])("rejects mismatched actual commit mapping %j", change => {
  const { capture } = setup(); call(capture).settle(); capture.seal(receipt); expect(capture.publish({ ...commit, ...change })).toBeNull();
});

it("invalidates both scopes when a diagnostics instance is reused across attempts", () => {
  const a = setup(), b = setup();
  const d = call(a.capture); d.settle();
  expect(b.capture.run(() => d.dispatch(Date.now()+1000, () => "still runs"))).toBe("still runs"); d.settle();
  expect(finish(a.capture)).toBeNull(); expect(finish(b.capture)).toBeNull();
});
it("cannot close after an unexpected recorder failure but still returns the exact transport value", () => {
  const { capture } = setup();
  vi.spyOn(capture, "register").mockImplementation(() => { throw new Error("synthetic instrumentation failure"); });
  const expected = { untouched: true };
  const d = providerDiagnostics("financial", profile());
  expect(capture.run(() => d.dispatch(Date.now()+1000, () => expected))).toBe(expected); d.settle();
  expect(finish(capture)).toBeNull();
});
it("invalidates malformed usage counters and rejecting log sinks", () => {
  for (const usage of [{ inputTokens: -1, outputTokens: 2, reasoningTokens: 1 }, { inputTokens: 1, outputTokens: 2, reasoningTokens: 3 }]) {
    const { capture } = setup(); const id = capture.register(event()); capture.record(id, { ...event("settle"), usage }); expect(finish(capture)).toBeNull();
  }
  const capture = createProviderAttemptCapture(claim, () => false)!; call(capture).settle(); expect(finish(capture)).toBeNull();
});

it("contains UUID generation failure without suppressing the actual dispatch", () => {
  const { capture } = setup();
  vi.mocked(randomUUID).mockImplementationOnce(() => { throw new Error("synthetic UUID failure"); });
  const d = providerDiagnostics("financial", profile()); let calls = 0;
  expect(capture.run(() => d.dispatch(Date.now()+1000, () => { calls++; return 19; }))).toBe(19);
  d.settle(); expect(calls).toBe(1); expect(finish(capture)).toBeNull();
});
