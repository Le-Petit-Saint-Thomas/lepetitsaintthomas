import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema, type ExtractedInvoice } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";
import { reviewFindings } from "../extraction/review";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const note = "Transport Franco de port MESSAGERIE EXEMPLE | (18,50) | 21";
function observation(): ExtractedInvoice & { nonBilledAmounts: NonNullable<ExtractedInvoice["nonBilledAmounts"]> } {
  return { ...syntheticInvoice({ lines: [syntheticLine({ discounts: [], unitPrice: null, priceBasis: null,
    netAmount: printed("100") })], totals: { net: printed("100"), tax: printed("20"), gross: printed("120") },
    sourceContext: { exclusivePages: [1], nativePages: [{ page: 1,
      text: `Transporteur MESSAGERIE EXEMPLE\n${note}` }] } }),
    nonBilledAmounts: [{ reason: "free_transport" as const, description: printed("Transport Franco de port MESSAGERIE EXEMPLE", note),
      amount: printed("18.50", note) }],
  };
}

describe("source-supported non-billed transport amounts", () => {
  it("preserves the printed annotation separately from billed adjustments", () => {
    expect(extractedInvoiceSchema.safeParse(observation()).success).toBe(true);
    const result = assessInvoice(observation(), identity);
    expect(result).toMatchObject({ status: "accepted", reconciliation: "matched", lines: [{ status: "ready" }] });
    expect(result.extracted).toHaveProperty("nonBilledAmounts.0.amount.value", "18.50");
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]!.netAmount).toBe("100");
  });

  it.each(["missing native page", "foreign page", "wrong amount", "incomplete label", "different source", "not parenthesized", "negative amount", "unresolved invoice issue"])(
    "withholds prices for %s instead of ignoring an unsupported observation", mode => {
      const input = observation();
      const amount = input.nonBilledAmounts[0]!;
      if (mode === "missing native page") input.sourceContext!.nativePages = [];
      if (mode === "foreign page") amount.amount.evidence[0]!.page = 2;
      if (mode === "wrong amount") amount.amount.value = "18.51";
      if (mode === "incomplete label") amount.description.value = "Transport";
      if (mode === "different source") input.sourceContext!.nativePages[0]!.text = note.replace("Franco de port", "Frais de port");
      if (mode === "not parenthesized") input.sourceContext!.nativePages[0]!.text = note.replace("(18,50)", "18,50");
      if (mode === "negative amount") amount.amount.value = "-18.50";
      if (mode === "unresolved invoice issue") input.issues.push("Transport billing remains ambiguous");
      const result = assessInvoice(input, identity);
      expect(result.reconciliation).not.toBe("matched");
      expect(result.lines[0]!.unitPrice).toBeNull();
      if (mode !== "unresolved invoice issue")
        expect(reviewFindings(input, identity).map(finding => finding.code)).toContain("non_billed_amount_unproven");
    });

  it("retains a mismatch when the freight amount actually contributes to the total", () => {
    const input = observation();
    input.totals = { net: printed("118.50"), tax: printed("23.70"), gross: printed("142.20") };
    expect(assessInvoice(input, identity).reconciliation).toBe("mismatch");
    expect(assessInvoice(input, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each(["NON APPLICABLE FRAIS FACTURES AU CLIENT", "FACTURE AU CLIENT", "SOUS RESERVE", "SI COMMANDE MINIMUM",
    "MESSAGERIE EXEMPLE PORT EN SUS", "MESSAGERIE EXEMPLE SUPPLEMENT OBLIGATOIRE", "MESSAGERIE EXEMPLE HORS FRANCO"])(
    "withholds prices when the free-transport label is qualified by %s", qualifier => {
      const input = observation();
      const description = `Transport Franco de port ${qualifier}`;
      const row = `${description} | (18,50) | 21`;
      input.nonBilledAmounts[0]!.description = printed(description, row);
      input.nonBilledAmounts[0]!.amount = printed("18.50", row);
      input.sourceContext!.nativePages[0]!.text = `Transporteur ${qualifier}\n${row}`;
      const result = assessInvoice(input, identity);
      expect(result.reconciliation).not.toBe("matched");
      expect(result.lines[0]!.unitPrice).toBeNull();
      expect(reviewFindings(input, identity).map(finding => finding.code)).toContain("non_billed_amount_unproven");
    });

  it("requires an appended carrier to be identified separately in native text", () => {
    const input = observation();
    input.sourceContext!.nativePages[0]!.text = note;
    expect(assessInvoice(input, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("supports the full carrier code in the joined native date header", () => {
    const input = observation();
    const description = "Transport Franco de port TEST MESSAGERIE";
    const row = `${description} | (18,50) | 21`;
    input.nonBilledAmounts[0]!.description = printed(description, row);
    input.nonBilledAmounts[0]!.amount = printed("18.50", row);
    input.sourceContext!.nativePages[0]!.text = `Page 1 | Transporteur TEST MESSAGERIE Du | 15/09/2026\n${row}`;
    expect(assessInvoice(input, identity).reconciliation).toBe("matched");
  });

  it("keeps separately billed freight and discounts in ordinary reconciliation", () => {
    const input = observation();
    input.charges = [syntheticLine({ id: "freight", kind: "fee", netAmount: printed("8") }),
      syntheticLine({ id: "discount", kind: "discount", netAmount: printed("3") })];
    input.totals = { net: printed("105"), tax: printed("21"), gross: printed("126") };
    const result = assessInvoice(input, identity);
    expect(result.reconciliation).toBe("matched");
    expect(result.lines.map(line => line.status)).toEqual(["ready", "excluded", "excluded"]);
  });
});
