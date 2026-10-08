import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { syntheticNativeCustomerIdentity, syntheticNativeCustomerText, withSyntheticCustomerVisualObservation } from "../test-fixtures/mercurial";
import { assessInvoice } from "../pricing/assessment";
import { nativeCustomerInvoice } from "./native-customer-invoice";
import { extractInvoices } from "./index";
import { nativeCustomerBoxBilling } from "./billing";
import { visualBillingCorroboration } from "./visual-billing";

const identity = syntheticNativeCustomerIdentity;
const text = syntheticNativeCustomerText;

describe("direct financial observations from a complete native customer invoice", () => {
  it.each(["14 rue Fictive", "14 rue Fictives"])("selects the uniquely printed confirmed postal spelling %s", address => {
    const configured = { ...identity, buyerPostalIdentities: [
      { version: "synthetic-original", sourceUrl: "https://example.test/owner-confirmation", buyerNames: identity.buyerNames,
        addressLines: ["14 rue Fictive", "44000 Exemple"], countryNames: ["France"], legalIds: [{ kind: "fr_vat" as const, value: "FR00111111111" }] },
      { version: "synthetic-other-spelling", sourceUrl: "https://example.test/owner-confirmation", buyerNames: identity.buyerNames,
        addressLines: ["14 rue Fictives", "44000 Exemple"], countryNames: ["France"], legalIds: [{ kind: "fr_vat" as const, value: "FR00111111111" }] },
    ] };
    const source = text.replace("14 rue Fictive", address);
    const invoice = nativeCustomerInvoice({ page: 1, text: source, image: null }, "synthetic-postal-variant", configured);
    expect(invoice).not.toBeNull();
    expect(nativeCustomerBoxBilling(invoice!, configured)).toBe(true);
    expect(assessInvoice(invoice!, configured).lines.map(line => line.unitPrice)).toEqual(["3.00000000", "1.10000000"]);
  });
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

describe("complete native customer metadata panels", () => {
  const configured = { ...identity, buyerPostalIdentities: [{ version: "synthetic-complete-header-v1", sourceUrl: "https://example.test/owner-confirmation",
    buyerNames: identity.buyerNames, addressLines: ["14 rue Fictive", "44000 Exemple"], countryNames: ["France"],
    legalIds: [{ kind: "fr_vat" as const, value: "FR00111111111" }] }] };
  function invoiceWithMetadata() {
    const invoice = withSyntheticCustomerVisualObservation(nativeCustomerInvoice({ page: 1, text, image: null }, "synthetic-metadata", configured)!);
    const review = invoice.visualPartyObservation!.review;
    review.panels.push({ id: "header-metadata", page: 1, rectangle: { x0: 0.1, y0: 0.1, x1: 0.5, y1: 0.3 }, roleHypothesis: "unknown",
      lines: ["Numéro", "Facture", "SYN-2026-001", "Date : 01/09/2026", "Code client", "Date d'échéance", "Mode de règlement",
        "CL00001", "22/09/2026", "Chèque à 21 jours NET", "N° de TVA Intracom :", "FR00111111111"].map(text => ({ text, tag: "other" })), issues: [] });
    return invoice;
  }
  it("consumes the adjacent complete VAT label/value from its already verified native header", () => {
    const invoice = invoiceWithMetadata(), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(true);
    expect(assessInvoice(invoice, configured).lines.map(line => line.unitPrice)).toEqual(["3.00000000", "1.10000000"]);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["foreign value", "prefixed value", "suffixed value", "standalone value", "missing value", "appended recipient", "neighbouring field"])("does not consume a %s as native metadata", mode => {
    const invoice = invoiceWithMetadata(), lines = invoice.visualPartyObservation!.review.panels.at(-1)!.lines;
    if (mode === "foreign value") lines.at(-1)!.text = "FR00999999999";
    if (mode === "prefixed value") lines.at(-1)!.text = "-FR00111111111";
    if (mode === "suffixed value") lines.at(-1)!.text = "FR00111111111-";
    if (mode === "standalone value") lines.splice(-2, 1);
    if (mode === "missing value") lines.pop();
    if (mode === "appended recipient") lines.at(-1)!.text += " Client : Autre entreprise";
    if (mode === "neighbouring field") lines.splice(-1, 0, { text: "Adresse de livraison : Autre entreprise", tag: "other" });
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
  });
});

describe("source-bound native customer payment schedules", () => {
  const configured = { ...identity, buyerPostalIdentities: [{ version: "synthetic-schedule-v1", sourceUrl: "https://example.test/owner-confirmation",
    buyerNames: identity.buyerNames, addressLines: ["14 rue Fictive", "44000 Exemple"], countryNames: ["France"],
    legalIds: [{ kind: "fr_vat" as const, value: "FR00111111111" }] }] };
  const schedule = ["Récapitulatif des échéances :", "Montant de", "Date d'échéance | Mode de paiement | Solde dû", "l'échéance",
    "22/09/2026 | Chèque | 10,97 € | 10,97 €"];
  const visual = ["Récapitulatif des échéances :", "Date d'échéance", "Mode de paiement", "Montant de l'échéance", "Solde dû",
    "22/09/2026", "Chèque", "10,97 €", "10,97 €"];
  const terms = ["Escompte pour règlement anticipé : 2%",
    "En cas de retard de paiement, une pénalité égale à 4 fois le taux d'intérêt légal sera exigible ( Arrêté du 17 février 2020 - article L. 123-45 du Code de commerce)",
    "Pour les professionnels, une indemnité forfaitaire de 55€ pour frais de recouvrement sera exigible (article D. 234-6 du Code de commerce)"];
  function scheduledInvoice(notice: string[] = []) {
    const source = text.replace("Taux |", `${[...schedule, ...notice].join("\n")}\nTaux |`);
    const invoice = withSyntheticCustomerVisualObservation(nativeCustomerInvoice({ page: 1, text: source, image: null }, "synthetic-schedule", configured)!);
    invoice.visualPartyObservation!.review.panels.push({ id: "payment-schedule", page: 1,
      rectangle: { x0: 0.1, y0: 0.5, x1: 0.9, y1: 0.7 }, roleHypothesis: "payment",
      lines: [...visual, ...notice].map(text => ({ text, tag: "other" })), issues: [] });
    return invoice;
  }
  it("consumes the entire literal source schedule with its separately wrapped visual column labels", () => {
    const invoice = scheduledInvoice(), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(true);
    expect(assessInvoice(invoice, configured).lines.every(line => line.status === "ready")).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([terms, [terms[0]!, ...terms[1]!.replace("Code de commerce)", "Code de\nCommerce)").split("\n"), terms[2]!]].map(notice => ({ notice })))("accounts for a complete source schedule and complete statutory notice in the same panel", ({ notice }) => {
    const invoice = scheduledInvoice(notice), before = JSON.stringify(invoice);
    expect(nativeCustomerBoxBilling(invoice, configured)).toBe(true);
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(true);
    expect(assessInvoice(invoice, configured).lines.map(line => line.unitPrice)).toEqual(["3.00000000", "1.10000000"]);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["partial schedule", "partial notice", "reversed blocks", "altered amount", "negative amount", "unprinted schedule", "different page",
    "added recipient", "added bank field", "signed fee", "invalid date", "missing citation", "panel issue", "review issue", "source issue", "selected buyer", "selected issuer", "wrong buyer", "wrong issuer"])("keeps a combined schedule and notice held with %s", mode => {
    const invoice = scheduledInvoice(terms), review = invoice.visualPartyObservation!.review, panel = review.panels.at(-1)!;
    if (mode === "partial schedule") panel.lines.splice(4, 1);
    if (mode === "partial notice") panel.lines.pop();
    if (mode === "reversed blocks") panel.lines = [...panel.lines.slice(9), ...panel.lines.slice(0, 9)];
    if (mode === "altered amount") panel.lines[8]!.text = "999,00 €";
    if (mode === "negative amount") panel.lines[8]!.text = "-10,97 €";
    if (mode === "unprinted schedule") invoice.sourceContext!.nativePages[0]!.text = text;
    if (mode === "different page") panel.page = 2;
    if (mode === "added recipient") panel.lines.push({ text: "Client : Autre entreprise", tag: "other" });
    if (mode === "added bank field") panel.lines.push({ text: "IBAN : FR7612345123451234567890112", tag: "other" });
    if (mode === "signed fee") panel.lines.at(-1)!.text = terms[2]!.replace("55€", "-55€");
    if (mode === "invalid date") panel.lines[10]!.text = terms[1]!.replace("17 février 2020", "31 février 2020");
    if (mode === "missing citation") panel.lines.at(-1)!.text = terms[2]!.replace("(article D. 234-6 du Code de commerce)", "");
    if (mode === "panel issue") panel.issues.push("unresolved source");
    if (mode === "review issue") review.issues.push("unresolved source");
    if (mode === "source issue") invoice.visualPartyObservation!.issues.push("unresolved source");
    if (mode === "selected buyer") review.selectedBillingPanelIds = [panel.id];
    if (mode === "selected issuer") review.selectedIssuerPanelIds = [panel.id];
    if (mode === "wrong buyer") review.panels.find(panel => panel.id === "buyer")!.lines[1]!.text = "99 rue Autre";
    if (mode === "wrong issuer") invoice.seller.taxId!.value = "FR00999999999";
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
    expect(assessInvoice(invoice, configured).lines.every(line => line.unitPrice === null)).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["wrong amount", "negative amount", "malformed amount", "wrong date", "wrong mode", "missing label", "missing value", "appended recipient", "unprinted schedule"])("retains a %s hold", mode => {
    const invoice = scheduledInvoice(), lines = invoice.visualPartyObservation!.review.panels.at(-1)!.lines;
    if (mode === "wrong amount") lines.at(-1)!.text = "999,00 €";
    if (mode === "negative amount") lines.at(-1)!.text = "-10,97 €";
    if (mode === "malformed amount") lines.at(-1)!.text = "10:97 €";
    if (mode === "wrong date") lines[5]!.text = "23/09/2026";
    if (mode === "wrong mode") lines[6]!.text = "Virement";
    if (mode === "missing label") lines.splice(3, 1);
    if (mode === "missing value") lines.pop();
    if (mode === "appended recipient") lines.push({ text: "Bénéficiaire : Autre entreprise", tag: "other" });
    if (mode === "unprinted schedule") invoice.sourceContext!.nativePages[0]!.text = text;
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
  });
});
