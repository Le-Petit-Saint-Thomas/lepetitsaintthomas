import { choice } from "@typesafe-ai/sdk";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { digest, JEV_MODEL, LIMITS } from "./evidence";
import { interpret, judgeRemote, type JudgmentRequest } from "./interpret";
import { newJob, runJob, type Source } from "./jobs";
import { MemoryJobStore, syntheticAnswer, syntheticEvidence } from "./test-fixtures";

const request: JudgmentRequest = { model: JEV_MODEL, state: { text: "synthetic private source" }, questions: {
  kind: choice("Synthetic document kind?", { invoice: "Invoice", none: "No evidence" }),
} };
const signal = () => new AbortController().signal;

beforeEach(() => { vi.stubEnv("TYPESAFE_API_KEY", "synthetic-key"); });
afterEach(() => {
  vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers();
});

describe("shadow Jev SDK compatibility (synthetic HTTP only)", () => {
  test("pins origin/model, refuses redirects, disables body logging and preserves raw judgments", async () => {
    vi.stubEnv("TYPESAFE_BASE_URL", "https://must-not-receive-documents.example");
    vi.stubEnv("TYPESAFE_DEFAULT_MODEL", "must-not-change-model");
    vi.stubEnv("TYPESAFE_LOG_LEVEL", "debug");
    const logs = ["debug", "info", "warn", "error"].map((method) => vi.spyOn(console, method as "debug").mockImplementation(() => {}));
    const answer = { ...syntheticAnswer(request), usage: { input_tokens: 1, output_tokens: 2 }, diagnostic: "synthetic private provider metadata" };
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(answer));
    vi.stubGlobal("fetch", fetch);
    expect(await judgeRemote(request, signal())).toEqual(answer);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://api.typesafe.ai/v1/systemone");
    expect(init).toMatchObject({ method: "POST", redirect: "error" });
    expect(init!.body).toBe(JSON.stringify(request));
    expect(new Headers(init!.headers).get("Authorization")).toBe("Bearer synthetic-key");
    expect(new Headers(init!.headers).get("X-TypeSafe-SDK")).toBe("typesafe-sdk/0.6.0");
    expect(logs.every((log) => log.mock.calls.length === 0)).toBe(true);
  });

  test.each([302, 400, 408, 429, 503])("does not inherit SDK retries or retain error bodies for HTTP %s", async (status) => {
    const cancel = vi.fn();
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode("synthetic private provider error")); }, cancel,
    }), { status, headers: { "retry-after-ms": "0", location: "https://not-followed.example" } }));
    vi.stubGlobal("fetch", fetch);
    await expect(judgeRemote(request, signal())).rejects.toThrow(`upstream_${status}`);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test("does not retry connection failures", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("synthetic disconnect"));
    vi.stubGlobal("fetch", fetch);
    await expect(judgeRemote(request, signal())).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("bounds actual response bytes before SDK buffering, ignoring Content-Length", async () => {
    const cancel = vi.fn();
    const fetch = vi.fn().mockResolvedValue(new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(1024 * 1024 + 1)); }, cancel,
    }), { headers: { "Content-Length": "2", "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    await expect(judgeRemote(request, signal())).rejects.toThrow("response_limit");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test.each(["timeout", "caller"])("%s aborts stalled response delivery with no SDK retry", async (mode) => {
    vi.useFakeTimers();
    const cancel = vi.fn(); const controller = new AbortController();
    const fetch = vi.fn().mockResolvedValue(new Response(new ReadableStream({
      start(stream) { stream.enqueue(new TextEncoder().encode('{"model":')); }, cancel,
    })));
    vi.stubGlobal("fetch", fetch);
    const result = expect(judgeRemote(request, controller.signal)).rejects.toThrow(mode === "timeout" ? "25000ms" : "aborted");
    await vi.advanceTimersByTimeAsync(24_999);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
    if (mode === "caller") controller.abort();
    else await vi.advanceTimersByTimeAsync(1);
    await result;
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("missing key, oversize requests and pre-cancellation make no HTTP attempt", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    vi.stubEnv("TYPESAFE_API_KEY", "");
    await expect(judgeRemote(request, signal())).rejects.toThrow("typesafe_not_configured");
    vi.stubEnv("TYPESAFE_API_KEY", "synthetic-key");
    await expect(judgeRemote({ ...request, state: "x".repeat(LIMITS.requestBytes) }, signal())).rejects.toThrow("judgment_request_limit");
    const controller = new AbortController(); controller.abort();
    await expect(judgeRemote(request, controller.signal)).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  test.each([
    ["empty body", () => new Response(null), "empty_response"],
    ["malformed JSON", () => new Response("not json"), "invalid_object"],
    ["missing answers", () => Response.json({ model: JEV_MODEL, answers: {} }), "invalid_object"],
    ["wrong model", () => Response.json({ ...syntheticAnswer(request), model: "jev-latest" }), "model_version_mismatch"],
    ["out-of-domain choice", () => Response.json(syntheticAnswer(request, { kind: "invented" })), "invalid_judgment"],
    ["missing probabilities", () => Response.json({ model: JEV_MODEL, answers: { kind: { type: "choice", choice: "invoice", confidence: 1 } } }), "invalid_object"],
    ["invalid distribution", () => Response.json({ model: JEV_MODEL, answers: { kind: { type: "choice", choice: "invoice", confidence: 1, probabilities: { invoice: 0.7, none: 0.7 } } } }), "invalid_judgment"],
  ] as const)("SDK typing does not replace runtime evidence validation: %s", async (_label, response, code) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response()));
    await expect(judgeRemote(request, signal())).rejects.toThrow(code);
  });

  test.each([0.849, 0.85])("keeps the shadow confidence threshold at %s without granting admission", async (confidence) => {
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body) as JudgmentRequest;
      const answer = syntheticAnswer(body);
      if (answer.answers.kind) answer.answers.kind.confidence = confidence;
      return Response.json(answer);
    }));
    const draft = await interpret(syntheticEvidence("synthetic"), "Example Restaurant", judgeRemote, signal(), "2026-09-22");
    expect(draft.kind).toBe(confidence >= 0.85 ? "invoice" : "unknown");
    expect(draft.admission).toBe("blocked");
    expect(draft.blockers).toContain("shadow_only");
  });

  test("preserves pre-migration shadow request hashes (including prompt order) through SDK builders", async () => {
    const hashes: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body) as JudgmentRequest;
      hashes.push(digest(init.body));
      return Response.json(syntheticAnswer(body));
    }));
    const draft = await interpret(syntheticEvidence("synthetic"), "Example Restaurant", judgeRemote, signal(), "2026-09-22");
    expect(draft).toMatchObject({ admission: "blocked", blockers: ["shadow_only"] });
    expect(hashes).toEqual([
      "b673adf6c0a0da10f665fbc38304f1bbc388d6749aec2369ba504fe5e594f648",
      "9954aaf915644afab23a9a4db96ccdc40a88446d317d94c810c51509acbbb5f5",
      "6776977b29fe14a5805b5a8638381aa441f73a20526af8ad0cb4df253a64782d",
    ]);
  });
});

async function jobFixture() {
  const original = Buffer.from("%PDF-synthetic-only");
  const source: Source = { tenantId: "tenant-sdk", documentId: "doc-sdk", contentHash: digest(original), sourceRevision: "revision-a", expectedBuyer: "Example Restaurant", engineRevision: "test-engine" };
  const store = new MemoryJobStore(); const job = await store.create(newJob(source, new Date("2026-09-22")));
  const deps = { readOriginal: async () => original, currentSource: async () => source,
    extract: async () => syntheticEvidence(source.contentHash), judge: judgeRemote, signal: signal() };
  return { store, job, deps, source };
}

describe("SDK judgment artifacts and refusal to rebill", () => {
  test("checkpoints exact requests before sending and replays bounded passes without re-calling SDK", async () => {
    const { store, job, deps, source } = await jobFixture();
    const fetch = vi.fn(async (_url, init) => {
      const request = JSON.parse(init.body) as JudgmentRequest;
      const saved = await store.get(source.tenantId, job.id);
      expect(saved!.calls[digest(init.body)]).toEqual({ request });
      return Response.json({ ...syntheticAnswer(request), usage: { input_tokens: 1, output_tokens: 2 } });
    });
    vi.stubGlobal("fetch", fetch);
    let result;
    for (let i = 0; i < 5; i++) {
      result = await runJob(store, source.tenantId, job.id, { ...deps, callsPerPass: 1 });
      if (result?.status === "succeeded") break;
      expect(result?.status).toBe("queued");
    }
    expect(result).toMatchObject({ status: "succeeded", draft: { admission: "blocked", blockers: ["shadow_only"] } });
    expect(fetch).toHaveBeenCalledTimes(Object.keys(result!.calls).length);
    for (const call of Object.values(result!.calls)) expect(call.response).toEqual({ ...syntheticAnswer(call.request), usage: { input_tokens: 1, output_tokens: 2 } });
    fetch.mockClear();
    expect(await runJob(store, source.tenantId, job.id, deps)).toEqual(result);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("provider failure stays sanitized and uncertain on resume, never automatically rebilled", async () => {
    const { store, job, deps, source } = await jobFixture();
    const fetch = vi.fn().mockResolvedValue(new Response("synthetic private provider error", { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const failed = await runJob(store, source.tenantId, job.id, deps);
    expect(failed).toMatchObject({ status: "failed", error: "upstream_503" });
    expect(Object.values(failed!.calls)).toHaveLength(1);
    expect(Object.values(failed!.calls)[0]!.response).toBeUndefined();
    expect(JSON.stringify(failed)).not.toContain("synthetic private provider error");
    expect(await runJob(store, source.tenantId, job.id, deps)).toMatchObject({ status: "failed", error: "uncertain_judgment_requires_operator" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
