import { describe, expect, it } from "vitest";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { assessInvoice } from "../pricing/assessment";
import { reviewFindings } from "./review";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };

describe("source-party conflicts gate admission before document shortcuts", () => {
  it("withholds a sales claim that still bills the trusted restaurant", () => {
    const invoice = syntheticInvoice({ kind: "sales_invoice" });
    expect(reviewFindings(invoice, identity).map((item) => item.code)).toContain("sales_role");
    expect(assessInvoice(invoice, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
    const duplicated = { ...invoice, seller: invoice.buyer };
    expect(reviewFindings(duplicated, identity).map((item) => item.code)).toContain("sales_role");
    expect(assessInvoice(duplicated, identity).status).toBe("indeterminate");
  });

  it("withholds a restaurant-seller claim when its buyer is the unqualified transfer payee", () => {
    const invoice = syntheticInvoice({ kind: "sales_invoice",
      seller: { name: printed("Restaurant synthétique", "Émetteur : Restaurant synthétique"), taxId: null, address: null },
      buyer: { name: printed("Client synthétique", "Facturé à : Client synthétique"), taxId: null, address: null },
      evidence: [{ page: 1, text: "Règlement par virement bancaire.\nCoordonnées bancaires de Client synthétique" }],
    });
    expect(reviewFindings(invoice, identity).map((item) => item.code)).toContain("buyer_payment_role");
    expect(assessInvoice(invoice, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it("withholds a purchase whose stated seller has a buyer label", () => {
    const invoice = syntheticInvoice({ seller: {
      name: printed("Fournisseur synthétique", "Client : Fournisseur synthétique"), taxId: null, address: null,
    } });
    expect(reviewFindings(invoice, identity).map((item) => item.code)).toContain("party_role");
    expect(assessInvoice(invoice, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it("does not apply invoice buyer-payee logic to a credit note", () => {
    const invoice = syntheticInvoice({ kind: "credit_note", evidence: [{ page: 1,
      text: "Règlement par virement bancaire.\nCoordonnées bancaires de Restaurant synthétique" }] });
    expect(reviewFindings(invoice, identity).map((item) => item.code)).not.toContain("buyer_payment_role");
    expect(assessInvoice(invoice, identity).status).toBe("excluded");
  });
  it.each(["delivery_note", "order", "quote", "membership", "price_list", "non_invoice"] as const)(
    "keeps known %s documents outside the invoice-party recovery domain", (kind) => {
      const invoice = syntheticInvoice({ kind, seller: {
        name: printed("Fournisseur synthétique", "Client : Fournisseur synthétique"), taxId: null, address: null,
      } });
      expect(reviewFindings(invoice, identity).map((item) => item.code)).not.toContain("party_role");
      expect(assessInvoice(invoice, identity).status).toBe("excluded");
    });
});
