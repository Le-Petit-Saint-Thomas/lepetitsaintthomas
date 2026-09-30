import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { nativePartyObservationV2Schema, type NativePartyCatalog, type NativePartySelectionV2 } from "../contracts";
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
function selection(): NativePartySelectionV2 {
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
    : totals.includes(a.baselineId) ? "totals" : "administrative" } as NativePartySelectionV2["assignments"][number]));
  const ids = (role: string) => assignments.filter(a => a.role === role).map(a => a.atomId);
  return { version: 2, assignments, billingRegionId: buyer, issuerNameAddressAtomIds: ids("issuer_header"),
    issuerLegalAtomIds: ids("legal_issuer"), invoiceAnchorAtomIds: ids("invoice_metadata"),
    table: { headerBaselineId: header, bodyBaselineIds: body, totalsBaselineIds: totals },
    judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted", imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
}
const envelope = (v: unknown = { complete: true, selection: selection() }, finish = "stop", model = "deepseek-v4.1-flash") =>
  JSON.stringify({ model, choices: [{ finish_reason: finish, message: { content: typeof v === "string" ? v : JSON.stringify(v) } }] });
const reply = (s: NativePartySelectionV2) => ({ complete: true, selection: s });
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
    expect(new Headers(headers).get("user-agent")).toBe("mercurial-invoice-app/2.0-development");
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
    expect(nativePartyObservationV2Schema.parse(observed)).toMatchObject({ version: 2, sourceHash, catalogHash: catalog.catalogHash,
      imageHash: hash(png), requestHash: hash(body), responseHash: hash(raw), documentId: "document-a", invoiceId: "invoice-a", page: 1, selection: selection() });
  });
  const cases: Array<[string, () => unknown, string, string?, string?]> = [
    ["extra response key", () => ({ ...reply(selection()), observedNumber: "secret" }), "invalid_response"],
    ["extra selection key", () => reply({ ...selection(), buyer: "secret" } as NativePartySelectionV2), "invalid_response"],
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
    let canceled = false;
    await expect(inferNativePartyAtomSelection(page, catalog, { ...options, timeoutMs: 25, fetch: async () => new Response(new ReadableStream({ cancel() { canceled = true; } })) })).rejects.toMatchObject({ code: "timeout" });
    expect(canceled).toBe(true);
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
