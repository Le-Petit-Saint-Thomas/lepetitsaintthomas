import { describe, expect, it } from "vitest";
import type { AssessmentIdentity, ExtractedInvoice, VisualPartyReview } from "../contracts";
import { extractedInvoiceSchema } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "../pricing/assessment";
import { visualBillingCorroboration } from "./visual-billing";

const identity: AssessmentIdentity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [], buyerPostalIdentities: [{
  version: "synthetic-postal-v1", sourceUrl: "https://example.org/registry", buyerNames: ["Restaurant synthétique"],
  addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"],
}] };
const recipient = ["Restaurant synthétique", "12 rue des Tests", "75001 Ville Exemple"];
const issuer = ["SARL Maison synthétique", "8 avenue des Nuages", "69001 Ville Fictive", "Tél : 0123456789",
  "Tél portable : 0123456788", "Site web : www.supplier.example", "Email : sales@supplier.example"];
const legal = "Siret : 00000000000000 - APE : 4637Z - RCS : 000000000 RCS EXEMPLE - N° TVA intracom : FR00000000000 - Capital : 10 000,00 €";
const table = "Code | Description | Qté | P.U. HT | Montant HT | TVA | % Rem";
const terms = "Escompte pour règlement anticipé : 0% En cas de retard de paiement, une pénalité égale à 3 fois le taux d'intérêt légal sera exigible (Décret 2009-138 du 9 février 2009). Pour les professionnels, une indemnité minimum forfaitaire de 40 euros pour frais de recouvrement sera exigible (Décret 2012-1115 du 9 octobre 2012).";
const bank = ["Coordonnées bancaires société :", "Banque : Banque Exemple", "RIB : 12345678901234567890123",
  "IBAN : FR7612345987650123456789014", "BIC : SYNHFRPP"];
const rectangle = { x0: 0.1, y0: 0.1, x1: 0.8, y1: 0.8 };
function panel(id: string, page: number, lines: string[], roleHypothesis: VisualPartyReview["panels"][number]["roleHypothesis"] = "unknown") {
  return { id, page, rectangle, roleHypothesis, issues: [], lines: lines.map(text => ({ text, tag: "other" as const })) };
}
function fixture(): ExtractedInvoice {
  const invoice = syntheticInvoice({ pages: [1, 2], buyer: { name: printed(recipient[0]!), taxId: null, address: printed(recipient.slice(1).join("\n")) },
    seller: { name: printed(issuer[0]!), taxId: printed("FR00000000000"), address: printed(issuer.slice(1, 3).join("\n")) },
    lines: [syntheticLine({ id: "product-1", supplierReference: printed("ART-1"), description: printed("Produit synthétique"),
      quantity: printed("1"), quantityUnit: printed("kg", "1 kg"), unitPrice: printed("10"), netAmount: printed("10"),
      packaging: null, packFactors: [], discounts: [] })], totals: { net: printed("10"), tax: printed("0"), gross: printed("10") }, charges: [] });
  invoice.sourceContext = { exclusivePages: [1, 2], nativePages: [{ page: 1, text: [...issuer, "Numéro", recipient[0]!, "Facture", "SYN-2026-001", recipient[1]!,
    `Date : 01/09/2026 | ${recipient[2]}`, "buyer@restaurant.example", "Code client | Date d'échéance | Mode de règlement",
    "303 | 30/09/2026 | Chèque", "N° de TVA Intracom :", "Date de livraison : 01/09/2026", table,
    "ART-1 | Produit synthétique | 1 | 10 | 10 | 0", "Sous-total | 0 | 0 | 10 | 0", legal, "1 sur 2", "Document créé par | logiciels de gestion d’entreprise"].join("\n") },
    { page: 2, text: ["Facture N° SYN-2026-001", table, terms.slice(0, terms.indexOf("2009).")), terms.slice(terms.indexOf("2009).")),
      "Taux | Base HT | Montant TVA | Total HT | 10", "0 | 10 | 0", "Total TVA | 0", "Total TTC | 10", ...bank.slice(0, 2),
      "Net à payer | 10 €", ...bank.slice(2), legal, "2 sur 2", "Document créé par | logiciels de gestion d’entreprise"].join("\n") }] };
  invoice.visualPartyReviewRequested = true;
  invoice.visualPartyObservation = { version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash", observedAt: "2026-09-01T00:00:00.000Z",
    sourceHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64), images: [{ page: 1, sha256: "d".repeat(64) }, { page: 2, sha256: "e".repeat(64) }],
    complete: true, issues: [], review: { invoiceId: invoice.id, documentId: invoice.documentId, pages: [1, 2], invoiceNumber: "SYN-2026-001",
      frameEvidence: [1, 2].map(page => ({ page, rectangle, quote: page === 1 ? "Facture\nNuméro SYN-2026-001" : "Facture N° SYN-2026-001" })),
      panels: [panel("buyer", 1, recipient, "billing_recipient"), panel("issuer", 1, issuer, "issuer"), panel("logo", 1, ["Maison synthétique"]),
        panel("legal-1", 1, [legal], "issuer"), panel("legal-2", 2, [legal], "issuer"), panel("terms", 2, [terms], "payment"), panel("bank", 2, bank, "payment")],
      selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["issuer", "legal-1", "legal-2"], issues: [] } };
  return invoice;
}

describe("complete interleaved purchase invoice continuations", () => {
  it("admits prices from a whole customer header and matching continuation without changing observations", () => {
    const invoice = fixture(), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-postal-v1", reasons: [] });
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("10.00000000");
    expect(assessInvoice(extractedInvoiceSchema.parse(JSON.parse(before)), identity).status).toBe("accepted");
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each([false, true])("preserves the native ownership hold when a source spelling is corrected: %s", corrected => {
    // Entirely synthetic guard regression; this does not establish provider adherence.
    const invoice = fixture();
    const literal = "Produit synthétique surremballé";
    invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace("Produit synthétique", literal);
    invoice.lines[0]!.description = printed(corrected ? "Produit synthétique suremballé" : literal);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(!corrected);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe(corrected ? null : "10.00000000");
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it("accounts for zero discount and freight summary rows without inventing extracted charges", () => {
    const invoice = fixture();
    invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text.replace("Total TVA | 0", "Remise 0,00% | 0,00\nPort HT | 0,00\nTotal TVA | 0");
    const before = JSON.stringify(invoice);
    expect(assessInvoice(invoice, identity).status).toBe("accepted");
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("10.00000000");
    expect(invoice.charges).toEqual([]);
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["Remise 10% | 0", "Port HT | 1", "Port HT | 0 Client Autre", "Remise 0% | 0 | Restaurant Autre"])(
    "keeps an unextracted nonzero or unexplained summary row blocking: %s", row => {
      const invoice = fixture();
      invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text.replace("Total TVA | 0", `${row}\nTotal TVA | 0`);
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    });

  it.each(["SYN-2026-001", "SYN/2026/001"])("accepts three complete native frame fields serialized with spaced slashes (%s)", reference => {
    const invoice = JSON.parse(JSON.stringify(fixture()).replaceAll("SYN-2026-001", reference)) as ExtractedInvoice;
    invoice.visualPartyObservation!.review.frameEvidence[0]!.quote = `Facture / Numéro / ${reference}`;
    const before = JSON.stringify(invoice);
    expect(assessInvoice(invoice, identity).status).toBe("accepted");
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("10.00000000");
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["foreign reference", "appended name", "extra metadata", "second reference", "missing number label", "wrong native page", "absent native source", "unknown marker"])(
    "keeps serialized frame fields with %s blocking", mode => {
      const invoice = fixture();
      const frame = invoice.visualPartyObservation!.review.frameEvidence[0]!;
      frame.quote = "Facture / Numéro / SYN-2026-001";
      if (mode === "foreign reference") frame.quote = "Facture / Numéro / OTHER-2026-002";
      if (mode === "appended name") frame.quote += " Camille Autre";
      if (mode === "extra metadata") frame.quote += " / Date : 01/09/2026";
      if (mode === "second reference") frame.quote += " / Numéro / OTHER-2026-002";
      if (mode === "unknown marker") frame.quote = "Facture / Client / SYN-2026-001";
      if (mode === "missing number label") invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace("Numéro", "Champ inconnu");
      if (mode === "wrong native page") invoice.sourceContext!.nativePages.reverse().forEach((page, index) => { page.page = index + 1; });
      if (mode === "absent native source") invoice.sourceContext!.nativePages = [];
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    });

  it("keeps complete native page counters inside the selected legal footers", () => {
    const invoice = fixture();
    for (const page of [1, 2]) invoice.visualPartyObservation!.review.panels.find(panel => panel.id === `legal-${page}`)!.lines.push({ text: `${page} sur 2`, tag: "other" });
    const before = JSON.stringify(invoice);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("10.00000000");
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["foreign page", "wrong total", "appended name", "not in native source", "missing native source"])(
    "keeps a legal-footer counter with %s blocking", mode => {
      const invoice = fixture();
      const footer = invoice.visualPartyObservation!.review.panels.find(panel => panel.id === "legal-1")!;
      footer.lines.push({ text: mode === "foreign page" ? "2 sur 2" : mode === "wrong total" ? "1 sur 1"
        : mode === "appended name" ? "1 sur 2 Camille Autre" : "1 sur 2", tag: "other" });
      if (mode === "not in native source") invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace("1 sur 2", "Page inconnue");
      if (mode === "missing native source") invoice.sourceContext!.nativePages = [];
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    });

  it("keeps all products when the matching continuation carries another goods row", () => {
    const invoice = fixture();
    invoice.lines.push({ ...structuredClone(invoice.lines[0]!), id: "product-2", supplierReference: printed("ART-2") });
    invoice.totals.net = printed("20"); invoice.totals.gross = printed("20");
    invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text.replace(table, `${table}\nART-2 | Produit synthétique | 1 | 10 | 10 | 0`)
      .replace("Montant TVA | Total HT | 10", "Montant TVA | Total HT | 20").replace("Total TTC | 10", "Total TTC | 20").replace("Net à payer | 10", "Net à payer | 20");
    expect(assessInvoice(invoice, identity).status).toBe("accepted");
    expect(assessInvoice(invoice, identity).lines.map(line => line.unitPrice)).toEqual(["10.00000000", "10.00000000"]);
  });

  it("accounts for separately observed cells of the complete native customer-account header", () => {
    const invoice = fixture();
    invoice.visualPartyObservation!.review.panels.push(panel("account-header", 1,
      ["Facture", "Numéro", "SYN-2026-001", "Date : 01/09/2026", "Code client", "Date d'échéance", "Mode de règlement",
        "303", "30/09/2026", "Chèque", "N° de TVA Intracom :"]));
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("10.00000000");
  });

  it("accounts for complete label/value associations from the validated native customer header", () => {
    const invoice = fixture();
    invoice.visualPartyObservation!.review.panels.push(panel("account-fields", 1,
      ["Facture", "Numéro : SYN-2026-001", "Date : 01/09/2026", "Code client : 303", "Date d'échéance : 30/09/2026", "Mode de règlement : Chèque"]));
    const before = JSON.stringify(invoice);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("10.00000000");
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["foreign reference", "wrong customer", "wrong due date", "different payment", "appended name", "wrong page"])(
    "keeps customer label/value fields with %s blocking", mode => {
      const invoice = fixture();
      const fields = ["Facture", "Numéro : SYN-2026-001", "Date : 01/09/2026", "Code client : 303", "Date d'échéance : 30/09/2026", "Mode de règlement : Chèque"];
      if (mode === "foreign reference") fields[1] = "Numéro : OTHER-2026-002";
      if (mode === "wrong customer") fields[3] = "Code client : 304";
      if (mode === "wrong due date") fields[4] = "Date d'échéance : 29/09/2026";
      if (mode === "different payment") fields[5] = "Mode de règlement : Virement";
      if (mode === "appended name") fields[3] += " Camille Autre";
      invoice.visualPartyObservation!.review.panels.push(panel("account-fields", mode === "wrong page" ? 2 : 1, fields));
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    });

  it("accounts for a matching whole continuation frame on its own native page", () => {
    const invoice = fixture();
    invoice.visualPartyObservation!.review.panels.push(panel("continuation-frame", 2, ["Facture N° SYN-2026-001"]));
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("10.00000000");
  });

  it.each(["wrong page", "foreign reference", "appended name"])("keeps continuation metadata with %s blocking", mode => {
    const invoice = fixture();
    invoice.visualPartyObservation!.review.panels.push(panel("continuation-frame", mode === "wrong page" ? 1 : 2,
      [mode === "foreign reference" ? "Facture N° OTHER-2026-002" : mode === "appended name" ? "Facture N° SYN-2026-001 Camille Autre" : "Facture N° SYN-2026-001"]));
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each(["Camille Autre", "Mode de règlement : Autre bénéficiaire", "303 Camille Autre"])("keeps unexplained content in a customer-account panel blocking: %s", extra => {
    const invoice = fixture();
    invoice.visualPartyObservation!.review.panels.push(panel("account-header", 1, ["Code client", "303", extra]));
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("accepts a complete contact field printed on one continuation page", () => {
    const invoice = fixture();
    invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text.replace(table,
      `${table}\nVotre contact :\nCamille Autre\nBanque : Banque Exemple\nRIB : 12345678901234567890123`);
    expect(assessInvoice(invoice, identity).status).toBe("accepted");
  });

  it("does not give an unmarked continuation recipient a contact label from the preceding page", () => {
    const invoice = fixture();
    invoice.sourceContext!.nativePages[0]!.text += "\nVotre contact :";
    invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text.replace(table,
      `${table}\nCamille Autre\nBanque : Banque Exemple\nRIB : 12345678901234567890123`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each([true, false])("compares the complete printed subtotal without rounding source decimals (%s)", exact => {
    const invoice = fixture(), amount = "99999999999999999999.00000001";
    invoice.lines[0]!.unitPrice = printed(amount); invoice.lines[0]!.netAmount = printed(amount);
    invoice.totals.net = printed(amount); invoice.totals.gross = printed(amount);
    invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text
      .replace("ART-1 | Produit synthétique | 1 | 10 | 10 | 0", `ART-1 | Produit synthétique | 1 | ${amount} | ${amount} | 0`)
      .replace("Sous-total | 0 | 0 | 10 | 0", `Sous-total | 0 | 0 | ${exact ? amount : "99999999999999999999"} | 0`);
    invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text
      .replace("Montant TVA | Total HT | 10", `Montant TVA | Total HT | ${amount}`)
      .replace("Total TTC | 10", `Total TTC | ${amount}`).replace("Net à payer | 10", `Net à payer | ${amount}`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(exact);
  });

  it.each(["foreign reference", "missing source", "shared page", "unknown recipient", "wrong page counter", "wrong subtotal", "unreadable review", "historical native obligation"])(
    "withholds prices with %s", mode => {
      const invoice = fixture();
      if (mode === "foreign reference") invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text.replace("SYN-2026-001", "OTHER-2026-002");
      if (mode === "missing source") invoice.sourceContext!.nativePages.pop();
      if (mode === "shared page") invoice.sourceContext!.exclusivePages.pop();
      if (mode === "unknown recipient") invoice.sourceContext!.nativePages[1]!.text += "\nCamille Autre\n12 rue des Tests\n75001 Ville Exemple";
      if (mode === "wrong page counter") invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace("1 sur 2", "1 sur 1");
      if (mode === "wrong subtotal") invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace("Sous-total | 0 | 0 | 10 | 0", "Sous-total | 0 | 0 | 999 | 0");
      if (mode === "unreadable review") invoice.visualPartyObservation!.review.panels[0]!.issues.push("Unresolved recipient text");
      if (mode === "historical native obligation") invoice.nativePartyReviewRequested = true;
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    });
});
