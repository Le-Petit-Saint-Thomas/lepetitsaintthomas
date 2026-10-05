import { describe, expect, it } from "vitest";
import { assessInvoice } from "./pricing/assessment";
import { syntheticInvoice } from "./test-fixtures/mercurial";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };

describe("positive non-invoice identification", () => {
  it("retains an administrative certificate as excluded even for a trusted recipient", () => {
    const document = {
      ...syntheticInvoice(),
      kind: "non_invoice" as const,
      number: null,
      date: null,
      lines: [],
      charges: [],
      totals: { net: null, tax: null, gross: null },
      evidence: [{ page: 1, text: "Attestation administrative — Restaurant synthétique" }],
    };
    const result = assessInvoice(document, identity);
    expect(result).toMatchObject({
      status: "excluded",
      reasons: ["excluded_document_kind", "invoice_reconciliation_incomplete"],
      lines: [],
      extracted: document,
    });
  });

  it("keeps uncertain document identity indeterminate instead of declaring a non-invoice", () => {
    const result = assessInvoice(syntheticInvoice({ kind: "unknown" }), identity);
    expect(result.status).toBe("indeterminate");
    expect(result.reasons).toContain("unknown_document_kind");
    expect(result.lines.every((line) => line.unitPrice === null)).toBe(true);
  });
});
