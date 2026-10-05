import { describe, expect, it } from "vitest";
import type { ExtractedInvoice, PdfSource } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const source: PdfSource = { id: "net-basis-source", hash: "f".repeat(64),
  origin: { kind: "upload", externalId: null, connectionId: null },
  readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
const row = syntheticLine({ id: "flour", description: printed("Farine synthétique"), discounts: [],
  quantity: printed("4", "Quantité facturée : 4 kg"), quantityUnit: printed("kg", "Quantité facturée : 4 kg"),
  unitPrice: printed("123", "PU net HT : 123"), unitPriceColumn: printed("PU net HT"), priceBasis: null,
  netAmount: printed("20", "Montant de la ligne net HT : 20"), rawText: "Farine synthétique 4 kg PU net HT 123 Montant de la ligne net HT 20" });
const sibling = syntheticLine({ id: "salt", position: 2, description: printed("Sel synthétique"), discounts: [],
  quantity: printed("2", "Quantité facturée : 2 kg"), quantityUnit: printed("kg", "Quantité facturée : 2 kg"),
  unitPrice: null, unitPriceColumn: null, priceBasis: null, netAmount: printed("8", "Montant net HT : 8"),
  rawText: "Sel synthétique 2 kg Montant net HT 8" });
const invoice = (changes: Partial<ExtractedInvoice> = {}) => syntheticInvoice({ documentId: source.id,
  lines: [row, sibling], totals: { net: printed("28", "Total HT : 28"), tax: null, gross: null }, ...changes });

async function extract(candidate: ExtractedInvoice) {
  let attempts = 0;
  const result = await extractInvoices(source, { trustedIdentity: identity,
    readPdf: async () => [{ page: 1, text: "Facturé à : Restaurant synthétique", image: null }],
    renderPage: async () => "data:image/png;base64,AA==",
    infer: async () => { attempts++; return { complete: true, processedPages: [1], invoices: [structuredClone(candidate)] }; },
  });
  return { attempts, extracted: result.invoices[0]!, assessed: assessInvoice(result.invoices[0]!, identity) };
}

describe("effective price after an inconclusive printed NET-rate basis reread", () => {
  it("uses the proven net amount and base quantity while preserving the unsupported printed rate", async () => {
    const result = await extract(invoice());
    expect(result.attempts).toBe(2);
    expect(result.assessed).toMatchObject({ status: "accepted", reconciliation: "matched", lines: [
      { status: "ready", baseQuantity: "4", unitPrice: "5.00000000" },
      { status: "ready", baseQuantity: "2", unitPrice: "4.00000000" },
    ] });
    expect(result.extracted.lines).toEqual([row, sibling]);
    expect(result.extracted.issues).toEqual([]);
  });

  it.each([{ quantity: null }, { quantityUnit: null }, { quantity: null, quantityUnit: null }])(
    "retains a quantity-null row through inconclusive recovery without poisoning a proven sibling: %j", async (missing) => {
      const candidate = invoice({ lines: [{ ...row, ...missing }, sibling] });
      const ordinary = assessInvoice(candidate, identity);
      const result = await extract(candidate);
      expect(result.attempts).toBe(2);
      expect(result.extracted.lines).toEqual(candidate.lines);
      expect(result.extracted).toMatchObject({ id: candidate.id, documentId: candidate.documentId,
        pages: candidate.pages, evidence: candidate.evidence, totals: candidate.totals, issues: [] });
      expect(result.assessed).toMatchObject({ status: "accepted", reconciliation: "matched" });
      expect(result.assessed.lines).toMatchObject([
        { status: "incomplete", baseQuantity: null, unitPrice: null },
        { status: "ready", unitPrice: "4.00000000" },
      ]);
      expect(ordinary.lines).toEqual(result.assessed.lines);
  });

  it.each(["20", "Montant : 20", "Désignation | Quantité | Montant\nFarine synthétique | 4 kg | 20,00",
    "Montant brut : 20", "PU net HT : 20", "Total HT : 20", "Montant HT : 20", "Montant net HT : 20", "Net HT : 20"])(
    "withholds the fallback when its numerator has no evidenced net line amount role: %s", async (quote) => {
      const candidate = invoice({ lines: [{ ...row, netAmount: printed("20", quote) }, sibling] });
      expect(assessInvoice(candidate, identity).lines[0]?.unitPrice).toBeNull();
      const result = await extract(candidate);
      expect(result.assessed.lines[0]?.unitPrice).toBeNull();
      expect(result.extracted.lines).toEqual(candidate.lines);
    });

  it.each([
    "Montant de la ligne HT : 20,00 EUR",
    "Total ligne net HT : 20,00 EUR",
    "Line amount before tax : 20.00 EUR",
    "Désignation | Quantité | Montant HT\nFarine synthétique | 4 kg | 20,00",
    "Désignation | Montant HT | Montant TTC\nFarine synthétique | 20,00 | 24,00",
  ])("keeps the effective price when the net line amount is established by its own source column: %s", async (quote) => {
    const result = await extract(invoice({ lines: [{ ...row, netAmount: printed("20", quote) }, sibling] }));
    expect(result.assessed.lines[0]).toMatchObject({ status: "ready", unitPrice: "5.00000000" });
  });

  it.each([
    invoice({ lines: [{ ...row, priceBasis: { quantity: "1", unit: "kg", evidence: [{ page: 1, text: "PU net HT / kg" }] } }, sibling] }),
    invoice({ issues: ["Unresolved source amount"] }),
    invoice({ totals: { net: printed("29", "Total HT : 29"), tax: null, gross: null } }),
  ])("retains real arithmetic, provider and reconciliation uncertainty", async (candidate) => {
    const result = await extract(candidate);
    expect(result.assessed.lines.every(line => line.unitPrice === null)).toBe(true);
    expect(result.extracted.lines).toEqual(candidate.lines);
    for (const issue of candidate.issues) expect(result.extracted.issues).toContain(issue);
  });
});
