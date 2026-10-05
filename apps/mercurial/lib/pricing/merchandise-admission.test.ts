import { describe, expect, it } from "vitest";
import { benchmarkFromAssessments } from "../evaluation-mercurial-adapter";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const service = () => syntheticLine({ id: "service", kind: "fee", description: printed("Prestation de maintenance"),
  quantity: null, quantityUnit: null, packFactors: [], unitPrice: null, unitPriceColumn: null, priceBasis: null,
  discounts: [], netAmount: printed("60"), rawText: "Prestation de maintenance : 60,00 HT" });

describe("merchandise-only purchase admission", () => {
  it.each(["lines", "charges"] as const)("excludes a service-only invoice represented in %s", placement => {
    const input = syntheticInvoice({ lines: [], charges: [], [placement]: [service()], totals: { net: printed("60"), tax: null, gross: null } });
    const original = structuredClone(input);
    const assessed = assessInvoice(input, identity);
    expect(assessed).toMatchObject({ status: "excluded", reasons: placement === "lines" ? ["no_merchandise_lines"] :
      ["no_merchandise_lines", "review_invoice_financial_issues", "invoice_reconciliation_incomplete"],
      reconciliation: placement === "lines" ? "matched" : "incomplete",
      lines: [{ status: "excluded", unitPrice: null }] });
    expect(assessed.extracted).toEqual({ ...original, reviewFindings: expect.any(Array) }); expect(input).toEqual(original);
    expect(benchmarkFromAssessments("synthetic", "a".repeat(64), [assessed]).invoices[0]).toMatchObject({ classification: "excluded", lines: [] });
  });

  it("keeps service fees, taxes and global discounts in reconciliation without admitting a merchandise purchase", () => {
    const input = syntheticInvoice({ lines: [], charges: [service(),
      { ...service(), id: "discount", kind: "discount", netAmount: printed("10") },
      { ...service(), id: "tax", kind: "tax", netAmount: printed("10") }],
      totals: { net: printed("50"), tax: printed("10"), gross: printed("60") } });
    const result = assessInvoice(input, identity);
    expect(result).toMatchObject({ status: "excluded", reasons: ["no_merchandise_lines", "review_invoice_financial_issues", "invoice_reconciliation_incomplete"], reconciliation: "incomplete" });
    expect(result.lines.every(row => row.status === "excluded" && row.unitPrice === null)).toBe(true);
    expect(result.extracted.charges).toEqual(input.charges);
  });

  it("does not count a source-labelled delivery charge mislabelled product as merchandise", () => {
    const input = syntheticInvoice({ lines: [{ ...service(), kind: "product", description: printed("Frais de livraison"), rawText: "Frais de livraison" }],
      totals: { net: printed("60"), tax: null, gross: null } });
    expect(assessInvoice(input, identity)).toMatchObject({ status: "excluded", reasons: ["no_merchandise_lines"],
      reconciliation: "matched", lines: [{ status: "excluded", unitPrice: null }] });
  });

  it.each([false, true])("retains unknown contents as indeterminate (with service charge: %s)", withService => {
    const unknown = { ...service(), id: "unclassified", kind: "unknown" as const, description: printed("Unclassified observation") };
    const result = assessInvoice(syntheticInvoice({ lines: [unknown], charges: withService ? [service()] : [],
      totals: { net: printed(withService ? "120" : "60"), tax: null, gross: null } }), identity);
    expect(result.status).toBe("indeterminate"); expect(result.reasons).toContain("merchandise_unestablished");
    expect(result.lines[0]).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("retains an empty extraction as indeterminate instead of asserting no merchandise exists", () => {
    const result = assessInvoice(syntheticInvoice({ lines: [], charges: [], totals: { net: printed("0"), tax: null, gross: null } }), identity);
    expect(result).toMatchObject({ status: "indeterminate", reasons: ["merchandise_unestablished", "review_invoice_financial_issues", "invoice_reconciliation_incomplete"], lines: [] });
  });

  it.each([false, true])("preserves mixed goods and service reconciliation (unpriced goods: %s)", unpriced => {
    const goods = syntheticLine(unpriced ? { quantity: null } : {});
    const input = syntheticInvoice({ lines: [goods], charges: [service()], totals: { net: printed("255.36"), tax: null, gross: null } });
    const result = assessInvoice(input, identity);
    expect(result).toMatchObject({ status: "accepted", reconciliation: "matched",
      lines: [{ status: unpriced ? "incomplete" : "ready", unitPrice: unpriced ? null : "24.42000000" }, { status: "excluded", unitPrice: null }] });
    expect(result.reasons).not.toContain("no_merchandise_lines"); expect(result.extracted).toEqual({ ...input, reviewFindings: expect.any(Array) });
  });

  it("preserves unresolved buyer ownership even when no merchandise is observed", () => {
    const result = assessInvoice(syntheticInvoice({ buyer: { name: printed("Restaurant synthétique"), taxId: null, address: null },
      lines: [service()], totals: { net: printed("60"), tax: null, gross: null } }), identity);
    expect(result.status).toBe("indeterminate"); expect(result.reasons).toContain("buyer_billing_role_unestablished");
    expect(result.lines[0]?.unitPrice).toBeNull();
  });
});
