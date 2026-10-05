import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { bindLogContext, errorDiagnostic, logEvent, logRef, observe, setLogContext, withRouteLog, type LogFields } from "./server-log";

let records: Record<string, any>[];
beforeEach(() => {
  records = [];
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((line) => records.push(JSON.parse(line)));
  vi.stubEnv("BETTER_AUTH_SECRET", "synthetic-operator-log-secret");
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe("structured operator logs", () => {
  test("never serializes messages, stacks, provider payloads, identifiers or unknown fields", async () => {
    const privateText = "PRIVATE_INVOICE_EMAIL_TOKEN_PASSWORD";
    const cause = Object.assign(new Error(privateText), { code: "ECONNRESET", status: 502, body: privateText });
    const failure = Object.assign(new Error(privateText, { cause }), { code: "P2002", stderr: privateText, stack: privateText });
    const route = withRouteLog("pdf.upload", async () => {
      setLogContext({ documentRef: logRef(privateText), actorRef: privateText, jobId: privateText });
      logEvent("pdf.upload", { outcome: "failed", error: failure, counts: { files: 1, token: privateText }, token: privateText, reason: privateText } as unknown as LogFields);
      throw failure;
    });
    const response = await route();
    const body = await response.json();
    expect(response.status).toBe(503);
    expect(body.requestId).toBe(response.headers.get("X-Request-Id"));
    expect(JSON.stringify([records, body])).not.toContain(privateText);
    const logged = records.find((r) => r.event === "pdf.upload")!;
    expect(logged).toMatchObject({ schema: "operator-log-v1", level: "error", outcome: "failed", counts: { files: 1 }, error: { code: "P2002", cause: { code: "ECONNRESET", status: 502 } } });
    expect(logged).not.toHaveProperty("token");
    expect(logged).not.toHaveProperty("reason");
    expect(logged).not.toHaveProperty("actorRef");
    expect(logged.error).not.toHaveProperty("message");
    expect(logged.error).not.toHaveProperty("stack");
  });

  test("isolates concurrent requests and keeps request/job ancestry through after callbacks", async () => {
    const callbacks: Array<() => Promise<void>> = [];
    const route = withRouteLog("gmail.callback", async (actor: string) => {
      setLogContext({ actorRef: logRef(actor) });
      await observe("gmail.callback", { stage: "connection" }, async () => {
        await Promise.resolve();
        callbacks.push(bindLogContext(() => observe("gmail.sync", {}, async () => undefined)));
      });
      return Response.json({ ok: true });
    });
    const responses = await Promise.all([route("operator-a"), route("operator-b")]);
    await Promise.all(callbacks.map((callback) => callback()));
    expect(new Set(responses.map((r) => r.headers.get("X-Request-Id"))).size).toBe(2);
    for (const response of responses) {
      const group = records.filter((r) => r.requestId === response.headers.get("X-Request-Id"));
      expect(new Set(group.map((r) => r.actorRef).filter(Boolean)).size).toBe(1);
      const callback = group.find((r) => r.event === "gmail.callback")!;
      const sync = group.find((r) => r.event === "gmail.sync" && r.outcome === "success")!;
      expect(sync.parentJobId).toBe(callback.jobId);
      expect(sync.durationMs).toBeGreaterThanOrEqual(0);
    }
  });

  test("bounds causal cycles and survives a broken log sink", async () => {
    const a = new Error("a"), b = new Error("b", { cause: a });
    a.cause = b;
    expect(JSON.stringify(errorDiagnostic(a)).length).toBeLessThan(1000);
    vi.spyOn(console, "info").mockImplementation(() => { throw new Error("logging unavailable"); });
    await expect(observe("ledger.mutation", {}, async () => 42)).resolves.toBe(42);
  });

  test("classifies migration errors and correlates retry failures without private text", async () => {
    const failure = Object.assign(new Error("PRIVATE_COLUMN_AND_DOCUMENT"), { code: "42703" });
    const route = withRouteLog("pdf.retry", async () => {
      setLogContext({ documentRef: logRef("PRIVATE_DOCUMENT") });
      await observe("pdf.retry", { stage: "extraction" }, async () => { throw failure; });
      return Response.json({ ok: true });
    });
    const response = await route();
    const event = records.find((record) => record.event === "pdf.retry" && record.outcome === "failed");
    expect(response.status).toBe(503);
    expect(event).toMatchObject({ error: { code: "42703" }, requestId: response.headers.get("X-Request-Id") });
    expect(JSON.stringify(records)).not.toContain("PRIVATE_");
  });

  test("keeps OAuth redirect cookies and body untouched without logging either", async () => {
    const headers = new Headers({ Location: "https://example.test/?code=PRIVATE_CODE" });
    headers.append("Set-Cookie", "session=PRIVATE_SESSION; HttpOnly; Secure; Path=/");
    headers.append("Set-Cookie", "state=PRIVATE_STATE; HttpOnly; Secure; Path=/");
    const route = withRouteLog("auth", async () => new Response(null, { status: 302, headers }));
    const response = await route();
    expect(response.status).toBe(302);
    expect(response.headers.getSetCookie()).toEqual(headers.getSetCookie());
    expect(response.headers.get("location")).toBe(headers.get("location"));
    expect(records.every((record) => record.requestId && record.jobId)).toBe(true);
    expect(JSON.stringify(records)).not.toContain("PRIVATE_");
  });
});

 test("projects provider diagnostics at runtime and preserves nullable unknown counters", async () => {
  const marker = "PRIVATE_KEY_INVOICE_BODY_REASONING";
  const route = withRouteLog("pdf.upload", async () => {
    setLogContext({ tenantRef: logRef(marker), documentRef: logRef(marker) });
    logEvent("ai.provider", { outcome: "started", providerCall: {
      stage: "financial", phase: "start", provider: "deepseek", model: "deepseek-v4.1-flash", wireModel: "deepseek-flash", protocol: "chat-completions", effort: "high",
      allocatedBudgetMs: 120000, elapsedMs: 0, outcome: "dispatched", httpStatus: null, responseBytes: null, finishCategory: null, usage: null,
      headers: marker, body: marker, secret: marker,
    }, key: marker } as unknown as LogFields);
    logEvent("ai.provider", { outcome: "failed", providerCall: {
      stage: "visual-party", phase: "settle", provider: "deepseek", model: "deepseek-v4.1-flash", wireModel: "deepseek-flash", protocol: "chat-completions", effort: "high",
      allocatedBudgetMs: 120000, elapsedMs: 12, outcome: "invalid_response", httpStatus: 200, responseBytes: 240, finishCategory: "length",
      usage: { inputTokens: 21, outputTokens: 9, reasoningTokens: 7, reasoning: marker }, modelReturned: marker,
    } } as unknown as LogFields);
    return Response.json({ ok: true });
  });
  await route();
  const [start, settle] = records.filter(record => record.event === "ai.provider");
  expect(start).toMatchObject({ providerCall: { usage: null, responseBytes: null, httpStatus: null, allocatedBudgetMs: 120000 }, tenantRef: logRef(marker), documentRef: logRef(marker) });
  expect(settle.providerCall.usage).toEqual({ inputTokens: 21, outputTokens: 9, reasoningTokens: 7 });
  expect(JSON.stringify(records)).not.toContain(marker);
  for (const bad of [{ stage: marker }, { wireModel: marker }, { elapsedMs: Number.MAX_SAFE_INTEGER }, { httpStatus: 900 }, { finishCategory: marker }, { usage: { inputTokens: 1, outputTokens: 2, reasoningTokens: 3 } }]) {
    logEvent("ai.provider", { outcome: "failed", providerCall: { ...settle.providerCall, ...bad } } as LogFields);
    expect(records.at(-1)).not.toHaveProperty("providerCall");
  }
});

async function captureFixture(calls = 1, sink?: (event: any) => boolean) {
  const { createProviderAttemptCapture } = await import("./extraction-v2/provider-attempt-capture");
  const { providerDiagnostics } = await import("./extraction-v2/provider-diagnostics");
  const { resolveModelProfile } = await import("./extraction-v2/model-profile");
  const scope = { tenantRef: logRef("PRIVATE_TENANT"), documentRef: logRef("PRIVATE_DOCUMENT"), taskRef: logRef("PRIVATE_TASK") };
  const emitted: any[] = [];
  const capture = createProviderAttemptCapture({ tenantId: "PRIVATE_TENANT", documentId: "PRIVATE_DOCUMENT", taskId: "PRIVATE_TASK", attempt: 1, claimRevision: 5, scope, eligible: true }, event => {
    emitted.push(event); return sink ? sink(event) : logEvent("ai.provider.capture.event", { outcome: "started", providerCaptureEvent: event });
  })!;
  await observe("pdf.extract", {}, async () => {
    setLogContext({ ...scope, actorRef: logRef("PRIVATE_ACTOR") });
    capture.run(() => { for (let i=0;i<calls;i++) {
      const d = providerDiagnostics("financial-recovery", resolveModelProfile("deepseek-v4.1-flash", "deepseek", "high"));
      d.dispatch(Date.now()+1000, () => 1); d.settle();
    } });
  });
  capture.seal({ documentAgreement: true, complete: true, pageCount: 1, invoiceCount: 1, issueCount: 0 });
  const summary = capture.publish({ id: "PRIVATE_TASK", documentId: "PRIVATE_DOCUMENT", establishmentId: "PRIVATE_TENANT", attempts: 1, revision: 6, status: "completed", documentStatus: "completed" });
  return { emitted, summary, scope };
}
test("strict capture projections keep frozen scope after nested observe restores the outer context", async () => {
  const { emitted, summary, scope } = await captureFixture(4);
  expect(summary).not.toBeNull();
  logEvent("ai.provider.capture", { outcome: "success", providerCapture: { ...summary, taskId: "PRIVATE_TASK", leaseToken: "PRIVATE_LEASE", issues: ["PRIVATE_ISSUE"], scope: { ...scope, raw: "PRIVATE_SCOPE" } }, secret: "PRIVATE_SECRET" } as unknown as LogFields);
  const terminal = records.at(-1)!;
  expect(terminal).toMatchObject({ event: "ai.provider.capture", ...scope, providerCapture: { callCount: 4, eventCount: 8, scope } });
  expect(JSON.stringify(records)).not.toContain("PRIVATE_");
  expect(records.filter(row => row.event === "ai.provider.capture.event").every(row => Buffer.byteLength(JSON.stringify(row)) <= 2048)).toBe(true);
  expect(Buffer.byteLength(JSON.stringify(terminal))).toBeLessThanOrEqual(4096);
  const before = records.length;
  for (const bad of [{ ...emitted[0], eventSha256: "0".repeat(64) }, { ...emitted[0], scope: { ...scope, taskRef: "PRIVATE_RAW" } }]) expect(logEvent("ai.provider.capture.event", { outcome: "started", providerCaptureEvent: bad })).toBe(false);
  expect(logEvent("ai.provider.capture", { outcome: "success", providerCapture: { ...summary!, committedRevision: 999 } })).toBe(false);
  expect(records).toHaveLength(before);
});
test.each(["event", "summary"])("rejects serialized %s overflow including the ordinary envelope", async kind => {
  const { emitted, summary } = await captureFixture(4);
  const before = records.length;
  const stringify = JSON.stringify;
  vi.spyOn(JSON, "stringify").mockImplementation((value, ...args) => {
    const actual = stringify(value, ...args);
    // Fault injection at the serialization boundary: hash inputs remain untouched.
    return value?.schema === "operator-log-v1" ? actual + " ".repeat(kind === "event" ? 2048 : 4096) : actual;
  });
  expect(kind === "event" ? logEvent("ai.provider.capture.event", { outcome: "started", providerCaptureEvent: emitted[0] }) : logEvent("ai.provider.capture", { outcome: "success", providerCapture: summary! })).toBe(false);
  expect(records).toHaveLength(before);
});
test.each(["missing", "throwing"])("keeps %s console business-nonthrowing and prevents trusted-sink closure", async failure => {
  if (failure === "missing") vi.stubGlobal("console", undefined);
  else vi.spyOn(console, "info").mockImplementation(() => { throw new Error("synthetic sink failure"); });
  try {
    const fixture = await captureFixture();
    expect(fixture.summary).toBeNull();
  } finally { vi.unstubAllGlobals(); }
});

test("samples hostile diagnostic getters once so a validated field cannot later leak raw text", () => {
  let reads = 0;
  const diagnostic = { stage: "financial", phase: "start", provider: "deepseek", get model() { return reads++ === 0 ? "deepseek-v4.1-flash" : "PRIVATE_LATE_GETTER"; }, wireModel: "deepseek-flash", protocol: "chat-completions", effort: "high", allocatedBudgetMs: 10, elapsedMs: 0, outcome: "dispatched", httpStatus: null, finishCategory: null, responseBytes: null, usage: null };
  logEvent("ai.provider", { outcome: "started", providerCall: diagnostic as any });
  expect(JSON.stringify(records)).not.toContain("PRIVATE_");
  expect(records.at(-1)?.providerCall.model).toBe("deepseek-v4.1-flash");
});
