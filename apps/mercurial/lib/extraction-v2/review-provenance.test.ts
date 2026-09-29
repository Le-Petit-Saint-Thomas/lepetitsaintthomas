import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema, type ExtractedInvoice, type PdfSource } from "../contracts";
import { assessInvoice } from "../pricing-v2/assessment";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/v2";
import { extractInvoices } from "./index";
import { responseJsonSchema, responseSchema } from "./response-schema";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const bytes = new TextEncoder().encode("%PDF synthetic review provenance");
const source: PdfSource = { id: "document-synthetic", hash: createHash("sha256").update(bytes).digest("hex"),
  origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes };
const unresolvedBilling = () => syntheticInvoice({ buyer: {
  name: printed("Restaurant synthétique"), taxId: null, address: null,
} });

async function extract(first: ExtractedInvoice, second = first) {
  const reasons: string[] = [];
  let calls = 0;
  const result = await extractInvoices(source, { trustedIdentity: identity,
    readPdf: async () => [{ page: 1, text: "Synthetic invoice", image: null }],
    renderPage: async () => "data:image/png;base64,AA==",
    infer: async (_pages, _hash, reason) => {
      if (reason) reasons.push(reason);
      return { complete: true, processedPages: [1], invoices: [++calls === 1 ? first : second] };
    },
  });
  return { invoice: result.invoices[0]!, reasons };
}

describe("review finding provenance", () => {
  it("keeps unresolved buyer billing in eligibility review while arithmetic remains matched", async () => {
    const { invoice } = await extract(unresolvedBilling());
    expect(invoice.issues).toEqual([]);
    expect(invoice.reviewFindings).toContainEqual(expect.objectContaining({
      code: "billing_role", scope: "eligibility", blocksInvoice: true,
    }));
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.reconciliation).toBe("matched");
    expect(assessed.lines.filter((line) => line.status === "ready")).toHaveLength(0);
  });

  it("withholds a balanced invoice whose net total cites a tax-inclusive column", () => {
    const input = syntheticInvoice({ totals: { net: printed("195.36", "Total TTC 195.36"),
      tax: printed("39.07"), gross: printed("234.43") } });
    const result = assessInvoice(input, identity);
    expect(result.status).toBe("accepted");
    expect(result.reconciliation).toBe("incomplete");
    expect(result.reasons).toContain("review_invoice_financial_issues");
    expect(result.lines[0]).toMatchObject({ status: "incomplete", unitPrice: null });
    expect(result.extracted.reviewFindings).toContainEqual(expect.objectContaining({
      code: "net_tax_column", scope: "financial", blocksInvoice: true,
    }));
  });

  it("preserves provider issues even when their text resembles a server finding", async () => {
    const issue = "buyer billing identity lacks complete source support";
    const { invoice } = await extract(syntheticInvoice({ issues: [issue] }));
    expect(invoice.issues).toEqual([issue]);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.reconciliation).toBe("incomplete");
    expect(assessed.reasons).toContain("extraction_invoice_issues");
  });

  it("recomputes stale or forged findings and accepts invoices without historical metadata", () => {
    const clean = syntheticInvoice();
    expect(extractedInvoiceSchema.parse(clean).reviewFindings).toBeUndefined();
    const forged = { ...clean, reviewFindings: [{ code: "net_tax_column", message: "stale",
      scope: "financial", blocksInvoice: true }] } as ExtractedInvoice;
    const result = assessInvoice(forged, identity);
    expect(result.reconciliation).toBe("matched");
    expect(result.lines[0]?.status).toBe("ready");
    expect(result.extracted.reviewFindings).toEqual([]);
    const staleEmpty = assessInvoice({ ...unresolvedBilling(), reviewFindings: [] }, identity);
    expect(staleEmpty.status).toBe("indeterminate");
    expect(staleEmpty.extracted.reviewFindings).toContainEqual(expect.objectContaining({ code: "billing_role", scope: "eligibility" }));
  });

  it("keeps an incomplete quantity unit local to its row", () => {
    const second = syntheticLine({ id: "second", position: 2, quantityUnit: null,
      discounts: [], unitPrice: null, unitPriceColumn: null, priceBasis: null,
      netAmount: printed("10"), rawText: "second product 10" });
    const input = syntheticInvoice({ lines: [syntheticLine(), second], totals: {
      net: printed("205.36"), tax: null, gross: null,
    } });
    const result = assessInvoice(input, identity);
    expect(result.reconciliation).toBe("matched");
    expect(result.lines.map((line) => line.status)).toEqual(["ready", "incomplete"]);
    expect(result.extracted.reviewFindings).toContainEqual(expect.objectContaining({
      code: "unit_missing", lineId: "second", scope: "financial", blocksInvoice: false,
    }));
  });

  it("rejects provider-owned review metadata and keeps the request schema free of it", () => {
    const injected = { ...syntheticInvoice(), reviewFindings: [] };
    expect(responseSchema.safeParse({ complete: true, processedPages: [1], invoices: [injected] }).success).toBe(false);
    const schemaText = JSON.stringify(responseJsonSchema);
    expect(schemaText).not.toContain("reviewFindings");
    expect(schemaText).not.toContain('"scope"');
  });

  it("keeps recovery review objects in their previous wire shape", async () => {
    const { reasons } = await extract(unresolvedBilling());
    expect(reasons).toHaveLength(1);
    const prior = reasons[0]!.split("Prior identities and review reasons: ")[1];
    expect(prior).toBeTruthy();
    const context = JSON.parse(prior!) as Array<{ review: unknown[] }>;
    expect(context).toEqual([{ invoice: "invoice-synthetic", lines: ["line-coffee"], charges: [],
      review: [{ code: "billing_role", message: "buyer billing identity lacks complete source support", blocksInvoice: true }] }]);
  });
});
