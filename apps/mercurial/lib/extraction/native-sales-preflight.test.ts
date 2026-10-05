import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ExtractedInvoice, PdfSource } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const bytes = new Uint8Array([37, 80, 68, 70]);
const source: PdfSource = { id: "source", origin: { kind: "upload", externalId: null, connectionId: null },
  hash: createHash("sha256").update(bytes).digest("hex"), readBytes: async () => bytes };
const text = ["Facture n° A", "Votre contact : Alice Exemple / alice@gmail.com / 0123456789",
  "Restaurant synthétique | Mme Bob Exemple", "12 rue des Fleurs, 75001 Paris | bob@example.test",
  "01 23 45 67 89 / restaurant@gmail.com", "N° SIRET : 12345678900012", "RCS : Paris B 123 456 789",
  "N° TVA : FR00123456789", "Description | Quantité"].join("\n");
const payment = "virement bancaire.\nCoordonnées bancaires de Restaurant synthétique\nIBAN: FR7612345987650123456789014";
const pages = [{ page: 1, text, image: null }, { page: 2, text: payment, image: null }];
const initial = () => syntheticInvoice({ id: "A", documentId: "source", pages: [1, 2], number: printed("A", "Facture n° A"),
  seller: { name: printed("Client Exemple"), taxId: null, address: null },
  buyer: { name: printed("Restaurant synthétique"), taxId: null, address: null }, issues: ["source uncertainty retained"] });
const response = (invoices: ExtractedInvoice[], count = 2) => ({ complete: true, processedPages: Array.from({ length: count }, (_, index) => index + 1), invoices });
const unexpected = async () => { throw new Error("Proved native sales must not request visual/provider recovery"); };
const dependencies = () => ({ trustedIdentity: identity, readPdf: async () => pages, renderPage: unexpected, inferRoles: unexpected, inferPartyPanels: unexpected });

describe("native trusted issuer preflight in canonical extraction", () => {
  it("proves sales before retry while retaining every initial financial field and issue", async () => {
    const invoice = initial(), before = JSON.stringify(invoice); let calls = 0;
    const result = await extractInvoices(source, { ...dependencies(), infer: async () => { calls++; return response([invoice]); } });
    expect(calls).toBe(1);
    const proven = result.invoices[0]!;
    expect(proven.kind).toBe("sales_invoice"); expect(proven.buyer.name).toBeNull();
    expect(proven.seller.name?.value).toBe("Restaurant synthétique");
    for (const field of ["lines", "charges", "totals", "issues", "number", "date", "currency"] as const) expect(proven[field]).toEqual(invoice[field]);
    expect(proven.priorPartyObservations).toEqual({ kind: invoice.kind, seller: invoice.seller, buyer: invoice.buyer });
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("checks source bytes even when the proof would skip all image calls", async () => {
    await expect(extractInvoices({ ...source, hash: "a".repeat(64) }, { ...dependencies(), infer: async () => response([initial()]) }))
      .rejects.toMatchObject({ code: "invalid_response" });
  });
  it("leaves failed preflight to existing unresolved role recovery", async () => {
    let roleCalls = 0;
    const invoice = initial(); invoice.kind = "sales_invoice";
    const result = await extractInvoices(source, { ...dependencies(),
      readPdf: async () => [{ ...pages[0]!, text: text.replace("Votre contact :", "Contact client :") }, pages[1]!],
      renderPage: async () => "data:image/png;base64,AA==", inferPartyPanels: undefined,
      infer: async () => response([invoice]), inferRoles: async () => { roleCalls++; return {}; } });
    expect(roleCalls).toBe(1);
    expect(result.invoices[0]!.seller).toEqual(invoice.seller);
    expect(result.invoices[0]!.priorPartyObservations).toBeUndefined();
  });
  it.each(["same", "reassigned", "dropped-row"])("revalidates proved sales after a sibling financial reparse: %s", async mode => {
    const original = initial();
    const sibling = JSON.parse(JSON.stringify(syntheticInvoice({ id: "B", documentId: "source", number: printed("B", "Facture B") })).replaceAll('"page":1', '"page":3')) as ExtractedInvoice;
    sibling.pages = [3]; sibling.lines[0]!.quantity = null;
    const financial = initial(); financial.seller.name = printed("Changed financial issuer"); financial.buyer.name = printed("Changed financial buyer"); financial.issues = [];
    if (mode === "reassigned") { financial.pages = [1]; sibling.pages = [2, 3]; }
    if (mode === "dropped-row") financial.lines = [];
    let calls = 0; const rendered: number[] = [];
    const work = extractInvoices(source, { ...dependencies(), readPdf: async () => [...pages, { page: 3, text: "Facture B\nFacturé à : Restaurant synthétique", image: null }],
      renderPage: async (_bytes, page) => { rendered.push(page); return "data:image/png;base64,AA=="; },
      inferPartyPanels: undefined, inferRoles: unexpected,
      infer: async () => { calls++; return response(calls === 1 ? [original, { ...sibling, pages: [3] }] : [financial, sibling], 3); } });
    if (mode !== "same") { await expect(work).rejects.toMatchObject({ code: mode === "reassigned" ? "invalid_response" : "incomplete" }); return; }
    const result = await work;
    expect(calls).toBe(2); expect(rendered).toEqual([3]);
    expect(result.invoices[0]!.kind).toBe("sales_invoice");
    expect(result.invoices[0]!.seller.name?.value).toBe("Restaurant synthétique");
    expect(result.invoices[0]!.issues).toEqual(original.issues);
    expect(result.invoices[0]!.priorPartyObservations).toEqual({ kind: original.kind, seller: original.seller, buyer: original.buyer });
    expect(result.invoices[0]!.lines).toEqual(financial.lines);
    expect(result.invoices[1]!.lines[0]!.quantity).toBeNull();
  });
});
