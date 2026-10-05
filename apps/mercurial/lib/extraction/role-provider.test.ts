import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { inferRolesWithDeepSeek } from "./role-provider";

const pages = [{ page: 1, text: "Facture SYN-001\nFournisseur synthétique | Client synthétique\n12 rue des Tests | 8 avenue des Nuages", image: "data:image/png;base64,AA==" }];
const options = { apiKey: "synthetic-test-key", documentId: "d1", invoices: [{ id: "i1", pages: [1] }], timeoutMs: 60_000 };

describe("compact role transport", () => {
  it("sends complete literal native reading order and its image with maximum thinking effort", async () => {
    let requestBody = "";
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      requestBody = String(init.body);
      return new Response(JSON.stringify({ model: "deepseek-v4.1-flash", choices: [{ finish_reason: "stop", message: { content: "{}" } }] }), { status: 200 });
    });
    expect(await inferRolesWithDeepSeek(pages, "hash", { ...options, fetch: fetch as unknown as typeof globalThis.fetch })).toEqual({});
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(requestBody);
    expect(requestBody).not.toContain("synthetic-test-key");
    expect(body).toMatchObject({ model: "deepseek-v4.1-flash", thinking: { type: "enabled" }, reasoning_effort: "max", max_tokens: 8000 });
    expect(body).not.toHaveProperty("temperature");
    expect(body.messages[1].content.filter((part: { type: string }) => part.type === "image_url")).toHaveLength(1);
    const source = body.messages[1].content.find((part: { type: string; text?: string }) => part.type === "text" && part.text?.startsWith("NATIVE_SOURCE "));
    expect(JSON.parse(source.text.slice("NATIVE_SOURCE ".length))).toEqual({ page: 1, text: pages[0]!.text });
  });
  it.each(["", " ", "x".repeat(8193)])("rejects missing or oversized native text without truncation or a provider call", async text => {
    const fetch = vi.fn();
    await expect(inferRolesWithDeepSeek([{ ...pages[0]!, text }], "hash", { ...options, fetch }))
      .rejects.toMatchObject({ code: text.trim() ? "limit" : "invalid_response" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects a full native batch exceeding the document text budget", async () => {
    const fetch = vi.fn();
    const batch = Array.from({ length: 16 }, (_, index) => ({ ...pages[0]!, page: index + 1, text: "x".repeat(8192) }));
    await expect(inferRolesWithDeepSeek(batch, "hash", { ...options, invoices: [{ id: "i1", pages: batch.map(page => page.page) }], fetch }))
      .rejects.toMatchObject({ code: "limit" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("propagates refusal as suspension without another call", async () => {
    const fetch = vi.fn(async () => new Response("", { status: 429 }));
    await expect(inferRolesWithDeepSeek(pages, "hash", { ...options, fetch: fetch as unknown as typeof globalThis.fetch }))
      .rejects.toMatchObject({ code: "suspended" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

// Behavioral controls for the two supported transports; external fetch only is synthetic.
describe("selected profile transport", () => {
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("uses %s exactly once with redirect rejection and keeps the source projection", async model => {
    let calls = 0; let url = ""; let body = "";
    let transport: Request | undefined;
    const value = {};
    const fetch: typeof globalThis.fetch = async (input, init) => {
      calls++; url = String(input); body = String(init?.body);
      transport = new Request(input, init);
      const text = JSON.stringify(value);
      return new Response(JSON.stringify(model === "deepseek-v4.1-flash"
        ? { model, choices: [{ finish_reason: "stop", message: { content: text } }] }
        : { object: "response", id: "resp-synthetic", model, status: "completed", output: [{ type: "reasoning" }, { type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text }] }] }));
    };
    const result = await inferRolesWithDeepSeek(pages, "hash", { ...options, model, fetch });
    expect(calls).toBe(1);
    expect(transport?.redirect).toBe("error");
    expect(url).toBe(`https://opencode.ai/zen/go/v1/${model === "gpt-6-luna" ? "responses" : "chat/completions"}`);
    const request = JSON.parse(body);
    if (model === "gpt-6-luna") {
      expect(request).toMatchObject({ model, reasoning: { effort: "max" }, max_output_tokens: 8000, text: { format: { type: "json_object" } }, stream: false });
      for (const key of ["thinking", "reasoning_effort", "temperature", "messages", "response_format", "max_tokens"]) expect(request).not.toHaveProperty(key);
    } else {
      // Immutable full-body capture from BASE 3dd0c8d using this synthetic fixture.
      // Includes SYSTEM/schema, ordered source projection and image data URL.
      expect(Buffer.byteLength(body)).toBe(9400);
      expect(createHash("sha256").update(body).digest("hex")).toBe("028619675c6a8ac55d0546884880f915912aa19ab2d5a899c58abe12ee9e1a96");
      expect(body).toBe(JSON.stringify({ model, thinking: { type: "enabled" }, reasoning_effort: "max", response_format: { type: "json_object" }, max_tokens: 8000, messages: request.messages }));
    }
    expect(result).toEqual(value);
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("rejects wrong model for %s with one attempt", async model => {
    let calls = 0;
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ model: "foreign-private-model", choices: [{ finish_reason: "stop", message: { content: "{}" } }] })); };
    await expect(inferRolesWithDeepSeek(pages, "hash", { ...options, model, fetch })).rejects.toMatchObject({ code: "invalid_response", message: "Provider model does not match the selected profile" });
    expect(calls).toBe(1);
  });
});

describe("profile safety boundaries", () => {
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("keeps %s envelope/content caps and rejects raw JSON without retry", async model => {
    for (const raw of ["{bad-json", "x".repeat(48000 + 1), JSON.stringify(model === "gpt-6-luna"
      ? { object: "response", id: "resp", model, status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "x".repeat(32000 + 1) }] }] }
      : { model, choices: [{ finish_reason: "stop", message: { content: "x".repeat(32000 + 1) } }] })]) {
      let calls = 0; const extra = {};
      const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(raw); };
      await expect(inferRolesWithDeepSeek(pages, "hash", { ...options, model, fetch, ...extra })).rejects.toMatchObject({ code: raw === "{bad-json" ? "invalid_response" : "limit" });
      expect(calls).toBe(1);
    }
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("suspends explicit %s refusals once", async model => {
    let calls = 0; const extra = {};
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify(model === "gpt-6-luna"
      ? { object: "response", id: "resp", model, status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "refusal", refusal: "PRIVATE_RAW" }] }] }
      : { model, choices: [{ finish_reason: "stop", message: { content: null, refusal: "PRIVATE_RAW" } }] })); };
    await expect(inferRolesWithDeepSeek(pages, "hash", { ...options, model, fetch, ...extra })).rejects.toMatchObject({ code: "suspended" }); expect(calls).toBe(1);
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("actively cancels %s streams at stage ceiling and external abort", async model => {
    vi.useFakeTimers();
    try {
      for (const external of [false, true]) {
        let cancelled = false; let signal: AbortSignal | null | undefined; let calls = 0;
        const controller = new AbortController(); const extra = { timeoutMs: 9999999, signal: controller.signal };
        const fetch: typeof globalThis.fetch = async (_url, init) => { calls++; signal = init?.signal; return new Response(new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } })); };
        const pending = inferRolesWithDeepSeek(pages, "hash", { ...options, model, fetch, ...extra }).then(() => "unexpected success", error => error.code);
        await vi.advanceTimersByTimeAsync(1);
        if (external) controller.abort(); else await vi.advanceTimersByTimeAsync(60000);
        await vi.advanceTimersByTimeAsync(0);
        expect(signal?.aborted).toBe(true); expect(cancelled).toBe(true);
        expect(await pending).toBe("timeout"); expect(calls).toBe(1); expect(vi.getTimerCount()).toBe(0);
      }
    } finally { vi.useRealTimers(); }
  });
});

 it("reports role usage without changing dispatch, result, request or refusal behavior", async () => {
  const bodies: string[] = []; const events: unknown[] = []; let dispatches = 0;
  const fetch: typeof globalThis.fetch = async (_input, init) => { dispatches++; bodies.push(String(init?.body)); return new Response(JSON.stringify({ model: "deepseek-v4.1-flash", usage: { prompt_tokens: 8, completion_tokens: 5 }, choices: [{ finish_reason: "stop", message: { content: "{}" } }] })); };
  const plain = await inferRolesWithDeepSeek(pages, "source", { ...options, fetch });
  const observed = await inferRolesWithDeepSeek(pages, "source", { ...options, fetch, onProviderDiagnostic: event => { events.push(event); throw new Error("PRIVATE_CALLBACK"); } });
  expect(observed).toEqual(plain); expect(bodies[1]).toBe(bodies[0]); expect(dispatches).toBe(2);
  expect(events).toHaveLength(2);
  expect(events[0]).toMatchObject({ stage: "role", phase: "start", outcome: "dispatched", usage: null });
  expect(events[1]).toMatchObject({ stage: "role", phase: "settle", outcome: "success", usage: { inputTokens: 8, outputTokens: 5, reasoningTokens: null } });
 });

// Synthetic redirect rejection verifies the real adapter's request policy and lack of retry.
it("dispatches exactly once with redirect:error when transport rejects a redirect", async () => {
  let calls = 0; let redirect: RequestRedirect | undefined;
  const fetch: typeof globalThis.fetch = async (_input, init) => { calls++; redirect = init?.redirect; throw new TypeError("synthetic redirect rejected"); };
  await expect(inferRolesWithDeepSeek(pages, "hash", { ...options, fetch })).rejects.toMatchObject({ code: "network" });
  expect(calls).toBe(1); expect(redirect).toBe("error");
});
