import { describe, expect, it } from "vitest";
import type { ExtractedInvoice, PdfSource } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";

const marker = "classification_only_non_invoice";
const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const source: PdfSource = { id: "source", hash: "d".repeat(64),
  origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
const compact = (kind: ExtractedInvoice["kind"]) => syntheticInvoice({ documentId: source.id, pages: [1, 2], kind,
  lines: [], charges: [], totals: { net: null, tax: null, gross: null }, issues: [marker],
  evidence: [{ page: 1, text: kind === "price_list" ? "Catalogue tarifaire" : "Attestation administrative" },
    { page: 2, text: "Suite du document" }],
});
const extract = (invoices: ExtractedInvoice[], processedPages = [1, 2]) => extractInvoices(source, {
  trustedIdentity: identity, readPdf: async () => [1, 2].map((page) => ({ page, text: "", image: null })),
  renderPage: async () => "data:image/png;base64,AA==",
  infer: async () => ({ complete: true, processedPages, invoices }),
});

describe("explicit classification-only non-invoices", () => {
  it.each(["price_list", "non_invoice"] as const)("retains an evidenced %s and its pages without admitting an empty purchase", async (kind) => {
    const result = await extract([compact(kind)]);
    expect(result.invoices[0]).toMatchObject({ kind, pages: [1, 2], lines: [], charges: [], issues: [marker] });
    expect(assessInvoice(result.invoices[0]!, identity).status).toBe("excluded");
  });

  it.each(["purchase_invoice", "unknown", "sales_invoice", "credit_note", "delivery_note", "order", "quote", "membership"] as const)(
    "rejects a declared shortcut for %s", async (kind) => {
      await expect(extract([compact(kind)])).rejects.toMatchObject({ code: "invalid_response" });
    });

  it("requires source evidence for every classified page", async () => {
    await expect(extract([{ ...compact("price_list"), evidence: [{ page: 1, text: "Catalogue tarifaire" }] }]))
      .rejects.toMatchObject({ code: "invalid_response" });
  });

  it("still rejects a missing processed page", async () => {
    await expect(extract([compact("price_list")], [1])).rejects.toMatchObject({ code: "incomplete" });
  });

  it("rejects contradictory classification-only financial rows", async () => {
    await expect(extract([{ ...compact("price_list"), lines: [syntheticLine()] }]))
      .rejects.toMatchObject({ code: "invalid_response" });
  });

  it.each(["purchase_invoice", "unknown"] as const)("retains every observed row in a mixed PDF's %s", async (kind) => {
    const candidate = syntheticInvoice({ id: "candidate", documentId: source.id, pages: [2], kind,
      buyer: { name: { ...printed("Autre société", "Client : Autre société"), evidence: [{ page: 2, text: "Client : Autre société" }] }, taxId: null, address: null },
    });
    // Move this independently generated invoice's source evidence onto its page.
    const second = JSON.parse(JSON.stringify(candidate).replaceAll('"page":1', '"page":2')) as ExtractedInvoice;
    const result = await extract([{ ...compact("price_list"), pages: [1], evidence: [{ page: 1, text: "Catalogue tarifaire" }] }, second]);
    expect(result.invoices[1]?.lines).toEqual(second.lines);
    expect(result.invoices[1]?.kind).toBe(kind);
    expect(result.invoices[1]?.issues).not.toContain(marker);
    expect(assessInvoice(result.invoices[1]!, identity).status).toBe("indeterminate");
  });
});
