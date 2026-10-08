import { describe, expect, it, vi } from "vitest";
import type { ExtractedInvoice, PdfSource } from "../contracts";
import { extractInvoices, ExtractionError } from "./index";
import type { PdfPage } from "./pdf";
import { assessInvoice } from "../pricing/assessment";
import { responseSchema } from "./response-schema";
import { openaiFinancialResponseSchema } from "./openai-financial-schema";
import { ProviderModelMismatchError } from "./errors";

const evidence = (page: number, text: string) => [{ page, text }];
const observed = (page: number, value: string) => ({ value, evidence: evidence(page, value) });
const party = (page: number, name: string) => ({ name: observed(page, name), taxId: null, address: null });
function line(id: string, page: number, description: string, kind: ExtractedInvoice["lines"][number]["kind"] = "product") {
  return { id, position: Number(id.slice(1)), description: observed(page, description), supplierReference: null,
    packaging: null, discounts: [], quantity: observed(page, "1"), quantityUnit: observed(page, "piece" as const),
    packFactors: [], unitPrice: observed(page, "15.00"), priceBasis: { unit: "piece" as const, quantity: "1", evidence: evidence(page, "piece") },
    netAmount: observed(page, "15.00"), kind, rawText: description, unitPriceColumn: null, issues: [] };
}
function invoice(id: string, pages: number[], kind: ExtractedInvoice["kind"] = "purchase_invoice") {
  const page = pages[0]!;
  return { id, documentId: "source", pages, kind, seller: party(page, "Fournisseur"), buyer: {
    ...party(page, "Restaurant"), name: { value: "Restaurant", evidence: evidence(page, "Facturé à : Restaurant") } },
    number: observed(page, id), date: observed(page, "2026-09-18"), currency: "EUR" as const,
    lines: [line("l1", page, "The vert"), line("l2", page, "The vert")], charges: [line("l3", page, "Livraison", "fee")],
    totals: { net: observed(page, "45.00"), tax: null, gross: null }, evidence: evidence(page, id), issues: [] };
}
const source: PdfSource = { id: "source", origin: { kind: "upload", externalId: null, connectionId: null },
  hash: "a".repeat(64), readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
const pages: PdfPage[] = [
  { page: 1, text: "Facture A\nThe vert 15.00\nLivraison", image: null },
  { page: 2, text: "Facture B\nThe vert 15.00", image: null },
];

describe("strict financial integration and unchanged source boundaries", () => {
  const billed = (id: string, description: string, amount: string, kind: "product" | "fee" = "product") => {
    const heading = "Designation | Quantite | Unite | PU HT | Montant HT";
    const row = `${description} | 1 | piece | ${amount} | ${amount}`;
    return { ...line(id, 1, description, kind), nonContentMeasurements: [], discounts: [],
      quantity: { value: "1", evidence: evidence(1, `${heading}\n${row}`) },
      quantityUnit: { value: "piece" as const, evidence: evidence(1, `${heading}\n${row}`) },
      unitPrice: { value: amount, evidence: evidence(1, `${heading}\n${row}`) },
      unitPriceColumn: observed(1, "PU HT"), priceBasis: null,
      netAmount: { value: amount, evidence: evidence(1, `${heading}\n${row}`) }, rawText: row };
  };
  const mixed = () => ({ ...invoice("A", [1]), nonBilledAmounts: [],
    lines: [billed("l1", "Article témoin", "15.00"), billed("l2", "Article témoin", "15.00"), billed("l3", "Article offert", "0.00")],
    charges: [billed("l4", "Location matériel", "12.00", "fee"), billed("l5", "Main-d'œuvre", "9.00", "fee")],
    totals: { net: observed(1, "51.00"), tax: null, gross: null } });
  const payload = () => ({ complete: true, processedPages: [1], invoices: [mixed()] });
  const local = { readPdf: async () => [pages[0]!], renderPage: async () => "data:image/png;base64,AA==" };

  it("retains merchandise, rental, service, repeated and genuinely zero-priced billed rows", async () => {
    const value = payload(); const before = structuredClone(value);
    expect(openaiFinancialResponseSchema.safeParse(value).success).toBe(true);
    const result = await extractInvoices(source, { ...local, infer: async () => value });
    expect(result.invoices[0]!.lines).toEqual(before.invoices[0]!.lines);
    expect(result.invoices[0]!.charges).toEqual(before.invoices[0]!.charges);
    const assessed = assessInvoice(result.invoices[0]!, { buyerNames: ["Restaurant"], buyerTaxIds: [] });
    expect(assessed.lines.filter(row => ["l4", "l5"].includes(row.printed.id)).map(row => row.status)).toEqual(["excluded", "excluded"]);
    expect(result.invoices[0]!.lines[2]!.netAmount!.value).toBe("0.00");
    expect(value).toEqual(before);
  });
  it.each([false, true])("retains the malformed tax attempt and allows only the existing one repair (badAgain=%s)", async badAgain => {
    const bad = { ...mixed(), seller: { ...mixed().seller, taxId: "synthetic-malformed-tax" } };
    const seen: unknown[] = []; let reason = "";
    const work = extractInvoices(source, { ...local, infer: async (_pages, _hash, repair) => {
      reason = repair ?? "";
      const value = { complete: true, processedPages: [1], invoices: [seen.length === 0 || badAgain ? bad : mixed()] };
      seen.push(structuredClone(value)); return value;
    } });
    if (badAgain) await expect(work).rejects.toMatchObject({ code: "invalid_response" });
    else expect((await work).invoices[0]!.lines).toEqual(mixed().lines);
    expect(seen).toHaveLength(2); expect(reason).toContain("seller.taxId");
    expect((seen[0] as any).invoices[0].seller.taxId).toBe("synthetic-malformed-tax");
  });
  it.each([new ExtractionError("suspended", "synthetic refusal"), new ProviderModelMismatchError()])("never repairs a refusal or wrong model: %s", async error => {
    let calls = 0;
    await expect(extractInvoices(source, { ...local, infer: async () => { calls++; throw error; } })).rejects.toBe(error);
    expect(calls).toBe(1);
  });
  it.each(["party", "quantity", "unit", "amount", "factor", "discount", "non-content", "non-billed", "invoice"])("rejects another invoice's page in %s evidence despite valid shape", async field => {
    const value: any = { complete: true, processedPages: [1, 2], invoices: [mixed(), { ...invoice("B", [2]), nonBilledAmounts: [] }] };
    const current = value.invoices[0]; const row = current.lines[0];
    const quote = evidence(2, "Valid-looking quote belonging to invoice B");
    if (field === "party") current.seller.name.evidence = quote;
    else if (field === "quantity") row.quantity.evidence = quote;
    else if (field === "unit") row.quantityUnit.evidence = quote;
    else if (field === "amount") row.netAmount.evidence = quote;
    else if (field === "factor") row.packFactors = [{ factor: "0.5", fromUnit: "piece", toUnit: "L", evidence: quote }];
    else if (field === "discount") row.discounts = [{ kind: "percent", value: "5", evidence: quote }];
    else if (field === "non-content") row.nonContentMeasurements = [{ value: "0.5", unit: "L", kind: "capacity", evidence: quote }];
    else if (field === "non-billed") current.nonBilledAmounts = [{ reason: "free_transport", description: { value: "Transport gratuit", evidence: quote }, amount: { value: "5", evidence: quote } }];
    else current.evidence = quote;
    expect(responseSchema.safeParse(value).success).toBe(true);
    let calls = 0;
    await expect(extractInvoices(source, { ...local, readPdf: async () => pages,
      infer: async () => { calls++; return value; } })).rejects.toMatchObject({ code: "invalid_response", message: "Evidence references another invoice page" });
    expect(calls).toBe(2);
  });
  it("keeps evidence on an established continuation within its own invoice", async () => {
    const value = payload(); value.processedPages = [1, 2]; value.invoices[0]!.pages = [1, 2];
    value.invoices[0]!.evidence = evidence(2, "Facture A — suite");
    const result = await extractInvoices(source, { ...local, readPdf: async () => pages, infer: async () => value });
    expect(result.invoices[0]!.pages).toEqual([1, 2]);
    expect(result.invoices[0]!.evidence).toEqual(value.invoices[0]!.evidence);
  });
  it("records that schema validity alone cannot detect an omitted source row", () => {
    const shortened = payload(); shortened.invoices[0]!.lines.pop();
    expect(openaiFinancialResponseSchema.safeParse(shortened).success).toBe(true);
    expect(responseSchema.safeParse(shortened).success).toBe(true);
    expect(shortened.invoices[0]!.lines).toHaveLength(2);
    // There is no model-independent source row-count oracle in the contract.
  });
});

describe("extractInvoices", () => {
  it("uses one role-only visual slot for an exclusive native party conflict and preserves financial rows", async () => {
    const text = "Facture n° A\nÉmetteur : Restaurant\n12 rue des Fleurs, 75001 Paris\nSIRET 12345678900012\nFacturé à : Client synthétique\n8 rue du Port, 75002 Paris";
    const initial = { ...invoice("A", [1], "sales_invoice"), seller: party(1, "Client synthétique"), buyer: party(1, "Restaurant") };
    const sellerBlock = "Émetteur : Restaurant\n12 rue des Fleurs, 75001 Paris\nSIRET 12345678900012";
    const buyerBlock = "Facturé à : Client synthétique\n8 rue du Port, 75002 Paris";
    let fullCalls = 0;
    let roleCalls = 0;
    const result = await extractInvoices(source, { trustedIdentity: { buyerNames: ["Restaurant"], buyerTaxIds: [] },
      readPdf: async () => [{ page: 1, text, image: null }],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => { fullCalls++; return { complete: true, processedPages: [1], invoices: [initial] }; },
      inferRoles: async (visual, _hash, locators) => {
        roleCalls++;
        expect(visual).toHaveLength(1);
        expect(visual[0]?.image).toBeTruthy();
        expect(locators).toEqual([{ id: "A", pages: [1] }]);
        return { documentId: "source", complete: true, reviews: [{ invoiceId: "A", pages: [1], decision: "roles_established",
          issuer: { name: { value: "Restaurant", evidence: evidence(1, sellerBlock) }, taxId: null,
            address: { value: "12 rue des Fleurs, 75001 Paris", evidence: evidence(1, sellerBlock) } },
          billedRecipient: { name: { value: "Client synthétique", evidence: evidence(1, buyerBlock) }, taxId: null,
            address: { value: "8 rue du Port, 75002 Paris", evidence: evidence(1, buyerBlock) } },
          issuerSupport: evidence(1, sellerBlock), recipientSupport: evidence(1, buyerBlock),
          paymentContext: { role: "absent", evidence: [] }, contradictions: [], unresolvedReasons: [] }] };
      },
    });
    expect([fullCalls, roleCalls]).toEqual([1, 1]);
    expect(result.invoices[0]?.seller.name?.value).toBe("Restaurant");
    expect(result.invoices[0]?.kind).toBe("sales_invoice");
    expect(result.invoices[0]?.lines).toEqual(initial.lines);
    expect(result.invoices[0]?.priorPartyObservations?.seller).toEqual(initial.seller);
  });

  it.each(["scan", "shared", "mixed"] as const)("retains full visual recovery for a %s PDF", async (mode) => {
    const conflicted = { ...invoice("A", [1], "sales_invoice"), buyer: party(1, "Restaurant") };
    const financial = { ...invoice("B", mode === "shared" ? [1] : [2]),
      totals: { net: observed(mode === "shared" ? 1 : 2, "99.00"), tax: null, gross: null } };
    const initial = mode === "scan" ? [conflicted] : mode === "shared" ? [conflicted, invoice("B", [1])] : [conflicted, financial];
    const pdfPages = mode === "scan" ? [{ page: 1, text: "", image: null }]
      : mode === "shared" ? [{ page: 1, text: "Facture n° A", image: null }]
        : [{ page: 1, text: "Facture n° A", image: null }, { page: 2, text: "Facture n° B", image: null }];
    let fullCalls = 0;
    let roleCalls = 0;
    await extractInvoices(source, { trustedIdentity: { buyerNames: ["Restaurant"], buyerTaxIds: [] },
      readPdf: async () => pdfPages, renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => { fullCalls++; return { complete: true, processedPages: pdfPages.map((page) => page.page), invoices: initial }; },
      inferRoles: async () => { roleCalls++; return {}; },
    });
    expect([fullCalls, roleCalls]).toEqual([2, 0]);
  });

  it("keeps an invalid role answer indeterminate and propagates provider suspension", async () => {
    const initial = { ...invoice("A", [1], "sales_invoice"), buyer: party(1, "Restaurant") };
    const base = { trustedIdentity: { buyerNames: ["Restaurant"], buyerTaxIds: [] },
      readPdf: async () => [{ page: 1, text: "Facture n° A", image: null }],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [initial] }) };
    const invalid = await extractInvoices(source, { ...base, inferRoles: async () => ({}) });
    expect(invalid.invoices[0]?.kind).toBe("sales_invoice");
    expect(invalid.invoices[0]?.seller).toEqual(initial.seller);
    expect(assessInvoice(invalid.invoices[0]!, base.trustedIdentity).status).toBe("indeterminate");
    await expect(extractInvoices(source, { ...base,
      inferRoles: async () => { throw new ExtractionError("suspended", "synthetic refusal"); } }))
      .rejects.toMatchObject({ code: "suspended" });
  });

  it("cuts off a slow source read within the caller's total budget", async () => {
    vi.useFakeTimers();
    try {
      const slowSource = { ...source, readBytes: () => new Promise<Uint8Array>((resolve) =>
        setTimeout(() => resolve(new Uint8Array([37, 80, 68, 70, 45])), 200)) };
      const work = extractInvoices(slowSource, { timeBudgetMs: 100,
        readPdf: async () => [pages[0]!],
        infer: async () => ({ complete: true, processedPages: [1], invoices: [invoice("A", [1])] }) });
      const outcome = work.then(() => "success", (error: { code?: string }) => error.code);
      await vi.advanceTimersByTimeAsync(250);
      expect(await outcome).toBe("timeout");
    } finally { vi.useRealTimers(); }
  });

  it("cuts off PDF parsing inside the same budget", async () => {
    vi.useFakeTimers();
    try {
      let inferCalls = 0;
      const work = extractInvoices(source, { timeBudgetMs: 100,
        readPdf: async () => new Promise<PdfPage[]>((resolve) => setTimeout(() => resolve([pages[0]!]), 200)),
        infer: async () => { inferCalls++; return { complete: true, processedPages: [1], invoices: [invoice("A", [1])] }; },
      });
      const outcome = work.then(() => "success", (error: { code?: string }) => error.code);
      await vi.advanceTimersByTimeAsync(250);
      expect(await outcome).toBe("timeout");
      expect(inferCalls).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it("cuts off sequential visual renders before starting another page past the budget", async () => {
    vi.useFakeTimers();
    try {
      const manyPages = Array.from({ length: 8 }, (_, index) => ({ page: index + 1, text: "header", image: null }));
      const conflicting = { ...invoice("A", manyPages.map((page) => page.page)),
        totals: { net: observed(1, "99.00"), tax: null, gross: null } };
      const started: number[] = [];
      let calls = 0;
      const work = extractInvoices(source, { timeBudgetMs: 100,
        readPdf: async () => manyPages,
        renderPage: async () => { started.push(Date.now()); await new Promise((resolve) => setTimeout(resolve, 29)); return "data:image/png;base64,AA=="; },
        infer: async () => { calls++; return { complete: true, processedPages: manyPages.map((page) => page.page), invoices: [conflicting] }; },
      });
      const outcome = work.then(() => "success", (error: { code?: string }) => error.code);
      const begin = Date.now();
      await vi.advanceTimersByTimeAsync(350);
      expect(await outcome).toBe("timeout");
      expect(calls).toBe(1);
      expect(started.every((time) => time - begin < 100)).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it("does not admit a schema retry that finishes after the caller aborts", async () => {
    vi.useFakeTimers();
    try {
      const controller = new AbortController();
      let calls = 0;
      const work = extractInvoices(source, { timeBudgetMs: 200, signal: controller.signal,
        readPdf: async () => [pages[0]!],
        infer: async () => {
          calls++;
          await new Promise((resolve) => setTimeout(resolve, 70));
          return { complete: true, processedPages: [1], invoices: [calls === 1
            ? { ...invoice("A", [1]), lines: [{}] } : invoice("A", [1])] };
        },
      });
      const outcome = work.then(() => "success", (error: { code?: string }) => error.code);
      setTimeout(() => controller.abort(), 100);
      await vi.advanceTimersByTimeAsync(160);
      expect(await outcome).toBe("timeout");
      expect(calls).toBe(2);
    } finally { vi.useRealTimers(); }
  });
  it("does not admit two individually valid provider calls that exceed the combined budget", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const work = extractInvoices(source, { timeBudgetMs: 200,
        readPdf: async () => [pages[0]!],
        infer: async () => {
          calls++;
          await new Promise((resolve) => setTimeout(resolve, 110));
          return { complete: true, processedPages: [1], invoices: [calls === 1
            ? { ...invoice("A", [1]), lines: [{}] } : invoice("A", [1])] };
        },
      });
      const outcome = work.then(() => "success", (error: { code?: string }) => error.code);
      await vi.advanceTimersByTimeAsync(250);
      expect(await outcome).toBe("timeout");
      expect(calls).toBe(2);
    } finally { vi.useRealTimers(); }
  });
  it("retains two invoices and repeated product rows while separating fees", async () => {
    const result = await extractInvoices(source, { readPdf: async () => pages, infer: async () => ({
      complete: true, processedPages: [1, 2], invoices: [invoice("A", [1]), invoice("B", [2])],
    }) });
    expect(result.invoices).toHaveLength(2);
    expect(result.invoices[0]?.lines.map((item) => item.description.value)).toEqual(["The vert", "The vert"]);
    expect(result.invoices[0]?.charges.map((item) => item.kind)).toEqual(["fee"]);
  });

  it("keeps a restaurant sales invoice excluded by its document kind", async () => {
    const result = await extractInvoices(source, { trustedIdentity: { buyerNames: ["Restaurant"], buyerTaxIds: [] },
      readPdf: async () => [pages[0]!], infer: async () => ({
      complete: true, processedPages: [1], invoices: [{ ...invoice("A", [1], "sales_invoice"),
        seller: party(1, "Restaurant"), buyer: party(1, "Client synthétique") }],
    }) });
    expect(result.invoices[0]?.kind).toBe("sales_invoice");
  });

  it("visually rechecks a sales classification when the trusted restaurant is the buyer", async () => {
    let attempts = 0;
    const result = await extractInvoices(source, {
      trustedIdentity: { buyerNames: ["Restaurant"], buyerTaxIds: [] },
      readPdf: async () => [pages[0]!], renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1],
        invoices: [invoice("A", [1], ++attempts === 1 ? "sales_invoice" : "purchase_invoice")] }),
    });
    expect(result.invoices[0]?.kind).toBe("purchase_invoice");
    expect(result.invoices[0]?.issues).toEqual([]);
  });

  it("uses printed billing labels to recheck a reversed seller and buyer", async () => {
    const printed = invoice("A", [1]);
    const seller = { ...party(1, "Atelier synthétique"),
      name: { value: "Atelier synthétique", evidence: evidence(1, "Émetteur : Atelier synthétique") } };
    const buyer = { ...party(1, "Restaurant"),
      name: { value: "Restaurant", evidence: evidence(1, "Facturé à : Restaurant") } };
    let attempts = 0;
    const result = await extractInvoices(source, {
      readPdf: async () => [pages[0]!], renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++attempts === 1
        ? { ...printed, seller: buyer, buyer: seller } : { ...printed, seller, buyer }] }),
    });
    expect(result.invoices[0]?.seller.name?.value).toBe("Atelier synthétique");
    expect(result.invoices[0]?.buyer.name?.value).toBe("Restaurant");
  });

  it("keeps an unresolved party-role contradiction visible without rewriting names", async () => {
    const printed = invoice("A", [1]);
    const reversed = { ...printed, seller: { ...printed.seller,
      name: { value: "Restaurant", evidence: evidence(1, "Client : Restaurant") } } };
    const result = await extractInvoices(source, {
      readPdf: async () => [pages[0]!], renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [reversed] }),
    });
    expect(result.invoices[0]?.seller).toEqual(reversed.seller);
    expect(result.invoices[0]?.reviewFindings).toContainEqual(expect.objectContaining({ code: "party_role", scope: "eligibility" }));
  });

  it("does not treat an empty normalized tax id as a trusted restaurant match", async () => {
    const printed = invoice("A", [1], "sales_invoice");
    const result = await extractInvoices(source, { trustedIdentity: { buyerNames: [], buyerTaxIds: ["---"] },
      readPdf: async () => [pages[0]!], renderPage: async () => { throw new Error("No trusted party matches"); },
      infer: async () => ({ complete: true, processedPages: [1], invoices: [{ ...printed,
        buyer: { ...printed.buyer, taxId: observed(1, "---") } }] }),
    });
    expect(result.invoices[0]?.issues).toEqual([]);
  });

  it("rejects an omitted page instead of admitting a partial document", async () => {
    await expect(extractInvoices(source, { readPdf: async () => pages, infer: async () => ({
      complete: true, processedPages: [1], invoices: [invoice("A", [1])],
    }) })).rejects.toMatchObject({ code: "incomplete" });
  });

  it("repairs an unassigned page only through a complete response retaining every prior row", async () => {
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => pages,
      infer: async () => ({ complete: true, processedPages: [1, 2],
        invoices: [invoice("A", ++attempts === 1 ? [1] : [1, 2])] }),
    });
    expect(result.pageCount).toBe(2);
    expect(result.invoices[0]?.pages).toEqual([1, 2]);
    expect(result.invoices[0]?.lines.map((item) => item.id)).toEqual(["l1", "l2"]);
  });

  it("rejects a page-assignment repair that drops an earlier row", async () => {
    let attempts = 0;
    await expect(extractInvoices(source, { readPdf: async () => pages,
      infer: async () => ({ complete: true, processedPages: [1, 2], invoices: [++attempts === 1
        ? invoice("A", [1]) : { ...invoice("A", [1, 2]), lines: [line("l1", 1, "The vert")] }] }),
    })).rejects.toMatchObject({ code: "incomplete" });
    expect(attempts).toBe(2);
  });

  it("stops after one unsuccessful repair of an unassigned page", async () => {
    let attempts = 0;
    await expect(extractInvoices(source, { readPdf: async () => pages,
      infer: async () => { attempts++; return { complete: true, processedPages: [1, 2], invoices: [invoice("A", [1])] }; },
    })).rejects.toMatchObject({ code: "incomplete" });
    expect(attempts).toBe(2);
  });

  it("rejects malformed evidence and an invoice page outside the PDF", async () => {
    const bad = invoice("A", [3]);
    await expect(extractInvoices(source, { readPdf: async () => [pages[0]!], infer: async () => ({
      complete: true, processedPages: [1], invoices: [bad],
    }) })).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("repairs only equivalent currency notation and raw text copied from evidence", async () => {
    const printed = invoice("A", [1]);
    const draft = { ...printed, currency: { value: "EUR", evidence: evidence(1, "Total HT") },
      lines: [{ ...printed.lines[0]!, rawText: null }, printed.lines[1]!] };
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!], infer: async () => ({
      complete: true, processedPages: [1], invoices: [draft],
    }) });
    expect(result.invoices[0]?.currency).toBe("EUR");
    expect(result.invoices[0]?.lines[0]?.rawText).toBe("The vert");
  });

  it("retries a malformed schema once and admits only the complete second response", async () => {
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!], infer: async () => {
      attempts++;
      return { complete: true, processedPages: [1], invoices: [attempts === 1 ? { ...invoice("A", [1]), lines: [{}] } : invoice("A", [1])] };
    } });
    expect(result.invoices[0]?.lines).toHaveLength(2);
  });

  it("never retries or admits a provider-declared partial result", async () => {
    let attempts = 0;
    await expect(extractInvoices(source, { readPdf: async () => [pages[0]!], infer: async () => {
      attempts++;
      return { complete: false, processedPages: [1], invoices: [invoice("A", [1])] };
    } })).rejects.toMatchObject({ code: "incomplete" });
    expect(attempts).toBe(1);
  });

  it("provides schema paths and expectations on its one bounded retry", async () => {
    const wrong = invoice("A", [1]);
    let attempts = 0;
    let retryReason = "";
    await expect(extractInvoices(source, { readPdf: async () => [pages[0]!], infer: async (_pages, _hash, reason) => {
      attempts++;
      retryReason = reason ?? "";
      return { complete: true, processedPages: [1], invoices: [{
        ...wrong, buyer: { ...wrong.buyer, name: "Restaurant" },
        lines: [{ ...wrong.lines[0]!, quantityUnit: "kg" }, wrong.lines[1]!],
      }] };
    } })).rejects.toMatchObject({ code: "invalid_response" });
    expect(attempts).toBe(2);
    expect(retryReason).toContain("buyer.name");
    expect(retryReason).toContain("lines[].quantityUnit");
    expect(retryReason).toContain("invalid_type");
  });

  it("moves a declared fee out of products without retranscribing the printed row", async () => {
    const printed = invoice("A", [1]);
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!], infer: async () => {
      attempts++;
      return { complete: true, processedPages: [1], invoices: [attempts === 1 ? {
        ...printed, lines: [...printed.lines, ...printed.charges], charges: [],
      } : printed] };
    } });
    expect(attempts).toBe(1);
    expect(result.invoices[0]?.lines).toEqual(printed.lines);
    expect(result.invoices[0]?.charges).toEqual(printed.charges);
  });

  it("preserves printed amounts and evidence while flagging an unresolved contradiction", async () => {
    const conflicting = { ...invoice("A", [1]), totals: { net: observed(1, "99.00"), tax: null, gross: null } };
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!], renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [conflicting] }) });
    expect(result.invoices[0]?.totals.net).toEqual(observed(1, "99.00"));
    expect(result.invoices[0]?.lines[0]?.netAmount).toEqual(observed(1, "15.00"));
    expect(result.invoices[0]?.reviewFindings).toContainEqual(expect.objectContaining({ code: "net_reconciliation", scope: "financial" }));
  });

  it("rechecks a provider-reported field uncertainty even when totals reconcile", async () => {
    const printed = invoice("A", [1]);
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++attempts === 1
        ? { ...printed, lines: [{ ...printed.lines[0]!, issues: ["quantity column uncertain"] }, printed.lines[1]!] } : printed] }),
    });
    expect(result.invoices[0]?.lines[0]?.issues).toEqual([]);
  });

  it("rechecks an unknown charge instead of leaving an otherwise complete table unreviewed", async () => {
    const printed = invoice("A", [1]);
    const complete = { ...printed, charges: [{ ...printed.charges[0]!, netAmount: observed(1, "0.00") }],
      totals: { net: observed(1, "30.00"), tax: null, gross: null } };
    const wrong = { ...complete, charges: [{ ...complete.charges[0]!, kind: "unknown" as const, netAmount: null }] };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++attempts === 1 ? wrong : complete] }),
    });
    expect(result.invoices[0]?.charges[0]?.netAmount?.value).toBe("0.00");
    expect(result.invoices[0]?.charges[0]?.id).toBe("l3");
  });

  it("rechecks row arithmetic even when the copied unit rates happen to sum to the net total", async () => {
    const printed = invoice("A", [1]);
    const complete = { ...printed, charges: [], totals: { net: observed(1, "30.00"), tax: null, gross: null },
      lines: [{ ...printed.lines[0]!, quantity: observed(1, "2"), netAmount: observed(1, "30.00"),
        unitPriceColumn: observed(1, "Prix unitaire net HT") }] };
    const wrong = { ...complete, totals: { ...complete.totals, net: observed(1, "15.00") },
      lines: [{ ...complete.lines[0]!, netAmount: observed(1, "15.00") }] };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++attempts === 1 ? wrong : complete] }),
    });
    expect(result.invoices[0]?.lines[0]?.netAmount?.value).toBe("30.00");
    expect(result.invoices[0]?.totals.net?.value).toBe("30.00");
  });

  it.each([
    { quantity: "6", price: "17.83", column: "PU HT avant remise", discount: "15", amount: "90.96" },
    { quantity: "7", price: "2.437", column: "PU net HT", discount: null, amount: "17.06" },
  ])("keeps legitimate printed rounding for $column without a visual retry", async ({ quantity, price, column, discount, amount }) => {
    const printed = invoice("A", [1]);
    const product = { ...printed.lines[0]!, quantity: observed(1, quantity), quantityUnit: observed(1, "kg" as const),
      unitPrice: observed(1, price), unitPriceColumn: observed(1, column),
      priceBasis: { unit: "kg" as const, quantity: "1", evidence: evidence(1, "PU / kg") },
      discounts: discount ? [{ kind: "percent" as const, value: discount, evidence: evidence(1, `${discount} %`) }] : [],
      netAmount: observed(1, amount) };
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => { throw new Error("Legitimate rounding must not trigger a retry"); },
      infer: async () => ({ complete: true, processedPages: [1], invoices: [{ ...printed, lines: [product], charges: [],
        totals: { net: observed(1, amount), tax: null, gross: null } }] }),
    });
    expect(result.invoices[0]?.issues).toEqual([]);
    expect(result.invoices[0]?.lines[0]?.netAmount?.value).toBe(amount);
  });

  it("rechecks a tax rate copied as a total despite matching product amounts", async () => {
    const printed = { ...invoice("A", [1]), totals: {
      net: observed(1, "45.00"), tax: observed(1, "9.00"), gross: observed(1, "54.00"),
    } };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++attempts === 1
        ? { ...printed, totals: { ...printed.totals, tax: { value: "20", evidence: evidence(1, "TVA 20 %") } } } : printed] }),
    });
    expect(result.invoices[0]?.totals.tax?.value).toBe("9.00");
  });

  it("rechecks a packaging column mistaken for the price column", async () => {
    const printed = invoice("A", [1]);
    const complete = { ...printed, lines: [{ ...printed.lines[0]!, unitPriceColumn: observed(1, "PU net HT") }, printed.lines[1]!] };
    const wrong = { ...complete, lines: [{ ...complete.lines[0]!, unitPriceColumn: observed(1, "Conditionnement") }, complete.lines[1]!] };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++attempts === 1 ? wrong : complete] }),
    });
    expect(result.invoices[0]?.lines[0]?.unitPriceColumn?.value).toBe("PU net HT");
  });

  it.each([false, true])("recovers the printed net price basis when absent or unsupported (%s)", async (hasUnsupportedBasis) => {
    const printed = invoice("A", [1]);
    const completeLine = { ...printed.lines[0]!, quantityUnit: observed(1, "kg" as const),
      unitPriceColumn: observed(1, "PU net HT"),
      priceBasis: { unit: "kg" as const, quantity: "1", evidence: evidence(1, "PU net HT / kg") } };
    const incompleteLine = { ...completeLine, priceBasis: hasUnsupportedBasis
      ? { ...completeLine.priceBasis, evidence: evidence(1, "15,00") } : null };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [{ ...printed,
        lines: [++attempts === 1 ? incompleteLine : completeLine, printed.lines[1]!] }] }),
    });
    expect(result.invoices[0]?.lines[0]?.priceBasis).toEqual(completeLine.priceBasis);
  });

  it("does not silently accept tax-inclusive evidence for a net line amount", async () => {
    const printed = invoice("A", [1]);
    const wrong = { ...printed, lines: [{ ...printed.lines[0]!,
      netAmount: { value: "15.00", evidence: evidence(1, "Montant TTC 15,00") } }, printed.lines[1]!] };
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [wrong] }),
    });
    expect(result.invoices[0]?.lines[0]?.netAmount).toEqual(wrong.lines[0]!.netAmount);
    expect(result.invoices[0]?.reviewFindings).toContainEqual(expect.objectContaining({ code: "net_tax_column", scope: "financial" }));
  });

  it("recovers shared product context when a row description contains only its year", async () => {
    const printed = invoice("A", [1]);
    const complete = { ...printed, lines: [{ ...printed.lines[0]!, description: observed(1, "Boisson synthétique 2022") }, printed.lines[1]!] };
    const wrong = { ...complete, lines: [{ ...complete.lines[0]!, description: observed(1, "2022") }, complete.lines[1]!] };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [{ page: 1,
      text: "Boisson synthétique\nMillésime Qté PU HT Montant HT\n2022 1 15,00 15,00", image: null }],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++attempts === 1 ? wrong : complete] }),
    });
    expect(result.invoices[0]?.lines[0]?.description.value).toBe("Boisson synthétique 2022");
  });

  it("rejects a visual retry that silently drops a repeated row", async () => {
    const conflicting = { ...invoice("A", [1]), totals: { net: observed(1, "99.00"), tax: null, gross: null } };
    let attempts = 0;
    await expect(extractInvoices(source, { readPdf: async () => [pages[0]!], renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => {
        attempts++;
        return { complete: true, processedPages: [1], invoices: [attempts === 1 ? conflicting : { ...conflicting, lines: conflicting.lines.slice(0, 1) }] };
      } })).rejects.toMatchObject({ code: "incomplete" });
  });

  it("passes stable invoice and row identities to the visual recovery request", async () => {
    const conflicting = { ...invoice("A", [1]), totals: { net: observed(1, "99.00"), tax: null, gross: null } };
    const reasons: string[] = [];
    await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async (_input, _hash, reason) => {
        reasons.push(reason ?? "");
        return { complete: true, processedPages: [1], invoices: [conflicting] };
      } });
    expect(reasons).toHaveLength(2);
    expect(reasons[1]).toContain('"invoice":"A"');
    expect(reasons[1]).toContain("l1");
    expect(reasons[1]).toContain("l2");
    expect(reasons[1]).toContain("l3");
  });

  it.each(["10.00", "-10.00"])("subtracts a printed global discount %s from net reconciliation", async (amount) => {
    const printed = invoice("A", [1]);
    const discounted = { ...printed,
      lines: [{ ...printed.lines[0]!, netAmount: observed(1, "100.00") }],
      charges: [{ ...printed.charges[0]!, kind: "discount" as const, netAmount: observed(1, amount) }],
      totals: { net: observed(1, "90.00"), tax: null, gross: null },
    };
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => { throw new Error("Valid discount must not trigger visual retry"); },
      infer: async () => ({ complete: true, processedPages: [1], invoices: [discounted] }) });
    expect(result.invoices[0]?.issues).toEqual([]);
    expect(result.invoices[0]?.totals.net?.value).toBe("90.00");
  });

  it("rejects replacement of a known row by a different row at equal count", async () => {
    const conflicting = { ...invoice("A", [1]), totals: { net: observed(1, "99.00"), tax: null, gross: null } };
    let attempts = 0;
    await expect(extractInvoices(source, { readPdf: async () => [pages[0]!], renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => {
        attempts++;
        return { complete: true, processedPages: [1], invoices: [attempts === 1 ? conflicting : {
          ...conflicting, lines: [conflicting.lines[1]!, line("l4", 1, "Un autre thé")],
        }] };
      } })).rejects.toMatchObject({ code: "incomplete" });
  });

  it("bounds visual rendering to one child and 20 MiB across pages", async () => {
    const manyPages = Array.from({ length: 16 }, (_, index) => ({ page: index + 1, text: "invoice header", image: null }));
    const conflicting = { ...invoice("A", manyPages.map((page) => page.page)), totals: { net: observed(1, "99.00"), tax: null, gross: null } };
    let active = 0;
    let maximum = 0;
    const image = "data:image/png;base64," + Buffer.alloc(2 * 1024 * 1024).toString("base64");
    await expect(extractInvoices(source, { readPdf: async () => manyPages,
      renderPage: async () => { active++; maximum = Math.max(maximum, active); await new Promise((resolve) => setTimeout(resolve, 1)); active--; return image; },
      infer: async () => ({ complete: true, processedPages: manyPages.map((page) => page.page), invoices: [conflicting] }) }))
      .rejects.toMatchObject({ code: "limit" });
    expect(maximum).toBe(1);
  });

  it("visually retries an empty purchase body then keeps it visible as incomplete", async () => {
    const empty = { ...invoice("A", [1]), lines: [], charges: [], totals: { net: null, tax: null, gross: null } };
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [empty] }) });
    expect(result.invoices[0]?.lines).toEqual([]);
    expect(result.invoices[0]?.reviewFindings).toContainEqual(expect.objectContaining({ code: "body_missing", scope: "financial" }));
  });

  it("visually retries a purchase line missing its printed unit", async () => {
    const printed = invoice("A", [1]);
    const missingUnit = { ...printed, lines: [{ ...printed.lines[0]!, quantityUnit: null }, printed.lines[1]!] };
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!], renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [missingUnit] }) });
    expect(assessInvoice(result.invoices[0]!, { buyerNames: ["Restaurant"], buyerTaxIds: [] }).lines[0]?.reasons)
      .toContain("base_quantity_unestablished");
  });

  it.each(["500 g", "PCE"])("recovers metric packaging after a piece reading citing %s", async (unitQuote) => {
    const printed = invoice("A", [1]);
    const partial = { ...printed.lines[0]!, description: observed(1, "Préparation synthétique 500 g"),
      quantity: observed(1, "2"), quantityUnit: { value: "piece" as const, evidence: evidence(1, unitQuote) },
      unitPrice: observed(1, "4.50"), unitPriceColumn: observed(1, "PU net HT"),
      priceBasis: null, netAmount: observed(1, "9.00") };
    const corrected = { ...partial, quantityUnit: { value: "piece" as const, evidence: evidence(1, "PCE") },
      priceBasis: { unit: "piece" as const, quantity: "1", evidence: evidence(1, "PU net HT / PCE") },
      packaging: observed(1, "500 g"), packFactors: [
        { fromUnit: "piece" as const, toUnit: "g" as const, factor: "500", evidence: evidence(1, "500 g") },
      ] };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [{ ...printed, charges: [],
        lines: [++attempts === 1 ? partial : corrected], totals: { net: observed(1, "9.00"), tax: null, gross: null } }] }),
    });
    expect(result.invoices[0]?.lines[0]?.packFactors).toEqual(corrected.packFactors);
    expect(result.invoices[0]?.issues).toEqual([]);
  });

  it("keeps an unlabelled format and numeric-only piece evidence unresolved after one visual retry", async () => {
    const printed = invoice("A", [1]);
    const ambiguous = { ...printed.lines[0]!, description: observed(1, "Boisson synthétique 0.620"),
      quantity: observed(1, "10"), quantityUnit: { value: "piece" as const, evidence: evidence(1, "10") },
      unitPrice: observed(1, "3.00"), priceBasis: null, netAmount: observed(1, "30.00") };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => {
        attempts++;
        return { complete: true, processedPages: [1], invoices: [{ ...printed, lines: [ambiguous], charges: [],
          totals: { net: observed(1, "30.00"), tax: null, gross: null } }] };
      },
    });
    expect(attempts).toBe(2);
    expect(result.invoices[0]?.lines[0]?.quantity).toEqual(ambiguous.quantity);
    expect(result.invoices[0]?.lines[0]?.packFactors).toEqual([]);
    expect(assessInvoice(result.invoices[0]!, { buyerNames: ["Restaurant"], buyerTaxIds: [] }).lines[0]?.reasons)
      .toContain("base_quantity_unestablished");
  });

  it.each([false, true])("retries an unfinished pack conversion and reports it when unresolved (%s)", async (brokenChain) => {
    const printed = invoice("A", [1]);
    const packLine = { ...printed.lines[0]!, quantityUnit: observed(1, "pack" as const),
      packFactors: [{ factor: "5", fromUnit: "pack" as const, toUnit: "pack" as const, evidence: evidence(1, "C/5X20") },
        ...(brokenChain ? [{ factor: "20", fromUnit: "piece" as const, toUnit: "piece" as const, evidence: evidence(1, "C/5X20") }] : [])] };
    const unresolved = { ...printed, lines: [packLine, printed.lines[1]!] };
    let attempts = 0;
    let renders = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => { renders++; return "data:image/png;base64,AA=="; },
      infer: async () => { attempts++; return { complete: true, processedPages: [1], invoices: [unresolved] }; } });
    expect(attempts).toBe(2);
    expect(renders).toBe(1);
    expect(assessInvoice(result.invoices[0]!, { buyerNames: ["Restaurant"], buyerTaxIds: [] }).lines[0]?.reasons)
      .toContain("base_quantity_unestablished");
  });

  it("accepts a complete ordered pack conversion without unnecessary visual retry", async () => {
    const printed = invoice("A", [1]);
    const packLine = { ...printed.lines[0]!, description: observed(1, "Sacs capacité 130 L C/5X20"),
      nonContentMeasurements: [{ value: "130", unit: "L" as const, kind: "capacity" as const,
        evidence: evidence(1, "Sacs capacité 130 L C/5X20") }],
      quantityUnit: observed(1, "pack" as const), packFactors: [
      { factor: "5", fromUnit: "pack" as const, toUnit: "pack" as const, evidence: evidence(1, "C/5X20") },
      { factor: "20", fromUnit: "pack" as const, toUnit: "piece" as const, evidence: evidence(1, "C/5X20") },
    ] };
    let attempts = 0;
    const result = await extractInvoices(source, { readPdf: async () => [pages[0]!],
      renderPage: async () => { throw new Error("Complete conversion should not trigger a retry"); },
      infer: async () => { attempts++; return { complete: true, processedPages: [1], invoices: [{ ...printed, lines: [packLine, printed.lines[1]!] }] }; } });
    expect(attempts).toBe(1);
    expect(result.invoices[0]?.issues).toEqual([]);
  });
});
