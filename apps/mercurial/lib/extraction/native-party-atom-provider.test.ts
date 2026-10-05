import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { nativePartyObservationMercurialSchema, type NativePartyCatalog, type NativePartySelectionMercurial } from "../contracts";
import { nativePartyPdf } from "../testing/native-party-pdf";
import { nativePartyAtoms } from "./native-party-atoms";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { inferNativePartyAtomSelection } from "./native-party-atom-provider";
import { readPdf, type PdfPage } from "./pdf";
const bytes = nativePartyPdf();
const hash = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");
const sourceHash = hash(bytes);
const png = Buffer.from("synthetic full image");
const image = `data:image/png;base64,${png.toString("base64")}`;
const options = { apiKey: "synthetic-secret", documentId: "document-a", invoiceId: "invoice-a" };
let page: PdfPage; let catalog: NativePartyCatalog;
beforeAll(async () => { page = { ...(await readPdf(bytes))[0]!, image }; catalog = buildNativePartyCatalog(page, sourceHash)!; });
function selection(): NativePartySelectionMercurial {
  const atoms = nativePartyAtoms(catalog)!;
  const buyer = catalog.regions.find(r => r.rows.some(row => row.text === "Facture a :"))!.id;
  const header = catalog.baselineRows.find(r => r.text.startsWith("Designation"))!.id;
  const body = catalog.baselineRows.filter(r => /Farine exemple|Pommes exemple/.test(r.text)).map(r => r.id);
  const totals = catalog.baselineRows.filter(r => r.text.startsWith("Total HT")).map(r => r.id);
  const assignments = atoms.map(a => ({ atomId: a.atomId, role: a.parentRegionId === buyer ? "billing"
    : /^(?:Facture |Date facture)/.test(a.text) ? "invoice_metadata"
    : /^(?:FOURNISSEUR|12 rue|75002)/.test(a.text) ? "issuer_header"
    : /^(?:SARL|TVA :)/.test(a.text) ? "legal_issuer"
    : a.baselineId === header || body.includes(a.baselineId) ? "merchandise"
    : totals.includes(a.baselineId) ? "totals" : "administrative" } as NativePartySelectionMercurial["assignments"][number]));
  const ids = (role: string) => assignments.filter(a => a.role === role).map(a => a.atomId);
  return { version: 2, assignments, billingRegionId: buyer, issuerNameAddressAtomIds: ids("issuer_header"),
    issuerLegalAtomIds: ids("legal_issuer"), invoiceAnchorAtomIds: ids("invoice_metadata"),
    table: { headerBaselineId: header, bodyBaselineIds: body, totalsBaselineIds: totals },
    judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted", imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
}
const envelope = (v: unknown = { complete: true, selection: selection() }, finish = "stop", model = "deepseek-v4.1-flash") =>
  JSON.stringify({ model, choices: [{ finish_reason: finish, message: { content: typeof v === "string" ? v : JSON.stringify(v) } }] });
const reply = (s: NativePartySelectionMercurial) => ({ complete: true, selection: s });
describe("source-only native atom provider", () => {
  it("sends full source atoms, parent/baseline/residual context and image without interpretation or runtime extras", async () => {
    let body = ""; let url = ""; let headers: HeadersInit | undefined;
    const raw = envelope();
    const observed = await inferNativePartyAtomSelection(page, catalog, { ...options,
      observedNumber: "SENTINEL_NUMBER", observedDate: "SENTINEL_DATE", seller: "SENTINEL_SELLER", buyer: "SENTINEL_BUYER",
      trustedIdentity: { buyerNames: ["SENTINEL_CONFIG"] }, priorRoles: "SENTINEL_PRIOR", runtimeExtra: "SENTINEL_RUNTIME",
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => { url = String(input); body = String(init?.body); headers = init?.headers; return new Response(raw); },
    } as typeof options).catch(() => undefined);
    const request = JSON.parse(body); const sent = JSON.parse(request.messages[1].content[0].text);
    expect(sent).toMatchObject({ version: 2, documentId: "document-a", invoiceId: "invoice-a", page: 1, sourceHash });
    expect(Object.keys(sent).sort()).toEqual(["catalog", "documentId", "invoiceId", "page", "sourceHash", "version"]);
    expect(body).not.toContain("SENTINEL_"); expect(body).not.toContain("synthetic-secret");
    expect(url).toBe("https://opencode.ai/zen/go/v1/chat/completions");
    expect(request).toMatchObject({ model: "deepseek-v4.1-flash", thinking: { type: "enabled" }, reasoning_effort: "max", max_tokens: 24_000, response_format: { type: "json_object" } });
    expect(request).not.toHaveProperty("temperature");
    expect(new Headers(headers).get("x-opencode-session")).toBe(`mercurial-${sourceHash}`);
    expect(new Headers(headers).get("user-agent")).toBe("lepetitsaintthomas-mercurial");
    expect(request.messages[1].content[1]).toEqual({ type: "image_url", image_url: { url: image } });
    const projection = sent.catalog;
    expect(projection.catalogHash).toBe(catalog.catalogHash);
    expect(projection.atoms).toEqual(catalog.regions.flatMap(r => r.rows.map(row => ({ atomId: row.id, parentRegionId: r.id,
      baselineId: catalog.baselineRows.find(b => b.fragments.some(f => f.regionId === r.id && f.text === row.text && f.itemIds.join(",") === row.itemIds.join(",")))!.id,
      text: row.text, itemIds: row.itemIds, bounds: row.bounds }))));
    expect(projection.regions).toEqual(catalog.regions.map(r => ({ id: r.id, bounds: r.bounds, atomIds: r.rows.map(row => row.id) })));
    expect(projection.baselineRows).toEqual(catalog.baselineRows);
    expect(projection.residual).toEqual(catalog.nativeLayout.items.filter(i => catalog.residualItemIds.includes(i.id)));
    expect([...projection.atoms.map((a: { text: string }) => a.text), ...projection.residual.map((i: { str: string }) => i.str)]).toContain("Page 1/1");
    const frame = projection.atoms.find((a: { text: string }) => a.text === "Facture SYN-2026-001");
    expect(projection.atoms.filter((a: { parentRegionId: string }) => a.parentRegionId === frame.parentRegionId).map((a: { text: string }) => a.text))
      .toEqual(expect.arrayContaining(["FOURNISSEUR SYNTHETIQUE DES CHAMPS", "Designation"]));
    expect(nativePartyObservationMercurialSchema.parse(observed)).toMatchObject({ version: 2, sourceHash, catalogHash: catalog.catalogHash,
      imageHash: hash(png), requestHash: hash(body), responseHash: hash(raw), documentId: "document-a", invoiceId: "invoice-a", page: 1, selection: selection() });
  });
  const cases: Array<[string, () => unknown, string, string?, string?]> = [
    ["extra response key", () => ({ ...reply(selection()), observedNumber: "secret" }), "invalid_response"],
    ["extra selection key", () => reply({ ...selection(), buyer: "secret" } as NativePartySelectionMercurial), "invalid_response"],
    ["legacy selection", () => ({ complete: true, selection: { assignments: [] } }), "invalid_response"],
    ["missing atom", () => { const s = selection(); s.assignments.shift(); return reply(s); }, "invalid_response"],
    ["foreign atom", () => { const s = selection(); s.assignments[0]!.atomId = "foreign"; return reply(s); }, "invalid_response"],
    ["duplicate atom", () => { const s = selection(); s.assignments.push(s.assignments[0]!); return reply(s); }, "invalid_response"],
    ["partial billing parent", () => { const s = selection(); s.assignments.find(a => a.role === "billing")!.role = "administrative"; return reply(s); }, "invalid_response"],
    ["foreign parent", () => reply({ ...selection(), billingRegionId: "foreign" }), "invalid_response"],
    ["wrong selected role", () => { const s = selection(); s.assignments.find(a => a.atomId === s.issuerLegalAtomIds[0])!.role = "contact"; return reply(s); }, "invalid_response"],
    ["foreign baseline", () => { const s = selection(); s.table.headerBaselineId = "foreign"; return reply(s); }, "invalid_response"],
    ["truncated", () => reply(selection()), "incomplete", "length"],
    ["incomplete invalid selection", () => ({ complete: false, selection: { ...selection(), billingRegionId: "foreign" } }), "invalid_response"],
    ["filtered", () => reply(selection()), "incomplete", "content_filter"],
    ["malformed content", () => "{not-json", "invalid_response"],
    ["model mismatch", () => reply(selection()), "invalid_response", "stop", "wrong-model"],
  ];
  it.each(cases)("rejects %s with one request and a safe error", async (_name, value, code, finish = "stop", model = "deepseek-v4.1-flash") => {
    let calls = 0;
    const failure = await inferNativePartyAtomSelection(page, catalog, { ...options, fetch: async () => { calls++; return new Response(envelope(value(), finish, model)); } }).catch(e => e);
    expect(failure).toMatchObject({ code }); expect(calls).toBe(1);
    expect(JSON.stringify(failure)).not.toContain("synthetic-secret"); expect(JSON.stringify(failure)).not.toContain("FOURNISSEUR");
  });
  it.each([[401, "suspended"], [403, "suspended"], [429, "suspended"], [500, "network"]] as const)("classifies HTTP %i without retry", async (status, code) => {
    let calls = 0;
    await expect(inferNativePartyAtomSelection(page, catalog, { ...options, fetch: async () => { calls++; return new Response("private provider refusal", { status }); } })).rejects.toMatchObject({ code });
    expect(calls).toBe(1);
  });
  it("rejects source drift, invalid locators, invalid PNG and expired/pre-aborted budgets before transport", async () => {
    const fetch = vi.fn(async () => new Response(envelope()));
    for (const change of [{ documentId: "" }, { invoiceId: "" }, { timeoutMs: 0 }, { timeoutMs: NaN }, { signal: AbortSignal.abort() }])
      await expect(inferNativePartyAtomSelection(page, catalog, { ...options, ...change, fetch })).rejects.toMatchObject({ code: "timeoutMs" in change || "signal" in change ? "timeout" : "invalid_response" });
    await expect(inferNativePartyAtomSelection({ ...page, text: "changed" }, catalog, { ...options, fetch })).rejects.toMatchObject({ code: "invalid_response" });
    await expect(inferNativePartyAtomSelection({ ...page, image: "https://example.invalid/image" }, catalog, { ...options, fetch })).rejects.toMatchObject({ code: "invalid_response" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("caps streamed response and decoded content bytes", async () => {
    await expect(inferNativePartyAtomSelection(page, catalog, { ...options, fetch: async () => new Response("x".repeat(350_001)) })).rejects.toMatchObject({ code: "limit" });
    await expect(inferNativePartyAtomSelection(page, catalog, { ...options, fetch: async () => new Response(envelope("x".repeat(240_001))) })).rejects.toMatchObject({ code: "limit" });
  });
  it("cancels transport on caller abort and streamed reads on selector timeout", async () => {
    const controller = new AbortController();
    const pending = inferNativePartyAtomSelection(page, catalog, { ...options, signal: controller.signal, fetch: async (_input, init) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true })) });
    controller.abort(); await expect(pending).rejects.toMatchObject({ code: "timeout" });
    vi.useFakeTimers();
    try {
      let canceled = false;
      const streamed = inferNativePartyAtomSelection(page, catalog, { ...options, timeoutMs: 25,
        fetch: async () => new Response(new ReadableStream({ cancel() { canceled = true; } })) });
      const outcome = streamed.then(() => "success", error => error.code);
      await vi.advanceTimersByTimeAsync(25);
      expect(await outcome).toBe("timeout");
      expect(canceled).toBe(true);
    } finally { vi.useRealTimers(); }
  });
  it.each(["{bad-json", JSON.stringify({ model: "deepseek-v4.1-flash", choices: [] }),
    JSON.stringify({ model: "deepseek-v4.1-flash", choices: [{ finish_reason: "stop", message: { content: null } }] })])
    ("rejects malformed or refused envelopes without raw logs", async raw => {
      const logs = [vi.spyOn(console, "log"), vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
      try {
        await expect(inferNativePartyAtomSelection(page, catalog, { ...options, fetch: async () => new Response(raw) }))
          .rejects.toMatchObject({ code: "invalid_response" });
        for (const log of logs) expect(log).not.toHaveBeenCalled();
      } finally { for (const log of logs) log.mockRestore(); }
    });
  it("rejects oversized source images before transport", async () => {
    const fetch = vi.fn(async () => new Response(envelope()));
    const oversized = `data:image/png;base64,${Buffer.alloc(4 * 1024 * 1024 + 1).toString("base64")}`;
    await expect(inferNativePartyAtomSelection({ ...page, image: oversized }, catalog, { ...options, fetch }))
      .rejects.toMatchObject({ code: "limit" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not let a caller extend the selector deadline beyond 120 seconds", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const pending = inferNativePartyAtomSelection(page, catalog, { ...options, timeoutMs: 200_000,
        fetch: async (_input, init) => { calls++; return new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true })); } });
      const outcome = pending.then(() => "success", (error: { code: string }) => error.code);
      await vi.advanceTimersByTimeAsync(120_001);
      expect(await outcome).toBe("timeout");
      expect(calls).toBe(1);
    } finally { vi.useRealTimers(); }
  });

});

// Behavioral controls for the two supported transports; external fetch only is synthetic.
describe("selected profile transport", () => {
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("uses %s exactly once and keeps the source projection", async model => {
    let calls = 0; let url = ""; let body = "";
    const value = { complete: false, selection: selection() };
    const fetch: typeof globalThis.fetch = async (input, init) => {
      calls++; url = String(input); body = String(init?.body);
      const text = JSON.stringify(value);
      return new Response(JSON.stringify(model === "deepseek-v4.1-flash"
        ? { model, choices: [{ finish_reason: "stop", message: { content: text } }] }
        : { object: "response", id: "resp-synthetic", model, status: "completed", output: [{ type: "reasoning" }, { type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text }] }] }));
    };
    const privateRuntimeExtras = { trustedIdentity: { buyerNames: ["MODEL_SENTINEL_TRUSTED"] }, buyer: "MODEL_SENTINEL_BUYER", financialInterpretation: "MODEL_SENTINEL_FINANCIAL", priorPartyObservations: "MODEL_SENTINEL_PRIOR", providerModel: "MODEL_SENTINEL_PROVENANCE" };
    const result = await inferNativePartyAtomSelection(page, catalog, { ...options, ...privateRuntimeExtras, model, fetch });
    expect(calls).toBe(1);
    expect(body).not.toContain("MODEL_SENTINEL");
    expect(url).toBe(`https://opencode.ai/zen/go/v1/${model === "gpt-6-luna" ? "responses" : "chat/completions"}`);
    const request = JSON.parse(body);
    if (model === "gpt-6-luna") {
      expect(request).toMatchObject({ model, reasoning: { effort: "max" }, max_output_tokens: 24000, text: { format: { type: "json_object" } }, stream: false });
      for (const key of ["thinking", "reasoning_effort", "temperature", "messages", "response_format", "max_tokens"]) expect(request).not.toHaveProperty(key);
    } else {
      // Immutable full-body capture from BASE 3dd0c8d using this synthetic fixture.
      // Includes SYSTEM/schema, ordered source projection and image data URL.
      expect(Buffer.byteLength(body)).toBe(39185);
      expect(hash(body)).toBe("6fee3390848608e4a8bff6194e832101baab9b69ed729f97b8965e85f83f6ad1");
      expect(body).toBe(JSON.stringify({ model, thinking: { type: "enabled" }, reasoning_effort: "max", response_format: { type: "json_object" }, max_tokens: 24000, messages: request.messages }));
    }
    const observed = Array.isArray(result) ? result[0] : result; expect(observed).toMatchObject({ model, complete: false });
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("rejects wrong model for %s with one attempt", async model => {
    let calls = 0;
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ model: "foreign-private-model", choices: [{ finish_reason: "stop", message: { content: "{}" } }] })); };
    await expect(inferNativePartyAtomSelection(page, catalog, { ...options, model, fetch })).rejects.toMatchObject({ code: "invalid_response", message: "Provider model does not match the selected profile" });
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
      await expect(inferNativePartyAtomSelection(page, catalog, { ...options, model, fetch, ...extra })).rejects.toMatchObject({ code: raw === "{bad-json" ? "invalid_response" : "limit" });
      expect(calls).toBe(1);
    }
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("suspends explicit %s refusals once", async model => {
    let calls = 0; const extra = {};
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify(model === "gpt-6-luna"
      ? { object: "response", id: "resp", model, status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "refusal", refusal: "PRIVATE_RAW" }] }] }
      : { model, choices: [{ finish_reason: "stop", message: { content: null, refusal: "PRIVATE_RAW" } }] })); };
    await expect(inferNativePartyAtomSelection(page, catalog, { ...options, model, fetch, ...extra })).rejects.toMatchObject({ code: "suspended" }); expect(calls).toBe(1);
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("actively cancels %s streams at stage ceiling and external abort", async model => {
    vi.useFakeTimers();
    try {
      for (const external of [false, true]) {
        let cancelled = false; let signal: AbortSignal | null | undefined; let calls = 0;
        const controller = new AbortController(); const extra = { timeoutMs: 9999999, signal: controller.signal };
        const fetch: typeof globalThis.fetch = async (_url, init) => { calls++; signal = init?.signal; return new Response(new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } })); };
        const pending = inferNativePartyAtomSelection(page, catalog, { ...options, model, fetch, ...extra }).then(() => "unexpected success", error => error.code);
        await vi.advanceTimersByTimeAsync(1);
        if (external) controller.abort(); else await vi.advanceTimersByTimeAsync(120000);
        await vi.advanceTimersByTimeAsync(0);
        expect(signal?.aborted).toBe(true); expect(cancelled).toBe(true);
        expect(await pending).toBe("timeout"); expect(calls).toBe(1); expect(vi.getTimerCount()).toBe(0);
      }
    } finally { vi.useRealTimers(); }
  });
});

 it("delivers bounded native-party-atom diagnostics without changing observations or request bytes", async () => {
  vi.useFakeTimers();
  const bodies: string[] = []; const events: unknown[] = []; let dispatches = 0;
  const fetch: typeof globalThis.fetch = async (_input, init) => { dispatches++; bodies.push(String(init?.body)); return new Response(envelope()); };
  const plain = await inferNativePartyAtomSelection(page, catalog, { ...options, fetch });
  const observed = await inferNativePartyAtomSelection(page, catalog, { ...options, fetch, onProviderDiagnostic: event => { events.push(event); throw new Error("PRIVATE_DIAGNOSTIC_CALLBACK"); } });
  expect(observed).toEqual(plain); expect(bodies[1]).toBe(bodies[0]); expect(dispatches).toBe(2);
  expect(events).toHaveLength(2);
  expect(events[0]).toMatchObject({ stage: "native-party-atom", phase: "start", outcome: "dispatched", usage: null });
  expect(events[1]).toMatchObject({ stage: "native-party-atom", phase: "settle", outcome: "success", httpStatus: 200, finishCategory: "stop" });
  expect(JSON.stringify(events)).not.toContain("PRIVATE_DIAGNOSTIC_CALLBACK");
  const rejected: unknown[] = [];
  await expect(inferNativePartyAtomSelection(page, catalog, { ...options, fetch: async () => new Response(JSON.stringify({ ...JSON.parse(envelope({ complete: true })), usage: { prompt_tokens: 11, completion_tokens: 7, completion_tokens_details: { reasoning_tokens: 4 } } })), onProviderDiagnostic: event => rejected.push(event) })).rejects.toMatchObject({ code: "invalid_response" });
  expect(rejected[1]).toMatchObject({ outcome: "invalid_response", httpStatus: 200, finishCategory: "stop", usage: { inputTokens: 11, outputTokens: 7, reasoningTokens: 4 } });
  vi.useRealTimers();
 });

 it("reports the actual transport timer allocation after pre-timer setup", async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  const events: unknown[] = [];
  const keySetup = { get apiKey() { vi.setSystemTime(new Date("2026-01-01T00:00:00.100Z")); return "synthetic-key"; } };
  await inferNativePartyAtomSelection(page, catalog, { ...options, timeoutMs: 1000,
    get apiKey() { return keySetup.apiKey; }, onProviderDiagnostic: event => events.push(event), fetch: async () => new Response(envelope()) });
  expect(events[0]).toMatchObject({ phase: "start", allocatedBudgetMs: 1000 });
  vi.useRealTimers();
 });

// Synthetic redirect rejection verifies the real adapter's request policy and lack of retry.
it("dispatches exactly once with redirect:error when transport rejects a redirect", async () => {
  let calls = 0; let redirect: RequestRedirect | undefined;
  const fetch: typeof globalThis.fetch = async (_input, init) => { calls++; redirect = init?.redirect; throw new TypeError("synthetic redirect rejected"); };
  await expect(inferNativePartyAtomSelection(page, catalog, { ...options, fetch })).rejects.toMatchObject({ code: "network" });
  expect(calls).toBe(1); expect(redirect).toBe("error");
});
