import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { syntheticNativeCustomerIdentity, syntheticNativeCustomerText } from "../test-fixtures/mercurial";
import { assessInvoice } from "../pricing/assessment";
import { nativeCustomerInvoice } from "./native-customer-invoice";
import { extractInvoices } from "./index";

const identity = syntheticNativeCustomerIdentity;
const text = syntheticNativeCustomerText;

describe("direct financial observations from a complete native customer invoice", () => {
  it("copies printed financial fields, separates the two VAT IDs and omits known zero administrative headings", () => {
    const invoice = nativeCustomerInvoice({ page: 1, text, image: null }, "synthetic-document", identity);
    expect(invoice).not.toBeNull();
    expect(invoice?.seller.taxId?.value).toBe("FR00222222222");
    expect(invoice?.buyer.taxId?.value).toBe("FR00111111111");
    expect(invoice?.lines).toHaveLength(2);
    expect(invoice?.lines.map(line => [line.quantity?.value, line.quantityUnit?.value, line.netAmount?.value])).toEqual([
      ["2", "kg", "6.00"], ["4", "piece", "4.40"],
    ]);
    expect(invoice?.lines[1]?.quantityUnit?.evidence[0]?.text).toContain("BOTTE");
    const assessed = assessInvoice(invoice!, identity);
    expect(assessed.status).toBe("accepted");
    expect(assessed.lines.map(line => line.unitPrice)).toEqual(["3.00000000", "1.10000000"]);
  });

  it.each([
    text.replace("Restaurant témoin", "Autre entreprise"),
    text.replace("FR00111111111", "FR00333333333"),
    text.replace("14 rue Fictive", "14 rue Fictive; Jean Dupont"),
    text.replace("6,00 | 5,50", "7,00 | 5,50"),
    ...["Frais de transport", "Éco-contribution", "Taxe sur les emballages", "Forfait préparation", "Bacs consignés", "Carotte et frais de livraison", "Produit inconnu", "Carotte carton de 10 pièces", "Carotte lot de 10 pièces", "Carotte conditionnement 10 pièces"].map(description => text.replace("Coriandre |", `${description} |`)),
    ...["20,00", "0,00", "-1,00", "999,00"].map(rate => text.replace("6,00 | 5,50", `6,00 | ${rate}`)),
    `${text}\nJean Dupont`,
    `${text}\nFacture SYN-2026-002`,
    text.replace("Ventes de fruits et légumes biologiques\n", ""),
    text.replace("4 BOTTE", "4 COLIS"),
  ])("keeps unsupported or contradictory source in the existing extraction path: %s", source => {
    expect(nativeCustomerInvoice({ page: 1, text: source, image: null }, "synthetic-document", identity)).toBeNull();
  });

  it("copies the source header and the whole supported produce grade/origin designation", () => {
    const source = text.replace("Description | Qté | Unité | P.U. HT | Montant HT | TVA", "DESCRIPTION | Qté | Unité | P U HT | MONTANT HT | TVA")
      .replace("Carotte |", "Carotte vrac C.II N.C. origine FRANCE - P02 |");
    const invoice = nativeCustomerInvoice({ page: 1, text: source, image: null }, "synthetic-document", identity);
    expect(invoice?.lines[0]?.description.value).toBe("Carotte vrac C.II N.C. origine FRANCE - P02");
    expect(invoice?.lines[0]?.unitPriceColumn?.value).toBe("P U HT");
    expect(invoice?.lines[0]?.netAmount?.evidence[0]?.text).toContain("DESCRIPTION | Qté | Unité | P U HT | MONTANT HT | TVA");
  });

  it("retains whole quantities when the native reader separates their scalar and unit cells", () => {
    const source = text.replace("Carotte | 2 KG |", "Carotte | 2 | KG |")
      .replace("Coriandre | 4 BOTTE |", "Coriandre | 4 | BOTTE |");
    const invoice = nativeCustomerInvoice({ page: 1, text: source, image: null }, "synthetic-document", identity);
    expect(invoice).not.toBeNull();
    expect(invoice?.lines.map(line => [line.quantity?.value, line.quantityUnit?.value])).toEqual([
      ["2", "kg"], ["4", "piece"],
    ]);
    expect(assessInvoice(invoice!, identity).lines.every(line => line.status === "ready")).toBe(true);
  });

  it("uses source financial fields without a provider for a complete text-only original", async () => {
    const bytes = Buffer.from("%PDF-synthetic-original");
    const infer = vi.fn();
    const result = await extractInvoices({ id: "synthetic-document", origin: { kind: "upload", externalId: null, connectionId: null }, hash: createHash("sha256").update(bytes).digest("hex"), readBytes: async () => bytes }, {
      trustedIdentity: identity, infer, readPdf: async () => [{ page: 1, text, image: null }],
    });
    expect(infer).not.toHaveBeenCalled();
    expect(assessInvoice(result.invoices[0]!, identity).lines.every(line => line.status === "ready")).toBe(true);
  });

  it.each(["visual", "native"] as const)("requires image party inspection in frozen %s mode even with complete native financial fields", async partyReviewMode => {
    const bytes = Buffer.from("%PDF-synthetic-original");
    const infer = vi.fn();
    const inferPartyPanels = vi.fn(async () => []);
    const result = await extractInvoices({ id: "synthetic-document", origin: { kind: "upload", externalId: null, connectionId: null }, hash: createHash("sha256").update(bytes).digest("hex"), readBytes: async () => bytes }, {
      trustedIdentity: identity, infer, inferPartyPanels, partyReviewMode,
      readPdf: async () => [{ page: 1, text, image: "data:image/png;base64,c3ludGhldGljLWltYWdl" }],
    });
    expect(infer).not.toHaveBeenCalled();
    expect(inferPartyPanels).toHaveBeenCalledOnce();
    expect(result.invoices[0]?.visualPartyReviewRequested).toBe(true);
    const assessed = assessInvoice(result.invoices[0]!, identity);
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.lines.every(line => line.status !== "ready")).toBe(true);
  });
});
