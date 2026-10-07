import { describe, expect, it } from "vitest";
import type { VisualPartyObservation } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { hasVisualSourceOwnership, invoiceFramesAgree } from "./visual-source";

const rectangle = { x0: 0.1, y0: 0.3, x1: 0.8, y1: 0.4 };
const reference = "SYN-2026-001";
const native = (ordinal: number) => `Fournisseur Exemple\nFACTURE\nN° client 42 | FACTURE | N° | ${reference} REGLEMENT Mode | Virement\nPage ${ordinal} | Transporteur TEST MESSAGERIE Du | 29/09/2026 | Echéance 31/10/2026\nDésignation | Quantité | PU HT | Montant HT | - Tx`;
const paymentCoupon = `Nos Conditions Générales de Vente sont disponibles sur simple demande à l’adresse | Papillon à joindre à votre règlement
contact@example.org. Elles doivent être communiquées et acceptées préalablement
à toute commande. | Facture N° | ${reference} Du 01/09/2026
Montant (EUR) | 12,00 LE PETIT ST TH
Our General Terms and Conditions of Sale are available upon request at
42
contact@example.org. They must be provided to and accepted by the customer
before any order is placed.`;
function sample() {
  const invoice = syntheticInvoice({ pages: [1, 2, 3], date: printed("2026-09-29"),
    sourceContext: { exclusivePages: [1, 2, 3], nativePages: [1, 2, 3].map(page => ({ page, text: native(page) })) } });
  const observation: VisualPartyObservation = {
    version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash", observedAt: "2026-09-29T06:00:00.000Z",
    sourceHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
    images: [1, 2, 3].map(page => ({ page, sha256: "d".repeat(64) })), complete: true, issues: [],
    review: { documentId: invoice.documentId, invoiceId: invoice.id, pages: invoice.pages,
      invoiceNumber: reference, selectedBillingPanelIds: [], selectedIssuerPanelIds: [], panels: [], issues: [],
      frameEvidence: [1, 2, 3].flatMap(page => [`FACTURE N° ${reference}`, `Page ${page}`, "Du 29/09/2026", "N° client 42"]
        .map(quote => ({ page, quote, rectangle }))) },
  };
  return { invoice, observation };
}

describe("complete native joined invoice header fields", () => {
  it("binds literal page, client and Du fragments without making them invoice anchors", () => {
    const { invoice, observation } = sample();
    expect(hasVisualSourceOwnership(invoice, observation)).toBe(true);
  });

  function grouped() {
    const fixture = sample();
    fixture.observation.review.frameEvidence = [1, 2, 3].flatMap(page => ["FACTURE",
      `Page ${page}\nN° client 42\nTransporteur TEST MESSAGERIE\nFACTURE N° ${reference}\nDu 29/09/2026\nREGLEMENT Mode Virement\nEchéance 31/10/2026`]
      .map(quote => ({ page, quote, rectangle })));
    return fixture;
  }

  it("binds every field of a whole visually grouped native invoice header", () => {
    const { invoice, observation } = grouped();
    expect(hasVisualSourceOwnership(invoice, observation)).toBe(true);
  });

  it.each(["Échéance", "échéance"])("binds the complete native due-date field with its accented label %s", heading => {
    const { invoice, observation } = grouped();
    for (const frame of observation.review.frameEvidence) frame.quote = frame.quote.replace("Echéance", heading);
    expect(hasVisualSourceOwnership(invoice, observation)).toBe(true);
    observation.review.frameEvidence[1]!.quote = observation.review.frameEvidence[1]!.quote.replace("31/10/2026", "30/10/2026");
    expect(hasVisualSourceOwnership(invoice, observation)).toBe(false);
  });

  it("supports the separate title and number from their own complete repeated header", () => {
    const { invoice, observation } = sample();
    for (const frame of observation.review.frameEvidence)
      if (frame.quote.startsWith("FACTURE N°")) frame.quote = `FACTURE\n${frame.quote}`;
    expect(hasVisualSourceOwnership(invoice, observation)).toBe(true);
  });

  it.each(["client", "carrier", "payment", "due date", "date", "recipient", "duplicate reference", "no native header"])(
    "rejects a grouped native frame with %s", mode => {
      const { invoice, observation } = grouped(), frame = observation.review.frameEvidence[1]!;
      if (mode === "client") frame.quote = frame.quote.replace("client 42", "client 43");
      if (mode === "carrier") frame.quote = frame.quote.replace("TEST MESSAGERIE", "OTHER MESSAGERIE");
      if (mode === "payment") frame.quote = frame.quote.replace("Virement", "Chèque");
      if (mode === "due date") frame.quote = frame.quote.replace("31/10/2026", "30/10/2026");
      if (mode === "date") frame.quote = frame.quote.replace("29/09/2026", "28/09/2026");
      if (mode === "recipient") frame.quote += "\nClient : AUTRE RESTAURANT";
      if (mode === "duplicate reference") frame.quote += `\nFACTURE N° ${reference}`;
      if (mode === "no native header") invoice.sourceContext!.nativePages[0]!.text = `Facture N° ${reference}`;
      expect(hasVisualSourceOwnership(invoice, observation)).toBe(false);
    });

  it("accounts for both literal invoice headings in the complete joined native header", () => {
    const { invoice } = sample();
    for (const page of invoice.sourceContext!.nativePages)
      expect(invoiceFramesAgree(page.text, reference, false, invoice.date!.value)).toBe(true);
  });

  it.each(["missing native source", "different native reference", "different native date", "wrong page counter",
    "appended recipient", "appended client field", "metadata without anchor"])("rejects %s", mode => {
    const { invoice, observation } = sample();
    if (mode === "missing native source") invoice.sourceContext!.nativePages = [];
    if (mode === "different native reference") invoice.sourceContext!.nativePages[0]!.text = native(1).replace(reference, "OTHER-2026-002");
    if (mode === "different native date") invoice.sourceContext!.nativePages[0]!.text = native(1).replace("29/09/2026", "28/09/2026");
    if (mode === "wrong page counter") observation.review.frameEvidence[1]!.quote = "Page 2";
    if (mode === "appended recipient") observation.review.frameEvidence[1]!.quote = "Page 1 Restaurant Exemple";
    if (mode === "appended client field") observation.review.frameEvidence[3]!.quote = "N° client 42 Livraison Autre";
    if (mode === "metadata without anchor") observation.review.frameEvidence = observation.review.frameEvidence.filter(frame => !frame.quote.startsWith("FACTURE"));
    expect(hasVisualSourceOwnership(invoice, observation)).toBe(false);
  });

  it("still detects another invoice reference outside the known header", () => {
    expect(invoiceFramesAgree(`${native(1)}\nFacture N° OTHER-2026-002`, reference, false, "2026-09-29")).toBe(false);
  });

  it("reads the matching invoice frame inside a complete joined payment coupon", () => {
    expect(invoiceFramesAgree(paymentCoupon, reference, false, "2026-09-01")).toBe(true);
  });

  it.each(["reference", "date", "unknown prefix", "unexplained cell", "truncated coupon", "unrelated frame"])(
    "rejects a payment coupon with %s", mode => {
      let text = paymentCoupon;
      if (mode === "reference") text = text.replace(reference, "OTHER-2026-002");
      if (mode === "date") text = text.replace("01/09/2026", "02/09/2026");
      if (mode === "unknown prefix") text = text.replace("à toute commande.", "Facturé à : Autre Restaurant");
      if (mode === "unexplained cell") text = text.replace("Facture N° |", "Facture N° | CLIENT AUTRE |");
      if (mode === "truncated coupon") text = text.replace("before any order is placed.", "");
      if (mode === "unrelated frame") text += "\nFacture N° OTHER-2026-002";
      expect(invoiceFramesAgree(text, reference, false, "2026-09-01")).toBe(false);
    });
});
