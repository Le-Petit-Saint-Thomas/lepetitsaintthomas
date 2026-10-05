import { describe, expect, it } from "vitest";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };

function pricedRow(description: string) {
  const row = `${description} | 1 pièce | 4,00 | 4,00`;
  return syntheticLine({
    id: "additional-row", position: 2, kind: "product",
    description: printed(description, row), supplierReference: null,
    quantity: printed("1", row), quantityUnit: printed("piece", row),
    unitPrice: printed("4", row), unitPriceColumn: printed("Prix net HT / pièce"),
    priceBasis: { quantity: "1", unit: "piece", evidence: [{ page: 1, text: "Prix net HT / pièce" }] },
    netAmount: printed("4", row), discounts: [], rawText: row,
  });
}

describe("printed charge labels cannot become goods prices", () => {
  it.each(["Frais de livraison", "FRAIS DE PORT", "LIVRAISON"])("excludes the printed charge %s even when labelled a product", (description) => {
    const fee = pricedRow(description);
    const invoice = syntheticInvoice({ lines: [syntheticLine(), fee],
      totals: { net: printed("199.36"), tax: null, gross: null } });

    const assessed = assessInvoice(invoice, identity);

    expect(assessed.status).toBe("accepted");
    expect(assessed.reconciliation).toBe("matched");
    expect(assessed.lines[0]).toMatchObject({ status: "ready", unitPrice: "24.42000000" });
    expect(assessed.lines[1]).toMatchObject({ status: "excluded", unitPrice: null,
      reasons: expect.arrayContaining(["non_product_line"]) });
    expect(assessed.extracted.lines[1]).toEqual(fee);
  });

  it.each(["Fromage frais", "Sac de livraison", "Porto rouge", "Café avec livraison offerte"])(
    "keeps a goods designation containing nearby vocabulary: %s", (description) => {
      const line = pricedRow(description);
      const invoice = syntheticInvoice({ lines: [line],
        totals: { net: printed("4"), tax: null, gross: null } });
      expect(assessInvoice(invoice, identity).lines[0]).toMatchObject({ status: "ready", unitPrice: "4.00000000" });
    },
  );
});
