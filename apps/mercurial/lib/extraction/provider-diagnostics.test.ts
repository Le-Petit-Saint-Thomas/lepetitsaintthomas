import { afterEach, describe, expect, it, vi } from "vitest";
import { readProviderUsage, type ProviderCallDiagnostic } from "./provider-diagnostics";
import { logEvent, type LogFields } from "../server-log";
import { inferWithDeepSeek } from "./provider";

const usage = { prompt_tokens: 101, completion_tokens: 32, completion_tokens_details: { reasoning_tokens: 20 } };
const envelope = (content = '{"complete":true}', finish = "stop") => ({ model: "deepseek-flash", usage,
  choices: [{ finish_reason: finish, message: { content } }] });
const pages = [{ page: 1, text: "PRIVATE_INVOICE_MARKER", image: null }];
const profile = { apiKey: "PRIVATE_KEY_MARKER", provider: "deepseek" as const, model: "deepseek-v4.1-flash" as const, reasoningEffort: "high" as const };
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe("bounded provider usage", () => {
  it("projects only numeric chat usage and discards private extras", () => {
    expect(readProviderUsage({ usage: { ...usage, secret: "PRIVATE_USAGE", completion_tokens_details: { reasoning_tokens: 20, reasoning: "PRIVATE_COT" } }, body: "PRIVATE_BODY" }, "chat-completions"))
      .toEqual({ inputTokens: 101, outputTokens: 32, reasoningTokens: 20 });
  });
  it("reads Responses usage without making missing reasoning zero", () => {
    expect(readProviderUsage({ usage: { input_tokens: 9, output_tokens: 0, output_tokens_details: { reasoning_tokens: 0 } } }, "responses"))
      .toEqual({ inputTokens: 9, outputTokens: 0, reasoningTokens: 0 });
    expect(readProviderUsage({ usage: { input_tokens: 9, output_tokens: 2 } }, "responses"))
      .toEqual({ inputTokens: 9, outputTokens: 2, reasoningTokens: null });
  });
  it.each([undefined, null, {}, { prompt_tokens: 1 }, { prompt_tokens: -1, completion_tokens: 2 },
    { prompt_tokens: 1.1, completion_tokens: 2 }, { prompt_tokens: Number.MAX_SAFE_INTEGER, completion_tokens: 2 },
    { prompt_tokens: 1, completion_tokens: "2" }, { prompt_tokens: 1, completion_tokens: Infinity },
    { ...usage, completion_tokens_details: { reasoning_tokens: 33 } }, { ...usage, completion_tokens_details: { reasoning_tokens: -1 } },
    { ...usage, completion_tokens_details: { reasoning_tokens: 0.5 } }])("keeps invalid/missing usage unknown: %j", value => {
    expect(readProviderUsage({ usage: value }, "chat-completions")).toBeNull();
  });
});

describe("provider dispatch evidence", () => {
  async function run(fetch: typeof globalThis.fetch, extra = {}) {
    const events: ProviderCallDiagnostic[] = [];
    let calls = 0;
    const work = inferWithDeepSeek(pages, "synthetic-source", { ...profile, timeoutMs: 1000, ...extra,
      onProviderDiagnostic: event => events.push(event), fetch: async (...args) => { calls++; return fetch(...args); } });
    const result = await work.then(value => ({ value }), error => ({ error }));
    return { events, calls, result };
  }
  it("records one start and settle with allocated budget, usage and exact observed bytes", async () => {
    const raw = JSON.stringify(envelope());
    const { events, calls, result } = await run(async () => new Response(raw));
    expect(result).toEqual({ value: { complete: true } });
    expect(calls).toBe(1);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ stage: "financial", phase: "start", provider: "deepseek", model: "deepseek-v4.1-flash", wireModel: "deepseek-flash", effort: "high", protocol: "chat-completions", outcome: "dispatched", httpStatus: null, usage: null, responseBytes: null, finishCategory: null });
    expect(events[0]!.allocatedBudgetMs).toBeGreaterThan(0);
    expect(events[0]!.allocatedBudgetMs).toBeLessThanOrEqual(1000);
    expect(events[1]).toMatchObject({ phase: "settle", outcome: "success", httpStatus: 200, finishCategory: "stop", responseBytes: Buffer.byteLength(raw), usage: { inputTokens: 101, outputTokens: 32, reasoningTokens: 20 } });
    expect(events[1]!.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(events)).not.toContain("PRIVATE_");
  });
  it.each([
    [envelope("{}", "length"), "incomplete", "length"],
    [envelope("{}", "content_filter"), "incomplete", "content_filter"],
    [envelope(""), "invalid_response", "stop"],
    [envelope("not-json"), "invalid_response", "stop"],
    [{ ...envelope(), choices: [{ finish_reason: "stop", message: { refusal: "PRIVATE_REFUSAL", content: "{}" } }] }, "suspended", "refusal"],
    [{ ...envelope(), model: "PRIVATE_UNKNOWN_MODEL" }, "invalid_response", "stop"],
  ])("retains envelope usage on later validation failure %s", async (body, code, finishCategory) => {
    const { events, calls, result } = await run(async () => new Response(JSON.stringify(body)));
    expect(result).toMatchObject({ error: { code } });
    expect(calls).toBe(1);
    expect(events[1]).toMatchObject({ phase: "settle", outcome: code, finishCategory, httpStatus: 200, usage: { inputTokens: 101, outputTokens: 32, reasoningTokens: 20 } });
    expect(JSON.stringify(events)).not.toContain("PRIVATE_");
  });
  it.each([500, 503, 429])("records HTTP %i without invented body or usage", async status => {
    const { events, calls, result } = await run(async () => new Response("PRIVATE_ERROR_BODY", { status }));
    const code = status === 429 ? "suspended" : "network";
    expect(result).toMatchObject({ error: { code } });
    expect(calls).toBe(1);
    expect(events[1]).toMatchObject({ outcome: code, httpStatus: status, usage: null, responseBytes: null, finishCategory: null });
  });
  it("separates malformed envelope bytes from unknown fetch outcome", async () => {
    const invalid = await run(async () => new Response("PRIVATE_BROKEN_JSON"));
    expect(invalid.events[1]).toMatchObject({ outcome: "invalid_response", httpStatus: 200, responseBytes: 19, usage: null, finishCategory: null });
    const unknown = await run(async () => { throw new Error("PRIVATE_FETCH_ERROR"); });
    expect(unknown.events[1]).toMatchObject({ outcome: "network", httpStatus: null, responseBytes: null, usage: null });
    expect(unknown.calls).toBe(1);
  });
  it("retains observed headers but unknown body/usage on body timeout", async () => {
    vi.useFakeTimers();
    const pending = run(async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("PRIVATE_PARTIAL")); } })));
    await vi.advanceTimersByTimeAsync(1000);
    const { events, result, calls } = await pending;
    expect(result).toMatchObject({ error: { code: "timeout" } });
    expect(calls).toBe(1);
    expect(events[1]).toMatchObject({ outcome: "timeout", httpStatus: 200, responseBytes: null, usage: null });
  });
  it("never records dispatch when aborted before the transport", async () => {
    const controller = new AbortController(); controller.abort();
    const { events, result, calls } = await run(async () => new Response("{}"), { signal: controller.signal });
    expect(result).toMatchObject({ error: { code: "timeout" } });
    expect(events).toEqual([]); expect(calls).toBe(0);
  });
  it("keeps request bytes, parsed result, selected profile and errors unchanged with hostile observers or usage", async () => {
    const requests: string[] = [];
    let dispatches = 0;
    const fetch: typeof globalThis.fetch = async (_input, init) => { dispatches++; requests.push(String(init?.body)); return new Response(JSON.stringify({ ...envelope(), usage: { ...usage, prompt_tokens: -1 } })); };
    const plain = await inferWithDeepSeek(pages, "source", { ...profile, fetch });
    const observed = await inferWithDeepSeek(pages, "source", { ...profile, fetch, onProviderDiagnostic: () => {
      vi.stubEnv("INVOICE_AI_PROVIDER", "opencode-go"); vi.stubEnv("OPENCODE_GO_MODEL", "gpt-6-luna"); throw new Error("PRIVATE_OBSERVER_ERROR");
    } });
    expect(observed).toEqual(plain); expect(requests[1]).toBe(requests[0]); expect(dispatches).toBe(2);
    await expect(inferWithDeepSeek(pages, "source", { ...profile, onProviderDiagnostic: () => { throw new Error("PRIVATE_OBSERVER_ERROR"); }, fetch: async () => new Response(JSON.stringify(envelope("{}", "length"))) })).rejects.toMatchObject({ code: "incomplete" });
  });
});

 it("uses the remaining timer budget at dispatch and includes synchronous fetch failure", async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  const original = JSON.stringify;
  vi.spyOn(JSON, "stringify").mockImplementation((value, ...args) => {
    if (value?.model === "deepseek-flash" && value.messages) vi.setSystemTime(new Date("2026-01-01T00:00:00.125Z"));
    return original(value, ...args);
  });
  const events: ProviderCallDiagnostic[] = []; let dispatches = 0;
  await expect(inferWithDeepSeek(pages, "source", { ...profile, timeoutMs: 1000, onProviderDiagnostic: event => events.push(event), fetch: () => { dispatches++; throw new Error("PRIVATE_SYNC_FAILURE"); } }))
    .rejects.toMatchObject({ code: "network" });
  expect(dispatches).toBe(1); expect(events).toHaveLength(2);
  expect(events[0]).toMatchObject({ allocatedBudgetMs: 875, phase: "start", outcome: "dispatched" });
  expect(events[1]).toMatchObject({ allocatedBudgetMs: 875, phase: "settle", httpStatus: null, usage: null, outcome: "network" });
 });

 it("captures real adapter log events without key, invoice, response or reasoning text", async () => {
  const lines: string[] = [];
  vi.spyOn(console, "info").mockImplementation(line => lines.push(String(line)));
  const raw = JSON.stringify({ ...envelope(), secret: "PRIVATE_RESPONSE_BODY_MARKER", choices: [{ finish_reason: "stop", message: { content: "{}", reasoning_content: "PRIVATE_REASONING_MARKER" } }] });
  const parsed = await inferWithDeepSeek(pages, "PRIVATE_SOURCE_MARKER", { ...profile,
    onProviderDiagnostic: providerCall => logEvent("ai.provider", { outcome: providerCall.phase === "start" ? "started" : "success", providerCall, body: "PRIVATE_EXTRA_MARKER" } as LogFields),
    fetch: async () => new Response(raw) });
  expect(parsed).toEqual({}); expect(lines).toHaveLength(2);
  expect(JSON.parse(lines[1]!).providerCall).toMatchObject({ httpStatus: 200, responseBytes: Buffer.byteLength(raw), usage: { inputTokens: 101, outputTokens: 32, reasoningTokens: 20 } });
  expect(lines.join("\n")).not.toContain("PRIVATE_");
 });

 it("records Responses usage before a rejected incomplete or malformed completion", async () => {
  for (const status of ["completed", "incomplete"] as const) {
    const events: ProviderCallDiagnostic[] = [];
    await expect(inferWithDeepSeek(pages, "source", { apiKey: "synthetic-key", provider: "opencode-go", model: "gpt-6-luna", reasoningEffort: "max",
      onProviderDiagnostic: event => events.push(event), fetch: async () => new Response(JSON.stringify({ object: "response", id: "synthetic", model: "gpt-6-luna", status,
        output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "not-json" }] }],
        usage: { input_tokens: 13, output_tokens: 8, output_tokens_details: { reasoning_tokens: 6, private: "PRIVATE_REASONING" } } })) }))
      .rejects.toMatchObject({ code: status === "incomplete" ? "incomplete" : "invalid_response" });
    expect(events[1]).toMatchObject({ protocol: "responses", finishCategory: status, usage: { inputTokens: 13, outputTokens: 8, reasoningTokens: 6 } });
    expect(JSON.stringify(events)).not.toContain("PRIVATE_");
  }
 });

 it("distinguishes financial recovery without exporting its private reason", async () => {
  const events: ProviderCallDiagnostic[] = []; let calls = 0;
  const result = await inferWithDeepSeek(pages, "source", { ...profile, reason: "PRIVATE_RECOVERY_REASON", onProviderDiagnostic: event => events.push(event),
    fetch: async () => { calls++; return new Response(JSON.stringify(envelope())); } });
  expect(result).toEqual({ complete: true }); expect(calls).toBe(1);
  expect(events.map(event => [event.stage, event.phase])).toEqual([["financial-recovery", "start"], ["financial-recovery", "settle"]]);
  expect(JSON.stringify(events)).not.toContain("PRIVATE_");
 });

 it("contains asynchronous observer rejection without changing extraction", async () => {
  let callbacks = 0; let calls = 0;
  const result = await inferWithDeepSeek(pages, "source", { ...profile,
    onProviderDiagnostic: async () => { callbacks++; throw new Error("PRIVATE_ASYNC_OBSERVER"); },
    fetch: async () => { calls++; return new Response(JSON.stringify(envelope())); } });
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(result).toEqual({ complete: true }); expect(calls).toBe(1); expect(callbacks).toBe(2);
 });

it("owns start before transport, detaches observer-scheduled work, and retains independent immutable snapshots", async () => {
  const { createProviderAttemptCapture, currentProviderAttemptCapture } = await import("./provider-attempt-capture");
  const { providerDiagnostics } = await import("./provider-diagnostics");
  const { resolveModelProfile } = await import("./model-profile");
  const events: any[] = []; const scheduled: Promise<unknown>[] = []; let transported = 0;
  const observations: Array<{ phase: ProviderCallDiagnostic["phase"]; scope: ReturnType<typeof currentProviderAttemptCapture>; transported: number; independent: boolean; frozen: boolean }> = [];
  const descendants: Array<{ phase: ProviderCallDiagnostic["phase"]; scope: ReturnType<typeof currentProviderAttemptCapture> }> = [];
  const mutationFailures: unknown[] = []; let mutationAttempts = 0;
  const capture = createProviderAttemptCapture({ tenantId: "t", documentId: "d", taskId: "q", attempt: 1, claimRevision: 2, eligible: true,
    scope: { tenantRef: "a".repeat(24), documentRef: "b".repeat(24), taskRef: "c".repeat(24) } }, event => { events.push(event); return true; })!;
  const model = resolveModelProfile("deepseek-v4.1-flash", "deepseek", "high");
  capture.run(() => {
    const d = providerDiagnostics("financial", model, event => {
      // Assertions here would be swallowed by deliver(); record observations only.
      observations.push({ phase: event.phase, scope: currentProviderAttemptCapture(), transported,
        independent: event !== events.at(-1)?.diagnostic, frozen: Object.isFrozen(event) });
      scheduled.push(Promise.resolve().then(() => {
        const outside = providerDiagnostics("role", model); outside.dispatch(Date.now()+1000, () => 1); outside.settle();
        descendants.push({ phase: event.phase, scope: currentProviderAttemptCapture() });
      }));
      mutationAttempts++;
      try { Object.assign(event, { outcome: "network" }); }
      catch (error) { mutationFailures.push(error); throw error; }
    });
    expect(d.dispatch(Date.now()+1000, () => { expect(events).toHaveLength(1); transported++; return "unchanged"; })).toBe("unchanged");
    d.settle();
  });
  await Promise.all(scheduled);
  expect(observations).toEqual([
    { phase: "start", scope: undefined, transported: 1, independent: true, frozen: true },
    { phase: "settle", scope: undefined, transported: 1, independent: true, frozen: true },
  ]);
  expect(scheduled).toHaveLength(2);
  expect(descendants).toEqual([{ phase: "start", scope: undefined }, { phase: "settle", scope: undefined }]);
  expect(mutationAttempts).toBe(2);
  expect(mutationFailures).toHaveLength(2);
  expect(mutationFailures.every(error => error instanceof TypeError)).toBe(true);
  expect(events.map(event => event.diagnostic.outcome)).toEqual(["dispatched", "success"]);
  capture.seal({ documentAgreement: true, complete: true, pageCount: 1, invoiceCount: 1, issueCount: 0 });
  expect(capture.publish({ id: "q", documentId: "d", establishmentId: "t", attempts: 1, revision: 3, status: "completed", documentStatus: "completed" })?.callCount).toBe(1);
  expect(events).toHaveLength(2);
});

it.each(["throw", "reject", "sink", "sanitizer"])("contains %s failures while preserving exact transport result/error and dispatch count", async failure => {
  const { createProviderAttemptCapture } = await import("./provider-attempt-capture");
  const { providerDiagnostics } = await import("./provider-diagnostics");
  const { resolveModelProfile } = await import("./model-profile");
  const events: any[] = [];
  const capture = createProviderAttemptCapture({ tenantId: "t", documentId: "d", taskId: "q", attempt: 1, claimRevision: 2, eligible: true,
    scope: { tenantRef: "a".repeat(24), documentRef: "b".repeat(24), taskRef: "c".repeat(24) } }, e => { events.push(e); if (failure === "sink") throw new Error("sink"); return true; })!;
  const model = resolveModelProfile("deepseek-v4.1-flash", "deepseek", "high");
  const bad = failure === "sanitizer" ? { ...model, get provider(): never { throw new Error("instrumentation getter"); } } : model;
  const error = new Error("same transport error"); let calls = 0;
  const d = providerDiagnostics("financial", bad, () => { throw new Error("observer"); });
  const work = () => { calls++; if (failure === "throw") throw error; return failure === "reject" ? Promise.reject(error) : Promise.resolve(42); };
  let result: unknown;
  try { result = await capture.run(() => d.dispatch(Date.now()+1000, work)); } catch (caught) { expect(caught).toBe(error); d.fail(caught, false); } finally { d.settle(); }
  expect(calls).toBe(1); if (["sink", "sanitizer"].includes(failure)) expect(result).toBe(42);
  capture.seal({ documentAgreement: true, complete: true, pageCount: 1, invoiceCount: 1, issueCount: 0 });
  expect(capture.publish({ id: "q", documentId: "d", establishmentId: "t", attempts: 1, revision: 3, status: "completed", documentStatus: "completed" })).toBeNull();
  if (["throw", "reject"].includes(failure)) expect(events.map(e => e.diagnostic.outcome)).toEqual(["dispatched", "network"]);
});
