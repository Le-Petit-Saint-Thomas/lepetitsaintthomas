import { describe, expect, it } from "vitest";
import type { ExtractedLine } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";
import { hasSupportedQuantityEvidence } from "./unit-evidence";

const header = "Description | Quantité | PU HT | Montant HT | TVA";
const description = "Boisson synthétique 0,60 L";
const row = `${description} | 8 | 2,00 | 16,00 | 20`;
const appendix = `${description}\n8 bouteilles\n2 colis`;
const product = (quote = `${header}\n${row}`, overrides: Partial<ExtractedLine> = {}): ExtractedLine =>
  syntheticLine({
    description: printed(description, row), quantity: printed("8", quote),
    quantityUnit: printed("piece", appendix), packaging: printed("0,60 L", row),
    packFactors: [{ factor: "0.6", fromUnit: "piece", toUnit: "L", evidence: [{ page: 1, text: row }] }],
    unitPrice: printed("2", quote), unitPriceColumn: printed("PU HT", header),
    priceBasis: null, netAmount: printed("16", `${header}\n${row}`),
    rawText: row, ...overrides,
  });
const assess = (line: ExtractedLine) => assessInvoice(syntheticInvoice({
  lines: [line], totals: { net: line.netAmount, tax: null, gross: null },
}), { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] }).lines[0];
const withheld = { status: "incomplete", baseQuantity: null, unitPrice: null };

describe("quantity cells in complete aligned row evidence", () => {
  it.each([`${header}\n${row}`, `${header}\nBoissons sans alcool\n${row}`,
    `${header}\nCommande reçue du 02/09/2026\n${row}`])(
    "separates a counted quantity from its own description contents: %s", quote => {
      const line = product(quote);
      expect(hasSupportedQuantityEvidence(line)).toBe(true);
      expect(assess(line)).toMatchObject({
        status: "ready", baseQuantity: "4.8", unit: "L", unitPrice: "3.33333333",
      });
      expect(assess(line).printed).toEqual(line);
    },
  );

  it.each(["0.6", "2", "16", "20"])("does not borrow scalar %s from description, price, amount or tax cells", value => {
    const line = product(undefined, { quantity: printed(value, `${header}\n${row}`) });
    expect(hasSupportedQuantityEvidence(line)).toBe(false);
    expect(assess(line)).toMatchObject(withheld);
  });

  it.each([`${header}\n${row}`, appendix])("does not make the bottle contents the raw quantity unit: %s", quote => {
    const line = product(undefined, { quantityUnit: printed("L", quote), packFactors: [] });
    expect(hasSupportedQuantityEvidence(line)).toBe(false);
    expect(assess(line)).toMatchObject(withheld);
  });

  it.each([
    `${header}\n${description} | 8 | 2,00 | 16,00`,
    `${header}\n${row}\n${description} | 12 | 2,00 | 24,00 | 20`,
    `Description | Quantité | Quantité | Montant HT | TVA\n${row}`,
    `${header}\nQuantité 12\n${row}`,
    `${header}\nRéférence 12\n${row}`,
    `${header}\nCommande reçue du 02/09/2026 Quantité 12\n${row}`,
  ])("withholds malformed or competing aligned rows: %s", quote => {
    const line = product(quote);
    expect(hasSupportedQuantityEvidence(line)).toBe(false);
    expect(assess(line)).toMatchObject(withheld);
  });

  it("retains an explicitly adjacent unit cell and its contradictions", () => {
    const quote = "Description | Quantité | Unité | PU HT | Montant HT\nArticle synthétique | 8 | kg | 2,00 | 16,00";
    const line = product(quote, { description: printed("Article synthétique"),
      quantityUnit: printed("kg", quote), packaging: null, packFactors: [] });
    expect(assess(line)).toMatchObject({ status: "ready", baseQuantity: "8", unit: "kg" });
    expect(assess({ ...line, quantityUnit: printed("g", quote) })).toMatchObject(withheld);
  });

  it("retains a literal combined quantity/unit cell under the two source headings", () => {
    const quote = "Description | Qté | Unité | PU HT | Montant HT | TVA\nArticle synthétique | 8 KG | 2,00 | 16,00 | 20";
    const line = product(quote, { description: printed("Article synthétique"),
      quantityUnit: printed("kg", quote), packaging: null, packFactors: [] });
    expect(assess(line)).toMatchObject({ status: "ready", baseQuantity: "8", unit: "kg" });
    expect(assess({ ...line, quantityUnit: printed("g", quote) })).toMatchObject(withheld);
    expect(assess(product(quote.replace("8 KG", "8")))).toMatchObject(withheld);
  });

  it("retains a complete inline quantity and unit without treating it as a table header", () => {
    expect(assess(product("Quantité | 8 | bouteilles"))).toMatchObject({
      status: "ready", baseQuantity: "4.8", unit: "L",
    });
  });

  it("does not borrow a unit from an aligned monetary column", () => {
    const quote = "Description | Quantité | PU HT / kg | Montant HT\nArticle synthétique | 8 | kg | 16,00";
    const line = product(quote, { quantityUnit: printed("kg", quote), packFactors: [], packaging: null });
    expect(hasSupportedQuantityEvidence(line)).toBe(false);
    expect(assess(line)).toMatchObject(withheld);
  });

  it("still requires the literal contents factor independently of the quantity cell", () => {
    const line = product(undefined, { packFactors: [{ factor: "60", fromUnit: "piece", toUnit: "cL",
      evidence: [{ page: 1, text: row }] }] });
    expect(hasSupportedQuantityEvidence(line)).toBe(false);
    expect(assess(line)).toMatchObject(withheld);
  });

  it("still withholds an unaccounted capacity after a counted quantity is scoped", () => {
    const capacityRow = "Récipient synthétique capacité 0,60 L | 8 | 2,00 | 16,00 | 20";
    const line = product(`${header}\n${capacityRow}`, {
      description: printed("Récipient synthétique capacité 0,60 L", capacityRow),
      quantityUnit: printed("piece", "8 pièces"), packaging: null, packFactors: [], rawText: capacityRow,
    });
    expect(hasSupportedQuantityEvidence(line)).toBe(false);
    expect(assess(line)).toMatchObject(withheld);
  });
});
