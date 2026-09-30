import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { extractedInvoiceSchema, extractedLineSchema } from "../contracts";
import { inferWithDeepSeek } from "./provider";

const pages = [{ page: 1, text: "Facture A", image: null }];
function response(status: number, content: string, finish = "stop") {
  return new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }] }), { status });
}

describe("DeepSeek adapter", () => {
  it("rejects truncated completion instead of parsing a plausible partial JSON", async () => {
    await expect(inferWithDeepSeek(pages, "hash", { apiKey: "test", fetch: async () => response(200, '{"complete":true}', "length") }))
      .rejects.toMatchObject({ code: "incomplete" });
  });
  it("rejects invalid JSON", async () => {
    await expect(inferWithDeepSeek(pages, "hash", { apiKey: "test", fetch: async () => response(200, "not-json") }))
      .rejects.toMatchObject({ code: "invalid_response" });
  });
  it.each([[429, "suspended"], [403, "suspended"], [503, "network"]] as const)("classifies HTTP %i as %s", async (status, code) => {
    await expect(inferWithDeepSeek(pages, "hash", { apiKey: "test", fetch: async () => new Response("error", { status }) }))
      .rejects.toMatchObject({ code });
  });
  it("reports a timed-out provider request as retryable", async () => {
    const never: typeof fetch = async (_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
    await expect(inferWithDeepSeek(pages, "hash", { apiKey: "test", fetch: never, timeoutMs: 5 }))
      .rejects.toMatchObject({ code: "timeout", retry: "later" });
  });
  it("cancels provider fetch when the caller aborts", async () => {
    vi.useFakeTimers();
    try {
      const caller = new AbortController();
      let requestSignal: AbortSignal | undefined;
      const never: typeof fetch = async (_input, init) => new Promise((_resolve, reject) => {
        requestSignal = init?.signal ?? undefined;
        requestSignal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
      const work = inferWithDeepSeek(pages, "hash", { apiKey: "test", fetch: never, signal: caller.signal, timeoutMs: 50 });
      const outcome = work.then(() => "success", (error: { code?: string }) => error.code);
      caller.abort();
      await vi.advanceTimersByTimeAsync(1);
      const immediatelyAborted = requestSignal?.aborted;
      await vi.advanceTimersByTimeAsync(50);
      expect(immediatelyAborted).toBe(true);
      expect(await outcome).toBe("timeout");
    } finally { vi.useRealTimers(); }
  });
  it("accepts a short PDF response that needs more than two minutes for maximum effort", async () => {
    vi.useFakeTimers();
    try {
      const delayed: typeof fetch = async (_input, init) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(response(200, '{"complete":true}')), 150_000);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new DOMException("aborted", "AbortError"));
        }, { once: true });
      });
      const outcome = inferWithDeepSeek(pages, "hash", { apiKey: "test", fetch: delayed })
        .then((value) => ({ value }), (error: { code: string }) => ({ error: error.code }));
      await vi.advanceTimersByTimeAsync(150_000);
      expect(await outcome).toEqual({ value: { complete: true } });
    } finally {
      vi.useRealTimers();
    }
  });
  it.each([1, 6])("bounds a stalled %i-page PDF request to three minutes", async (pageCount) => {
    vi.useFakeTimers();
    try {
      const never: typeof fetch = async (_input, init) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
      const pending = inferWithDeepSeek(Array.from({ length: pageCount }, (_, index) => ({ page: index + 1, text: "", image: null })),
        "hash", { apiKey: "test", fetch: never });
      const rejected = vi.fn();
      void pending.catch(rejected);
      await vi.advanceTimersByTimeAsync(150_000);
      expect(rejected).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(30_000);
      await expect(pending).rejects.toMatchObject({ code: "timeout" });
    } finally {
      vi.useRealTimers();
    }
  });
  it("cancels a streaming provider response before reading unbounded bytes", async () => {
    let emitted = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) { emitted++; controller.enqueue(new Uint8Array(16 * 1024)); },
      cancel() { cancelled = true; },
    });
    await expect(inferWithDeepSeek(pages, "hash", { apiKey: "test", fetch: async () => new Response(stream) }))
      .rejects.toMatchObject({ code: "limit" });
    expect(cancelled).toBe(true);
    expect(emitted).toBeLessThan(40);
  });
  it("sends image content with maximum thinking effort and an application identity", async () => {
    let request: Request | undefined;
    await inferWithDeepSeek([{ page: 1, text: "", image: "data:image/png;base64,AA==" }], "hash", {
      apiKey: "test", fetch: async (input, init) => { request = new Request(input, init); return response(200, '{"complete":true,"processedPages":[1],"invoices":[]}'); },
    });
    const body = await request!.json();
    expect(body.model).toBe("deepseek-v4.1-flash");
    expect(body.thinking).toEqual({ type: "enabled" });
    expect(body.reasoning_effort).toBe("max");
    expect(body).not.toHaveProperty("temperature");
    expect(body.max_tokens).toBe(48_000);
    expect(body.messages[1].content[2].type).toBe("image_url");
    expect(request!.headers.get("user-agent")).toBe("mercurial-invoice-app/2.0-development");
    expect(request!.headers.get("x-opencode-session")).toBe("mercurial-hash");
  });
  it("passes only the caller's trusted restaurant identity as separate classification context", async () => {
    let request: Request | undefined;
    await inferWithDeepSeek(pages, "hash", {
      apiKey: "test", trustedIdentity: { buyerNames: ["Restaurant synthétique"], buyerTaxIds: ["FR000001"] },
      fetch: async (input, init) => { request = new Request(input, init); return response(200, '{}'); },
    });
    const body = await request!.json();
    const context = body.messages[1].content.find((item: { type: string; text?: string }) =>
      item.type === "text" && item.text?.startsWith("TRUSTED_RESTAURANT_IDENTITY\n"));
    expect(context).toBeDefined();
    expect(JSON.parse(context.text.split("\n")[1])).toEqual({
      buyerNames: ["Restaurant synthétique"], buyerTaxIds: ["FR000001"],
    });
  });
  it("supplies the exact machine-readable output contract including nullable parties and unit enums", async () => {
    let request: Request | undefined;
    await inferWithDeepSeek(pages, "hash", {
      apiKey: "test", fetch: async (input, init) => { request = new Request(input, init); return response(200, '{}'); },
    });
    const body = await request!.json();
    const prompt = body.messages[0].content as string;
    const match = prompt.match(/<OUTPUT_JSON_SCHEMA>\n([^]*?)\n<\/OUTPUT_JSON_SCHEMA>/);
    expect(match).not.toBeNull();
    const machine = JSON.parse(match![1]!) as Record<string, unknown>;
    const outputInvoice = extractedInvoiceSchema.omit({ sourceContext: true, priorPartyObservations: true, visualPartyObservation: true, visualPartyReviewRequested: true,
      nativePartySource: true, nativePartyObservation: true, nativePartyReviewRequested: true, reviewFindings: true }).extend({
      lines: z.array(extractedLineSchema.extend({ kind: z.literal("product") })),
      charges: z.array(extractedLineSchema.extend({ kind: z.enum(["fee", "tax", "discount", "unknown"]) })),
    });
    const canonical = z.toJSONSchema(z.strictObject({
      complete: z.boolean(), processedPages: z.array(z.number().int().positive()), invoices: z.array(outputInvoice),
    }), { target: "draft-7" });
    expect(machine).toEqual(canonical);
    expect(prompt).toContain("Unsupported printed unit aliases");
    expect(prompt).toContain("A separate attention/contact line is not part of buyer.name");
    expect(prompt).toContain("assign every page to at least one document in invoice.pages");
  });
});
