import { describe, expect, it } from "vitest";
import type { ExtractedInvoice, PdfSource } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";
import { reviewFindings } from "./review";

const identity = { buyerNames: ["Restaurant témoin"], buyerTaxIds: [] };
const source: PdfSource = { id: "source", hash: "d".repeat(64),
  origin: { kind: "upload", externalId: null, connectionId: null },
  readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
const payment = "Règlement par virement bancaire.\nCoordonnées bancaires de Restaurant témoin";
const quote = { page: 2, text: payment };
const invoice = (changes: Partial<ExtractedInvoice> = {}) => syntheticInvoice({
  documentId: source.id, pages: [1, 2],
  buyer: { name: printed("Restaurant témoin", "Facturé à : Restaurant témoin"), taxId: null, address: null },
  ...changes,
});

describe("source-backed payment role review", () => {
  it.each([
    payment,
    "Virement bancaire.\nBénéficiaire : Restaurant témoin",
    "Paiement par virement\nTitulaire du compte : Restaurant témoin",
  ])("retains a buyer/payment-recipient contradiction as indeterminate: %s", (text) => {
    const input = invoice({ evidence: [{ page: 2, text }] });
    expect(reviewFindings(input, identity)).toContainEqual({ code: "buyer_payment_role",
      message: "buyer is named as transfer recipient; issuer role needs source review", blocksInvoice: true, scope: "eligibility",
      evidence: [{ page: 2, text }] });
    const actual = assessInvoice(input, identity);
    expect(actual).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
    expect(actual.reasons).toContain("buyer_payment_role_conflict");
    expect(actual.extracted).toEqual({ ...input, reviewFindings: reviewFindings(input, identity) });
  });

  it.each([
    `${payment}\nConditions générales de remboursement des marchandises`,
    `Conditions générales de remboursement des marchandises\n${payment}`,
    `${payment}\nModalités de recours contre les tiers`,
    `${payment}\nConditions générales\nRemboursement au client`,
    `${payment}\nRemboursement au client en cas de retour des marchandises`,
  ])("does not let separate terms suppress a transfer-recipient contradiction: %s", (text) => {
    const input = invoice({ evidence: [{ page: 2, text }] });
    expect(reviewFindings(input, identity).some((finding) => finding.code === "buyer_payment_role")).toBe(true);
    expect(assessInvoice(input, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it.each([
    "Coordonnées bancaires de Restaurant témoin",
    "Mandat de prélèvement\nCoordonnées bancaires de Restaurant témoin",
    `${payment}\nCompte du client à débiter`,
    `${payment}\nCompte bancaire de l’acheteur`,
    `${payment}\nCompte du client`,
    `${payment}\nEncaissement pour le compte du fournisseur`,
    `${payment}\nBénéficiaire tiers mandaté pour le recouvrement`,
    `${payment}\nRemboursement au client`,
    `${payment}\nIBAN : XX001\nEncaissement pour le compte du fournisseur`,
    `${payment}\nEncaissement par le factor mandaté`,
    "Règlement par virement bancaire pour remboursement au client\nCoordonnées bancaires de Restaurant témoin",
    "Règlement par virement bancaire\nCompte du client\nCoordonnées bancaires de Restaurant témoin",
    "Virement bancaire.\nCoordonnées bancaires de Fournisseur synthétique",
    "Virement bancaire.\nCoordonnées bancaires de Restaurant témoin et Associés",
  ])("does not treat a bare or qualified account holder as issuer proof: %s", (text) => {
    const input = invoice({ evidence: [{ page: 2, text }] });
    expect(reviewFindings(input, identity).some((finding) => finding.code === "buyer_payment_role")).toBe(false);
    expect(assessInvoice(input, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it("does not join transfer instructions and an account holder across unrelated evidence quotes", () => {
    const input = invoice({ evidence: [
      { page: 1, text: "Règlement par virement bancaire." },
      { page: 2, text: "Coordonnées bancaires de Restaurant témoin" },
    ] });
    expect(assessInvoice(input, identity).status).toBe("accepted");
  });

  it("ignores payment evidence assigned to another document", () => {
    const input = invoice({ pages: [1], evidence: [quote] });
    expect(reviewFindings(input, identity).some((finding) => finding.code === "buyer_payment_role")).toBe(false);
    expect(assessInvoice(input, identity).status).toBe("accepted");
  });
});

describe("payment-role source recovery", () => {
  async function extract(revised?: ExtractedInvoice) {
    const first = invoice();
    let calls = 0;
    let recovery = "";
    const result = await extractInvoices(source, {
      trustedIdentity: identity,
      readPdf: async () => [{ page: 1, text: "FACTURE SYN", image: null }, { page: 2, text: payment, image: null }],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async (_pages, _hash, reason) => {
        calls++;
        if (reason) recovery = reason;
        return { complete: true, processedPages: [1, 2], invoices: [calls === 1 ? first : revised ?? first] };
      },
    });
    return { actual: result.invoices[0]!, calls, recovery, first };
  }

  it("preserves native transfer evidence for reread and never swaps unchanged parties", async () => {
    const { actual, calls, recovery, first } = await extract();
    expect(calls).toBe(2);
    expect(recovery).toContain('"code":"buyer_payment_role"');
    expect(recovery).toContain(JSON.stringify(quote));
    expect(actual.evidence).toContainEqual(quote);
    expect(actual.buyer).toEqual(first.buyer);
    expect(actual.seller).toEqual(first.seller);
    expect(actual.lines).toEqual(first.lines);
    expect(assessInvoice(actual, identity).status).toBe("indeterminate");
  });

  it("keeps every row when the reread establishes restaurant issuer roles", async () => {
    const corrected = invoice({ kind: "sales_invoice",
      seller: { name: printed("Restaurant témoin", "Émetteur : Restaurant témoin"), taxId: null, address: null },
      buyer: { name: printed("Société cliente fictive", "Facturé à : Société cliente fictive"), taxId: null, address: null },
    });
    const { actual, calls, first } = await extract(corrected);
    expect(calls).toBe(2);
    expect(actual.kind).toBe("sales_invoice");
    expect(actual.seller).toEqual(corrected.seller);
    expect(actual.buyer).toEqual(corrected.buyer);
    expect(actual.id).toBe(first.id);
    expect(actual.lines).toEqual(first.lines);
    expect(assessInvoice(actual, identity).status).toBe("excluded");
  });
});
