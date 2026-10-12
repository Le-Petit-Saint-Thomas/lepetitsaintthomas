import { describe, expect, it } from "vitest";
import type { VisualPartyObservation } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { hasVisualSourceOwnership, invoiceFramesAgree } from "./visual-source";

describe("whole labelled invoice date versus invoice reference", () => {
  it.each(["-", "–", "—"])("accepts a complete matching date after the reference and %s", separator => {
    expect(invoiceFramesAgree(`FACTURE N° SYN-2026-001 ${separator} DATE : 01/09/2026`, "SYN-2026-001", true, "2026-09-01")).toBe(true);
  });
  it.each([
    "FACTURE N° SYN-2026-001 - DATE : 02/09/2026",
    "FACTURE N° SYN-2026-001 - DATE : 31/02/2026",
    "FACTURE N° OTHER-2026-001 - DATE : 01/09/2026",
    "FACTURE N° SYN-2026-001 - DATE : 01/09/2026 Client : Camille Autre",
    "FACTURE N° SYN-2026-001 - DATE : 01/09/2026 | Client : Camille Autre",
    "FACTURE N° SYN-2026-001 - DATE : 01/09/2026 - Page 1/1",
    "FACTURE N° SYN-2026-001 - DATE :",
    "FACTURE N° SYN-2026-001 - 01/09/2026",
    "Client : Camille Autre | FACTURE N° SYN-2026-001 - DATE : 01/09/2026",
  ])("retains the whole reference/date conflict in %s", field => {
    expect(invoiceFramesAgree(field, "SYN-2026-001", true, "2026-09-01")).toBe(false);
  });
  it("requires the current date for a date attached to the reference", () => {
    expect(invoiceFramesAgree("FACTURE N° SYN-2026-001 - DATE : 01/09/2026", "SYN-2026-001", true)).toBe(false);
  });
  it.each(["Date facture 01/09/26", "Date facture : 01/09/2026", "Date facture\n01/09/26", "Date facture 2026-09-01"])("keeps the complete matching date field %s out of invoice reference comparison", field => {
    expect(invoiceFramesAgree(`Facture SYN-2026-001\n${field}`, "SYN-2026-001", true, "2026-09-01")).toBe(true);
  });
  it.each([
    "Date facture 02/09/26", "Date facture 31/02/26", "Date facture 01/09/25", "Date facture 01/09/2025",
    "Date facture", "Date facture unreadable", "Date facture 01/09/26 Camille Autre", "Date facture 01/09/26 | Client : Camille Autre",
    "Date facture 01/09/26 ; Facture OTHER-123", "Date facture 01/09/26\nFacture OTHER-123",
    "Client : Camille Autre | Date facture 01/09/26", "Date facture | 01/09/26", "Date facture\n01/09/26 | Client : Camille Autre",
  ])("retains the mismatch or unconsumed content in %s", field => {
    expect(invoiceFramesAgree(`Facture SYN-2026-001\n${field}`, "SYN-2026-001", true, "2026-09-01")).toBe(false);
  });
  it("requires the current invoice date before neutralizing a labelled date", () => {
    expect(invoiceFramesAgree("Facture SYN-2026-001\nDate facture 01/09/26", "SYN-2026-001", true)).toBe(false);
  });
});

describe("complete ancillary fields grouped in one visual frame", () => {
  const invoice = syntheticInvoice({ date: printed("2026-09-01"), sourceContext: { exclusivePages: [1], nativePages: [] } });
  const rectangle = { x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.3 };
  function observation(quote: string, anchor = true): VisualPartyObservation {
    return { version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z",
      sourceHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64), images: [{ page: 1, sha256: "d".repeat(64) }], complete: true, issues: [],
      review: { invoiceId: invoice.id, documentId: invoice.documentId, pages: [1], invoiceNumber: invoice.number!.value,
        frameEvidence: [...(anchor ? [{ page: 1, quote: `Facture ${invoice.number!.value}`, rectangle }] : []), { page: 1, quote, rectangle }],
        panels: [], selectedIssuerPanelIds: [], selectedBillingPanelIds: [], issues: [] } };
  }

  it.each(["du01/09/2026", "du 01/09/2026"])("binds the whole detached date %s to its adjacent native reference", quote => {
    const current = structuredClone(invoice);
    current.sourceContext!.nativePages = [{ page: 1, text: "Facture SYN-2026-001 | Livraison du : 01/09/26\ndu 01/09/2026\nProduit synthétique" }];
    const visual = observation(quote), before = JSON.stringify(visual);
    expect(hasVisualSourceOwnership(current, visual)).toBe(true);
    expect(JSON.stringify(visual)).toBe(before);
    expect(hasVisualSourceOwnership(current, observation(quote, false))).toBe(false);
  });

  it.each([true, false])("never lets a du-date anchor a date-shaped invoice number (native header: %s)", header => {
    const current = structuredClone(invoice); current.number = printed("01/09/2026");
    current.sourceContext!.nativePages = [{ page: 1, text: `${header ? "Facture N° 01/09/2026\n" : ""}du 01/09/2026` }];
    const visual = observation("du 01/09/2026", false); visual.review.invoiceNumber = current.number.value;
    expect(hasVisualSourceOwnership(current, visual)).toBe(false);
    visual.review.frameEvidence.unshift({ page: 1, rectangle, quote: "Facture N° 01/09/2026" });
    expect(hasVisualSourceOwnership(current, visual)).toBe(header);
    visual.review.frameEvidence[1]!.quote = "du 01/09/2026 Client Autre";
    expect(hasVisualSourceOwnership(current, visual)).toBe(false);
  });

  it.each([
    ["du 02/09/2026", "Facture SYN-2026-001\ndu 01/09/2026"],
    ["du 01/09/2026 Client Autre", "Facture SYN-2026-001\ndu 01/09/2026 Client Autre"],
    ["du 01/09/2026", "Facture OTHER-2026-002\ndu 01/09/2026"],
    ["du 01/09/2026", "Facture SYN-2026-001\nClient Autre\ndu 01/09/2026"],
    ["du 01/09/2026", "Facture SYN-2026-001 | Client Autre\ndu 01/09/2026"],
    ["du 01/09/2026", "Facture SYN-2026-001 | Livraison du : 02/09/26\ndu 01/09/2026"],
    ["du 01/09/2026", "Facture SYN-2026-001\ndu 01/09/2026\nFacture SYN-2026-001\ndu 01/09/2026"],
    ["du 01/09/2026", "du 01/09/2026"],
    ["du 01/09/2026", ""],
  ])("keeps an unbound or incomplete detached date %s rejected", (quote, text) => {
    const current = structuredClone(invoice); current.sourceContext!.nativePages = [{ page: 1, text }];
    expect(hasVisualSourceOwnership(current, observation(quote))).toBe(false);
  });

  it("binds a complete reference and date frame without a weaker separate anchor", () => {
    expect(hasVisualSourceOwnership(invoice, observation("FACTURE N° SYN-2026-001 - DATE : 01/09/2026", false))).toBe(true);
    expect(hasVisualSourceOwnership(invoice, observation("FACTURE N° SYN-2026-001 - DATE : 02/09/2026", false))).toBe(false);
  });

  it.each(["Numéro de facture", "Numero de facture", "NUMÉRO DE FACTURE"])("binds the complete printed %s heading to its own reference", heading => {
    const quote = `${heading} SYN-2026-001`;
    expect(invoiceFramesAgree(quote, "SYN-2026-001", true, "2026-09-01")).toBe(true);
    expect(hasVisualSourceOwnership(invoice, observation(quote, false))).toBe(true);
  });

  it.each([
    "Numéro de facture OTHER", "Numéro de facture unreadable", "Numéro de facture",
    "Numéro de facture :", "Numéro de facture OTHER | Client : Autre",
    "Numéro de facture SYN-2026-001 Client : Autre", "N°Facture OTHER", "N°Facture",
  ])("retains explicit numbering in the non-strict native scan: %s", field => {
    expect(invoiceFramesAgree(`Facture SYN-2026-001\nProduit synthétique\n${field}`, "SYN-2026-001", false, "2026-09-01")).toBe(false);
  });

  it("accepts a complete alphabetic reference only when its explicitly numbered value agrees", () => {
    expect(invoiceFramesAgree("Numéro de facture MATCH", "MATCH", false)).toBe(true);
    expect(invoiceFramesAgree("Numéro de facture OTHER", "MATCH", false)).toBe(false);
  });

  it.each([
    "Numéro de facture OTHER-2026-999", "Numéro de facture SYN-2026-001 Client : Autre",
    "Numéro de facture SYN-2026-001 | 200 EUR", "Client : Autre | Numéro de facture SYN-2026-001",
    "Numéro de facture SYN-2026-001\nNuméro de facture OTHER-2026-999", "Numéro de facture",
  ])("retains a foreign, incomplete or mixed numbered field: %s", quote => {
    expect(hasVisualSourceOwnership(invoice, observation(quote, false))).toBe(false);
  });

  it.each([
    "Document parent BDL-2026-001\nEn date du : 01/09/2026",
    "Document parent : BDL-2026-001\nDate : 2026-09-01\nPage 1/1",
    "Date facture 01/09/26\nDocument parent BDL-2026-001",
    "Document parent BDL-2026-001\nDate facture\n01/09/26",
    "Facture\nDocument parent BDL-2026-001\nEn date du 01/09/2026",
    "Page 1/1\r\n\r\nDocument parent BDL-2026-001\r\nDate facture :\r\n2026-09-01",
  ])("accepts fully consumed grouped fields with a separate invoice anchor: %s", quote => {
    expect(hasVisualSourceOwnership(invoice, observation(quote))).toBe(true);
  });

  it.each([
    "Document parent BDL-2026-001\nEn date du 02/09/2026",
    "Document parent BDL-2026-001\nDate 2025-09-01",
    "Document parent BDL-2026-001\nDate facture\n02/09/26",
    "Document parent BDL-2026-001\nDate facture 31/02/26",
    "Document parent BDL-2026-001\nFacture OTHER-2026-999",
    "Document parent BDL-2026-001\nEn date du 01/09/2026 unknown tail",
    "Document parent BDL-2026-001\nEn date du 01/09/2026\nUnknown trailing content",
    "Document parent BDL-2026-001\nDate facture\n01/09/26 | Client : Autre",
    "Document parent BDL-2026-001\nClient : Autre | Date facture 01/09/26",
    "Document parent BDL-2026-001\nDate facture | 01/09/26",
  ])("rejects a conflicting, ambiguous or incomplete grouped field: %s", quote => {
    expect(hasVisualSourceOwnership(invoice, observation(quote))).toBe(false);
  });

  it.each([
    "Document parent BDL-2026-001\nEn date du 01/09/2026",
    "Facture\nPage 1/1\nEn date du 01/09/2026",
    "Document parent SYN-2026-001\nDate 2026-09-01",
    "\n\nDocument parent SYN-2026-001\nDate 2026-09-01\n",
  ])("does not use grouped metadata as a page's invoice anchor: %s", quote => {
    expect(hasVisualSourceOwnership(invoice, observation(quote, false))).toBe(false);
  });

  it("does not use a current invoice number in an unknown trailing field as an anchor", () => {
    for (const prefix of ["", "\n\n"]) {
      expect(hasVisualSourceOwnership(invoice, observation(`${prefix}Document parent BDL-2026-001\nUnknown SYN-2026-001`))).toBe(false);
    }
  });

  it("does not let another page's exact invoice anchor establish a metadata-only page", () => {
    const multipage = { ...invoice, pages: [1, 2], sourceContext: { exclusivePages: [1, 2], nativePages: [] } };
    const visual = observation("Document parent SYN-2026-001\nDate 2026-09-01");
    visual.review.pages = [1, 2]; visual.images.push({ page: 2, sha256: "e".repeat(64) });
    visual.review.frameEvidence[1]!.page = 2;
    expect(hasVisualSourceOwnership(multipage, visual)).toBe(false);
  });

  it("does not require a current invoice date for unrelated standalone metadata", () => {
    const undated = { ...invoice, date: null };
    expect(hasVisualSourceOwnership(undated, observation("Document parent BDL-2026-001"))).toBe(true);
    expect(hasVisualSourceOwnership(undated, observation("Document parent BDL-2026-001\nEn date du 01/09/2026"))).toBe(false);
  });
});
