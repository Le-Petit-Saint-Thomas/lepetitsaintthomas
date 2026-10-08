import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { extractedInvoiceSchema, extractedLineSchema } from "../contracts";
import { syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";
import { inferWithDeepSeek } from "./provider";
import { openaiFinancialFormat } from "./openai-financial-schema";

const countedBunchInstruction = "\nCounted produce bunches (botte/bottes) use canonical piece. Preserve the bunch spelling; never infer its weight or contents.";
const partyVatInstruction = "\nIssuer-footer VAT belongs to seller; customer-box VAT belongs to buyer. Never swap them.";
const optionalPartyIdentifierInstruction = "\nClear name/role; blank taxId: null, no issue alone.";

const financialEvidenceInstruction = " For a table netAmount, quote the complete own row with its description and the full aligned column headings, retaining every amount/rate column and the explicit printed before-tax context. A detached heading/value pair does not establish row ownership. Never invent an HT label from a generic amount heading, totals or arithmetic. For quantity, cite the complete own quantity cell with its aligned printed quantity heading; keep inner package counts and sizes in separate packaging evidence. For quantityUnit and pack factors, cite their complete printed unit or packaging expression with its container/item words, separate from rate columns. Never insert ellipses or explanations into evidence or reduce packaging to an isolated 'par' count. A plain P.U./NET HT heading does not establish a price denominator: leave priceBasis null unless the source states that basis. Administrative order/delivery-reference headings with zero placeholder cells are context, not billed rows; preserve their references/dates as evidence, genuine zero-priced billed rows and any unresolved billed-role issues. Keep descriptive mass and product sizes separately in description, packaging and rawText with their source evidence. A price denominator cannot establish the billed quantity unit. Do not truncate contrary source text to make evidence pass; retain unresolved measurement or amount-role conflicts in issues.";

const pages = [{ page: 1, text: "Facture A", image: null }];
function response(status: number, content: string, finish = "stop") {
  return new Response(JSON.stringify({ model: "deepseek-v4.1-flash", choices: [{ message: { content }, finish_reason: finish }] }), { status });
}

// Resolve only local draft-7 refs. Do not overlook dangling/cyclic refs or
// siblings that draft-7 would ignore instead of treating as extra constraints.
function expandSchema(schema: Record<string, unknown>): unknown {
  const definitions = (schema.definitions ?? {}) as Record<string, unknown>;
  const expand = (value: unknown, ancestors: string[] = []): unknown => {
    if (Array.isArray(value)) return value.map((entry) => expand(entry, ancestors));
    if (!value || typeof value !== "object") return value;
    const object = value as Record<string, unknown>;
    if ("$ref" in object) {
      expect(Object.keys(object)).toEqual(["$ref"]);
      expect(object.$ref).toMatch(/^#\/definitions\/[^/]+$/);
      const name = (object.$ref as string).slice("#/definitions/".length);
      expect(Object.hasOwn(definitions, name)).toBe(true);
      expect(ancestors).not.toContain(name);
      return expand(definitions[name], [...ancestors, name]);
    }
    return Object.fromEntries(Object.entries(object).map(([key, entry]) => [key, expand(entry, ancestors)]));
  };
  return expand(Object.fromEntries(Object.entries(schema).filter(([key]) => key !== "definitions")));
}

// A singleton conjunction and an identical repeated constraint do not change
// validation. Keep every other keyword intact so weakened constraints fail.
function normalizeConjunctions(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeConjunctions);
  if (!value || typeof value !== "object") return value;
  const object = Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, normalizeConjunctions(entry)]));
  if (Array.isArray(object.allOf) && object.allOf.length === 1) {
    const clause = object.allOf[0] as Record<string, unknown>;
    if (Object.keys(object).length === 1) return clause;
    const siblings = Object.fromEntries(Object.entries(object).filter(([key]) => key !== "allOf"));
    if (clause && typeof clause === "object" && !Array.isArray(clause)
      && Object.entries(clause).every(([key, entry]) => Object.hasOwn(siblings, key) && isDeepStrictEqual(siblings[key], entry))) return siblings;
  }
  return object;
}

describe("explicit strict OpenAI financial adapter", () => {
  const options = { provider: "openai" as const, model: "gpt-6-luna" as const,
    reasoningEffort: "medium" as const, apiRegion: "global" as const, apiKey: "synthetic-key",
    documentId: "document-synthetic", openaiFinancialStructuredOutput: true as const };
  const candidate = () => ({ complete: true, processedPages: [1], invoices: [syntheticInvoice({
    nonBilledAmounts: [], lines: [syntheticLine({ nonContentMeasurements: [] })],
  })] });
  const envelope = (value: unknown) => ({ object: "response", id: "resp-synthetic-strict", model: "gpt-6-luna", status: "completed",
    output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(value) }] }] });
  it("requests the explicit strict format and returns observations unchanged", async () => {
    const requests: Request[] = []; const value = candidate();
    const result = await inferWithDeepSeek(pages, "f".repeat(64), { ...options,
      fetch: async (input, init) => { requests.push(new Request(input, init)); return Response.json(envelope(value)); } });
    expect(result).toEqual(value); expect(requests).toHaveLength(1);
    const body = await requests[0]!.json();
    expect(body.text.format).toEqual(openaiFinancialFormat); expect(body.store).toBe(false);
    expect(body.input[1].content[0].text).toContain("document-synthetic");
  });
  it.each([undefined, "Synthetic schema repair: re-inspect the source"])("embeds the strict schema and source rules in initial/recovery requests (%s)", async (reason) => {
    let body: any;
    await inferWithDeepSeek(pages, "f".repeat(64), { ...options, reason,
      fetch: async (_input, init) => { body = JSON.parse(init!.body as string); return Response.json(envelope(candidate())); } });
    const system = body.input[0].content[0].text as string;
    const schema = JSON.parse(system.split("<OUTPUT_JSON_SCHEMA>\n")[1]!.split("\n</OUTPUT_JSON_SCHEMA>")[0]!);
    expect(schema).toEqual(body.text.format.schema);
    expect(system).not.toContain("optional nonContentMeasurements");
    expect(system).not.toContain("Omit nonBilledAmounts");
    expect(system).toContain("then a newline, then only the complete own row");
    expect(system).toContain("re-enumerate every billed row");
    expect(system).toContain("actual original PDF page within its own invoice.pages");
    if (reason) expect(body.input[1].content[0].text).toContain(reason);
  });
  it("preserves a bounded malformed-field error after receiving the raw response", async () => {
    const value: any = candidate(); value.invoices[0].seller.taxId = "PRIVATE_SYNTHETIC_VALUE";
    let calls = 0;
    await expect(inferWithDeepSeek(pages, "f".repeat(64), { ...options, fetch: async () => {
      calls++; return Response.json(envelope(value));
    } })).rejects.toMatchObject({ code: "invalid_response", message: expect.stringContaining("invoices.0.seller.taxId") });
    expect(calls).toBe(1); expect(value.invoices[0].seller.taxId).toBe("PRIVATE_SYNTHETIC_VALUE");
  });
  it("does not fall back to JSON mode after a strict-schema HTTP400", async () => {
    let calls = 0;
    await expect(inferWithDeepSeek(pages, "f".repeat(64), { ...options, fetch: async () => {
      calls++; return new Response("synthetic unsupported schema", { status: 400 });
    } })).rejects.toMatchObject({ code: "network", message: "OpenAI HTTP 400" });
    expect(calls).toBe(1);
  });
  it.each([401, 402, 403, 429])("suspends HTTP%s with one request", async (status) => {
    let calls = 0;
    await expect(inferWithDeepSeek(pages, "f".repeat(64), { ...options, fetch: async () => {
      calls++; return new Response("synthetic refusal", { status });
    } })).rejects.toMatchObject({ code: "suspended" });
    expect(calls).toBe(1);
  });
  it("keeps wrong-model precedence over refusal and incomplete output", async () => {
    let calls = 0;
    await expect(inferWithDeepSeek(pages, "f".repeat(64), { ...options, fetch: async () => {
      calls++; return Response.json({ ...envelope(candidate()), model: "foreign-model", status: "incomplete",
        output: [{ type: "refusal", refusal: "synthetic" }] });
    } })).rejects.toMatchObject({ code: "invalid_response", message: "Provider model does not match the selected profile" });
    expect(calls).toBe(1);
  });
  it("keeps exact-model refusal precedence over incomplete output", async () => {
    let calls = 0;
    await expect(inferWithDeepSeek(pages, "f".repeat(64), { ...options, fetch: async () => {
      calls++; return Response.json({ ...envelope(candidate()), status: "incomplete",
        output: [{ type: "refusal", refusal: "synthetic" }] });
    } })).rejects.toMatchObject({ code: "suspended" });
    expect(calls).toBe(1);
  });
  it("retains cancellation before dispatch", async () => {
    const controller = new AbortController(); controller.abort(); let calls = 0;
    await expect(inferWithDeepSeek(pages, "f".repeat(64), { ...options, signal: controller.signal,
      fetch: async () => { calls++; return Response.json(envelope(candidate())); } })).rejects.toMatchObject({ code: "timeout" });
    expect(calls).toBe(0);
  });
  it("retains the response byte limit", async () => {
    let calls = 0;
    await expect(inferWithDeepSeek(pages, "f".repeat(64), { ...options,
      fetch: async () => { calls++; return new Response("x".repeat(350001)); } })).rejects.toMatchObject({ code: "limit" });
    expect(calls).toBe(1);
  });
  it("rejects an explicit strict option for DeepSeek before dispatch", async () => {
    let calls = 0;
    await expect(inferWithDeepSeek(pages, "f".repeat(64), { ...options, provider: "deepseek", model: "deepseek-v4.1-flash", reasoningEffort: "high",
      fetch: async () => { calls++; return response(200, "{}"); } })).rejects.toMatchObject({ code: "invalid_response" });
    expect(calls).toBe(0);
  });
});

describe("legacy whole financial request bytes", () => {
  // Frozen from the genuine adapter before adding the OpenAI-only renderer.
  it.each([
    ["openai", "gpt-6-luna", "medium", "global", "aabf8bd4422d08fc156c888326f49eb5696b5715381f51252343bad6ac075fed"],
    ["openai", "gpt-6-luna", "high", "eu", "3d98d0325a13bb8bf2c4532c4d6a42af0a8426d749ea52d6d4a728d3708bb1fb"],
    ["deepseek", "deepseek-v4.1-flash", "high", undefined, "ca0e1e9d29d2099cc60ca55f4d0e7ea4cccb94a11dc7f32585ea62474dfd49a8"],
    ["opencode-go", "gpt-6-luna", "max", undefined, "34ff159f3775770f10579ca2738d26fc05b91882c904dea7454fa442bd3c56c9"],
    ["opencode-go", "deepseek-v4.1-flash", "max", undefined, "6a2337b21c435f8806a3c42bac5bef6784121b279abdedd2891995100f33d05f"],
  ] as const)("preserves %s/%s/%s/%s without the explicit financial option", async (provider, model, reasoningEffort, apiRegion, sha256) => {
    let body = "";
    await expect(inferWithDeepSeek([{ page: 1, text: "TABLE HEADING\nITEM | QTY | AMOUNT |", image: "data:image/png;base64,AA==" }], "f".repeat(64), {
      provider, model, reasoningEffort, apiRegion, apiKey: "synthetic-key", documentId: "document-synthetic",
      fetch: async (_input, init) => { body = init!.body as string; return new Response("", { status: 403 }); },
    })).rejects.toMatchObject({ code: "suspended" });
    expect(createHash("sha256").update(body).digest("hex")).toBe(sha256);
  });
});

describe("DeepSeek adapter", () => {
  it.each(["ordinary", "canonical financial review"])("delivers a coherent quantity-null contract in the %s request", async (path) => {
    const requests: Request[] = [];
    const candidate = syntheticInvoice({ lines: [syntheticLine({ quantity: null, quantityUnit: null })] });
    const source = { id: candidate.documentId, hash: "f".repeat(64),
      origin: { kind: "upload" as const, externalId: null, connectionId: null },
      readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
    await extractInvoices(source, {
      readPdf: async () => pages, renderPage: async () => "data:image/png;base64,AA==",
      infer: (inputPages, hash, reason, signal) => inferWithDeepSeek(inputPages, hash, {
        apiKey: "synthetic-key", documentId: source.id, reason, signal,
        fetch: async (input, init) => {
          requests.push(new Request(input, init));
          return response(200, JSON.stringify({ complete: true, processedPages: [1], invoices: [candidate] }));
        },
      }),
    });
    expect(requests).toHaveLength(2);
    const [ordinary, reviewed] = await Promise.all(requests.map(request => request.json()));
    expect(reviewed.messages[1].content[0].text).toContain("Prior identities and review reasons:");
    expect(reviewed.messages[1].content).toContainEqual({ type: "image_url", image_url: { url: "data:image/png;base64,AA==" } });
    expect(reviewed.messages[0]).toEqual(ordinary.messages[0]);
    const prompt = (path === "ordinary" ? ordinary : reviewed).messages[0].content as string;
    expect.soft(prompt).toMatch(/only quantity and\/or quantityUnit is unestablished[^.]*null; no issue for that absence alone/i);
    expect.soft(prompt).toContain("Keep complete rows, IDs, evidence and printed amounts");
    expect.soft(prompt).toContain("For a table netAmount, quote the complete own row with its description and the full aligned column headings");
    expect.soft(prompt).toContain("A detached heading/value pair does not establish row ownership");
    expect.soft(prompt).toContain("Never invent an HT label from a generic amount heading, totals or arithmetic");
    expect.soft(prompt).toContain("Keep descriptive mass and product sizes separately in description, packaging and rawText");
    expect.soft(prompt).toContain("A price denominator cannot establish the billed quantity unit");
    expect.soft(prompt).toContain("Never insert ellipses or explanations into evidence");
    expect.soft(prompt).toContain("For quantity, cite the complete own quantity cell with its aligned printed quantity heading");
    expect.soft(prompt).toContain("keep inner package counts and sizes in separate packaging evidence");
    expect.soft(prompt).toContain("retain every pipe-separated cell, including empty final cells");
    expect.soft(prompt).toContain("Blank cells are absent observations, never zeros");
    expect.soft(prompt).toContain("retain both quantity-cell and unit-expression evidence");
    expect.soft(prompt).toContain("For an established quantityUnit, order packFactors from that unit");
    expect.soft(prompt).toContain("A shipping-carton count cannot convert an already billed bottle or piece count");
    expect.soft(prompt).toContain("For quantityUnit and pack factors, cite their complete printed unit or packaging expression with its container/item words");
    expect.soft(prompt).toContain("Every metric pack factor must retain the literal printed value and metric unit");
    expect.soft(prompt).toContain("A printed bottle size of 0.33 L means a piece-to-L factor of 0.33");
    expect.soft(prompt).toContain("leave priceBasis null unless the source states that basis");
    expect.soft(prompt).toContain("Administrative order/delivery-reference headings with zero placeholder cells are context, not billed rows");
    expect.soft(prompt).toContain("genuine zero-priced billed rows and any unresolved billed-role issues");
    expect.soft(prompt).toContain("Do not truncate contrary source text to make evidence pass; retain unresolved measurement or amount-role conflicts in issues");
    expect.soft(prompt).toContain("Never derive quantity/unit from prices, arithmetic, customary packaging or trusted identity");
    expect.soft(prompt).toContain("conflicting observations, uncertain measurement/conversion roles, incomplete packaging, uncertain asserted price bases, amounts/tax roles, omitted or mixed rows, acquired-item roles and party identities");
    expect.soft(prompt).toContain("additional or unclassified source uncertainty in issues, including doubt that only quantity fields are missing");
    expect.soft(prompt).toContain("Matching totals cannot resolve source uncertainty");
    expect.soft(prompt).not.toContain("Explain unresolved fields in issues.");
    expect.soft(prompt).not.toContain("Preserve genuine unreadable, missing or contradictory amounts, quantities, roles and units as unresolved.");
    expect.soft(prompt).not.toContain("If the meaning is uncertain, use null for nullable fields and explain in issues.");
    expect.soft(prompt).toContain("Except for the null-only absences above, explain unresolved fields in issues");
    expect.soft(prompt).toContain("No issue for this absence alone if purchased quantity, unit and net HT amount are clear");
    expect.soft(prompt).toContain("Never copy a recovery code or message into issues as if it were printed evidence");
    expect.soft(prompt).toContain("Counted produce bunches (botte/bottes) use canonical piece");
    expect.soft(prompt).toContain("Preserve the bunch spelling; never infer its weight or contents");
    expect.soft(prompt).toContain(partyVatInstruction.trim());
    expect.soft(prompt).toContain(optionalPartyIdentifierInstruction.trim());
  });

  it("sends a compact shared schema using the Flash Max request profile", async () => {
    let request: Request | undefined;
    await inferWithDeepSeek(pages, "synthetic-source", {
      apiKey: "test", documentId: "synthetic-document",
      fetch: async (input, init) => {
        request = new Request(input, init);
        return response(200, '{"complete":true,"processedPages":[1],"invoices":[]}');
      },
    });
    const body = await request!.json();
    const prompt = body.messages[0].content as string;
    const match = prompt.match(/<OUTPUT_JSON_SCHEMA>\n([^]*?)\n<\/OUTPUT_JSON_SCHEMA>/);
    expect(match).not.toBeNull();
    const machine = JSON.parse(match![1]!);
    expect(machine.definitions).toBeDefined();
    expect(Buffer.byteLength(match![1]!)).toBeLessThanOrEqual(8_500);
    expect(Buffer.byteLength(prompt)).toBeLessThanOrEqual(26_000);
    expect(body).toEqual({
      model: "deepseek-v4.1-flash", thinking: { type: "enabled" }, reasoning_effort: "max",
      response_format: { type: "json_object" }, max_tokens: 48_000,
      messages: [{ role: "system", content: prompt }, { role: "user", content: [
        { type: "text", text: 'Use documentId "synthetic-document" for every invoice. ' },
        { type: "text", text: "PAGE 1\nFacture A" },
      ] }],
    });
  });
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
    expect(request!.headers.get("user-agent")).toBe("lepetitsaintthomas-mercurial");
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
    const outputInvoice = extractedInvoiceSchema.omit({ clefScreening: true, invoiceScreening: true, sourceContext: true, priorPartyObservations: true, priorVisualPartyObservations: true, visualPartyObservation: true, visualPartyReviewRequested: true,
      nativeSourceV3: true, nativePartySource: true, nativePartyObservation: true, nativePartyReviewRequested: true, reviewFindings: true }).extend({
      lines: z.array(extractedLineSchema.extend({ kind: z.literal("product") })),
      charges: z.array(extractedLineSchema.extend({ kind: z.enum(["fee", "tax", "discount", "unknown"]) })),
    });
    const canonical = z.toJSONSchema(z.strictObject({
      complete: z.boolean(), processedPages: z.array(z.number().int().positive()), invoices: z.array(outputInvoice),
    }), { target: "draft-7" });
    expect(normalizeConjunctions(expandSchema(machine))).toEqual(normalizeConjunctions(canonical));
    expect(prompt).toContain("Unsupported printed unit aliases");
    expect(prompt).toContain("A separate attention/contact line is not part of buyer.name");
    expect(prompt).toContain("assign every page to at least one document in invoice.pages");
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
    const result = await inferWithDeepSeek(pages, "hash", { apiKey: "synthetic-key", model, fetch });
    expect(calls).toBe(1);
    expect(transport?.redirect).toBe("error");
    expect(url).toBe(`https://opencode.ai/zen/go/v1/${model === "gpt-6-luna" ? "responses" : "chat/completions"}`);
    const request = JSON.parse(body);
    if (model === "gpt-6-luna") {
      expect(request).toMatchObject({ model, reasoning: { effort: "max" }, max_output_tokens: 48000, text: { format: { type: "json_object" } }, stream: false });
      for (const key of ["thinking", "reasoning_effort", "temperature", "messages", "response_format", "max_tokens"]) expect(request).not.toHaveProperty(key);
    } else {
      // The historical 3dd0c8d capture predates the informational-amount schema.
      // The complete current output contract is checked above; transport fields
      // and source projection remain exact without freezing prompt byte length.
      expect(request.messages[0].content).toContain(financialEvidenceInstruction);
      expect(request.messages[0].content).toContain("parentheses alone never establish a negative billed adjustment");
      expect(request.messages[0].content).toContain("preserve this observation in nonBilledAmounts");
      expect(request.messages[0].content).toContain("keep the charge and unresolved issue");
      expect(body).toBe(JSON.stringify({ model, thinking: { type: "enabled" }, reasoning_effort: "max", response_format: { type: "json_object" }, max_tokens: 48000, messages: request.messages }));
    }
    expect(result).toEqual(value);
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("rejects wrong model for %s with one attempt", async model => {
    let calls = 0;
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ model: "foreign-private-model", choices: [{ finish_reason: "stop", message: { content: "{}" } }] })); };
    await expect(inferWithDeepSeek(pages, "hash", { apiKey: "synthetic-key", model, fetch })).rejects.toMatchObject({ code: "invalid_response", message: "Provider model does not match the selected profile" });
    expect(calls).toBe(1);
  });
});

describe("profile safety boundaries", () => {
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("keeps %s envelope/content caps and rejects raw JSON without retry", async model => {
    for (const raw of ["{bad-json", "x".repeat(350000 + 1), JSON.stringify(model === "gpt-6-luna"
      ? { object: "response", id: "resp", model, status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "x".repeat(240000 + 1) }] }] }
      : { model, choices: [{ finish_reason: "stop", message: { content: "x".repeat(240000 + 1) } }] })]) {
      let calls = 0; const extra = {};
      const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(raw); };
      await expect(inferWithDeepSeek(pages, "hash", { apiKey: "synthetic-key", model, fetch, ...extra })).rejects.toMatchObject({ code: raw === "{bad-json" ? "invalid_response" : "limit" });
      expect(calls).toBe(1);
    }
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("suspends explicit %s refusals once", async model => {
    let calls = 0; const extra = {};
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify(model === "gpt-6-luna"
      ? { object: "response", id: "resp", model, status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "refusal", refusal: "PRIVATE_RAW" }] }] }
      : { model, choices: [{ finish_reason: "stop", message: { content: null, refusal: "PRIVATE_RAW" } }] })); };
    await expect(inferWithDeepSeek(pages, "hash", { apiKey: "synthetic-key", model, fetch, ...extra })).rejects.toMatchObject({ code: "suspended" }); expect(calls).toBe(1);
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("actively cancels %s streams at stage ceiling and external abort", async model => {
    vi.useFakeTimers();
    try {
      for (const external of [false, true]) {
        let cancelled = false; let signal: AbortSignal | null | undefined; let calls = 0;
        const controller = new AbortController(); const extra = { timeoutMs: 9999999, signal: controller.signal };
        const fetch: typeof globalThis.fetch = async (_url, init) => { calls++; signal = init?.signal; return new Response(new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } })); };
        const pending = inferWithDeepSeek(pages, "hash", { apiKey: "synthetic-key", model, fetch, ...extra }).then(() => "unexpected success", error => error.code);
        await vi.advanceTimersByTimeAsync(1);
        if (external) controller.abort(); else await vi.advanceTimersByTimeAsync(180000);
        await vi.advanceTimersByTimeAsync(0);
        expect(signal?.aborted).toBe(true); expect(cancelled).toBe(true);
        expect(await pending).toBe("timeout"); expect(calls).toBe(1); expect(vi.getTimerCount()).toBe(0);
      }
    } finally { vi.useRealTimers(); }
  });
});

// Synthetic redirect rejection verifies the real adapter's request policy and lack of retry.
it("dispatches exactly once with redirect:error when transport rejects a redirect", async () => {
  let calls = 0; let redirect: RequestRedirect | undefined;
  const fetch: typeof globalThis.fetch = async (_input, init) => { calls++; redirect = init?.redirect; throw new TypeError("synthetic redirect rejected"); };
  await expect(inferWithDeepSeek(pages, "hash", { apiKey: "synthetic-key", fetch })).rejects.toMatchObject({ code: "network" });
  expect(calls).toBe(1); expect(redirect).toBe("error");
});
