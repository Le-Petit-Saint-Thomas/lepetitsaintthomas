import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema, extractionResultSchema } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { responseJsonSchema, responseSchema } from "./response-schema";

const invoice = syntheticInvoice();
const rectangle = { x0: 0.1, y0: 0.1, x1: 0.8, y1: 0.4 };
const observation = {
  version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash",
  sourceHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
  observedAt: "2026-09-01T12:00:00.000Z",
  images: [{ page: 1, sha256: "d".repeat(64) }],
  complete: true,
  issues: ["Some party text could not be read"],
  review: {
    invoiceId: invoice.id, documentId: invoice.documentId, pages: [1], invoiceNumber: "SYN-2026-001",
    frameEvidence: [{ page: 1, quote: "FACTURE SYN-2026-001", rectangle }],
    panels: [{ id: "recipient", page: 1, rectangle, roleHypothesis: "billing_recipient",
      lines: [{ text: "Restaurant synthétique", tag: "name" },
        { text: "À l'attention de Camille Exemple", tag: "attention" }], issues: [] }],
    selectedIssuerPanelIds: [], selectedBillingPanelIds: ["recipient"], issues: [],
  },
};

describe("server-owned visual party observations", () => {
  it("retains literal panels and source/image provenance through storage and reassessment", () => {
    const saved = extractionResultSchema.safeParse(JSON.parse(JSON.stringify({
      documentId: invoice.documentId, invoices: [{ ...invoice, visualPartyObservation: observation }],
      pageCount: 1, complete: true, issues: [],
    })));
    expect(saved.success).toBe(true);
    if (!saved.success) return;
    const assessed = assessInvoice(saved.data.invoices[0]!, { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] });
    expect(assessed.extracted).toHaveProperty("visualPartyObservation", observation);
    expect(assessed.extracted.sourceContext).toBeUndefined();
    expect(assessed.lines[0]).toMatchObject({ status: "ready", unitPrice: "24.42000000" });
  });

  it("does not make a model-selected restaurant panel proof of a personal buyer", () => {
    const current = extractedInvoiceSchema.safeParse({ ...invoice, visualPartyObservation: observation,
      buyer: { name: printed("Personne exemple", "Facturé à : Personne exemple"), taxId: null, address: null } });
    expect(current.success).toBe(true);
    if (!current.success) return;
    const assessed = assessInvoice(current.data, { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] });
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.lines.every(line => line.unitPrice === null)).toBe(true);
    expect(assessed.extracted).toHaveProperty("visualPartyObservation", observation);
  });

  it("rejects provider-authored audit metadata and keeps it out of the financial prompt schema", () => {
    expect(responseSchema.safeParse({ complete: true, processedPages: [1],
      invoices: [{ ...invoice, visualPartyObservation: observation }],
    }).success).toBe(false);
    expect(JSON.stringify(responseJsonSchema)).not.toContain("visualPartyObservation");
  });

  it("keeps pre-observation records compatible", () => {
    expect(extractedInvoiceSchema.parse(invoice)).not.toHaveProperty("visualPartyObservation");
  });

  it.each([
    { ...observation, sourceHash: "not-a-hash" },
    { ...observation, provenance: "native-verified" },
    { ...observation, review: { ...observation.review, lines: invoice.lines } },
    { ...observation, images: [{ page: 1, sha256: "not-a-hash" }] },
  ])("rejects malformed provenance and financial fields inside the panel audit", (invalid) => {
    expect(extractedInvoiceSchema.safeParse({ ...invoice, visualPartyObservation: invalid }).success).toBe(false);
  });
});
