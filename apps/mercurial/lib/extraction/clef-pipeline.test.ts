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
import type { PdfPage } from "./pdf";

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
const giftCardText = ["Bon Cadeau", "Coffret Démonstration", "Bon Cadeau N° : SYN-2026-001",
  "Valable jusqu'au : 01 octobre 2027", "Offert par : Personne synthétique",
  "Ce bon cadeau est valable un an à compter de la date d'émission.",
  "La durée de validité du bon cadeau ne pourra pas être étendue.",
  "Pensez à réserver en ligne sur notre site ou par téléphone", "en précisant le numéro de votre bon cadeau.",
  "01 00 00 00 00 · contact@restaurant.example", "1 rue Exemple · 75001 Paris", "@restaurant · www.restaurant.example"].join("\n");
const classifiedFetcher = (documentType = "other", readability = "readable", confidence = 0.25): typeof fetch => {
  const answer = provider();
  answer.answers.document_type = { ...choice(documentType, documentType === "other"
    ? { invoice: 0.04, credit_note: 0.05, quotation: 0.06, delivery_note: 0.02, other: 0.54, uncertain: 0.29 }
    : documentType === "uncertain" ? { invoice: 0.04, credit_note: 0.02, quotation: 0.02, delivery_note: 0.02, other: 0.4, uncertain: 0.5 }
    : { invoice: 0.8, credit_note: 0.04, quotation: 0.04, delivery_note: 0.04, other: 0.04, uncertain: 0.04 }), confidence };
  answer.answers.readability = choice(readability, readability === "readable"
    ? { readable: 0.85, partially_readable: 0.05, unreadable: 0.05, uncertain: 0.05 }
    : readability === "partially_readable" ? { readable: 0.1, partially_readable: 0.7, unreadable: 0.1, uncertain: 0.1 }
    : { readable: 0.1, partially_readable: 0.1, unreadable: 0.7, uncertain: 0.1 });
  const env: ScreeningEnvironment = { MERCURIAL_CLEF_KEY: key, AI: { run: async () => answer } };
  return async (input, init) => worker.fetch(new Request(input, init), env);
};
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

  it.each(["source_mismatch", "missing_identity", "worker_failure"])("stops before financial inference on %s", async (reason) => {
    configure(); const infer = vi.fn(); const renderJpegPage = vi.fn(async () => jpeg);
    const clefFetch = vi.fn(async () => new Response("private provider body", { status: 500 }));
    await expect(extractInvoices(reason === "source_mismatch" ? { ...source, hash: "a".repeat(64) } : source, {
      trustedIdentity: reason === "missing_identity" ? undefined : identity,
      readPdf: async () => pages(), infer, renderJpegPage, clefFetch,
    })).rejects.toMatchObject({ code: reason === "worker_failure" ? "network" : "invalid_response" });
    expect(infer).not.toHaveBeenCalled();
    if (reason !== "worker_failure") { expect(clefFetch).not.toHaveBeenCalled(); expect(renderJpegPage).not.toHaveBeenCalled(); }
  });

  it.each([0, 0.25, 0.99])("completes a source-supported native gift card with its logo without financial inference at reported confidence %f", async (confidence) => {
    configure();
    const infer = vi.fn(async () => ({ complete: true, processedPages: [1], invoices: [invoice] }));
    const result = await extractInvoices(source, { trustedIdentity: identity,
      readPdf: async () => [{ page: 1, text: giftCardText, image: "data:image/png;base64,AA==" }],
      renderJpegPage: async () => jpeg, clefFetch: classifiedFetcher("other", "readable", confidence), infer,
      renderPage: async () => "data:image/png;base64,AA==" });
    const extracted = result.invoices[0]!;
    expect(extracted.kind).toBe("non_invoice");
    expect(infer).not.toHaveBeenCalled();
    expect(extracted.pages).toEqual([1]);
    expect(extracted.evidence).toEqual([{ page: 1, text: giftCardText }]);
    expect(extracted.sourceContext?.nativePages).toEqual([{ page: 1, text: giftCardText }]);
    expect(extracted.clefScreening).toMatchObject({ documentId: source.id, sourceHash: source.hash,
      result: { pages: [1], documentType: { choice: "other", confidence } } });
    expect(extracted.seller).toEqual({ name: null, taxId: null, address: null });
    expect(extracted.buyer).toEqual({ name: null, taxId: null, address: null });
    expect(extracted.totals).toEqual({ net: null, tax: null, gross: null });
    expect(extracted.lines).toEqual([]); expect(extracted.charges).toEqual([]);
    expect(extracted.number).toBeNull(); expect(extracted.date).toBeNull(); expect(extracted.currency).toBeNull();
    expect(extracted.issues).toContain("classification_only_non_invoice");
    expect(result).toMatchObject({ pageCount: 1, complete: true, issues: [] });
    expect(extractionResultSchema.safeParse(result).success).toBe(true);
    expect(assessInvoice(extracted, identity).status).toBe("excluded");
  });

  it("skips explicitly promotional native pages only when every complete page supplies the marketing designation and terms", async () => {
    configure();
    const nativePages = [1, 2].map(page => ({ page, image: null,
      text: `Document publicitaire\nCatalogue promotionnel synthétique, page ${page}\nOffre valable du 01/10/2026 au 31/10/2026\nSans valeur contractuelle\nProduit exemple proposé au tarif de 5 EUR.` }));
    const infer = vi.fn(async () => ({ complete: true, processedPages: [1, 2], invoices: [{ ...invoice, pages: [1, 2] }] }));
    const result = await extractInvoices(source, { trustedIdentity: identity, readPdf: async () => nativePages,
      renderJpegPage: async () => jpeg, clefFetch: classifiedFetcher(), infer,
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(result.invoices[0]?.kind).toBe("non_invoice");
    expect(infer).not.toHaveBeenCalled();
    expect(result.invoices[0]?.pages).toEqual([1, 2]);
    expect(result.invoices[0]?.evidence).toEqual(nativePages.map(({ page, text }) => ({ page, text })));
    expect(result.invoices[0]?.lines).toEqual([]); expect(result.invoices[0]?.charges).toEqual([]);
    expect(result.invoices[0]?.clefScreening?.result.pages).toEqual([1, 2]);
  });

  it.each([
    ["Italian invoice", "Fattura n. IT-2026-001\nAcquirente: LE PETIT ST THOMAS\nServizi tecnici\nImporto netto EUR 24,00\nIVA EUR 4,80\nTotale EUR 28,80"],
    ["German invoice", "RECHNUNG DE-2026-001\nEmpfänger LE PETIT ST THOMAS\nNettobetrag EUR 24,00\nMwSt EUR 4,80\nGesamtbetrag EUR 28,80"],
    ["unknown native field", "Observation supplémentaire sans qualification"],
  ])("retains ordinary extraction for publicity with an appended %s", async (_name, appended) => {
    configure();
    const text = `Document publicitaire\nCatalogue promotionnel synthétique\nOffre valable du 01/10/2026 au 31/10/2026\nSans valeur contractuelle\n${appended}`;
    const infer = vi.fn(async () => ({ complete: true, processedPages: [1], invoices: [invoice] }));
    const result = await extractInvoices(source, { trustedIdentity: identity,
      readPdf: async () => [{ page: 1, text, image: null }],
      renderJpegPage: async () => jpeg, clefFetch: classifiedFetcher(), infer,
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(infer).toHaveBeenCalledOnce();
    expect(result.invoices[0]?.kind).toBe("purchase_invoice");
  });

  it.each([
    { name: "unsupported other", text: "Document synthétique sans classification source", documentType: "other", readability: "readable" },
    { name: "uncertain voucher", text: giftCardText, documentType: "uncertain", readability: "readable" },
    { name: "partially readable voucher", text: giftCardText, documentType: "other", readability: "partially_readable" },
    { name: "unreadable voucher", text: giftCardText, documentType: "other", readability: "unreadable" },
    { name: "image-only brochure", text: "", documentType: "other", readability: "readable" },
    { name: "gift card with invoice", text: `${giftCardText}\nFacture SERVICE-001\nTotal TTC 24,00 EUR`, documentType: "other", readability: "readable" },
    { name: "unknown voucher field", text: `${giftCardText}\nMention supplémentaire : Exemple synthétique`, documentType: "other", readability: "readable" },
    { name: "invoice shown beside voucher logo", text: giftCardText, documentType: "invoice", readability: "readable" },
    { name: "marketing title alone", text: "Catalogue promotionnel synthétique\nServices techniques 20 EUR", documentType: "other", readability: "readable" },
    { name: "marketing with unknown raster content", text: "Document publicitaire\nCatalogue promotionnel synthétique\nOffre valable du 01/10/2026 au 31/10/2026\nSans valeur contractuelle", documentType: "other", readability: "readable" },
    { name: "malformed native text", text: `${giftCardText}\u0000`, documentType: "other", readability: "readable" },
    { name: "oversized native text", text: `${giftCardText}${" ".repeat(8300)}`, documentType: "other", readability: "readable" },
  ])("retains financial inference for $name", async ({ text, documentType, readability }) => {
    configure();
    const infer = vi.fn(async () => ({ complete: true, processedPages: [1], invoices: [invoice] }));
    const result = await extractInvoices(source, { trustedIdentity: identity,
      readPdf: async () => [{ page: 1, text, image: "data:image/png;base64,AA==" }],
      renderJpegPage: async () => jpeg, clefFetch: classifiedFetcher(documentType, readability), infer,
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(infer).toHaveBeenCalled();
    expect(result.invoices[0]?.kind).toBe("purchase_invoice");
  });

  it("retains inference when an otherwise qualified gift card shares a PDF with an invoice page", async () => {
    configure();
    const nativePages = [{ page: 1, text: giftCardText, image: null },
      { page: 2, text: "Facture SERVICES-001\nServices techniques\nTotal TTC 24,00 EUR", image: null }];
    const infer = vi.fn(async () => ({ complete: true, processedPages: [1, 2], invoices: [{ ...invoice, pages: [1, 2] }] }));
    const result = await extractInvoices(source, { trustedIdentity: identity, readPdf: async () => nativePages,
      renderJpegPage: async () => jpeg, clefFetch: classifiedFetcher(), infer,
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(infer).toHaveBeenCalled();
    expect(result.invoices[0]?.kind).toBe("purchase_invoice");
  });

  it("retains a possible services invoice appended to otherwise explicit native publicity", async () => {
    configure();
    const text = "Document publicitaire\nCatalogue promotionnel synthétique\nOffre valable du 01/10/2026 au 31/10/2026\nSans valeur contractuelle\nBill to Restaurant synthétique\nTechnical services\nAmount due EUR 24.00";
    const infer = vi.fn(async () => ({ complete: true, processedPages: [1], invoices: [invoice] }));
    const result = await extractInvoices(source, { trustedIdentity: identity, readPdf: async () => [{ page: 1, text, image: null }],
      renderJpegPage: async () => jpeg, clefFetch: classifiedFetcher(), infer,
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(infer).toHaveBeenCalled();
    expect(result.invoices[0]?.kind).toBe("purchase_invoice");
  });

  it("retains a services-only purchase invoice even when Clef calls it other", async () => {
    configure();
    const service = { ...invoice, lines: [], charges: [{ ...invoice.lines[0]!, kind: "fee" as const }] };
    const infer = vi.fn(async () => ({ complete: true, processedPages: [1], invoices: [service] }));
    const result = await extractInvoices(source, { trustedIdentity: identity,
      readPdf: async () => [{ page: 1, text: "Invoice SERVICES-001\nBill to Restaurant synthétique\nTechnical services\nAmount due EUR 24.00", image: null }],
      renderJpegPage: async () => jpeg, clefFetch: classifiedFetcher(), infer,
      renderPage: async () => "data:image/png;base64,AA==" });
    expect(infer).toHaveBeenCalled();
    expect(result.invoices[0]?.kind).toBe("purchase_invoice");
    expect(result.invoices[0]?.charges).toEqual(service.charges);
  });

  it.each([5, 10, 16])("sends all %i PDF pages to ordinary extraction and bypasses Clef completely", async (count) => {
    configure();
    const nativePages = pages(count);
    const numbers = nativePages.map(page => page.page);
    const infer = vi.fn(async (_inputPages: PdfPage[]) => ({ complete: true, processedPages: numbers, invoices: [{ ...invoice, pages: numbers }] }));
    const clefFetch = vi.fn(); const renderJpegPage = vi.fn();
    const result = await extractInvoices(source, { trustedIdentity: identity, readPdf: async () => nativePages,
      infer, clefFetch, renderJpegPage, renderPage: async () => "data:image/png;base64,AA==" });
    expect(result).toMatchObject({ pageCount: count, complete: true });
    expect(result.invoices[0]?.pages).toEqual(numbers);
    expect(infer.mock.calls[0]?.[0]).toEqual(nativePages);
    expect(clefFetch).not.toHaveBeenCalled(); expect(renderJpegPage).not.toHaveBeenCalled();
    expect(result.invoices[0]?.clefScreening).toBeUndefined();
  });

  it("rejects a partial four-page financial result for a complete five-page PDF", async () => {
    configure();
    await expect(extractInvoices(source, { trustedIdentity: identity, readPdf: async () => pages(5),
      infer: async () => ({ complete: true, processedPages: [1, 2, 3, 4], invoices: [{ ...invoice, pages: [1, 2, 3, 4] }] })
    })).rejects.toMatchObject({ code: "incomplete" });
  });

  it("makes the complete PDF page bound visible and permanent even with a custom reader and Clef disabled", async () => {
    vi.stubEnv("MERCURIAL_CLEF_URL", undefined); vi.stubEnv("MERCURIAL_CLEF_KEY", undefined);
    const infer = vi.fn(async () => ({ complete: true, processedPages: pages(17).map(page => page.page), invoices: [{ ...invoice, pages: pages(17).map(page => page.page) }] }));
    await expect(extractInvoices(source, { readPdf: async () => pages(17), infer,
      renderPage: async () => "data:image/png;base64,AA==" })).rejects.toMatchObject({ code: "limit", retry: "never" });
    expect(infer).not.toHaveBeenCalled();
  });
});
