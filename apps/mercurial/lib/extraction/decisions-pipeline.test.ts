import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { extractInvoices } from "./index";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { syntheticDecisionsResponse, syntheticScreeningJpeg as jpeg } from "../testing/synthetic-decisions";
import { extractionResultSchema, type PdfSource } from "../contracts";
import { responseSchema } from "./response-schema";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const bytes = syntheticPdf(["Facture synthétique sans qualification financière"]);
const source: PdfSource = { id: "document-synthetic", hash: createHash("sha256").update(bytes).digest("hex"),
  origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes };
const pages = (count = 1) => Array.from({ length: count }, (_, index) => ({ page: index + 1, text: "Facture synthétique", image: null }));
const configure = () => {
  vi.stubEnv("MERCURIAL_SCREENING_PROVIDER", "openai-decisions");
  vi.stubEnv("OPENAI_API_KEY", "sk-synthetic-decisions-key-without-real-credentials");
  vi.stubEnv("OPENAI_API_REGION", undefined);
  vi.stubEnv("MERCURIAL_CLEF_URL", undefined); vi.stubEnv("MERCURIAL_CLEF_KEY", undefined);
};
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
const run = (screeningFetch: typeof fetch, overrides: Parameters<typeof extractInvoices>[1] = {}) => extractInvoices(source, {
  trustedIdentity: identity, readPdf: async () => pages(), renderJpegPage: async () => jpeg, screeningFetch,
  infer: async () => ({ complete: true, processedPages: [1], invoices: [syntheticInvoice()] }),
  renderPage: async () => "data:image/png;base64,AA==", ...overrides,
});
const classifiedResponse = (confidence = 0.54) => {
  const response = syntheticDecisionsResponse();
  response.answers[0] = { name: "document_type", type: "choice", choice: "other", confidence,
    probabilities: [{ value: "invoice", probability: 0.04 }, { value: "credit_note", probability: 0.05 },
      { value: "quotation", probability: 0.06 }, { value: "delivery_note", probability: 0.02 },
      { value: "other", probability: 0.54 }, { value: "uncertain", probability: 0.29 }] };
  return response;
};
const marketing = (count = 1) => Array.from({ length: count }, (_, index) => ({ page: index + 1, image: null,
  text: `Document publicitaire\nCatalogue promotionnel synthétique, page ${index + 1}\nOffre valable du 01/10/2026 au 31/10/2026\nSans valeur contractuelle\nProduit exemple proposé au tarif de 5 EUR.` }));

describe("Decisions screening in the current importer", () => {
  it("screens the complete PDF and persists a separately labelled private receipt", async () => {
    configure();
    const requests: Request[] = [];
    const rendered: number[] = [];
    const screeningFetch: typeof fetch = async (input, init) => {
      requests.push(new Request(input, init)); return Response.json(syntheticDecisionsResponse());
    };
    const result = await extractInvoices(source, { trustedIdentity: identity, readPdf: async () => pages(2),
      renderJpegPage: async (_bytes, page) => { rendered.push(page); return jpeg; }, screeningFetch,
      infer: async () => ({ complete: true, processedPages: [1, 2], invoices: [syntheticInvoice({ pages: [1, 2] })] }),
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(requests).toHaveLength(1);
    expect(requests[0]!.url).toBe("https://api.openai.com/v1/decisions");
    expect(rendered).toEqual([1, 2]);
    expect(result.invoices[0]?.invoiceScreening).toMatchObject({ provider: "openai-decisions", model: "gpt-6-luna",
      documentId: source.id, sourceHash: source.hash, result: { pages: [1, 2], documentType: { choice: "invoice" } } });
    expect(result.invoices[0]?.clefScreening).toBeUndefined();
    expect(extractionResultSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(result);
    expect(responseSchema.safeParse({ complete: true, processedPages: [1, 2], invoices: result.invoices }).success).toBe(false);
    const request = await requests[0]!.json();
    expect(request.model).toBe("gpt-6-luna");
    expect(request.input).toHaveLength(1);
    expect(request.input[0].role).toBe("user");
    expect(request.input[0].content.filter((part: { type: string }) => part.type === "input_image"))
      .toEqual([{ type: "input_image", image_url: jpeg }, { type: "input_image", image_url: jpeg }]);
    expect(request.input[0].content[0]).toMatchObject({ type: "input_text" });
    expect(request.input[0].content[0].text).toContain(JSON.stringify(identity));
    expect(request.questions.map((question: { name: string; type: string }) => [question.name, question.type]))
      .toEqual([["document_type", "choice"], ["restaurant_role", "choice"], ["readability", "choice"]]);
    expect(request.questions.map((question: { choices: { value: string }[] }) => question.choices.map(choice => choice.value)))
      .toEqual([["invoice", "credit_note", "quotation", "delivery_note", "other", "uncertain"],
        ["buyer", "seller", "other_buyer", "mention_only", "uncertain"], ["readable", "partially_readable", "unreadable", "uncertain"]]);
  });

  it("uses only the explicitly selected EU endpoint and freezes settings before source work", async () => {
    configure(); vi.stubEnv("OPENAI_API_REGION", "eu");
    let sent: Request | undefined;
    const result = await run(async (input, init) => { sent = new Request(input, init); return Response.json(syntheticDecisionsResponse()); }, {
      readPdf: async () => { vi.stubEnv("OPENAI_API_REGION", "global"); vi.stubEnv("OPENAI_API_KEY", "sk-different-synthetic-key-after-entry-freeze"); return pages(); },
    });
    expect(sent?.url).toBe("https://eu.api.openai.com/v1/decisions");
    expect(sent?.headers.get("authorization")).toBe("Bearer sk-synthetic-decisions-key-without-real-credentials");
    expect(result.invoices[0]?.invoiceScreening?.region).toBe("eu");
  });

  it.each([
    ["MERCURIAL_SCREENING_PROVIDER", ""], ["MERCURIAL_SCREENING_PROVIDER", "responses"],
    ["OPENAI_API_KEY", undefined], ["OPENAI_API_KEY", ""], ["OPENAI_API_KEY", "PRIVATE_KEY_SENTINEL\ninvalid"],
    ["OPENAI_API_REGION", ""], ["OPENAI_API_REGION", "https://private.example"],
    ["MERCURIAL_CLEF_URL", "https://lpst-mercurial-invoice-screening.synthetic-account.workers.dev/screen"],
    ["MERCURIAL_CLEF_KEY", "synthetic_clef_key_with_32_characters"],
  ])("fails closed before reading source for invalid or conflicting %s setting %#", async (name, value) => {
    configure(); vi.stubEnv(name!, value);
    let reads = 0; let calls = 0;
    const work = extractInvoices({ ...source, readBytes: async () => { reads++; return bytes; } }, {
      ...{ trustedIdentity: identity, readPdf: async () => pages(), renderJpegPage: async () => jpeg,
        infer: async () => ({ complete: true, processedPages: [1], invoices: [syntheticInvoice()] }) },
      screeningFetch: async () => { calls++; return Response.json(syntheticDecisionsResponse()); },
      renderPage: async () => "data:image/png;base64,AA==",
    });
    await expect(work).rejects.toMatchObject({ code: "invalid_response", retry: "never" });
    expect(reads).toBe(0); expect(calls).toBe(0);
  });

  it.each(["OPENAI_API_KEY", "OPENAI_API_REGION"])("preserves financial extraction when unused %s does not select screening", async name => {
    configure(); vi.stubEnv("MERCURIAL_SCREENING_PROVIDER", undefined);
    if (name === "OPENAI_API_REGION") { vi.stubEnv("OPENAI_API_KEY", undefined); vi.stubEnv("OPENAI_API_REGION", "global"); }
    let screened = 0; let rendered = 0;
    const result = await run(async () => { screened++; return Response.json(syntheticDecisionsResponse()); }, {
      renderJpegPage: async () => { rendered++; return jpeg; },
    });
    expect(result.invoices[0]?.kind).toBe("purchase_invoice");
    expect(result.invoices[0]?.invoiceScreening).toBeUndefined();
    expect(screened).toBe(0); expect(rendered).toBe(0);
  });

  it.each([
    ["model mismatch", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.model = "gpt-6-sol"; }],
    ["missing question", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers.pop(); }],
    ["duplicate question", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[1] = value.answers[0]!; }],
    ["unexpected question", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[1]!.name = "private_question"; }],
    ["wrong answer type", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[0]!.type = "score"; }],
    ["unknown choice", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[0]!.choice = "paid"; }],
    ["missing option", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[0]!.probabilities.pop(); }],
    ["duplicate option", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[0]!.probabilities[1] = value.answers[0]!.probabilities[0]!; }],
    ["bad probability sum", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[0]!.probabilities[0]!.probability = 0.1; }],
    ["non-finite probability", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[0]!.probabilities[0]!.probability = Number.NaN; }],
    ["non-finite confidence", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[0]!.confidence = Number.POSITIVE_INFINITY; }],
    ["wrong selected option", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.answers[0]!.choice = "other"; }],
    ["negative usage", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.usage.input_tokens = -1; }],
    ["fractional usage", (value: ReturnType<typeof syntheticDecisionsResponse>) => { value.usage.total_tokens = 120.5; }],
  ])("rejects %s without performing financial inference", async (_reason, change) => {
    configure(); const answer = syntheticDecisionsResponse(); change(answer);
    let financialCalls = 0;
    await expect(run(async () => Response.json(answer), { infer: async () => { financialCalls++; return {}; } }))
      .rejects.toMatchObject({ code: "invalid_response", retry: "never" });
    expect(financialCalls).toBe(0);
  });

  it("suspends a question-level refusal without retrying or making a financial request", async () => {
    configure(); const answer = syntheticDecisionsResponse();
    const refused = { ...answer, answers: [{ name: "document_type", type: "refusal" }, ...answer.answers.slice(1)] };
    let screeningCalls = 0; let financialCalls = 0;
    await expect(run(async () => { screeningCalls++; return Response.json(refused); }, { infer: async () => { financialCalls++; return {}; } }))
      .rejects.toMatchObject({ code: "suspended", retry: "suspended" });
    expect(screeningCalls).toBe(1); expect(financialCalls).toBe(0);
  });

  it.each([
    ["redirect", () => new Response("PRIVATE_PROVIDER_SENTINEL", { status: 302, headers: { location: "https://private.example" } })],
    ["server failure", () => new Response("PRIVATE_PROVIDER_SENTINEL", { status: 503 })],
  ])("rejects %s without redirecting, retrying or exposing response text", async (_reason, response) => {
    configure(); let calls = 0;
    const work = run(async (_input, init) => {
      calls++; expect(init?.redirect).toBe("error"); expect(init?.cache).toBe("no-store"); return response();
    });
    await expect(work).rejects.toMatchObject({ code: "network", retry: "later" });
    await expect(work).rejects.not.toThrow("PRIVATE_PROVIDER_SENTINEL");
    expect(calls).toBe(1);
  });

  it.each([401, 402, 403, 429])("suspends screening HTTP %i after one request without exposing provider details", async status => {
    configure(); let screened = 0; let financial = 0;
    const work = run(async () => { screened++; return new Response("PRIVATE_PROVIDER_SENTINEL", { status }); }, {
      infer: async () => { financial++; return {}; },
    });
    await expect(work).rejects.toMatchObject({ code: "suspended", retry: "suspended" });
    await expect(work).rejects.not.toThrow("PRIVATE_PROVIDER_SENTINEL");
    expect(screened).toBe(1); expect(financial).toBe(0);
  });

  it("rejects an input-size response as a visible permanent limit", async () => {
    configure();
    await expect(run(async () => new Response("PRIVATE_PROVIDER_SENTINEL", { status: 413 })))
      .rejects.toMatchObject({ code: "limit", retry: "never" });
  });

  it.each([
    ["oversized stream", () => new Response("PRIVATE_PROVIDER_SENTINEL".repeat(4000), { headers: { "content-type": "application/json" } })],
    ["declared oversize", () => new Response("{}", { headers: { "content-type": "application/json", "content-length": "65537" } })],
    ["wrong content type", () => new Response("{}", { headers: { "content-type": "text/plain" } })],
    ["malformed utf8", () => new Response(Buffer.from([0xc0]), { headers: { "content-type": "application/json" } })],
  ])("bounds and rejects %s before any financial request", async (_reason, response) => {
    configure(); let financialCalls = 0;
    await expect(run(async () => response(), { infer: async () => { financialCalls++; return {}; } }))
      .rejects.toMatchObject({ code: "invalid_response" });
    expect(financialCalls).toBe(0);
  });

  it.each(["source mismatch", "missing identity", "remote image", "missing page"])("sends no screening request on %s", async reason => {
    configure(); let calls = 0;
    const options = { trustedIdentity: reason === "missing identity" ? undefined : identity,
      readPdf: async () => reason === "missing page" ? [{ page: 2, text: "Facture synthétique", image: null }] : pages(),
      renderJpegPage: async () => reason === "remote image" ? "https://private.example/source" : jpeg,
      screeningFetch: async () => { calls++; return Response.json(syntheticDecisionsResponse()); },
      infer: async () => ({ complete: true, processedPages: [1], invoices: [syntheticInvoice()] }), renderPage: async () => "data:image/png;base64,AA==" };
    await expect(extractInvoices(reason === "source mismatch" ? { ...source, hash: "a".repeat(64) } : source, options))
      .rejects.toMatchObject({ code: reason === "missing page" ? "incomplete" : "invalid_response" });
    expect(calls).toBe(0);
  });

  it("honours the fifteen-second screening deadline even if fetch ignores abort", async () => {
    configure(); vi.useFakeTimers(); let signal: AbortSignal | null | undefined;
    const work = run(async (_input, init) => { signal = init?.signal; return await new Promise(() => {}); });
    const failed = expect(work).rejects.toMatchObject({ code: "timeout", retry: "later" });
    await vi.advanceTimersByTimeAsync(15_000);
    await failed; expect(signal?.aborted).toBe(true);
  });

  it("cancels a stalled response within the shorter shared extraction budget", async () => {
    configure(); vi.useFakeTimers(); let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } });
    const work = run(async () => new Response(stream, { headers: { "content-type": "application/json" } }), { timeBudgetMs: 100 });
    const failed = expect(work).rejects.toMatchObject({ code: "timeout" });
    await vi.advanceTimersByTimeAsync(100);
    await failed; expect(cancelled).toBe(true);
  });

  it.each([5, 16])("preserves complete ordinary extraction for %i pages", async count => {
    configure(); let screeningCalls = 0; const rendered: number[] = [];
    const result = await run(async () => { screeningCalls++; return Response.json(syntheticDecisionsResponse()); }, {
      readPdf: async () => pages(count), renderJpegPage: async (_bytes, page) => { rendered.push(page); return jpeg; },
      infer: async () => ({ complete: true, processedPages: pages(count).map(page => page.page), invoices: [syntheticInvoice({ pages: pages(count).map(page => page.page) })] }),
    });
    expect(screeningCalls).toBe(0); expect(rendered).toEqual([]);
    expect(result.invoices[0]?.invoiceScreening).toBeUndefined(); expect(result.pageCount).toBe(count);
  });

  it.each([0, 0.99])("skips only a complete source-supported four-page publicity at reported confidence %f", async confidence => {
    configure(); let financialCalls = 0; const rendered: number[] = [];
    const result = await run(async () => Response.json(classifiedResponse(confidence)), {
      readPdf: async () => marketing(4), renderJpegPage: async (_bytes, page) => { rendered.push(page); return jpeg; },
      infer: async () => { financialCalls++; return {}; },
    });
    expect(rendered).toEqual([1, 2, 3, 4]); expect(financialCalls).toBe(0);
    expect(result.invoices[0]).toMatchObject({ kind: "non_invoice", pages: [1, 2, 3, 4], buyer: { name: null, taxId: null, address: null },
      seller: { name: null, taxId: null, address: null }, totals: { net: null, tax: null, gross: null }, lines: [], charges: [],
      invoiceScreening: { result: { documentType: { choice: "other", confidence }, pages: [1, 2, 3, 4] } } });
    expect(result.invoices[0]?.sourceContext?.nativePages).toEqual(marketing(4).map(({ page, text }) => ({ page, text })));
  });

  it.each([
    ["mixed transaction", () => [...marketing(), { page: 2, text: "Facture synthétique", image: null }]],
    ["unknown native content", () => [{ page: 1, text: `${marketing()[0]!.text}\nDétail inconnu: 50 EUR`, image: null }]],
    ["service transaction", () => [{ page: 1, text: `${marketing()[0]!.text}\nFacture prestation entretien\nTotal HT 50 EUR`, image: null }]],
    ["raster publicity", () => [{ page: 1, text: "", image: "data:image/png;base64,AA==" }]],
    ["invalid native unicode", () => [{ page: 1, text: `${marketing()[0]!.text}\u0000`, image: null }]],
  ])("retains full financial extraction despite other classification for %s", async (_reason, read) => {
    configure(); const nativePages = read(); const requested: number[][] = [];
    const result = await run(async () => Response.json(classifiedResponse(0.99)), { readPdf: async () => nativePages,
      infer: async input => { requested.push(input.map(page => page.page)); return { complete: true,
        processedPages: nativePages.map(page => page.page), invoices: [syntheticInvoice({ pages: nativePages.map(page => page.page) })] }; },
    });
    expect(requested).toEqual([nativePages.map(page => page.page)]);
    expect(result.invoices[0]?.kind).toBe("purchase_invoice");
  });

  it("does not turn a source page or provider addition into financial evidence", async () => {
    configure();
    const result = await run(async () => Response.json({ ...syntheticDecisionsResponse(),
      sourceContext: { nativePages: [{ page: 1, text: "PRIVATE_MODEL_QUOTE" }] }, totals: { net: "9999" } }));
    expect(result.invoices[0]?.sourceContext?.nativePages).toEqual([{ page: 1, text: "Facture synthétique" }]);
    expect(result.invoices[0]?.totals).toEqual(syntheticInvoice().totals);
    expect(JSON.stringify(result.invoices[0]?.invoiceScreening)).not.toContain("PRIVATE_MODEL_QUOTE");
  });
});
