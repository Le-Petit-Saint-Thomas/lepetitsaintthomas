import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema, extractionResultSchema } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { responseJsonSchema, responseSchema } from "./response-schema";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const original = syntheticInvoice({ kind: "unknown", buyer: { name: null, taxId: null, address: null } });
const priorPartyObservations = { kind: original.kind, seller: original.seller, buyer: original.buyer };

describe("server-owned party recovery audit", () => {
  it("retains the original interpretation and missing values through storage and reassessment", () => {
    const corrected = { ...syntheticInvoice(), priorPartyObservations };
    const saved = extractionResultSchema.parse(JSON.parse(JSON.stringify({ documentId: corrected.documentId,
      invoices: [corrected], pageCount: 1, complete: true, issues: [] })));
    const assessed = assessInvoice(saved.invoices[0]!, identity);
    expect(assessed.extracted.priorPartyObservations).toEqual({
      kind: "unknown", seller: original.seller, buyer: { name: null, taxId: null, address: null },
    });
    expect(assessed.extracted.kind).toBe("purchase_invoice");
    expect(assessed.status).toBe("accepted");
    expect(assessed.lines[0]).toMatchObject({ status: "ready", unitPrice: "24.42000000" });
  });

  it("never uses the previous buyer interpretation to admit the current personal recipient", () => {
    const current = syntheticInvoice({ buyer: { name: printed("Personne synthétique", "Facturé à : Personne synthétique"),
      taxId: null, address: null } });
    const saved = extractedInvoiceSchema.parse({ ...current, priorPartyObservations: {
      kind: "purchase_invoice", seller: current.seller, buyer: syntheticInvoice().buyer,
    } });
    const assessed = assessInvoice(saved, identity);
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.lines.every(line => line.status === "incomplete" && line.unitPrice === null)).toBe(true);
  });

  it("keeps records that predate role recovery readable without an audit record", () => {
    expect(extractedInvoiceSchema.parse(syntheticInvoice())).not.toHaveProperty("priorPartyObservations");
  });

  it("rejects provider-authored prior interpretations and does not request them from the model", () => {
    const forged = { complete: true, processedPages: [1], invoices: [{ ...syntheticInvoice(), priorPartyObservations }] };
    expect(responseSchema.safeParse(forged).success).toBe(false);
    expect(JSON.stringify(responseJsonSchema)).not.toContain("priorPartyObservations");
  });

  it("does not accept recursive audit records or financial fields inside the party audit", () => {
    for (const extra of [{ priorPartyObservations }, { lines: original.lines }]) {
      expect(extractedInvoiceSchema.safeParse({ ...syntheticInvoice(),
        priorPartyObservations: { ...priorPartyObservations, ...extra },
      }).success).toBe(false);
    }
  });
});
