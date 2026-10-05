import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { nativePartySelectionSchema, type NativePartyCatalog, type NativePartySelection } from "../contracts";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { inferNativePartySelection } from "./native-party-provider";
import { readPdf, type PdfPage } from "./pdf";

const bytes = syntheticPdf(["Fournisseur synthese", "8 rue Exemple", "", "", "Restaurant exemple", "9 rue Exemple",
  "", "", "Facture TEST-001", "Date facture : 01/09/2026"]);
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
const sourceHash = hash(bytes);
const png = Buffer.from("synthetic page image");
const image = `data:image/png;base64,${png.toString("base64")}`;
let page: PdfPage;
let catalog: NativePartyCatalog;
const options = { apiKey: "synthetic-key", documentId: "document-a", invoiceId: "invoice-a", observedNumber: "TEST-001" };

function choice(): NativePartySelection {
  const [issuer, buyer, frame] = catalog.regions.map(region => region.id);
  return { assignments: [{ regionId: issuer!, role: "legal_issuer" }, { regionId: buyer!, role: "billing" },
    { regionId: frame!, role: "invoice_metadata" }], billingRegionId: buyer!, issuerLegalRegionIds: [issuer!],
    invoiceAnchorRegionIds: [frame!], judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer",
      nativeRemainder: "accounted", imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" },
    conflicts: [], issues: [] };
}
const envelope = (value: unknown = { complete: true, selection: choice() }, finish = "stop", model = "deepseek-v4.1-flash") =>
  JSON.stringify({ model, choices: [{ finish_reason: finish, message: { content: typeof value === "string" ? value : JSON.stringify(value) } }] });
beforeAll(async () => {
  page = { ...(await readPdf(bytes))[0]!, image };
  catalog = buildNativePartyCatalog(page, sourceHash)!;
});

async function sentResponseContract() {
  let body = "";
  await inferNativePartySelection(page, catalog, { ...options, fetch: async (_input, init) => {
    body = String(init?.body);
    return new Response(envelope());
  } });
  const system = JSON.parse(body).messages[0].content as string;
  const contract = system.match(/<OUTPUT_JSON_SCHEMA>([^]*?)<\/OUTPUT_JSON_SCHEMA>/);
  expect(contract).not.toBeNull();
  return JSON.parse(contract![1]!);
}

describe("native party provider", () => {
  it("defines the issuer-relation referent in the emitted contract without changing accepted JSON shape", async () => {
    const contract = await sentResponseContract();
    const relation = contract.properties.selection.properties.judgments.properties.legalIssuerRelation;
    expect(relation.enum).toEqual(["same_issuer", "different_party", "unknown", "conflicting"]);
    expect(relation.description).toEqual(expect.stringMatching(/same invoice seller/i));
    expect(relation.description).toMatch(/not.*seller.*billed buyer/i);
    expect(relation.description).toMatch(/sole unambiguous complete legal footer.*same_issuer/i);
    const withoutDescriptions = JSON.parse(JSON.stringify(contract, (key, value) => key === "description" ? undefined : value));
    expect(withoutDescriptions).toEqual(z.toJSONSchema(z.strictObject({ complete: z.boolean(), selection: nativePartySelectionSchema }), { target: "draft-7" }));
  });

  it("defines unresolved role problems and the labelled-contact exception on the emitted conflict and issue fields", async () => {
    const fields = (await sentResponseContract()).properties.selection.properties;
    for (const field of [fields.conflicts, fields.issues]) {
      expect(field.description).toEqual(expect.stringMatching(/unresolved actual role\/source/i));
      expect(field.description).toMatch(/explicitly labelled attention\/contact line is allowed/i);
      expect(field.description).toMatch(/unmarked coaddressees.*competing recipients/i);
    }
    expect(fields.conflicts.description).toMatch(/presence alone is not a conflict/i);
    expect(fields.issues.description).toMatch(/not by itself an issue/i);
    expect(fields.issues.description).toMatch(/empty array when no unresolved problem remains/i);
  });

  it("sends the entire compact catalog and full image with Max thinking, then binds server hashes", async () => {
    let body = ""; let url = "";
    const raw = envelope();
    const fetch: typeof globalThis.fetch = async (input, init) => { url = String(input); body = String(init?.body); return new Response(raw); };
    const observed = await inferNativePartySelection(page, catalog, { ...options, fetch,
      trustedIdentity: { buyerNames: ["DO_NOT_LEAK"] }, previousParties: "DO_NOT_LEAK" } as typeof options);
    const request = JSON.parse(body);
    expect(url).toBe("https://opencode.ai/zen/go/v1/chat/completions");
    expect(request).toMatchObject({ model: "deepseek-v4.1-flash", thinking: { type: "enabled" }, reasoning_effort: "max",
      max_tokens: 24_000, response_format: { type: "json_object" } });
    expect(request).not.toHaveProperty("temperature");
    expect(body).not.toContain("DO_NOT_LEAK");
    expect(request.messages[1].content[1]).toEqual({ type: "image_url", image_url: { url: image } });
    expect(request.messages[0].content).toContain("Decorative raster branding that adds no new party, legal identity or invoice-role information");
    expect(request.messages[0].content).toContain("relevant_text or unknown");
    const projection = JSON.parse(request.messages[1].content[0].text).catalog;
    expect(projection.regions.map((region: { id: string }) => region.id)).toEqual(catalog.regions.map(region => region.id));
    expect(projection.baselineRows).toHaveLength(catalog.baselineRows.length);
    expect(projection).not.toHaveProperty("nativeLayout");
    expect(projection.catalogHash).toBe(catalog.catalogHash);
    expect(observed).toMatchObject({ sourceHash, catalogHash: catalog.catalogHash, imageHash: hash(png),
      requestHash: hash(body), responseHash: hash(raw), documentId: "document-a", invoiceId: "invoice-a", page: 1,
      selection: choice() });
  });

  it("accepts canonical font ordering while binding the unchanged source page", async () => {
    const reordered = structuredClone(page);
    reordered.nativeLayout!.fonts.push({ name: "Unused-F0", ascent: 0.8, descent: -0.2, vertical: false });
    const rebuilt = buildNativePartyCatalog(reordered, sourceHash)!;
    const observed = await inferNativePartySelection(reordered, rebuilt, { ...options,
      fetch: async () => new Response(envelope()) });
    expect(observed.catalogHash).toBe(rebuilt.catalogHash);
  });

  const invalidCases: Array<[string, () => unknown, string, string?, string?]> = [
    ["unknown schema key", () => ({ complete: true, selection: { ...choice(), seller: "forged" } }), "invalid_response"],
    ["missing region", () => ({ complete: true, selection: { ...choice(), assignments: choice().assignments.slice(1) } }), "invalid_response"],
    ["foreign region", () => ({ complete: true, selection: { ...choice(), billingRegionId: "foreign" } }), "invalid_response"],
    ["truncated completion", () => ({ complete: true, selection: choice() }), "incomplete", "length"],
    ["malformed content", () => "{not-json", "invalid_response"],
    ["wrong model", () => ({ complete: true, selection: choice() }), "invalid_response", "stop", "different-model"],
  ];
  it.each(invalidCases)("rejects %s without repairing the response", async (_name, value, code, finish = "stop", model = "deepseek-v4.1-flash") => {
    await expect(inferNativePartySelection(page, catalog, { ...options, fetch: async () => new Response(envelope(value(), finish, model)) }))
      .rejects.toMatchObject({ code });
  });

  it.each([[401, "suspended"], [429, "suspended"], [500, "network"]] as const)("classifies HTTP %i as %s", async (status, code) => {
    await expect(inferNativePartySelection(page, catalog, { ...options,
      fetch: async () => new Response("", { status }) })).rejects.toMatchObject({ code });
  });

  it("rejects a stale source layout and an exhausted deadline before transport", async () => {
    const fetch = vi.fn(async () => new Response(envelope()));
    await expect(inferNativePartySelection({ ...page, text: "changed" }, catalog, { ...options, fetch }))
      .rejects.toMatchObject({ code: "invalid_response" });
    await expect(inferNativePartySelection(page, catalog, { ...options, fetch, timeoutMs: 0 }))
      .rejects.toMatchObject({ code: "timeout" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("bounds streamed provider bytes and aborts on caller cancellation", async () => {
    await expect(inferNativePartySelection(page, catalog, { ...options,
      fetch: async () => new Response("x".repeat(350_001)) })).rejects.toMatchObject({ code: "limit" });
    const controller = new AbortController();
    const pending = inferNativePartySelection(page, catalog, { ...options, signal: controller.signal,
      fetch: async (_input, init) => new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true })) });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "timeout" });
  });
});

// Behavioral controls for the two supported transports; external fetch only is synthetic.
describe("selected profile transport", () => {
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("uses %s exactly once and keeps the source projection", async model => {
    let calls = 0; let url = ""; let body = "";
    const value = { complete: false, selection: choice() };
    const fetch: typeof globalThis.fetch = async (input, init) => {
      calls++; url = String(input); body = String(init?.body);
      const text = JSON.stringify(value);
      return new Response(JSON.stringify(model === "deepseek-v4.1-flash"
        ? { model, choices: [{ finish_reason: "stop", message: { content: text } }] }
        : { object: "response", id: "resp-synthetic", model, status: "completed", output: [{ type: "reasoning" }, { type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text }] }] }));
    };
    const result = await inferNativePartySelection(page, catalog, { ...options, model, fetch });
    expect(calls).toBe(1);
    expect(url).toBe(`https://opencode.ai/zen/go/v1/${model === "gpt-6-luna" ? "responses" : "chat/completions"}`);
    const request = JSON.parse(body);
    if (model === "gpt-6-luna") {
      expect(request).toMatchObject({ model, reasoning: { effort: "max" }, max_output_tokens: 24000, text: { format: { type: "json_object" } }, stream: false });
      for (const key of ["thinking", "reasoning_effort", "temperature", "messages", "response_format", "max_tokens"]) expect(request).not.toHaveProperty(key);
    } else {
      // Immutable full-body capture from BASE 3dd0c8d using this synthetic fixture.
      // Includes SYSTEM/schema, ordered source projection and image data URL.
      expect(Buffer.byteLength(body)).toBe(9741);
      expect(hash(body)).toBe("d12b59b44982fd1f1531d6eb8b0e2554aa724292abdd0fc944ef42a71e9147c3");
      expect(body).toBe(JSON.stringify({ model, thinking: { type: "enabled" }, reasoning_effort: "max", response_format: { type: "json_object" }, max_tokens: 24000, messages: request.messages }));
    }
    const observed = Array.isArray(result) ? result[0] : result; expect(observed).toMatchObject({ model, complete: false });
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("rejects wrong model for %s with one attempt", async model => {
    let calls = 0;
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ model: "foreign-private-model", choices: [{ finish_reason: "stop", message: { content: "{}" } }] })); };
    await expect(inferNativePartySelection(page, catalog, { ...options, model, fetch })).rejects.toMatchObject({ code: "invalid_response", message: "Provider model does not match the selected profile" });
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
      await expect(inferNativePartySelection(page, catalog, { ...options, model, fetch, ...extra })).rejects.toMatchObject({ code: raw === "{bad-json" ? "invalid_response" : "limit" });
      expect(calls).toBe(1);
    }
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("suspends explicit %s refusals once", async model => {
    let calls = 0; const extra = {};
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify(model === "gpt-6-luna"
      ? { object: "response", id: "resp", model, status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "refusal", refusal: "PRIVATE_RAW" }] }] }
      : { model, choices: [{ finish_reason: "stop", message: { content: null, refusal: "PRIVATE_RAW" } }] })); };
    await expect(inferNativePartySelection(page, catalog, { ...options, model, fetch, ...extra })).rejects.toMatchObject({ code: "suspended" }); expect(calls).toBe(1);
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("actively cancels %s streams at stage ceiling and external abort", async model => {
    vi.useFakeTimers();
    try {
      for (const external of [false, true]) {
        let cancelled = false; let signal: AbortSignal | null | undefined; let calls = 0;
        const controller = new AbortController(); const extra = { timeoutMs: 9999999, signal: controller.signal };
        const fetch: typeof globalThis.fetch = async (_url, init) => { calls++; signal = init?.signal; return new Response(new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } })); };
        const pending = inferNativePartySelection(page, catalog, { ...options, model, fetch, ...extra }).then(() => "unexpected success", error => error.code);
        await vi.advanceTimersByTimeAsync(1);
        if (external) controller.abort(); else await vi.advanceTimersByTimeAsync(120000);
        await vi.advanceTimersByTimeAsync(0);
        expect(signal?.aborted).toBe(true); expect(cancelled).toBe(true);
        expect(await pending).toBe("timeout"); expect(calls).toBe(1); expect(vi.getTimerCount()).toBe(0);
      }
    } finally { vi.useRealTimers(); }
  });
});

 it("delivers bounded native-party diagnostics without changing observations or request bytes", async () => {
  vi.useFakeTimers();
  const bodies: string[] = []; const events: unknown[] = []; let dispatches = 0;
  const fetch: typeof globalThis.fetch = async (_input, init) => { dispatches++; bodies.push(String(init?.body)); return new Response(envelope()); };
  const plain = await inferNativePartySelection(page, catalog, { ...options, fetch });
  const observed = await inferNativePartySelection(page, catalog, { ...options, fetch, onProviderDiagnostic: event => { events.push(event); throw new Error("PRIVATE_DIAGNOSTIC_CALLBACK"); } });
  expect(observed).toEqual(plain); expect(bodies[1]).toBe(bodies[0]); expect(dispatches).toBe(2);
  expect(events).toHaveLength(2);
  expect(events[0]).toMatchObject({ stage: "native-party", phase: "start", outcome: "dispatched", usage: null });
  expect(events[1]).toMatchObject({ stage: "native-party", phase: "settle", outcome: "success", httpStatus: 200, finishCategory: "stop" });
  expect(JSON.stringify(events)).not.toContain("PRIVATE_DIAGNOSTIC_CALLBACK");
  const rejected: unknown[] = [];
  await expect(inferNativePartySelection(page, catalog, { ...options, fetch: async () => new Response(JSON.stringify({ ...JSON.parse(envelope({ complete: true })), usage: { prompt_tokens: 11, completion_tokens: 7, completion_tokens_details: { reasoning_tokens: 4 } } })), onProviderDiagnostic: event => rejected.push(event) })).rejects.toMatchObject({ code: "invalid_response" });
  expect(rejected[1]).toMatchObject({ outcome: "invalid_response", httpStatus: 200, finishCategory: "stop", usage: { inputTokens: 11, outputTokens: 7, reasoningTokens: 4 } });
  vi.useRealTimers();
 });

// Synthetic redirect rejection verifies the real adapter's request policy and lack of retry.
it("dispatches exactly once with redirect:error when transport rejects a redirect", async () => {
  let calls = 0; let redirect: RequestRedirect | undefined;
  const fetch: typeof globalThis.fetch = async (_input, init) => { calls++; redirect = init?.redirect; throw new TypeError("synthetic redirect rejected"); };
  await expect(inferNativePartySelection(page, catalog, { ...options, fetch })).rejects.toMatchObject({ code: "network" });
  expect(calls).toBe(1); expect(redirect).toBe("error");
});
