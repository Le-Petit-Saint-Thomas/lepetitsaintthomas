import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker, { type ScreeningEnvironment } from "../../../../services/mercurial/invoice-screening/index.mjs";
import { extractInvoices } from "./index";
import { extractionResultSchema, type PdfSource } from "../contracts";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { assessInvoice } from "../pricing/assessment";
import { invoiceFingerprint } from "../imports/fingerprint";
import { responseSchema } from "./response-schema";

const key = "synthetic_clef_key_with_32_characters";
const url = "https://lpst-mercurial-invoice-screening.synthetic-account.workers.dev/screen";
const jpeg = "data:image/jpeg;base64,/9j/wAALCAABAAEBAREA/9oACAEBAAA/AP/Z";
const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const bytes = syntheticPdf(["Facture synthétique sans qualification financière"]);
const source: PdfSource = { id: "document-synthetic", hash: createHash("sha256").update(bytes).digest("hex"),
  origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes };
const invoice = syntheticInvoice();
const pages = (count = 1) => Array.from({ length: count }, (_, i) => ({ page: i + 1, text: "Facture synthétique", image: null }));
const choice = (selected: string, probabilities: Record<string, number>) => ({ type: "choice", choice: selected, confidence: 0.8, probabilities });
const provider = () => ({ model: "clef", answers: {
  document_type: choice("invoice", { invoice: 0.8, credit_note: 0.04, quotation: 0.04, delivery_note: 0.04, other: 0.04, uncertain: 0.04 }),
  restaurant_role: choice("buyer", { buyer: 0.8, seller: 0.05, other_buyer: 0.05, mention_only: 0.05, uncertain: 0.05 }),
  readability: choice("readable", { readable: 0.85, partially_readable: 0.05, unreadable: 0.05, uncertain: 0.05 }),
}, usage: { input_tokens: 120, output_tokens: 0 } });
const configure = () => { vi.stubEnv("MERCURIAL_CLEF_URL", url); vi.stubEnv("MERCURIAL_CLEF_KEY", key); };
afterEach(() => vi.unstubAllEnvs());

describe("Clef screening in the current importer", () => {
  it("screens every page once and persists source-bound private results without admitting prices", async () => {
    configure();
    const screened: Request[] = [];
    const renders: number[] = [];
    const env: ScreeningEnvironment = { MERCURIAL_CLEF_KEY: key, AI: { run: async () => provider() } };
    const fetcher: typeof fetch = async (input, init) => {
      const request = new Request(input, init); screened.push(request.clone()); return worker.fetch(request, env);
    };
    const result = await extractInvoices(source, { trustedIdentity: identity, readPdf: async () => pages(2),
      renderJpegPage: async (_bytes, page) => { renders.push(page); return jpeg; }, clefFetch: fetcher,
      infer: async () => { expect(screened).toHaveLength(1); return { complete: true, processedPages: [1, 2], invoices: [{ ...invoice, pages: [1, 2] }] }; },
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(renders).toEqual([1, 2]);
    const sent = await screened[0]!.json();
    expect(sent.identity).toEqual(identity);
    expect(sent.pages.map((page: { page: number }) => page.page)).toEqual([1, 2]);
    const extracted = result.invoices[0]!;
    expect(extracted.clefScreening?.sourceHash).toBe(source.hash);
    expect(extracted.clefScreening?.documentId).toBe(source.id);
    expect(extracted.clefScreening?.result.pages).toEqual([1, 2]);
    expect(extracted.clefScreening?.images).toHaveLength(2);
    expect(extracted.lines).toEqual(invoice.lines);
    expect(assessInvoice(extracted, identity).status).toBe(assessInvoice({ ...extracted, clefScreening: undefined }, identity).status);
    expect(invoiceFingerprint(extracted)).toBe(invoiceFingerprint({ ...extracted, clefScreening: undefined }));
    expect(extractionResultSchema.safeParse(result).success).toBe(true);
    expect(responseSchema.safeParse({ complete: true, processedPages: [1, 2], invoices: [extracted] }).success).toBe(false);
  });

  it("uses the real JPEG renderer for a native-text PDF when Clef is enabled", async () => {
    configure();
    let rendered = "";
    const env: ScreeningEnvironment = { MERCURIAL_CLEF_KEY: key, AI: { run: async () => provider() } };
    const fetcher: typeof fetch = async (input, init) => {
      const request = new Request(input, init); rendered = (await request.clone().json()).pages[0].image; return worker.fetch(request, env);
    };
    const result = await extractInvoices(source, { trustedIdentity: identity, clefFetch: fetcher,
      readPdf: async () => pages(), infer: async () => ({ complete: true, processedPages: [1], invoices: [invoice] }),
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(rendered).toMatch(/^data:image\/jpeg;base64,/);
    expect(result.invoices[0]?.clefScreening?.result.documentType.choice).toBe("invoice");
  });

  it("does not screen documents when configuration is absent", async () => {
    vi.stubEnv("MERCURIAL_CLEF_URL", undefined); vi.stubEnv("MERCURIAL_CLEF_KEY", undefined);
    const clefFetch = vi.fn(); const renderJpegPage = vi.fn();
    const result = await extractInvoices(source, { clefFetch, renderJpegPage, readPdf: async () => pages(),
      infer: async () => ({ complete: true, processedPages: [1], invoices: [invoice] }), renderPage: async () => "data:image/png;base64,AA==" });
    expect(clefFetch).not.toHaveBeenCalled(); expect(renderJpegPage).not.toHaveBeenCalled();
    expect(result.invoices[0]?.clefScreening).toBeUndefined();
  });

  it.each(["page_limit", "source_mismatch", "missing_identity", "worker_failure"])("stops before financial inference on %s", async (reason) => {
    configure(); const infer = vi.fn(); const renderJpegPage = vi.fn(async () => jpeg);
    const clefFetch = vi.fn(async () => new Response("private provider body", { status: 500 }));
    await expect(extractInvoices(reason === "source_mismatch" ? { ...source, hash: "a".repeat(64) } : source, {
      trustedIdentity: reason === "missing_identity" ? undefined : identity,
      readPdf: async () => pages(reason === "page_limit" ? 5 : 1), infer, renderJpegPage, clefFetch,
    })).rejects.toMatchObject({ code: reason === "page_limit" ? "limit" : reason === "worker_failure" ? "network" : "invalid_response" });
    expect(infer).not.toHaveBeenCalled();
    if (reason !== "worker_failure") { expect(clefFetch).not.toHaveBeenCalled(); expect(renderJpegPage).not.toHaveBeenCalled(); }
  });
});
