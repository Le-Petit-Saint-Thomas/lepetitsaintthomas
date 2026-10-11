import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema, type AssessmentIdentity, type VisualPartyObservation, type VisualPartyReview } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "../pricing/assessment";
import { visualBillingCorroboration } from "./visual-billing";

const issuer = ["EXEMPLE VIGNOBLES", "SARL au capital social de 100 €", "SARL EXEMPLE", "14 RUE DES TESTS",
  "75002 VILLE FOURNISSEUR", "Tél : 01 23 45 67 89", "e-mail : contact@example.org", "Site : www.example.org",
  "SIRET : 123 456 789 00012 APE : 4634Z", "TVA : FR12123456789", "RCS : 123 456 789 R.C.S. VILLE FOURNISSEUR",
  "ACCISE : FR012345ABCDE - EORI : FR12345678900012", "FDA : 12345678901 - REX : FRREX20261234"];
const recipient = ["LE PETIT ST THOMAS", "Camille et Alex Exemple", "12 RUE DES TESTS", "75001 VILLE EXEMPLE"];
const header = [issuer[0]!, issuer[1]!, issuer[2]!, issuer[3]!, "75002 | VILLE FOURNISSEUR", issuer[5]!,
  `${issuer[6]} | ${recipient[0]}`, `${issuer[7]} | ${recipient[1]}`, "SIRET : 123 456 789 00012 | APE : 4634Z",
  `${issuer[9]} | ${recipient[2]}`, `${issuer[10]} | ${recipient[3]}`, issuer[11]!, issuer[12]!, "FACTURE",
  "N° client 42 | FACTURE | N° | SYN-2026-001 REGLEMENT Mode | Virement",
  "Page 1 | Transporteur TEST MESSAGERIE Du | 01/09/2026 | Echéance 31/10/2026",
  "Désignation | Quantité | PU HT | Montant HT | - Tx"];
const identity: AssessmentIdentity = { buyerNames: ["Le Petit Saint Thomas"], buyerTaxIds: [],
  buyerPostalIdentities: [{ version: "synthetic-v1", sourceUrl: "https://example.org/registry",
    buyerNames: ["Le Petit Saint Thomas"], addressLines: recipient.slice(2), countryNames: ["France"] }] };
const rectangle = { x0: 0.1, y0: 0.1, x1: 0.8, y1: 0.9 };
function sample() {
  const invoice = syntheticInvoice({ buyer: { name: printed(recipient.slice(0, 2).join(" ")), taxId: null, address: null },
    totals: { net: printed("10.00"), tax: printed("2.00"), gross: printed("12.00") },
    seller: { name: printed(issuer[0]!), taxId: printed("FR12123456789"), address: printed(issuer.slice(3, 5).join(" ")) },
    sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text: `${header.join("\n")}\nProduit Exemple | 4 | 2,50 | 10,00 | 20` }] } });
  const observation: VisualPartyObservation = { version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash",
    observedAt: "2026-09-29T06:00:00.000Z", sourceHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
    images: [{ page: 1, sha256: "d".repeat(64) }], complete: true, issues: [],
    review: { documentId: invoice.documentId, invoiceId: invoice.id, invoiceNumber: invoice.number!.value, pages: [1],
      frameEvidence: [{ page: 1, quote: "FACTURE N° SYN-2026-001", rectangle }],
      selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["brand", "issuer"], issues: [],
      panels: [{ id: "brand", page: 1, rectangle, roleHypothesis: "issuer", issues: [], lines: [{ text: issuer[0]!, tag: "name" }] },
        { id: "issuer", page: 1, rectangle, roleHypothesis: "issuer", issues: [], lines: issuer.slice(1).map(text => ({ text, tag: "other" })) },
        { id: "buyer", page: 1, rectangle, roleHypothesis: "billing_recipient", issues: [], lines: recipient.map(text => ({ text, tag: "other" })) }] } };
  invoice.visualPartyObservation = observation;
  return invoice;
}

function metadataSample(pages = 1, selectedRegistry = true) {
  const invoice = sample();
  const row = "Produit Exemple | 4 kg | 2,50 | 10,00 | 20";
  const financial = `${header.at(-1)}\n${row}`;
  invoice.lines = [syntheticLine({ description: printed("Produit Exemple"), supplierReference: null,
    quantity: printed("4", "4 kg"), quantityUnit: printed("kg", "4 kg"), discounts: [],
    unitPrice: printed("2.50", financial), unitPriceColumn: printed("PU HT", financial), priceBasis: null,
    netAmount: printed("10.00", financial), rawText: row })];
  invoice.pages = Array.from({ length: pages }, (_, index) => index + 1);
  invoice.sourceContext = { providerModel: "gpt-6.1-sol", exclusivePages: [...invoice.pages], nativePages: invoice.pages.map(page => ({
    page, text: `${header.join("\n").replace("Page 1", `Page ${page}`)}${page === 1 ? `\n${row}` : ""}`,
  })) };
  const observation = invoice.visualPartyObservation!;
  observation.model = "gpt-6.1-sol";
  observation.images = invoice.pages.map(page => ({ page, sha256: String(page).repeat(64) }));
  observation.review.pages = [...invoice.pages];
  observation.review.frameEvidence = invoice.pages.map(page => ({ page, quote: "FACTURE N° SYN-2026-001", rectangle }));
  const append = (id: string, page: number, lines: string[], roleHypothesis: VisualPartyReview["panels"][number]["roleHypothesis"]) => {
    observation.review.panels.push({ id, page, rectangle, roleHypothesis, issues: [], lines: lines.map(text => ({ text, tag: "other" })) });
  };
  for (const page of invoice.pages) {
    append(`account-${page}`, page, ["N° client 42"], "billing_recipient");
    append(`carrier-${page}`, page, ["Transporteur TEST MESSAGERIE"], "shipping");
    append(`controls-${page}`, page, ["REGLEMENT Mode Virement", "Echéance 31/10/2026"], "payment");
  }
  const registration = ["N° EORI Expéditeur : FR12345678900012", "N° REX : FRREX20261234"];
  invoice.sourceContext.nativePages.at(-1)!.text += `\n${registration.join("\n")}`;
  append("export-registry", pages, registration, "issuer");
  if (selectedRegistry) observation.review.selectedIssuerPanelIds.push("export-registry");
  return invoice;
}

describe("source-bound paired control and export panels", () => {
  it.each([1, 2, 3])("admits a complete %s-page purchase without changing its observed panels", pages => {
    const invoice = metadataSample(pages), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-v1", reasons: [] });
    const result = assessInvoice(invoice, identity);
    expect(result.status).toBe("accepted");
    expect(result.reconciliation).toBe("matched");
    expect(result.lines[0]).toMatchObject({ status: "ready", unit: "kg", baseQuantity: "4", unitPrice: "2.50000000" });
    expect(assessInvoice(extractedInvoiceSchema.parse(JSON.parse(before)), identity).lines[0]!.unitPrice).toBe("2.50000000");
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each([false, true])("accounts for complete registry metadata independently of issuer selection (%s)", selected => {
    expect(visualBillingCorroboration(metadataSample(2, selected), identity).supported).toBe(true);
  });

  it.each(["selected", "unselected", "omitted"])("checks every native registration with its visual panel %s", selection => {
    for (const extra of ["N° EORI Expéditeur : FR98765432100012", "N° EORI Expéditeur : FR12345678900012",
      "N° REX : FRREX99999999", "N° REX : FRREX20261234", "N° REX : FRREX20261234 | Client : AUTRE RESTAURANT",
      "Note : N° EORI Expéditeur : FR98765432100012"]) {
      const invoice = metadataSample(2, selection === "selected");
      if (selection === "omitted") invoice.visualPartyObservation!.review.panels = invoice.visualPartyObservation!.review.panels.filter(panel => panel.id !== "export-registry");
      invoice.sourceContext!.nativePages[1]!.text += `\n${extra}`;
      expect(visualBillingCorroboration(invoice, identity).supported, extra).toBe(false);
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice, extra).toBeNull();
    }
  });

  it("checks an omitted conflicting registration on another invoice page", () => {
    const invoice = metadataSample(2);
    invoice.sourceContext!.nativePages[0]!.text += "\nN° EORI Expéditeur : FR98765432100012";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("cannot establish the issuer from selected registry fields alone", () => {
    const invoice = metadataSample();
    invoice.visualPartyObservation!.review.selectedIssuerPanelIds = ["export-registry"];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each(["account-1", "carrier-1", "controls-1", "export-registry"])("retains an appended recipient in %s", id => {
    const invoice = metadataSample();
    invoice.visualPartyObservation!.review.panels.find(panel => panel.id === id)!.lines.push({ text: "Client : AUTRE RESTAURANT", tag: "other" });
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each(["account-1", "carrier-1", "controls-1", "export-registry"])("consumes the whole field in %s without discarding a suffix", id => {
    const invoice = metadataSample();
    invoice.visualPartyObservation!.review.panels.find(panel => panel.id === id)!.lines[0]!.text += " | Client : AUTRE RESTAURANT";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each([
    ["account-1", "N° client 43"], ["carrier-1", "Transporteur AUTRE MESSAGERIE"],
    ["controls-1", "REGLEMENT Mode Chèque"], ["export-registry", "N° EORI Expéditeur : FR98765432100012"],
  ])("holds the changed value in %s: %s", (id, changed) => {
    const invoice = metadataSample();
    invoice.visualPartyObservation!.review.panels.find(panel => panel.id === id)!.lines[0]!.text = changed;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each(["account-1", "carrier-1", "controls-1", "export-registry"])("retains duplicated fields in %s", id => {
    const invoice = metadataSample();
    const panel = invoice.visualPartyObservation!.review.panels.find(panel => panel.id === id)!;
    panel.lines.push({ ...panel.lines[0]! });
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it("binds the exporter repetition to its actual source page", () => {
    const invoice = metadataSample(2);
    invoice.visualPartyObservation!.review.panels.find(panel => panel.id === "export-registry")!.page = 1;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it("binds each customer account to its own page's controls", () => {
    const invoice = metadataSample(2);
    invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text.replace("N° client 42", "N° client 77");
    invoice.visualPartyObservation!.review.panels.find(panel => panel.id === "account-2")!.lines[0]!.text = "N° client 77";
    invoice.visualPartyObservation!.review.panels.find(panel => panel.id === "account-1")!.page = 2;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each(["missing repetition", "foreign native registry", "missing native header", "extra header recipient", "wrong page counter", "foreign invoice"])(
    "holds registry/control observations with %s", mode => {
      const invoice = metadataSample(2), page = invoice.sourceContext!.nativePages[1]!;
      if (mode === "missing repetition") page.text = page.text.replace("\nN° EORI Expéditeur : FR12345678900012\nN° REX : FRREX20261234", "");
      if (mode === "foreign native registry") page.text = page.text.replace("N° REX : FRREX20261234", "N° REX : FRREX99999999");
      if (mode === "missing native header") page.text = "FACTURE N° SYN-2026-001\nN° EORI Expéditeur : FR12345678900012\nN° REX : FRREX20261234";
      if (mode === "extra header recipient") page.text = page.text.replace("FACTURE\nN° client", "Client : AUTRE RESTAURANT\nFACTURE\nN° client");
      if (mode === "wrong page counter") page.text = page.text.replace("Page 2", "Page 1");
      if (mode === "foreign invoice") page.text = page.text.replace("SYN-2026-001", "AUTRE-2026-002");
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });

  it("does not rescue an unsupported financial observation with correct metadata", () => {
    const invoice = metadataSample();
    invoice.issues.push("Unresolved financial source");
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });
});

describe("complete paired native party header", () => {
  it("binds the complete issuer and co-addressee blocks from their own native columns", () => {
    expect(visualBillingCorroboration(sample(), identity).supported).toBe(true);
  });

  it.each(["123 456 788", "987 654 321", "12", "1234567890"])("holds the complete panel with conflicting or malformed RCS %s", number => {
    const invoice = sample();
    const replacement = `RCS : ${number} R.C.S. VILLE FOURNISSEUR`;
    invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace(issuer[10]!, replacement);
    invoice.visualPartyObservation!.review.panels[1]!.lines[9]!.text = replacement;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each(["BE-1000 BRUXELLES", "1000 BRUXELLES", "TVA FR999", "VAT BE1234567890"])(
    "holds the complete panel with the recipient field %s", field => {
      const invoice = sample();
      invoice.buyer.name!.value = `${recipient[0]} ${field}`;
      invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace(recipient[1]!, field);
      invoice.visualPartyObservation!.review.panels[2]!.lines[1]!.text = field;
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });

  it.each([recipient[0]!, `${recipient[0]} Camille et Morgan Autre`])("holds an observed name that discards or replaces source name lines: %s", name => {
    const invoice = sample(); invoice.buyer.name!.value = name;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  function coupon(reflow = false) {
    const invoice = sample();
    invoice.sourceContext!.nativePages[0]!.text += `\nNos Conditions Générales de Vente sont disponibles sur simple demande à l’adresse | Papillon à joindre à votre règlement
contact@example.org. Elles doivent être communiquées et acceptées préalablement
à toute commande. | Facture N° | SYN-2026-001 Du 01/09/2026
Montant (EUR) | 12,00 LE PETIT ST TH
Our General Terms and Conditions of Sale are available upon request at
42
contact@example.org. They must be provided to and accepted by the customer
before any order is placed.`;
    const append = (id: string, lines: string[]) => invoice.visualPartyObservation!.review.panels.push({ id, page: 1,
      rectangle, roleHypothesis: "unknown", issues: [], lines: lines.map(text => ({ text, tag: "other" })) });
    append("coupon", ["Papillon à joindre à votre règlement", "Facture N° SYN-2026-001 Du 01/09/2026", "Montant (EUR) 12,00 LE PETIT ST TH", "42"]);
    const terms = ["Nos Conditions Générales de Vente sont disponibles sur simple demande à l'adresse",
      "contact@example.org. Elles doivent être communiquées et acceptées préalablement", "à toute commande.",
      "Our General Terms and Conditions of Sale are available upon request at",
      "contact@example.org. They must be provided to and accepted by the customer", "before any order is placed."];
    append("terms", reflow ? [terms.slice(0, 3).join(" "), terms.slice(3).join(" ")] : terms);
    return invoice;
  }

  it.each([false, true])("preserves the complete source-bound payment coupon and sales terms (reflow: %s)", reflow => {
    const invoice = coupon(reflow), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["omitted clause", "changed contact", "appended recipient", "reordered terms"])("holds reflowed sales terms with %s", mode => {
    const invoice = coupon(true), terms = invoice.visualPartyObservation!.review.panels.at(-1)!;
    if (mode === "omitted clause") terms.lines[0]!.text = terms.lines[0]!.text.replace("à toute commande.", "");
    if (mode === "changed contact") terms.lines[0]!.text = terms.lines[0]!.text.replace("contact@example.org", "other@example.org");
    if (mode === "appended recipient") terms.lines[0]!.text += " Client : AUTRE RESTAURANT";
    if (mode === "reordered terms") terms.lines.reverse();
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  function continuation(recipientName = recipient[0]!) {
    const invoice = sample();
    invoice.pages = [1, 2];
    invoice.sourceContext!.exclusivePages = [1, 2];
    const first = invoice.sourceContext!.nativePages[0]!;
    invoice.sourceContext!.nativePages.push({ page: 2, text: first.text.replace("Page 1", "Page 2") });
    first.text += `\nPoids Net : 3,00 Kg\nLivrée à ${recipientName}\n${recipient.slice(1).join("\n")}\nSuite page suivante...`;
    const observation = invoice.visualPartyObservation!;
    observation.images.push({ page: 2, sha256: "e".repeat(64) });
    observation.review.pages = [1, 2];
    observation.review.frameEvidence.push({ ...observation.review.frameEvidence[0]!, page: 2 });
    return invoice;
  }

  it("separates an inline native delivery block from goods and its source-bound continuation notice", () => {
    expect(visualBillingCorroboration(continuation(), identity).supported).toBe(true);
  });

  function repeatedIssuer(omitActivityCode = false) {
    const invoice = continuation();
    invoice.visualPartyObservation!.review.panels.push({ id: "repeated-issuer", page: 2, rectangle,
      roleHypothesis: "issuer", issues: [], lines: issuer.map(text => ({ text: omitActivityCode ? text.replace(/ APE : 4634Z$/u, "") : text, tag: "other" })) });
    return invoice;
  }

  it.each([false, true])("corroborates an unselected repeated issuer (separate activity cell omitted: %s)", omitted => {
    const invoice = repeatedIssuer(omitted), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["missing registration", "changed activity code", "appended recipient", "malformed native activity"])(
    "holds a repeated issuer without the separate activity cell and %s", mode => {
      const invoice = repeatedIssuer(true), repeated = invoice.visualPartyObservation!.review.panels.at(-1)!;
      if (mode === "missing registration") repeated.lines.splice(8, 1);
      if (mode === "changed activity code") repeated.lines[8]!.text += " APE : 9999Z";
      if (mode === "appended recipient") repeated.lines[8]!.text += " Client : AUTRE RESTAURANT";
      if (mode === "malformed native activity") invoice.sourceContext!.nativePages[1]!.text = invoice.sourceContext!.nativePages[1]!.text.replace("APE : 4634Z", "APE : 12");
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });

  it.each(["conflicting address", "conflicting VAT", "foreign VAT", "malformed VAT", "malformed SIRET", "appended recipient", "missing native header", "foreign page"])(
    "holds a repeated issuer with %s", mode => {
      const invoice = repeatedIssuer(), repeated = invoice.visualPartyObservation!.review.panels.at(-1)!;
      if (mode === "conflicting address") repeated.lines[3]!.text = "99 RUE AUTRE";
      if (mode === "conflicting VAT") repeated.lines[9]!.text = "TVA : FR12987654321";
      if (mode === "foreign VAT") repeated.lines[9]!.text = "VAT : BE0123456789";
      if (mode === "malformed VAT") repeated.lines[9]!.text = "TVA : FR999";
      if (mode === "malformed SIRET") repeated.lines[8]!.text = "SIRET : 123";
      if (mode === "appended recipient") repeated.lines.push({ text: "Client : AUTRE RESTAURANT", tag: "other" });
      if (mode === "missing native header") invoice.sourceContext!.nativePages[1]!.text = "Facture SYN-2026-001";
      if (mode === "foreign page") repeated.page = 3;
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });

  it.each(["foreign delivery", "unexplained delivery tail", "false continuation"])("retains %s", mode => {
    const invoice = continuation(mode === "foreign delivery" ? "AUTRE RESTAURANT" : recipient[0]!);
    const first = invoice.sourceContext!.nativePages[0]!;
    if (mode === "unexplained delivery tail") first.text = first.text.replace("Suite page suivante...", "Client : AUTRE RESTAURANT");
    if (mode === "false continuation") invoice.sourceContext!.nativePages[1]!.text += `\nLivrée à ${recipient.join("\n")}\nSuite page suivante...`;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  function payment() {
    const invoice = sample();
    const lines = ["1 échéance(s) 1) 31/10/26 12,00 Virement", "Notre IBAN : FR7612345678901234567890123 BIC : SYNTHFR1XXX",
      "Domiciliation : BANQUE EXEMPLE Titulaire du compte : SARL EXEMPLE"];
    invoice.sourceContext!.nativePages[0]!.text += `\n${lines[0]!.replace("12,00", "| 12,00")}\n${lines.slice(1).join("\n")}`;
    invoice.visualPartyObservation!.review.panels.push({ id: "payment", page: 1, rectangle,
      roleHypothesis: "payment", issues: [], lines: lines.map(text => ({ text, tag: "other" })) });
    return invoice;
  }

  it.each([false, true])("accounts for complete source-bound settlement fields (visual enumeration omitted: %s)", omitted => {
    const invoice = payment();
    if (omitted) invoice.visualPartyObservation!.review.panels.at(-1)!.lines[0]!.text =
      "1 échéance(s) 31/10/26 12,00 Virement";
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it("accounts for a neutral Note heading only with every exact source-bound settlement field", () => {
    const invoice = payment(), panel = invoice.visualPartyObservation!.review.panels.at(-1)!;
    panel.lines[0]!.text = "1 échéance(s) 31/10/26 12,00 Virement";
    panel.lines[1]!.text = panel.lines[1]!.text.replace("Notre IBAN", "Note IBAN");
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["unknown heading", "changed IBAN", "changed BIC", "changed holder", "appended recipient"])(
    "holds source-bound settlement fields with a Note heading and %s", mode => {
      const invoice = payment(), panel = invoice.visualPartyObservation!.review.panels.at(-1)!;
      panel.lines[1]!.text = panel.lines[1]!.text.replace("Notre IBAN", "Note IBAN");
      if (mode === "unknown heading") panel.lines[1]!.text = panel.lines[1]!.text.replace("Note IBAN", "Client IBAN");
      if (mode === "changed IBAN") panel.lines[1]!.text = panel.lines[1]!.text.replace("0123 BIC", "0124 BIC");
      if (mode === "changed BIC") panel.lines[1]!.text = panel.lines[1]!.text.replace("SYNTHFR1XXX", "AUTREFR1XXX");
      if (mode === "changed holder") panel.lines[2]!.text = panel.lines[2]!.text.replace("SARL EXEMPLE", "SARL AUTRE");
      if (mode === "appended recipient") panel.lines[1]!.text += " Client : AUTRE RESTAURANT";
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });

  it.each(["wrong enumeration", "different visual amount", "different visual due date", "missing native settlement", "missing native header"])(
    "holds settlement enumeration formatting with %s", mode => {
      const invoice = payment(), source = invoice.sourceContext!.nativePages[0]!;
      const first = invoice.visualPartyObservation!.review.panels.at(-1)!.lines[0]!;
      first.text = "1 échéance(s) 31/10/26 12,00 Virement";
      if (mode === "wrong enumeration") first.text = "1 échéance(s) 2) 31/10/26 12,00 Virement";
      if (mode === "different visual amount") first.text = first.text.replace("12,00", "13,00");
      if (mode === "different visual due date") first.text = first.text.replace("31/10/26", "01/11/26");
      if (mode === "missing native settlement") source.text = source.text.slice(0, source.text.indexOf("\n1 échéance(s)"));
      if (mode === "missing native header") source.text = source.text.replace("75002 | VILLE FOURNISSEUR", "75002 | AUTRE VILLE");
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });

  it.each(["foreign account holder", "buyer account holder", "different amount", "different due date", "changed bank observation", "unknown appended field"])(
    "holds settlement fields with %s", mode => {
      const invoice = payment(), native = invoice.sourceContext!.nativePages[0]!;
      const panel = invoice.visualPartyObservation!.review.panels.at(-1)!;
      if (mode === "foreign account holder") {
        native.text = native.text.replace("Titulaire du compte : SARL EXEMPLE", "Titulaire du compte : SARL AUTRE");
        panel.lines[2]!.text = panel.lines[2]!.text.replace("SARL EXEMPLE", "SARL AUTRE");
      }
      if (mode === "buyer account holder") {
        native.text = native.text.replace("Titulaire du compte : SARL EXEMPLE", "Titulaire du compte : LE PETIT ST THOMAS");
        panel.lines[2]!.text = panel.lines[2]!.text.replace("SARL EXEMPLE", "LE PETIT ST THOMAS");
      }
      if (mode === "different amount") native.text = native.text.replace("| 12,00 Virement", "| 13,00 Virement");
      if (mode === "different due date") native.text = native.text.replace("31/10/26 |", "01/11/26 |");
      if (mode === "changed bank observation") panel.lines[1]!.text = panel.lines[1]!.text.replace("0123 BIC", "0124 BIC");
      if (mode === "unknown appended field") panel.lines.push({ text: "Client : AUTRE RESTAURANT", tag: "other" });
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });

  it.each(["foreign recipient", "conflicting issuer VAT", "unexplained third cell", "changed visual issuer", "different native reference"])(
    "retains a hold for %s", mode => {
      const invoice = sample();
      const source = invoice.sourceContext!.nativePages[0]!;
      if (mode === "foreign recipient") source.text = source.text.replace(recipient[0]!, "AUTRE RESTAURANT");
      if (mode === "conflicting issuer VAT") source.text = source.text.replace("FR12123456789", "FR12987654321");
      if (mode === "unexplained third cell") source.text = source.text.replace(`${issuer[6]} | ${recipient[0]}`, `${issuer[6]} | ${recipient[0]} | AUTRE CLIENT`);
      if (mode === "changed visual issuer") invoice.visualPartyObservation!.review.panels[1]!.lines[1]!.text = "SARL AUTRE";
      if (mode === "different native reference") source.text = source.text.replace("SYN-2026-001", "OTHER-2026-002");
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });
});
