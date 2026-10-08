import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { visualPartyObservationSchema, type VisualPartyReview } from "../contracts";
import { inferVisualPartyPanels, type VisualPartyProviderOptions } from "./visual-party-provider";

const MODEL = "deepseek-v4.1-flash";
const SOURCE = "a".repeat(64);
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==";
const pages = [{ page: 1, text: "DO_NOT_LEAK_NATIVE", image: `data:image/png;base64,${PNG}` }];
const options: VisualPartyProviderOptions = { apiKey: "synthetic-test-key", documentId: "document-a", invoices: [{ id: "invoice-a", pages: [1], observedNumber: "NAVIGATION-HINT" }], timeoutMs: 60_000 };
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
function review(id = "invoice-a", page = 1): VisualPartyReview {
  return {
    invoiceId: id, documentId: "document-a", pages: [page], invoiceNumber: "PRINTED-42",
    frameEvidence: [{ page, quote: "Facture PRINTED-42", rectangle: { x0: 0.1, y0: 0.01, x1: 0.9, y1: 0.1 } }],
    panels: [
      { id: `${id}-issuer`, page, roleHypothesis: "issuer", rectangle: { x0: 0.02, y0: 0.12, x1: 0.45, y1: 0.3 }, lines: [{ text: "Maison Exemple", tag: "name" }, { text: "12 rue Exemple", tag: "address" }], issues: [] },
      { id: `${id}-buyer`, page, roleHypothesis: "billing_recipient", rectangle: { x0: 0.5, y0: 0.12, x1: 0.95, y1: 0.4 }, lines: [{ text: "Facturé à", tag: "label" }, { text: "Restaurant témoin", tag: "name" }, { text: "Camille Test", tag: "name" }, { text: "28 rue Synthétique", tag: "address" }], issues: ["Additional unmarked recipient line"] },
      { id: `${id}-unknown`, page, roleHypothesis: "unknown", rectangle: { x0: 0.02, y0: 0.8, x1: 0.8, y1: 0.95 }, lines: [{ text: "Pour toute correspondance : Service Exemple", tag: "other" }], issues: ["Role not established"] },
    ],
    selectedIssuerPanelIds: [`${id}-issuer`], selectedBillingPanelIds: [`${id}-buyer`], issues: ["Recipient requires review"],
  };
}
function payload() { return { complete: true, inspectedPages: [1], invoices: [review()], issues: ["Whole-document uncertainty"] }; }
function envelope(value: unknown = payload(), finish = "stop", model = MODEL) {
  return JSON.stringify({ model, choices: [{ finish_reason: finish, message: { content: typeof value === "string" ? value : JSON.stringify(value) } }], usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } });
}
function respond(value: unknown = payload()) { return async () => new Response(envelope(value)); }
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("explicit ordinary OpenAI visual line boundaries", () => {
  it.each([false, true])("delivers literal locality/frame guidance on initial and reinspection (reinspect=%s)", async frameReinspection => {
    let body: any;
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, provider: "openai", model: "gpt-6-luna", reasoningEffort: "medium", apiRegion: "global",
      openaiVisualLiteralBoundaries: true, frameReinspection,
      fetch: async (_url, init) => { body = JSON.parse(init!.body as string); return new Response("", { status: 403 }); },
    })).rejects.toMatchObject({ code: "suspended" });
    expect(body.text.format).toEqual({ type: "json_object" });
    const system = body.input[0].content[0].text as string;
    expect(system).toContain("Preserve the actual physical printed line boundaries and literal spelling");
    expect(system).toContain("postcode and town printed on the same physical line stay together in one panel line");
    expect(system).toContain("Do not split a printed locality row or join different physical rows");
    expect(system).toContain("never add a missing number or reference to establish ownership");
    expect(JSON.stringify(body)).not.toContain("DO_NOT_LEAK_NATIVE");
  });
  it("rejects the explicit OpenAI option for another provider before dispatch", async () => {
    let calls = 0;
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, provider: "deepseek", model: MODEL, reasoningEffort: "high",
      openaiVisualLiteralBoundaries: true, fetch: async () => { calls++; return new Response("", { status: 403 }); },
    })).rejects.toMatchObject({ code: "invalid_response" });
    expect(calls).toBe(0);
  });
  it.each([
    ["openai", "gpt-6-luna", "medium", "global", "6afd03813f07b2aee020cab87f6beec4ce3355187aac410858d10a5d0ad258d2", "f9a23f85db226edf6e7409b5e0604052ed3f13f85f99f14fe3e82a80ee76e07a"],
    ["openai", "gpt-6-luna", "high", "eu", "d8403af45c4008590196936f5edbe8cfeba1cad8aa93c23a1926dbb26aa17973", "89ce737bd775616ce93c70ef6113b573f1c6d31e018ff32e0f38ee94129c5d77"],
    ["deepseek", "deepseek-v4.1-flash", "high", undefined, "eda6acf4b77fdc8dc5d702bd41abec3e81621dc01475d11744851a9f6fccf820", "96a4bbcbb5c205aad403682acf8bfd3f8b60ff5e03f5b55755a812a2a35f2d89"],
    ["opencode-go", "gpt-6-luna", "max", undefined, "7fface6c78ca0aa2462e9c3312bb9a5fe4ceba8ccb8bab0d113f2d7bdcd318fd", "964512f2ed98fc91037853d3a2b286717046fa3e74efd249d45dd739e1c8b03d"],
    ["opencode-go", "deepseek-v4.1-flash", "max", undefined, "98477a347fdb4a9f4d1d18f4375234b9994ac4a824fe727612cdca76920a6a67", "39b5a0bac6d74361dcd6538ea82b629f64bf9ce2b8977f0b177c6f2f151694ca"],
  ] as const)("preserves whole default %s/%s/%s/%s request bytes", async (provider, model, reasoningEffort, apiRegion, initial, reinspect) => {
    for (const frameReinspection of [false, true]) {
      let body = "";
      await expect(inferVisualPartyPanels([{ page: 1, text: "DO_NOT_LEAK_NATIVE", image: "data:image/png;base64,AA==" }], SOURCE, {
        provider, model, reasoningEffort, apiRegion, frameReinspection, apiKey: "synthetic-key", documentId: "document-synthetic",
        invoices: [{ id: "invoice-synthetic", pages: [1], observedNumber: "SYNTHETIC-HINT" }],
        fetch: async (_url, init) => { body = init!.body as string; return new Response("", { status: 403 }); },
      })).rejects.toMatchObject({ code: "suspended" });
      expect(digest(body)).toBe(frameReinspection ? reinspect : initial);
    }
  });
});

describe("visual party observation adapter", () => {
  it("preserves complete literal panels and adds only server-generated provenance", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-02-03T10:20:30.000Z"));
    const raw = envelope(); let requestBody = "";
    const fetch: typeof globalThis.fetch = async (_input, init) => { requestBody = String(init?.body); return new Response(raw); };
    const [observed] = await inferVisualPartyPanels(pages, SOURCE, { ...options, fetch });
    expect(observed).toEqual({ version: 1, provenance: "visual-model", model: MODEL, observedAt: "2026-02-03T10:20:30.000Z", sourceHash: SOURCE,
      requestHash: digest(requestBody), responseHash: digest(raw), images: [{ page: 1, sha256: digest(Buffer.from(PNG, "base64")) }], complete: true,
      issues: ["Whole-document uncertainty"], review: review() });
    expect(visualPartyObservationSchema.safeParse(observed).success).toBe(true);
    expect(observed.review.invoiceNumber).toBe("PRINTED-42");
    expect(observed.review.panels[1]!.lines.map(line => line.text)).toEqual(["Facturé à", "Restaurant témoin", "Camille Test", "28 rue Synthétique"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("projects only invoice locators and page images with maximum thinking effort to the fixed endpoint", async () => {
    let request: Request | undefined; let redirect: RequestRedirect | undefined;
    const fetch: typeof globalThis.fetch = async (input, init) => { request = new Request(input, init); redirect = init?.redirect; return new Response(envelope()); };
    const extra = { ...options, trustedIdentity: { buyerNames: ["DO_NOT_LEAK_TRUSTED"] }, gold: "DO_NOT_LEAK_GOLD", invoices: [{ ...options.invoices[0]!, buyer: "DO_NOT_LEAK_OLD_ROLE" }] };
    const original = structuredClone(pages);
    await inferVisualPartyPanels(pages, SOURCE, { ...extra, fetch });
    const body = await request!.json();
    expect(request!.url).toBe("https://opencode.ai/zen/go/v1/chat/completions");
    expect(body).toMatchObject({ model: MODEL, thinking: { type: "enabled" }, reasoning_effort: "max", response_format: { type: "json_object" } });
    expect(body).not.toHaveProperty("temperature");
    expect(body.max_tokens).toBe(24_000);
    expect(body.messages[0].content).toContain("keep that heading, printed marker and number together as one literal frame fragment");
    expect(body.messages[0].content).toContain("Do not prepend a title from a different rectangle or add labels that are not printed");
    expect(body.messages[0].content).toContain("Different VAT or registration identifiers for different parties are not a conflict by themselves");
    expect(body.messages[0].content).toContain("Do not assume every VAT field identifies the issuer");
    expect(body.messages[0].content).toContain("Unresolved ownership, unreadable identifiers or incompatible identifiers for the same established party remain issues");
    expect(body.messages[0].content).toContain("selectedBillingPanelIds selects complete recipient name/address panels");
    expect(body.messages[0].content).toContain("Preserve a standalone customer-account, payment-terms or VAT panel as separate unselected context");
    expect(JSON.stringify(body)).not.toContain("DO_NOT_LEAK");
    expect(JSON.stringify(body)).not.toContain("synthetic-test-key");
    expect(body.messages[1].content.filter((c: { type: string }) => c.type === "image_url")).toEqual([{ type: "image_url", image_url: { url: pages[0]!.image } }]);
    expect(body.messages[1].content[0].text).toContain('"observedNumber":"NAVIGATION-HINT"');
    expect(request!.headers.get("user-agent")).toBe("lepetitsaintthomas-mercurial");
    expect(redirect).toBe("error");
    expect(pages).toEqual(original);
  });

  it("keeps explicit incomplete observations and wrapper issues separate from review issues", async () => {
    const value = payload(); value.complete = false;
    const [observed] = await inferVisualPartyPanels(pages, SOURCE, { ...options, fetch: respond(value) });
    expect(observed.complete).toBe(false);
    expect(observed.issues).toEqual(["Whole-document uncertainty"]);
    expect(observed.review.issues).toEqual(["Recipient requires review"]);
    expect(observed.review.panels[2]!.roleHypothesis).toBe("unknown");
  });

  it("hashes the same image snapshot actually sent in the request", async () => {
    const changed = Buffer.concat([Buffer.from(PNG, "base64"), Buffer.from([0])]).toString("base64");
    let reads = 0; let sentImage = "";
    const changingPage = { ...pages[0]!, get image() { return `data:image/png;base64,${reads++ === 0 ? PNG : changed}`; } };
    const fetch: typeof globalThis.fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      sentImage = body.messages[1].content.find((part: { type: string }) => part.type === "image_url").image_url.url;
      return new Response(envelope());
    };
    const [observed] = await inferVisualPartyPanels([changingPage], SOURCE, { ...options, fetch });
    expect(observed.images[0]!.sha256).toBe(digest(Buffer.from(sentImage.split(",")[1]!, "base64")));
  });

  it("binds noncontiguous invoice pages to their own image hashes", async () => {
    const images = [pages[0]!, { ...pages[0]!, page: 3 }];
    const value = { complete: true, inspectedPages: [3, 1], invoices: [review("invoice-a", 1), review("invoice-b", 3)], issues: [] };
    const result = await inferVisualPartyPanels(images, SOURCE, { ...options, invoices: [{ id: "invoice-a", pages: [1] }, { id: "invoice-b", pages: [3] }], fetch: respond(value) });
    expect(result.map(o => o.images.map(i => i.page))).toEqual([[1], [3]]);
    expect(result[0]!.requestHash).toBe(result[1]!.requestHash);
  });

  it("allows two distinct invoice frames to share one source page without claiming frame proof", async () => {
    const value = { complete: true, inspectedPages: [1], invoices: [review("invoice-a"), review("invoice-b")], issues: [] };
    const result = await inferVisualPartyPanels(pages, SOURCE, { ...options, invoices: [{ id: "invoice-a", pages: [1] }, { id: "invoice-b", pages: [1] }], fetch: respond(value) });
    expect(result.map(o => o.review.invoiceId)).toEqual(["invoice-a", "invoice-b"]);
    expect(result.every(o => o.provenance === "visual-model")).toBe(true);
  });

  it.each([
    ["missing wrapper issues", (p: any) => { delete p.issues; }],
    ["unsupported panel role other", (p: any) => { p.invoices[0].panels[2].roleHypothesis = "other"; }],
    ["provider-supplied provenance", (p: any) => { p.invoices[0].provenance = "visual-model"; }],
    ["financial fields", (p: any) => { p.invoices[0].totals = { net: "10" }; }],
    ["foreign document ID", (p: any) => { p.invoices[0].documentId = "other-document"; }],
    ["foreign invoice ID", (p: any) => { p.invoices[0].invoiceId = "other-invoice"; }],
    ["omitted invoice", (p: any) => { p.invoices = []; }],
    ["duplicate invoice", (p: any) => { p.invoices.push(structuredClone(p.invoices[0])); }],
    ["uninspected page", (p: any) => { p.inspectedPages = [2]; }],
    ["duplicate inspected page", (p: any) => { p.inspectedPages = [1, 1]; }],
    ["foreign invoice page", (p: any) => { p.invoices[0].pages = [2]; }],
    ["duplicate invoice page", (p: any) => { p.invoices[0].pages = [1, 1]; }],
    ["panel from foreign page", (p: any) => { p.invoices[0].panels[0].page = 2; }],
    ["frame quote from foreign page", (p: any) => { p.invoices[0].frameEvidence[0].page = 2; }],
    ["duplicate panel ID", (p: any) => { p.invoices[0].panels[1].id = p.invoices[0].panels[0].id; }],
    ["unknown selection ID", (p: any) => { p.invoices[0].selectedIssuerPanelIds = ["not-a-panel"]; }],
    ["duplicate selection ID", (p: any) => { p.invoices[0].selectedIssuerPanelIds.push(p.invoices[0].selectedIssuerPanelIds[0]); }],
    ["same panel selected for both parties", (p: any) => { p.invoices[0].selectedBillingPanelIds = p.invoices[0].selectedIssuerPanelIds; }],
    ["reversed panel rectangle", (p: any) => { p.invoices[0].panels[0].rectangle.x0 = 0.9; }],
    ["zero-area frame rectangle", (p: any) => { p.invoices[0].frameEvidence[0].rectangle.y1 = 0.01; }],
  ] as const)("rejects %s without repairing the response", async (_name, change) => {
    const value = payload(); change(value);
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, fetch: respond(value) })).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("rejects a selection belonging to another invoice even when the source page is shared", async () => {
    const a = review("invoice-a"); const b = review("invoice-b"); a.selectedBillingPanelIds = ["invoice-b-buyer"];
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, invoices: [{ id: "invoice-a", pages: [1] }, { id: "invoice-b", pages: [1] }], fetch: respond({ complete: true, inspectedPages: [1], invoices: [a, b], issues: [] }) })).rejects.toMatchObject({ code: "invalid_response" });
  });

  it.each([
    ["no image", [{ ...pages[0]!, image: null }], options, SOURCE, "invalid_response"],
    ["remote image URL", [{ ...pages[0]!, image: "https://example.invalid/image.png" }], options, SOURCE, "invalid_response"],
    ["bad base64 image", [{ ...pages[0]!, image: "data:image/png;base64,%%%" }], options, SOURCE, "invalid_response"],
    ["duplicate supplied page", [pages[0]!, pages[0]!], options, SOURCE, "invalid_response"],
    ["unassigned source page", [pages[0]!, { ...pages[0]!, page: 2 }], options, SOURCE, "invalid_response"],
    ["missing locator page", pages, { ...options, invoices: [{ id: "invoice-a", pages: [2] }] }, SOURCE, "invalid_response"],
    ["duplicate locator", pages, { ...options, invoices: [options.invoices[0]!, options.invoices[0]!] }, SOURCE, "invalid_response"],
    ["invalid source hash", pages, options, "not-a-sha256", "invalid_response"],
    ["exhausted caller budget", pages, { ...options, timeoutMs: 0 }, SOURCE, "timeout"],
  ] as const)("rejects %s before transport", async (_name, sourcePages, settings, source, code) => {
    const fetch = vi.fn(respond());
    await expect(inferVisualPartyPanels([...sourcePages], source, { ...settings, fetch })).rejects.toMatchObject({ code });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a page over the canonical image byte cap before transport", async () => {
    const image = `data:image/png;base64,${Buffer.alloc(4 * 1024 * 1024 + 1).toString("base64")}`;
    const fetch = vi.fn(respond());
    await expect(inferVisualPartyPanels([{ ...pages[0]!, image }], SOURCE, { ...options, fetch })).rejects.toMatchObject({ code: "limit" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects aggregate image overflow before transport", async () => {
    const image = `data:image/png;base64,${Buffer.alloc(4 * 1024 * 1024).toString("base64")}`;
    const many = Array.from({ length: 6 }, (_, i) => ({ page: i + 1, text: "", image }));
    const fetch = vi.fn(respond());
    await expect(inferVisualPartyPanels(many, SOURCE, { ...options, invoices: [{ id: "invoice-a", pages: [1, 2, 3, 4, 5, 6] }], fetch })).rejects.toMatchObject({ code: "limit" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("suspends missing credentials without transport", async () => {
    vi.stubEnv("OPENCODE_GO_API_KEY", ""); const fetch = vi.fn(respond());
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, apiKey: undefined, fetch })).rejects.toMatchObject({ code: "suspended", retry: "suspended" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([401, 402, 403, 429])("suspends HTTP %i without retries or exposed provider content", async status => {
    let cancelled = false;
    const body = new ReadableStream({ cancel() { cancelled = true; } });
    const fetch = vi.fn(async () => new Response(body, { status }));
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, fetch })).rejects.toMatchObject({ code: "suspended", retry: "suspended" });
    expect(fetch).toHaveBeenCalledTimes(1); expect(cancelled).toBe(true);
  });

  it("does not retry a transient HTTP failure", async () => {
    const fetch = vi.fn(async () => new Response("PRIVATE_PROVIDER_BODY", { status: 503 }));
    const error = await inferVisualPartyPanels(pages, SOURCE, { ...options, fetch }).catch(error => error);
    expect(error).toMatchObject({ code: "network", retry: "later" });
    expect(error.message).not.toContain("PRIVATE_PROVIDER_BODY"); expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["truncated", envelope(payload(), "length"), "incomplete"],
    ["filtered", envelope(payload(), "content_filter"), "incomplete"],
    ["truncated without content", JSON.stringify({ model: MODEL, choices: [{ finish_reason: "length" }] }), "incomplete"],
    ["wrong model", envelope(payload(), "stop", "other-model"), "invalid_response"],
    ["missing model", JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(payload()) } }] }), "invalid_response"],
    ["malformed envelope", "not-json", "invalid_response"],
    ["malformed content", envelope("not-json"), "invalid_response"],
    ["multiple completions", JSON.stringify({ model: MODEL, choices: [{ finish_reason: "stop", message: { content: JSON.stringify(payload()) } }, { finish_reason: "stop", message: { content: JSON.stringify(payload()) } }] }), "invalid_response"],
  ] as const)("rejects %s provider output", async (_name, body, code) => {
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, fetch: async () => new Response(body) })).rejects.toMatchObject({ code });
  });

  it("cancels an over-limit response stream without buffering indefinitely", async () => {
    let emitted = 0; let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({ pull(controller) { emitted++; controller.enqueue(new Uint8Array(16_384)); }, cancel() { cancelled = true; } });
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, fetch: async () => new Response(stream) })).rejects.toMatchObject({ code: "limit" });
    expect(cancelled).toBe(true); expect(emitted).toBeLessThan(25);
  });

  it.each([undefined, 5, 60_000, 200_000])("ends a stalled fetch within the smaller of caller budget %s and 120 seconds", async budget => {
    vi.useFakeTimers();
    let requestSignal: AbortSignal | null | undefined;
    const fetch: typeof globalThis.fetch = async (_input, init) => new Promise((_resolve, reject) => {
      requestSignal = init?.signal; requestSignal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
    const work = inferVisualPartyPanels(pages, SOURCE, { ...options, fetch, timeoutMs: budget });
    let settled = false;
    const outcome = work.then(() => "resolved", (error: { code: string }) => error.code).finally(() => { settled = true; });
    const deadline = Math.min(budget ?? 120_000, 120_000);
    await vi.advanceTimersByTimeAsync(deadline - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toBe("timeout"); expect(requestSignal?.aborted).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });

  it.each([undefined, 120_000])("accepts a complete response body at 90 seconds with caller budget %s", async timeoutMs => {
    vi.useFakeTimers();
    let requestSignal: AbortSignal | null | undefined;
    let bodyController!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start(controller) { bodyController = controller; } });
    const fetch: typeof globalThis.fetch = async (_input, init) => { requestSignal = init?.signal; return new Response(body); };
    const outcome = inferVisualPartyPanels(pages, SOURCE, { ...options, timeoutMs, fetch })
      .then(value => ({ value }), (error: { code: string }) => ({ error }));
    await vi.advanceTimersByTimeAsync(90_000);
    expect(requestSignal?.aborted).toBe(false);
    bodyController.enqueue(new TextEncoder().encode(envelope())); bodyController.close();
    expect(await outcome).toMatchObject({ value: [{ responseHash: digest(envelope()), review: review() }] });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([undefined, 45_000, 200_000])("cancels a stalled response body at the smaller of caller budget %s and 120 seconds", async timeoutMs => {
    vi.useFakeTimers();
    let cancelled = false; let settled = false;
    let requestSignal: AbortSignal | null | undefined;
    const body = new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } });
    const fetch: typeof globalThis.fetch = async (_input, init) => { requestSignal = init?.signal; return new Response(body); };
    const outcome = inferVisualPartyPanels(pages, SOURCE, { ...options, timeoutMs, fetch })
      .then(() => "resolved", (error: { code: string }) => error.code).finally(() => { settled = true; });
    const deadline = Math.min(timeoutMs ?? 120_000, 120_000);
    await vi.advanceTimersByTimeAsync(deadline - 1);
    expect(settled).toBe(false); expect(cancelled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toBe("timeout"); expect(cancelled).toBe(true);
    expect(requestSignal?.aborted).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });

  it("does not start transport for an already cancelled caller", async () => {
    const caller = new AbortController(); caller.abort(); const fetch = vi.fn(respond());
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, fetch, signal: caller.signal })).rejects.toMatchObject({ code: "timeout" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("charges image preparation against the caller's total time budget", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-02-03T10:20:30.000Z"));
    const delayed = { ...pages[0]!, get image() { vi.setSystemTime(new Date("2026-02-03T10:20:30.010Z")); return pages[0]!.image; } };
    const fetch = vi.fn(respond());
    await expect(inferVisualPartyPanels([delayed], SOURCE, { ...options, timeoutMs: 5, fetch })).rejects.toMatchObject({ code: "timeout" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("cancels a response arriving after the caller has already aborted", async () => {
    const caller = new AbortController(); let cancelled = false;
    const body = new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } });
    const fetch = async () => { caller.abort(); return new Response(body); };
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, signal: caller.signal, fetch })).rejects.toMatchObject({ code: "timeout" });
    expect(cancelled).toBe(true);
  });

  it("cancels a stalled body when the caller aborts and cleans up its deadline", async () => {
    vi.useFakeTimers(); const caller = new AbortController(); let cancelled = false;
    const body = new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } });
    const work = inferVisualPartyPanels(pages, SOURCE, { ...options, signal: caller.signal, fetch: async () => new Response(body) });
    const outcome = work.then(() => "resolved", (error: { code: string }) => error.code);
    await vi.advanceTimersByTimeAsync(1); caller.abort();
    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toBe("timeout"); expect(cancelled).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });
});

// Behavioral controls for the two supported transports; external fetch only is synthetic.
describe("selected profile transport", () => {
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("uses %s exactly once and keeps the source projection", async model => {
    let calls = 0; let url = ""; let body = "";
    const value = { ...payload(), complete: false };
    const fetch: typeof globalThis.fetch = async (input, init) => {
      calls++; url = String(input); body = String(init?.body);
      const text = JSON.stringify(value);
      return new Response(JSON.stringify(model === "deepseek-v4.1-flash"
        ? { model, choices: [{ finish_reason: "stop", message: { content: text } }] }
        : { object: "response", id: "resp-synthetic", model, status: "completed", output: [{ type: "reasoning" }, { type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text }] }] }));
    };
    const privateRuntimeExtras = { trustedIdentity: { buyerNames: ["MODEL_SENTINEL_TRUSTED"] }, buyer: "MODEL_SENTINEL_BUYER", financialInterpretation: "MODEL_SENTINEL_FINANCIAL", priorPartyObservations: "MODEL_SENTINEL_PRIOR", providerModel: "MODEL_SENTINEL_PROVENANCE" };
    const result = await inferVisualPartyPanels(pages, SOURCE, { ...options, ...privateRuntimeExtras, model, fetch });
    expect(calls).toBe(1);
    expect(body).not.toContain("MODEL_SENTINEL");
    expect(url).toBe(`https://opencode.ai/zen/go/v1/${model === "gpt-6-luna" ? "responses" : "chat/completions"}`);
    const request = JSON.parse(body);
    if (model === "gpt-6-luna") {
      expect(request).toMatchObject({ model, reasoning: { effort: "max" }, max_output_tokens: 24000, text: { format: { type: "json_object" } }, stream: false });
      for (const key of ["thinking", "reasoning_effort", "temperature", "messages", "response_format", "max_tokens"]) expect(request).not.toHaveProperty(key);
    } else {
      // The exact transport is retained while frame instructions evolve. The
      // original capture remains historical qualification, not this new run.
      expect(request.messages[0].content).toContain("Frame quotes must preserve literal line order and field boundaries");
      expect(body).toBe(JSON.stringify({ model, thinking: { type: "enabled" }, reasoning_effort: "max", response_format: { type: "json_object" }, max_tokens: 24000, messages: request.messages }));
    }
    const observed = Array.isArray(result) ? result[0] : result; expect(observed).toMatchObject({ model, complete: false });
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("rejects wrong model for %s with one attempt", async model => {
    let calls = 0;
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ model: "foreign-private-model", choices: [{ finish_reason: "stop", message: { content: "{}" } }] })); };
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, model, fetch })).rejects.toMatchObject({ code: "invalid_response", message: "Provider model does not match the selected profile" });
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
      await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, model, fetch, ...extra })).rejects.toMatchObject({ code: raw === "{bad-json" ? "invalid_response" : "limit" });
      expect(calls).toBe(1);
    }
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("suspends explicit %s refusals once", async model => {
    let calls = 0; const extra = {};
    const fetch: typeof globalThis.fetch = async () => { calls++; return new Response(JSON.stringify(model === "gpt-6-luna"
      ? { object: "response", id: "resp", model, status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "refusal", refusal: "PRIVATE_RAW" }] }] }
      : { model, choices: [{ finish_reason: "stop", message: { content: null, refusal: "PRIVATE_RAW" } }] })); };
    await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, model, fetch, ...extra })).rejects.toMatchObject({ code: "suspended" }); expect(calls).toBe(1);
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("actively cancels %s streams at stage ceiling and external abort", async model => {
    vi.useFakeTimers();
    try {
      for (const external of [false, true]) {
        let cancelled = false; let signal: AbortSignal | null | undefined; let calls = 0;
        const controller = new AbortController(); const extra = { timeoutMs: 9999999, signal: controller.signal };
        const fetch: typeof globalThis.fetch = async (_url, init) => { calls++; signal = init?.signal; return new Response(new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } })); };
        const pending = inferVisualPartyPanels(pages, SOURCE, { ...options, model, fetch, ...extra }).then(() => "unexpected success", error => error.code);
        await vi.advanceTimersByTimeAsync(1);
        if (external) controller.abort(); else await vi.advanceTimersByTimeAsync(120000);
        await vi.advanceTimersByTimeAsync(0);
        expect(signal?.aborted).toBe(true); expect(cancelled).toBe(true);
        expect(await pending).toBe("timeout"); expect(calls).toBe(1); expect(vi.getTimerCount()).toBe(0);
      }
    } finally { vi.useRealTimers(); }
  });
});

 it("delivers bounded visual-party diagnostics without changing observations or request bytes", async () => {
  vi.useFakeTimers();
  const bodies: string[] = []; const events: unknown[] = []; let dispatches = 0;
  const fetch: typeof globalThis.fetch = async (_input, init) => { dispatches++; bodies.push(String(init?.body)); return new Response(envelope()); };
  const plain = await inferVisualPartyPanels(pages, SOURCE, { ...options, fetch });
  const observed = await inferVisualPartyPanels(pages, SOURCE, { ...options, fetch, onProviderDiagnostic: event => { events.push(event); throw new Error("PRIVATE_DIAGNOSTIC_CALLBACK"); } });
  expect(observed).toEqual(plain); expect(bodies[1]).toBe(bodies[0]); expect(dispatches).toBe(2);
  expect(events).toHaveLength(2);
  expect(events[0]).toMatchObject({ stage: "visual-party", phase: "start", outcome: "dispatched", usage: null });
  expect(events[1]).toMatchObject({ stage: "visual-party", phase: "settle", outcome: "success", httpStatus: 200, finishCategory: "stop" });
  expect(JSON.stringify(events)).not.toContain("PRIVATE_DIAGNOSTIC_CALLBACK");
  const rejected: unknown[] = [];
  await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, fetch: async () => new Response(JSON.stringify({ ...JSON.parse(envelope({ complete: true })), usage: { prompt_tokens: 11, completion_tokens: 7, completion_tokens_details: { reasoning_tokens: 4 } } })), onProviderDiagnostic: event => rejected.push(event) })).rejects.toMatchObject({ code: "invalid_response" });
  expect(rejected[1]).toMatchObject({ outcome: "invalid_response", httpStatus: 200, finishCategory: "stop", usage: { inputTokens: 11, outputTokens: 7, reasoningTokens: 4 } });
  vi.useRealTimers();
 });

// Synthetic redirect rejection verifies the real adapter's request policy and lack of retry.
it("dispatches exactly once with redirect:error when transport rejects a redirect", async () => {
  let calls = 0; let redirect: RequestRedirect | undefined;
  const fetch: typeof globalThis.fetch = async (_input, init) => { calls++; redirect = init?.redirect; throw new TypeError("synthetic redirect rejected"); };
  await expect(inferVisualPartyPanels(pages, SOURCE, { ...options, fetch })).rejects.toMatchObject({ code: "network" });
  expect(calls).toBe(1); expect(redirect).toBe("error");
});
