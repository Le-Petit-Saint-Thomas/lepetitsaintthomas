import { describe, expect, it } from "vitest";
import type { AssessmentIdentity, ExtractedInvoice, VisualPartyReview } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { issuerName, label, nativeBuyerLegalCorroboration, neutralInvoiceMetadata, neutralPayment, visualBillingCorroboration } from "./visual-billing";
import { hasSupportedInvoiceBilling } from "./billing-support";
import { hasVisualSourceOwnership } from "./visual-source";

const rectangle = { x0: 0.1, y0: 0.2, x1: 0.7, y1: 0.5 };
const buyerLines = ["Facturé à :", "Restaurant synthétique", "À l’attention de Camille Exemple", "12 rue des Tests", "75001 Ville Exemple", "France"];
const sellerLines = ["Fournisseur synthétique", "8 avenue des Nuages", "69001 Ville Fictive"];
const identity: AssessmentIdentity = {
  buyerNames: ["Restaurant synthétique", "Restaurant témoin"], buyerTaxIds: [],
  buyerPostalIdentities: [{ version: "synthetic-postal-v1", sourceUrl: "https://example.org/registry/synthetic",
    buyerNames: ["Restaurant synthétique"], addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"] }],
};
function panel(id: string, lines: string[], roleHypothesis: VisualPartyReview["panels"][number]["roleHypothesis"] = "unknown") {
  return { id, page: 1, rectangle: { ...rectangle }, roleHypothesis, lines: lines.map(text => ({ text, tag: "other" as const })), issues: [] };
}
function fixture(): ExtractedInvoice {
  const invoice = syntheticInvoice({ buyer: { name: printed("Restaurant synthétique"), taxId: null, address: null },
    seller: { name: printed("Fournisseur synthétique"), taxId: printed("FR00000000000"), address: printed("8 avenue des Nuages\n69001 Ville Fictive") } });
  invoice.sourceContext = { exclusivePages: [1], nativePages: [{ page: 1, text: `Facture SYN-2026-001\n\n${sellerLines.join("\n")}\n\n${buyerLines.slice(1).join("\n")}\n\nDescription\nCafé synthétique 8 kg 195.36` }] };
  invoice.visualPartyObservation = { version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash", observedAt: "2026-09-01T00:00:00.000Z",
    sourceHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64), images: [{ page: 1, sha256: "d".repeat(64) }], complete: true, issues: [],
    review: { invoiceId: invoice.id, documentId: invoice.documentId, pages: [1], invoiceNumber: "SYN-2026-001",
      frameEvidence: [{ page: 1, quote: "Facture SYN-2026-001", rectangle: { ...rectangle } }],
      panels: [panel("buyer", buyerLines, "billing_recipient"), panel("header", sellerLines.slice(0, 1), "issuer"), panel("footer", [...sellerLines.slice(1), "TVA FR00000000000"], "issuer")],
      selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["header", "footer"], issues: [] } };
  return invoice;
}
const review = (invoice: ExtractedInvoice) => invoice.visualPartyObservation!.review;
const buyer = (invoice: ExtractedInvoice) => review(invoice).panels[0]!;
const native = (invoice: ExtractedInvoice) => invoice.sourceContext!.nativePages[0]!;

describe("complete statutory settlement notices", () => {
  const clauses = ["Escompte pour règlement anticipé : 2,5%",
    "En cas de retard de paiement, une pénalité égale à 4 fois le taux d'intérêt légal sera exigible ( Arrêté du 17 février 2020 - article L. 123-45 du Code de",
    "Commerce)", "Pour les professionnels, une indemnité forfaitaire de 55€ pour frais de recouvrement sera exigible (article D. 234-6 du Code de commerce)"];
  it.each([clauses, [clauses.join(" ")], clauses.map(line => line.replaceAll("55€", "55 euros")),
    clauses.map(line => line.replaceAll("L. 123-45", "R.123-45").replaceAll("forfaitaire de", "minimum forfaitaire de"))].map(lines => ({ lines })))("accounts for the whole statutory notice without changing any observation", ({ lines }) => {
    const invoice = fixture();
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    review(invoice).panels.push(panel("statutory-payment", lines, "payment"));
    native(invoice).text += `\n${lines.join("\n")}`;
    const before = JSON.stringify(invoice);
    expect(neutralPayment(lines)).toBe(true);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["Camille Autre", "Client : Autre Entreprise", "12 rue des Tests", "TVA FR11111111111", "SIRET 11111111111111", "IBAN FR7612345987650123456789014", "Bénéficiaire : Autre Entreprise"])("retains the appended identity field %s", extra => {
    expect(neutralPayment([...clauses, extra])).toBe(false);
  });
  it.each(["29 février 2020", "30 avril 2019", "31 janvier 2004"])("retains the complete valid date %s", date => {
    expect(neutralPayment(clauses.map(line => line.replace("17 février 2020", date)))).toBe(true);
  });
  it.each([
    ["2,5%", "-2,5%"], ["4 fois", "+4 fois"], ["55€", "-55€"],
    ["17 février", "37 février"], ["février", "inconnu"],
    ["17 février 2020", "31 février 2020"], ["17 février 2020", "31 avril 2019"],
    ["17 février 2020", "29 février 2019"], ["17 février 2020", "29 février 1900"],
    ["Arrêté du", "Contrat du"], ["L. 123-45", "L. 123-45 Client Autre"],
    ["Code de commerce", "Code de commerce TVA FR11111111111"],
    ["(article D. 234-6 du Code de commerce)", ""],
  ] as const)("keeps an unsupported whole statutory value held: %s -> %s", (value, replacement) => {
    expect(neutralPayment(clauses.map(line => line.replaceAll(value, replacement)))).toBe(false);
  });
  it.each(["observation", "review", "panel"])("cannot clear %s uncertainty with a statutory notice", level => {
    const invoice = fixture();
    const terms: VisualPartyReview["panels"][number] = panel("statutory-payment", clauses, "payment");
    review(invoice).panels.push(terms);
    if (level === "observation") invoice.visualPartyObservation!.issues.push("unresolved source");
    if (level === "review") review(invoice).issues.push("unresolved source");
    if (level === "panel") terms.issues.push("unresolved source");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});

function interleavedLayout(kind: "sage" | "farm"): ExtractedInvoice {
  const invoice = fixture();
  invoice.lines = [syntheticLine({ id: "line-1", supplierReference: printed("ART-1"), description: printed("Produit synthétique"),
    quantity: printed("1"), quantityUnit: printed("kg", "1 kg"), unitPrice: printed("10"), netAmount: printed("10"),
    packaging: null, packFactors: [], discounts: [] })];
  invoice.totals = { net: printed("10"), tax: null, gross: null };
  const recipient = [buyerLines[1]!, ...buyerLines.slice(3, 5)];
  const issuer = kind === "sage" ? [...sellerLines, "Tél : 0123456789", "Tél portable :", "Site web : www.supplier.example", "Email : sales@supplier.example"]
    : ["Ferme synthétique", "GAEC EXEMPLE", ...sellerLines.slice(1), "Tél : 01 23 45 67 89 / 09 87 65 43 21", "Mail : sales@supplier.example"];
  if (kind === "farm") invoice.seller.name = printed("Ferme synthétique - GAEC EXEMPLE");
  review(invoice).panels = [panel("buyer", recipient), panel("issuer", issuer), panel("legal", ["TVA FR00000000000"])];
  review(invoice).selectedIssuerPanelIds = ["issuer", "legal"];
  const frame = "Facture SYN-2026-001";
  const header = kind === "sage" ? [...issuer, "Numéro", recipient[0]!, "Facture", "SYN-2026-001", recipient[1]!,
    `Date : 01/09/2026 | ${recipient[2]}`, "buyer@restaurant.example", "Code client | Date d'échéance | Mode de règlement",
    "CL00001 | 30/09/2026 | Chèque", "N° de TVA Intracom :", "Date de livraison : 01/09/2026"]
    : [`${recipient[0]} - 01/09/2026 - FC_SYN-2026-001`, `${issuer[0]} | ${recipient[0]}`, issuer[1]!, recipient[1]!, issuer[2]!,
      `${issuer[3]} | ${recipient[2]}`, ...issuer.slice(4), frame, "Date : 01/09/2026", "Facture - septembre 2026",
      "Echéance : 30/09/2026 | Envoie des factures par courrier", "Bon de livraison concerné : n° 1234"];
  native(invoice).text = [...header, "Code | Description | Qté | P.U. HT | Montant HT | TVA | % Rem", "ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5", kind === "farm" ? "SIRET 000 000 000 00000 | N°TVA FR00000000000" : "TVA FR00000000000"].join("\n");
  review(invoice).frameEvidence[0]!.quote = frame;
  if (kind === "farm") {
    const footer = ["Nos produits sont tous issus de l'agriculture biologique certifié par Organisme Exemple FR BIO 00. Retrouvez notre certification sur https://certificates.example/",
      "Modalités de paiement : virement bancaire ou chèque bancaire à 30 jours.", "IBAN : FR7612345987650123456789014 - BIC : SYNHFRPP",
      "En cas de retard de paiement, indemnité forfaitaire pour frais de recouvrement : 40 euros"];
    native(invoice).text += `\n${footer.join("\n")}`;
    review(invoice).panels.push(panel("running", [header[0]!]), panel("terms", [header[10]!, "Échéance : 30/09/2026", header[12]!, "Envoie des factures par courrier"]), panel("footer-payment", footer));
  }
  return invoice;
}

describe("complete interleaved native headers", () => {
  it.each(["sage", "farm"] as const)("corroborates the complete %s source header without changing observations", kind => {
    const invoice = interleavedLayout(kind), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-postal-v1", reasons: [] });
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it("corroborates the entire interleaved header when the optional delivery date is not printed", () => {
    const invoice = interleavedLayout("sage");
    native(invoice).text = native(invoice).text.replace("Date de livraison : 01/09/2026\n", "");
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("keeps a source truncated after its valid delivery date held without throwing", () => {
    const invoice = interleavedLayout("sage");
    native(invoice).text = native(invoice).text.split("\nCode | Description")[0]!;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["Date de livraison :", "Date de livraison : 99/99/2026", "Date de livraison : 01/09/2026 | Client : Autre", "Client : Autre"])("keeps an unknown or incomplete row before the goods table held: %s", row => {
    const invoice = interleavedLayout("sage");
    native(invoice).text = native(invoice).text.replace("Date de livraison : 01/09/2026", row);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each(["sage", "farm"] as const)("consumes a preserved blank final discount cell as absent in %s", kind => {
    const invoice = interleavedLayout(kind);
    native(invoice).text = native(invoice).text.replace("ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5", "ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5 | ");
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(invoice.lines[0]!.discounts).toEqual([]);
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["0", "10", "unknown", "Client : Autre Entreprise", " | Client : Autre Entreprise"])("keeps a nonempty or extra discount field from disappearing: %s", tail => {
    const invoice = interleavedLayout("sage");
    native(invoice).text = native(invoice).text.replace("ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5", `ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5 | ${tail}`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each(["0", "10"])("does not establish an observed %s percent discount from a blank cell", value => {
    const invoice = interleavedLayout("sage");
    native(invoice).text = native(invoice).text.replace("ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5", "ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5 | ");
    invoice.lines[0]!.discounts = [{ kind: "percent", value, evidence: [{ page: 1, text: `Remise ${value}%` }] }];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it("still consumes an explicitly printed zero discount only with its own observation", () => {
    const invoice = interleavedLayout("sage");
    native(invoice).text = native(invoice).text.replace("ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5", "ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5 | 0");
    invoice.lines[0]!.discounts = [{ kind: "percent", value: "0", evidence: [{ page: 1, text: "Remise 0%" }] }];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });

  it.each(["", " | ", " | 0"])("does not borrow Code table roles from the Bio table heading: %s", tail => {
    const invoice = interleavedLayout("sage");
    native(invoice).text = native(invoice).text
      .replace("Code | Description | Qté | P.U. HT | Montant HT | TVA | % Rem", "Ref | Désignation | Bio | Prix HT | Quantité | Montant € HT TVA")
      .replace("ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5", `ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5${tail}`);
    if (tail === " | 0") invoice.lines[0]!.discounts = [{ kind: "percent", value: "0", evidence: [{ page: 1, text: "Remise 0%" }] }];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each([true, false])("binds the farm body only to its own complete table heading (matching=%s)", matching => {
    const invoice = interleavedLayout("farm");
    if (matching) native(invoice).text = native(invoice).text.replace("Code | Description | Qté | P.U. HT | Montant HT | TVA | % Rem", "Ref | Désignation | Bio | Prix HT | Quantité | Montant € HT TVA");
    native(invoice).text = native(invoice).text.replace("ART-1 | Produit synthétique | 1 | 10 | 10 | 5.5", "ART-1 | Oui | 10 €/kg | 1 1 kg | 10 5.5\nProduit synthétique");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(matching);
  });
  it.each(["sage", "farm"] as const)("retains a later competing recipient after the %s header", kind => {
    const invoice = interleavedLayout(kind);
    native(invoice).text += "\nClient : Autre Entreprise\n98 rue des Tests\n75001 Ville Exemple";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each((["sage", "farm"] as const).flatMap(kind => [
    "Jean Dupont", "Madame Jean Dupont", "jean dupont", "Jean Dupont\n98 rue Autre\n75002 Autreville", "98 rue Autre\n75002 Autreville",
    "Jean Dupont | Autre Entreprise", "Jean Dupont : 0123456789", "SARL Société 42",
  ].map(recipient => ({ kind, recipient }))))("retains an unmarked native remainder recipient in $kind: $recipient", ({ kind, recipient }) => {
    const invoice = interleavedLayout(kind); native(invoice).text += `\n\n${recipient}`;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["sage", "farm"] as const)("does not turn rawText context into financial role proof in %s", kind => {
    const invoice = interleavedLayout(kind); native(invoice).text += "\n\nJean Dupont"; invoice.lines[0]!.rawText += "\nJean Dupont";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["SIRET 111 111 111 00000 | N°TVA FR00000000000", "SIRET 000 000 000 00000 | N°TVA FR00000000000 | Jean Dupont"])("binds the whole pipe-separated issuer legal row: %s", row => {
    const invoice = interleavedLayout("farm"); native(invoice).text = native(invoice).text.replace("SIRET 000 000 000 00000 | N°TVA FR00000000000", row);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each((["sage", "farm"] as const).flatMap(kind => [
    "12 rue des Tests\nCamille Autre", "12 rue des Tests | Camille Autre", "12 rue des Tests Client : Autre Entreprise",
  ].map(address => ({ kind, address }))))("retains the entire native recipient in $kind: $address", ({ kind, address }) => {
    const invoice = interleavedLayout(kind); native(invoice).text = native(invoice).text.replace("12 rue des Tests", address);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["sage", "farm"] as const)("does not hide a second native supplier in the %s header", kind => {
    const invoice = interleavedLayout(kind); native(invoice).text = native(invoice).text.replace("sales@supplier.example", "sales@supplier.example\nAutre Fournisseur");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["31/02/2026", "30/09/2026 Camille Autre", "30/09/2026 | Client : Autre Entreprise"])("consumes the whole due-date cell: %s", date => {
    const invoice = interleavedLayout("sage"); native(invoice).text = native(invoice).text.replace("CL00001 | 30/09/2026", `CL00001 | ${date}`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["Camille Autre", "Client : Autre Entreprise", "Bénéficiaire : Restaurant synthétique"])("retains an additional footer recipient: %s", line => {
    const invoice = interleavedLayout("farm"); review(invoice).panels.at(-1)!.lines.push({ text: line, tag: "other" });
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});

describe("visual billing corroboration", () => {
  it("preserves the visual issuer-name grammar for a leading role word with a legal suffix", () => {
    expect(issuerName("Fournisseur synthetique, SAS au capital de 1000 EUR", label("Fournisseur synthetique"))).toBe(false);
  });
  it("corroborates a whole independently configured buyer and split issuer without mutating any observation", () => {
    const invoice = fixture();
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-postal-v1", reasons: [] });
    expect(JSON.stringify(invoice)).toBe(before);
    expect(invoice.sourceContext!.nativePages[0]!.text).not.toContain("Facturé à");
    expect(invoice.visualPartyObservation!.provenance).toBe("visual-model");
  });
});

describe("whole buyer legal and postal fields", () => {
  const configured = (): AssessmentIdentity => ({ ...structuredClone(identity), buyerPostalIdentities: [{
    ...structuredClone(identity.buyerPostalIdentities![0]!), addressLines: ["12 rue des Tests", "75001 La Ville Exemple"],
    legalIds: [{ kind: "siren", value: "123456789" }, { kind: "fr_vat", value: "FR00123456789" }],
  }] });
  const legalFixture = () => {
    const invoice = fixture();
    const lines = [...buyerLines.slice(0, 4), "75001 Ville Exemple (LA)", "France", "SIRET : 12345678900001"];
    buyer(invoice).lines = panel("buyer", lines).lines;
    invoice.buyer.taxId = printed("12345678900001", "SIRET : 12345678900001");
    native(invoice).text = `Facture SYN-2026-001\n\n${sellerLines.join("\n")}\n\n${lines.join("\n")}\n\nDescription\nCafé synthétique 8 kg 195.36`;
    return invoice;
  };
  it("corroborates a whole buyer with an article-form locality and a complete SIRET belonging to its independently known SIREN", () => {
    const invoice = legalFixture();
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("uses the same legal-field proof for a native-only billing decision", () => {
    const invoice = legalFixture(); delete invoice.visualPartyObservation;
    invoice.evidence.push(...invoice.sourceContext!.nativePages);
    expect(hasSupportedInvoiceBilling(invoice, configured())).toBe(true);
    invoice.buyer.taxId = printed("98765432100001", "SIRET : 98765432100001");
    expect(hasSupportedInvoiceBilling(invoice, configured())).toBe(false);
  });
  it("retains a complete buyer without printed legal identifiers", () => {
    const invoice = legalFixture();
    buyer(invoice).lines.pop(); native(invoice).text = native(invoice).text.replace("\nSIRET : 12345678900001", "");
    invoice.buyer.taxId = null;
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(true);
  });
  it("corroborates the complete literal two-line buyer VAT field through visual and native source checks", () => {
    const invoice = legalFixture();
    const fields = ["Numéro de TVA :", "FR00123456789"];
    buyer(invoice).lines.splice(-1, 1, ...fields.map(text => ({ text, tag: "other" as const })));
    native(invoice).text = native(invoice).text.replace("SIRET : 12345678900001", fields.join("\n"));
    invoice.buyer.taxId = printed("FR00123456789", fields.join("\n"));
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
    delete invoice.visualPartyObservation;
    invoice.evidence.push(...invoice.sourceContext!.nativePages);
    expect(hasSupportedInvoiceBilling(invoice, configured())).toBe(true);
  });
  it.each([
    ["foreign registration", "SIRET : 98765432100001"],
    ["wrong kind length", "SIREN : 12345678900001"],
    ["unknown field", "N° UTI : EXAMPLE/123"],
    ["partial identifier", "SIRET : 123456789"],
    ["appended person", "SIRET : 12345678900001 Camille Autre"],
    ["appended role", "SIRET : 12345678900001 | Client : Camille Autre"],
    ["second identifier", "SIRET : 12345678900001 ; SIRET : 98765432100001"],
  ])("withholds %s in any whole recipient observation", (_name, value) => {
    const invoice = legalFixture(); buyer(invoice).lines.at(-1)!.text = value;
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it.each(["75002 Ville Exemple (LA)", "75001 Ville Exemple (NORD)", "75001 Ville Exemple (LA) Autre", "75001 La Ville Exemple (LA)"])("does not discard locality content %s", value => {
    const invoice = legalFixture(); buyer(invoice).lines[4]!.text = value;
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it("requires an observed source kind for the current extracted buyer identifier", () => {
    const invoice = legalFixture(); invoice.buyer.taxId = printed("FR00123456789", "TVA FR00123456789");
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it("does not erase a contradictory repeated establishment identifier sharing the trusted SIREN", () => {
    const invoice = legalFixture();
    review(invoice).panels.push(panel("repeat", buyer(invoice).lines.map(line => line.text.replace("12345678900001", "12345678900002"))));
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it("retains conflicting legal metadata in the native buyer scope", () => {
    const invoice = legalFixture(); native(invoice).text = native(invoice).text.replace("SIRET : 12345678900001", "SIRET : 98765432100001");
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it("does not turn issuer-footer metadata into a native buyer identifier", () => {
    const invoice = legalFixture(); delete invoice.visualPartyObservation;
    native(invoice).text = native(invoice).text.replace("\nSIRET : 12345678900001", "");
    native(invoice).text += "\n\nFournisseur synthétique\nSIRET : 12345678900001";
    invoice.evidence.push(...invoice.sourceContext!.nativePages);
    expect(hasSupportedInvoiceBilling(invoice, configured())).toBe(false);
  });
  it.each(["absent", "shipping"])("requires an actual native billing occurrence when old model evidence claims an %s buyer", mode => {
    const invoice = legalFixture(); delete invoice.visualPartyObservation;
    invoice.buyer.taxId = null;
    invoice.evidence = [{ ...native(invoice) }];
    native(invoice).text = mode === "absent"
      ? `Facture SYN-2026-001\n\n${sellerLines.join("\n")}`
      : native(invoice).text.replace("Facturé à :", "Adresse de livraison :");
    expect(hasSupportedInvoiceBilling(invoice, configured())).toBe(false);
  });
  it.each(["SIRET : 98765432100001", "SIREN : 98765432100001"])("does not erase buyer-scope legal metadata duplicated in an issuer panel: %s", legal => {
    const invoice = legalFixture();
    invoice.seller.taxId = printed("98765432100001", legal);
    review(invoice).panels[2]!.lines = panel("footer", [...sellerLines.slice(1), legal]).lines;
    native(invoice).text = native(invoice).text.replace("SIRET : 12345678900001", `SIRET : 12345678900001\n${legal}`);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
});

type Change = (invoice: ExtractedInvoice) => void;
const negatives: [string, Change][] = [
  ["missing observation", i => { delete i.visualPartyObservation; }],
  ["wrong model", i => { i.visualPartyObservation!.model = "different-model"; }],
  ["incomplete observation", i => { i.visualPartyObservation!.complete = false; }],
  ["wrapper uncertainty", i => { i.visualPartyObservation!.issues.push("unreadable margin"); }],
  ["review uncertainty", i => { review(i).issues.push("possible second invoice"); }],
  ["panel uncertainty", i => { buyer(i).issues.push("cropped"); }],
  ["missing required schema field", i => { delete (review(i) as unknown as { issues?: string[] }).issues; }],
  ["invalid panel role", i => { buyer(i).roleHypothesis = "other" as never; }],
  ["foreign document", i => { review(i).documentId = "other-document"; }],
  ["foreign invoice", i => { review(i).invoiceId = "other-invoice"; }],
  ["foreign number", i => { review(i).invoiceNumber = "OTHER-123"; }],
  ["missing current number", i => { i.number = null; }],
  ["foreign frame", i => { review(i).frameEvidence[0]!.quote = "Facture OTHER-123"; }],
  ["two frames on one page", i => { review(i).frameEvidence.push({ ...review(i).frameEvidence[0]!, quote: "Facture OTHER-123" }); }],
  ["native second invoice", i => { native(i).text += "\n\nFacture OTHER-123\nClient : Autre Entreprise"; }],
  ["foreign selected panel frame", i => { buyer(i).lines.unshift({ text: "Facture OTHER-123", tag: "label" }); }],
  ["missing frame", i => { review(i).frameEvidence = []; }],
  ["inverted frame", i => { review(i).frameEvidence[0]!.rectangle.x1 = 0; }],
  ["foreign page", i => { buyer(i).page = 2; }],
  ["duplicate invoice pages", i => { i.pages.push(1); }],
  ["duplicate review pages", i => { review(i).pages.push(1); }],
  ["foreign review page", i => { review(i).pages = [2]; }],
  ["missing source context", i => { delete i.sourceContext; }],
  ["nonexclusive page", i => { i.sourceContext!.exclusivePages = []; }],
  ["duplicate exclusive page", i => { i.sourceContext!.exclusivePages.push(1); }],
  ["duplicate native page", i => { i.sourceContext!.nativePages.push({ ...native(i) }); }],
  ["foreign native page", i => { native(i).page = 2; }],
  ["missing image", i => { i.visualPartyObservation!.images = []; }],
  ["foreign image", i => { i.visualPartyObservation!.images[0]!.page = 2; }],
  ["duplicate image", i => { i.visualPartyObservation!.images.push({ ...i.visualPartyObservation!.images[0]! }); }],
  ["missing image hash", i => { i.visualPartyObservation!.images[0]!.sha256 = ""; }],
  ["missing source hash", i => { i.visualPartyObservation!.sourceHash = ""; }],
  ["missing request hash", i => { i.visualPartyObservation!.requestHash = ""; }],
  ["missing response hash", i => { i.visualPartyObservation!.responseHash = ""; }],
  ["duplicate panel IDs", i => { review(i).panels[1]!.id = "buyer"; }],
  ["duplicate selected IDs", i => { review(i).selectedIssuerPanelIds.push("header"); }],
  ["unknown selected ID", i => { review(i).selectedIssuerPanelIds.push("missing"); }],
  ["selected buyer also issuer", i => { review(i).selectedIssuerPanelIds.push("buyer"); }],
  ["multiple selected buyers", i => { review(i).selectedBillingPanelIds.push("footer"); }],
  ["unknown kind", i => { i.kind = "unknown"; }],
  ["sales kind", i => { i.kind = "sales_invoice"; }],
  ["unapproved current buyer", i => { i.buyer.name = printed("Camille Exemple"); }],
  ["composite current buyer", i => { i.buyer.name = printed("Restaurant synthétique Camille Exemple"); }],
  ["current seller is buyer", i => { i.seller.name = printed("Restaurant synthétique"); }],
  ["current buyer tax contradiction", i => { i.buyer.taxId = printed("FR11111111111"); }],
  ["name only buyer", i => { buyer(i).lines = buyer(i).lines.slice(0, 2); }],
  ["address only buyer", i => { buyer(i).lines = buyer(i).lines.slice(3); }],
  ["wrong street", i => { buyer(i).lines[3]!.text = "14 rue des Tests"; }],
  ["wrong postcode", i => { buyer(i).lines[4]!.text = "75002 Ville Exemple"; }],
  ["wrong country", i => { buyer(i).lines[5]!.text = "Belgique"; }],
  ["wrong postal order", i => { [buyer(i).lines[3], buyer(i).lines[4]] = [buyer(i).lines[4]!, buyer(i).lines[3]!]; }],
  ["unmarked personal coaddressee", i => { buyer(i).lines[2]!.text = "Camille Exemple"; }],
  ["model attention tag is insufficient", i => { buyer(i).lines[2] = { text: "Camille Exemple", tag: "attention" }; }],
  ["unexplained buyer legal line", i => { buyer(i).lines.push({ text: "SARL Autre Entreprise", tag: "legal_id" }); }],
  ["nested client under contact", i => { buyer(i).lines[2]!.text = "Contact : Client : Camille Exemple"; }],
  ["unmarked second visual recipient at same address", i => { review(i).panels.push(panel("extra", ["Restaurant synthétique", "Camille Exemple", ...buyerLines.slice(3)], "shipping")); }],
  ["second visual recipient without trusted name", i => { review(i).panels.push(panel("extra", ["Client : Camille Exemple", ...buyerLines.slice(3)], "unknown")); }],
  ["competing native bill to", i => { native(i).text += "\n\nFacturé à : Camille Exemple\n12 rue des Tests\n75001 Ville Exemple"; }],
  ["incomplete native billing scope", i => { native(i).text += "\n\nFacturé à :\nDate : 2026-09-01"; }],
  ["omitted native adjacent coaddressee", i => { native(i).text = native(i).text.replace("Restaurant synthétique\n", "Restaurant synthétique\nCamille Exemple\n"); }],
  ["omitted native preceding coaddressee", i => { native(i).text = native(i).text.replace("Restaurant synthétique\n", "Camille Exemple\nRestaurant synthétique\n"); }],
  ["nested native Client in empty placeholder", i => { native(i).text += "\n\nContact : Camille Exemple\nClient : Autre Entreprise\n12 rue des Tests"; }],
  ["native shipping extra name in empty placeholder", i => { native(i).text += "\n\nAdresse de livraison\nRestaurant synthétique\nCamille Exemple\n12 rue des Tests"; }],
  ["native buyer payment role", i => { native(i).text += "\n\nPaiement par virement\nBénéficiaire : Restaurant synthétique\nIBAN FR761234"; }],
  ["visual buyer payment role", i => { review(i).panels.push(panel("bank", ["Paiement par virement", "Bénéficiaire : Restaurant synthétique", "IBAN FR761234"], "payment")); }],
  ["native buyer called seller", i => { native(i).text += "\n\nFournisseur : Restaurant synthétique"; }],
  ["native seller called buyer", i => { native(i).text += "\n\nFacturé à : Fournisseur synthétique"; }],
  ["metadata only issuer", i => { review(i).panels.splice(1, 2, panel("header", ["Facture SYN-2026-001", "Client 12345", "Date 2026-09-01"], "issuer")); review(i).selectedIssuerPanelIds = ["header"]; i.seller.name!.evidence = [printed("Facture SYN-2026-001").evidence[0]!]; i.seller.address = null; i.sourceContext!.nativePages = []; }],
  ["bank holder only issuer", i => { review(i).panels.splice(1, 2, panel("header", ["Bénéficiaire : Fournisseur synthétique", "IBAN FR761234"], "issuer")); review(i).selectedIssuerPanelIds = ["header"]; i.seller.address = null; i.sourceContext!.nativePages = []; }],
  ["contradictory visual VAT", i => { review(i).panels[2]!.lines[2]!.text = "TVA FR11111111111"; }],
  ["another named issuer", i => { review(i).panels.push(panel("other-issuer", ["Autre Fournisseur SARL", "18 rue des Nuages", "69001 Ville Fictive"], "issuer")); }],
];
for (const [name, change] of negatives) {
  it(`withholds on ${name}`, () => {
    const invoice = fixture(); change(invoice);
    const configured = structuredClone(identity);
    if (name === "current buyer tax contradiction") configured.buyerTaxIds = ["FR22222222222"];
    const before = JSON.stringify(invoice);
    const result = visualBillingCorroboration(invoice, configured);
    expect(result.supported).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.identityVersion).toBeUndefined();
    expect(JSON.stringify(invoice)).toBe(before);
  });
}
for (const [name, change] of [
  ["no postal configuration", (i: AssessmentIdentity) => { delete i.buyerPostalIdentities; }],
  ["no street", (i: AssessmentIdentity) => { i.buyerPostalIdentities![0]!.addressLines = ["75001 Ville Exemple"]; }],
  ["no postal locality", (i: AssessmentIdentity) => { i.buyerPostalIdentities![0]!.addressLines = ["12 rue des Tests"]; }],
  ["country only", (i: AssessmentIdentity) => { i.buyerPostalIdentities![0]!.addressLines = ["France"]; }],
  ["competing versions", (i: AssessmentIdentity) => { i.buyerPostalIdentities!.push({ ...i.buyerPostalIdentities![0]!, version: "v2", addressLines: ["14 rue des Tests", "75002 Ville Exemple"] }); }],
  ["mixed identity records", (i: AssessmentIdentity) => { i.buyerPostalIdentities![0]!.buyerNames = ["Restaurant témoin"]; }],
  ["unapproved configured alias", (i: AssessmentIdentity) => { i.buyerPostalIdentities![0]!.buyerNames.push("Camille Exemple"); }],
] as const) {
  it(`withholds with ${name}`, () => {
    const configured = structuredClone(identity); change(configured);
    expect(visualBillingCorroboration(fixture(), configured).supported).toBe(false);
  });
}
it("does not need country or contact when neither is printed", () => {
  const invoice = fixture(); buyer(invoice).lines = buyer(invoice).lines.filter((_, index) => index !== 2 && index !== 5);
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
});
it("does not treat imperfect rectangles or role tags as positive or negative identity proof", () => {
  const invoice = fixture(); buyer(invoice).rectangle = { x0: 0.2, x1: 0.3, y0: 0.8, y1: 0.9 }; buyer(invoice).roleHypothesis = "unknown";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
});
it("allows malformed visual VAT only with independent seller name and full address", () => {
  const invoice = fixture(); review(invoice).panels[2]!.lines[2]!.text = "TVA FR00000";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
});
it("withholds malformed VAT when the issuer has no independent postal context", () => {
  const invoice = fixture(); review(invoice).panels[2]!.lines = [{ text: "TVA FR00000", tag: "legal_id" }]; invoice.seller.address = null; invoice.sourceContext!.nativePages = [];
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("retains goods and missing financial values without filling them", () => {
  const invoice = fixture(); invoice.lines[0]!.rawText += " livraison prévue demain"; invoice.lines[0]!.quantity = null;
  const before = JSON.stringify(invoice);
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  expect(JSON.stringify(invoice)).toBe(before);
});
it("allows a purely empty contact placeholder as absent positive billing evidence", () => {
  const invoice = fixture(); invoice.buyer.name!.evidence.push({ page: 1, text: "Contact : Camille Exemple" });
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
});
it("allows a complete shipping copy containing only the same buyer and explicit contact", () => {
  const invoice = fixture(); review(invoice).panels.push(panel("shipping", ["Adresse de livraison", ...buyerLines.slice(1)], "shipping"));
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
});
it("matches an approved name even when it is the second alias in the same postal record", () => {
  const configured = structuredClone(identity); configured.buyerPostalIdentities![0]!.buyerNames.unshift("Restaurant témoin");
  expect(visualBillingCorroboration(fixture(), configured).supported).toBe(true);
});
describe("source-selected configured postal spellings", () => {
  it.each(["visual", "native"] as const)("lets a unique complete postal record precede exact alias preference in %s billing", mode => {
    const configured = structuredClone(identity), invoice = fixture();
    configured.buyerNames = ["Restaurant St Thomas", "Saint Thomas"];
    const first = configured.buyerPostalIdentities![0]!;
    first.buyerNames = ["Restaurant St Thomas"]; first.legalIds = [{ kind: "fr_vat", value: "FR00123456789" }];
    configured.buyerPostalIdentities!.push({ ...structuredClone(first), version: "synthetic-family-spelling", buyerNames: ["Saint Thomas"], addressLines: ["12 rue des Test", "75001 Ville Exemple"] });
    invoice.buyer.name = printed("Restaurant St Thomas");
    buyer(invoice).lines[1]!.text = "Restaurant St Thomas"; buyer(invoice).lines[3]!.text = "12 rue des Test";
    native(invoice).text = native(invoice).text.replace("Restaurant synthétique", "Restaurant St Thomas").replace("12 rue des Tests", "12 rue des Test").replace("\nRestaurant St Thomas", "\nFacturé à :\nRestaurant St Thomas");
    const before = JSON.stringify(invoice);
    if (mode === "visual") expect(visualBillingCorroboration(invoice, configured)).toEqual({ supported: true, identityVersion: "synthetic-family-spelling", reasons: [] });
    else { delete invoice.visualPartyObservation; invoice.evidence.push(...invoice.sourceContext!.nativePages); expect(nativeBuyerLegalCorroboration(invoice, configured)).toBe(true); }
    if (mode === "visual") expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["different legal identity", "different country", "two matching records", "no matching address", "extra recipient", "unapproved family", "uncertain inspection"])("does not resolve exact/family postal candidates with %s", mode => {
    const configured = structuredClone(identity), invoice = fixture();
    configured.buyerNames = ["Restaurant St Thomas", "Saint Thomas", "Restaurant voisin"];
    const first = configured.buyerPostalIdentities![0]!;
    first.buyerNames = ["Restaurant St Thomas"]; first.legalIds = [{ kind: "fr_vat", value: "FR00123456789" }];
    const second = { ...structuredClone(first), version: "synthetic-family-spelling", buyerNames: ["Saint Thomas"], addressLines: ["12 rue des Test", "75001 Ville Exemple"] };
    configured.buyerPostalIdentities!.push(second);
    invoice.buyer.name = printed("Restaurant St Thomas"); buyer(invoice).lines[1]!.text = "Restaurant St Thomas"; buyer(invoice).lines[3]!.text = "12 rue des Test";
    native(invoice).text = native(invoice).text.replace("Restaurant synthétique", "Restaurant St Thomas").replace("12 rue des Tests", "12 rue des Test");
    if (mode === "different legal identity") second.legalIds = [{ kind: "fr_vat", value: "FR00987654321" }];
    if (mode === "different country") second.countryNames = ["Belgique"];
    if (mode === "two matching records") first.addressLines = [...second.addressLines];
    if (mode === "no matching address") second.addressLines[0] = "13 rue des Test";
    if (mode === "extra recipient") buyer(invoice).lines.push({ text: "Camille Autre", tag: "other" });
    if (mode === "unapproved family") second.buyerNames = ["Restaurant voisin"];
    if (mode === "uncertain inspection") review(invoice).issues.push("Unresolved source identity");
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
  });
  it.each(["12 rue des Tests", "12 rue des Test"])("selects the unique complete configured address %s for an overlapping name", address => {
    const configured = structuredClone(identity), invoice = fixture();
    configured.buyerPostalIdentities![0]!.legalIds = [{ kind: "fr_vat", value: "FR00123456789" }];
    configured.buyerPostalIdentities!.push({ ...structuredClone(configured.buyerPostalIdentities![0]!),
      version: "synthetic-confirmed-spelling-v2", addressLines: ["12 rue des Test", "75001 Ville Exemple"] });
    native(invoice).text = native(invoice).text.replace("12 rue des Tests", address);
    buyer(invoice).lines[3]!.text = address;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured)).toEqual({ supported: true,
      identityVersion: address === "12 rue des Tests" ? "synthetic-postal-v1" : "synthetic-confirmed-spelling-v2", reasons: [] });
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("keeps identical matching configured records ambiguous", () => {
    const configured = structuredClone(identity);
    configured.buyerPostalIdentities!.push({ ...structuredClone(configured.buyerPostalIdentities![0]!), version: "synthetic-duplicate" });
    expect(visualBillingCorroboration(fixture(), configured).supported).toBe(false);
  });
  it("keeps overlapping postal variants unresolved without configured country facts", () => {
    const configured = structuredClone(identity);
    configured.buyerPostalIdentities![0]!.legalIds = [{ kind: "fr_vat", value: "FR00123456789" }];
    configured.buyerPostalIdentities![0]!.countryNames = [];
    configured.buyerPostalIdentities!.push({ ...structuredClone(configured.buyerPostalIdentities![0]!),
      version: "synthetic-country-unestablished", addressLines: ["12 rue des Test", "75001 Ville Exemple"] });
    const invoice = fixture(); buyer(invoice).lines.pop();
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
  });
  it.each(["source differs from selected panel", "foreign postcode", "two different selected addresses"])("retains the conflict when %s", mode => {
    const configured = structuredClone(identity), invoice = fixture();
    configured.buyerPostalIdentities![0]!.legalIds = [{ kind: "fr_vat", value: "FR00123456789" }];
    configured.buyerPostalIdentities!.push({ ...structuredClone(configured.buyerPostalIdentities![0]!),
      version: "synthetic-confirmed-spelling-v2", addressLines: ["12 rue des Test", "75001 Ville Exemple"] });
    if (mode === "source differs from selected panel") buyer(invoice).lines[3]!.text = "12 rue des Test";
    if (mode === "foreign postcode") buyer(invoice).lines[4]!.text = "75002 Ville Exemple";
    if (mode === "two different selected addresses") {
      review(invoice).panels.push(panel("second-buyer", ["Restaurant synthétique", "12 rue des Test", "75001 Ville Exemple"], "billing_recipient"));
      review(invoice).selectedBillingPanelIds.push("second-buyer");
    }
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
  });
  it.each(["different legal identity", "different country"])("does not resolve overlapping aliases across %s", mode => {
    const configured = structuredClone(identity);
    configured.buyerPostalIdentities![0]!.legalIds = [{ kind: "fr_vat", value: "FR00123456789" }];
    configured.buyerPostalIdentities!.push({ ...structuredClone(configured.buyerPostalIdentities![0]!),
      version: "synthetic-competing-entity", addressLines: ["12 rue des Test", "75001 Ville Exemple"],
      ...(mode === "different legal identity" ? { legalIds: [{ kind: "fr_vat" as const, value: "FR00987654321" }] }
        : { countryNames: ["Belgique"] }) });
    expect(visualBillingCorroboration(fixture(), configured).supported).toBe(false);
  });
});
for (const [name, change] of [
  ["multiline attention hiding another recipient", (i: ExtractedInvoice) => { buyer(i).lines[2]!.text += "\nAutre Entreprise"; }],
  ["native unlabelled recipient at the same configured address", (i: ExtractedInvoice) => { native(i).text += "\n\nCamille Exemple\n12 rue des Tests\n75001 Ville Exemple"; }],
  ["colon-labelled foreign native invoice", (i: ExtractedInvoice) => { native(i).text += "\n\nFacture : OTHER-123"; }],
  ["another named issuer hidden in a legal line", (i: ExtractedInvoice) => { review(i).panels[1]!.lines[0]!.text = "Autre Entreprise SAS / Fournisseur synthétique"; }],
  ["unmarked native recipient after street", (i: ExtractedInvoice) => { native(i).text = native(i).text.replace("12 rue des Tests\n", "12 rue des Tests\nCamille Exemple\n"); }],
] as const) {
  it(`withholds on ${name}`, () => {
    const invoice = fixture(); change(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
}
it("withholds a literal native restaurant bank holder even when transfer words are omitted", () => {
  const invoice = fixture(); native(invoice).text += "\n\nBénéficiaire : Restaurant synthétique\nIBAN FR761234";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("withholds a complete contradictory native issuer legal ID", () => {
  const invoice = fixture(); native(invoice).text = native(invoice).text.replace("69001 Ville Fictive", "69001 Ville Fictive\nTVA FR11111111111");
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("supports a seller name embedded in an ordinary legal business footer", () => {
  const invoice = fixture(); review(invoice).panels[1]!.lines[0]!.text = "SARL Fournisseur synthétique au capital de 10000 EUR";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
});
it("preserves explicit native billing support without allowing a second native recipient", () => {
  const invoice = fixture(); native(invoice).text = native(invoice).text.replace("Restaurant synthétique\n", "Facturé à : Restaurant synthétique\n");
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  native(invoice).text += "\n\nClient : Autre Entreprise\n98 rue des Tests\n75001 Ville Exemple";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("withholds two differently numbered frames printed on the same literal row", () => {
  const invoice = fixture(); review(invoice).frameEvidence[0]!.quote = "Facture SYN-2026-001 | Facture OTHER-123";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("withholds a frame containing only a longer identifier that starts with this number", () => {
  const invoice = fixture(); review(invoice).frameEvidence[0]!.quote = "N° SYN-2026-0019";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});

describe("round-one native recipient review regressions", () => {
  it.each([
    ["after the country", "75001 Ville Exemple\nFrance\nCamille Autre"],
    ["after the locality", "75001 Ville Exemple\nCamille Autre\nFrance"],
  ])("withholds a source-visible unmarked person %s", (_, suffix) => {
    const invoice = fixture(); native(invoice).text = native(invoice).text.replace("75001 Ville Exemple\nFrance", suffix);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("withholds an additional incomplete native recipient section with no postal rows", () => {
    const invoice = fixture(); native(invoice).text += "\n\nRestaurant synthétique\nCamille Autre";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("ends the native recipient scope at a printed goods table heading", () => {
    const invoice = fixture(); native(invoice).text = native(invoice).text.replace("France\n\nDescription", "France\nDescription");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
});

describe("round-one issuer source scope review regressions", () => {
  it.each(["Coordonnées bancaires\nTitulaire du compte :", "Contact commercial", "Adresse de livraison"])("does not promote %s into issuer postal proof", heading => {
    const invoice = fixture(); review(invoice).panels.splice(2, 1); review(invoice).selectedIssuerPanelIds = ["header"];
    native(invoice).text = native(invoice).text.replace(sellerLines.join("\n"), `${heading}\n${sellerLines.join("\n")}`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("can combine a named visual header with the same independently named native business block", () => {
    const invoice = fixture(); review(invoice).panels.splice(2, 1); review(invoice).selectedIssuerPanelIds = ["header"];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
  it("corroborates an image-only invoice without creating native evidence", () => {
    const invoice = fixture(); invoice.sourceContext!.nativePages = [];
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-postal-v1", reasons: [] });
    expect(JSON.stringify(invoice)).toBe(before);
    expect(invoice.sourceContext!.nativePages).toEqual([]);
    expect(invoice.visualPartyObservation!.provenance).toBe("visual-model");
  });
});

describe("round-one repeated legal ID review regressions", () => {
  it.each([
    "TVA FR00000000000 / TVA FR11111111111",
    "TVA FR11111111111 TVA FR00000000000",
    "TVA FR 00 000 000 000 ; TVA FR 11 111 111 111",
    "SIREN 000000000 / SIREN 111111111",
    "SIRET 00000000000000 / SIRET 11111111111111",
  ])("withholds every complete conflicting ID in %s", legal => {
    const invoice = fixture(); review(invoice).panels[2]!.lines[2]!.text = legal;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("checks repeated legal IDs in a named native issuer block too", () => {
    const invoice = fixture(); native(invoice).text = native(invoice).text.replace("69001 Ville Fictive", "69001 Ville Fictive\nTVA FR00000000000 / TVA FR11111111111");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not turn a repeated matching ID or malformed trailing OCR ID into a contradiction", () => {
    const invoice = fixture(); review(invoice).panels[2]!.lines[2]!.text = "TVA FR00000000000 / TVA FR00000000000 / TVA FR00000";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
});

describe("round-one full issuer legal suffix review regressions", () => {
  it.each([
    "Maison synthétique SAS / Autre Entreprise",
    "Maison synthétique SAS Autre Entreprise",
    "Maison synthétique SARL au capital de 10000 EUR / Autre Entreprise",
    "Maison synthétique RCS / Autre Entreprise",
  ])("withholds an unexplained second business in %s", name => {
    const invoice = fixture(); invoice.seller.name = printed("Maison synthétique"); invoice.sourceContext!.nativePages = [];
    review(invoice).panels[1]!.lines[0]!.text = name;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each([
    "Maison synthétique SAS",
    "Maison synthétique SAS au capital de 10000 EUR",
    "SARL Maison synthétique au capital de 10000 EUR",
  ])("preserves a complete ordinary legal header: %s", name => {
    const invoice = fixture(); invoice.seller.name = printed("Maison synthétique"); invoice.sourceContext!.nativePages = [];
    review(invoice).panels[1]!.lines[0]!.text = name;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
});

describe("round-one nested contact role review regressions", () => {
  it.each(["Bill to", "Billed to", "Billing recipient", "Billing address", "Buyer", "Payee", "Account holder", "Ship to", "Supplier"])("does not let a contact prefix swallow %s", role => {
    const invoice = fixture(); buyer(invoice).lines[2]!.text = `Contact : ${role} : Other Company`;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("checks an explicit billing scope later in the contact remainder", () => {
    const invoice = fixture(); buyer(invoice).lines[2]!.text = "Contact : Camille Exemple / Bill to : Other Company";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("retains an ordinary English attention marker with a personal contact", () => {
    const invoice = fixture(); buyer(invoice).lines[2]!.text = "Attn: Camille Exemple";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
});

describe("round-one ordinary issuer usefulness", () => {
  it("keeps an ordinary bare business email as issuer metadata on an image-only invoice", () => {
    const invoice = fixture(); invoice.sourceContext!.nativePages = [];
    review(invoice).panels[2]!.lines.push({ text: "contact@fournisseur.example", tag: "contact" });
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("does not let an email prefix conceal a second business", () => {
    const invoice = fixture(); invoice.sourceContext!.nativePages = [];
    review(invoice).panels[2]!.lines.push({ text: "contact@fournisseur.example Autre Entreprise", tag: "contact" });
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["8 avenue des Nuages 69001 Ville Fictive", "8 avenue des Nuages\n69001 Ville Fictive"])("supports a whole one-line issuer postal address against current address %j", address => {
    const invoice = fixture(); invoice.sourceContext!.nativePages = []; invoice.seller.address = printed(address);
    review(invoice).panels[2]!.lines = [{ text: "8 avenue des Nuages 69001 Ville Fictive", tag: "address" }, { text: "TVA FR00000000000", tag: "legal_id" }];
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("supports an observed one-line seller address from separate visual postal rows", () => {
    const invoice = fixture(); invoice.sourceContext!.nativePages = []; invoice.seller.address = printed("8 avenue des Nuages 69001 Ville Fictive");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
  it("does not normalize away a contradictory postcode in a combined issuer address", () => {
    const invoice = fixture(); invoice.sourceContext!.nativePages = [];
    review(invoice).panels[2]!.lines = [{ text: "8 avenue des Nuages 69002 Ville Fictive", tag: "address" }, { text: "TVA FR00000000000", tag: "legal_id" }];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});

describe("round-two native legal contradiction preservation", () => {
  it.each(["IBAN FR761234", "Grossiste alimentaire", ""])("retains a complete contradictory native issuer VAT beside %j", trailing => {
    const invoice = fixture();
    native(invoice).text = native(invoice).text.replace("69001 Ville Fictive", `69001 Ville Fictive\nTVA FR11111111111${trailing ? `\n${trailing}` : ""}`);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
});

/** Entirely synthetic baseline-ordered PDF text and literal visual panels. */
function completeLayout(): ExtractedInvoice {
  const invoice = fixture();
  invoice.seller.name = printed("MAISON DISTRIBUTION");
  const letterhead = ["MAISON", "Le partenaire local", ...sellerLines.slice(1), "France", "Votre contact : Alex Exemple", "Tel : 01 23 45 67 89", "Email : alex@maison.example"];
  const footer = ["MAISON DISTRIBUTION, SAS au capital de 1000€ enregistré au RCS de Ville Fictive", "8 avenue des Nuages, 69001 VILLE FICTIVE / Siren : 000000000 / TVA Intracom : FR00 000 000 000", "SAV : service@maison.example", "COMMANDE : commande@maison.example"];
  const bank = ["Notes :", "ATTENTION CHANGEMENT DE BANQUE POUR LES VIREMENTS", "BANQUE SYNTHETIQUE", "BIC : SYNHFRPP", "IBAN : FR7612345987650123456789014", "POUR LES PRÉLÈVEMENTS, VOUS N'AVEZ RIEN À FAIRE"];
  review(invoice).panels = [panel("buyer", buyerLines), panel("header", letterhead), panel("footer", footer), panel("shipping", ["Adresse de livraison :", ...buyerLines.slice(3)]), panel("bank", bank), panel("terms", ["Moyen de règlement :", "virement bancaire, prélèvement", "Délai de règlement :", "à 30 jours", "Date limite de règlement :", "30/09/2026", "Banque :", "Banque Synthétique - COMPTE COURANT", "BIC : SYNHFRPP", "IBAN : FR7612345987650123456789014", "Tel. fixe :", "01 23 45 67 89"])];
  native(invoice).text = ["Facture SYN-2026-001", "Document parent BL-2026-001", "En date du : 01/09/2026", "Site de production : ATELIER", buyerLines[1], sellerLines[1], buyerLines[2], sellerLines[2], buyerLines[3], "France", buyerLines[4], ...letterhead.slice(5), "France", "Nom / Code | Description | Qte | PU HT | TVA | Total HT", "ART-1 | Café synthétique | 8 kg | 24.42 | 195.36", "Total net HT | 195.36", ...footer].join("\n");
  return invoice;
}

describe("complete ordinary invoice layouts", () => {
  it.each([false, true])("corroborates full issuer, shipping and payment panels (image only: %s)", imageOnly => {
    const invoice = completeLayout();
    if (imageOnly) invoice.sourceContext!.nativePages = [];
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-postal-v1", reasons: [] });
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["Restaurant synthétique", "12 rue des Tests", "75001 Ville Exemple", "France"])("retains an omitted native unmarked recipient beside %s", anchor => {
    const invoice = completeLayout(); native(invoice).text = native(invoice).text.replace(anchor, `${anchor}\nCamille Autre`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each([
    ["second billed party", (i: ExtractedInvoice) => { native(i).text += "\nBill to : Other Company\n98 rue des Tests\n75001 Ville Exemple"; }],
    ["other legal issuer", (i: ExtractedInvoice) => { review(i).panels[2]!.lines[0]!.text += " / Autre Entreprise"; }],
    ["contradictory VAT beside IBAN", (i: ExtractedInvoice) => { native(i).text += "\nTVA FR11111111111\nIBAN FR761234"; }],
    ["contradictory VAT beside descriptor", (i: ExtractedInvoice) => { native(i).text += "\nTVA FR11111111111\nGrossiste alimentaire"; }],
    ["bank-only seller", (i: ExtractedInvoice) => { review(i).panels.splice(1, 2, panel("header", ["Bénéficiaire : MAISON DISTRIBUTION", ...sellerLines.slice(1), "IBAN FR761234"])); review(i).selectedIssuerPanelIds = ["header"]; i.sourceContext!.nativePages = []; }],
    ["nested English billing", (i: ExtractedInvoice) => { buyer(i).lines[2]!.text = "Contact : Bill to : Other Company"; }],
    ["nested French billing", (i: ExtractedInvoice) => { buyer(i).lines[2]!.text = "Contact : Facturé à : Autre Entreprise"; }],
    ["other letterhead business", (i: ExtractedInvoice) => { review(i).panels[1]!.lines[1]!.text = "Autre Entreprise"; }],
    ["payment competing recipient", (i: ExtractedInvoice) => { review(i).panels[4]!.lines.push({ text: "Bénéficiaire : Other Company", tag: "other" }); }],
    ["unmarked payment coaddressee", (i: ExtractedInvoice) => { review(i).panels[4]!.lines.push({ text: "Camille Autre", tag: "other" }); }],
    ["address-only billing", (i: ExtractedInvoice) => { buyer(i).lines = review(i).panels[3]!.lines; }],
    ["shipping coaddressee", (i: ExtractedInvoice) => { review(i).panels[3]!.lines.push({ text: "Camille Autre", tag: "other" }); }],
    ["foreign invoice", (i: ExtractedInvoice) => { native(i).text += "\nFacture OTHER-123"; }],
  ] as const)("withholds %s on a complete layout", (_, change) => {
    const invoice = completeLayout(); change(invoice);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
});
it("keeps a literal role word inside a whole supplier email value as contact data", () => {
  const invoice = completeLayout();
  review(invoice).panels[2]!.lines[2]!.text = "SAV : service.client@maison.example";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
});
describe("complete-layout native scope boundaries", () => {
  it("accepts a native shipping-only address with interleaved printed totals", () => {
    const invoice = completeLayout(); native(invoice).text += "\nAdresse de livraison :\n12 rue des Tests | TVA 5,50% | 10,00 €\n75001 Ville Exemple\nMontant total TTC | 205,36 €\nFrance\nTotal à régler | 205,36 €";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
  it.each(["Camille Autre\n75001 Ville Exemple\nFrance", "75001 Ville Exemple\nCamille Autre\nFrance", "75001 Ville Exemple\nFrance\nCamille Autre"])("retains omitted coaddressees in a later native shipping scope: %s", postal => {
    const invoice = completeLayout(); native(invoice).text += `\nAdresse de livraison :\n12 rue des Tests\n${postal}`;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("retains an unmarked native recipient section after the goods table", () => {
    const invoice = completeLayout(); native(invoice).text += "\nRestaurant synthétique\nCamille Autre\n12 rue des Tests\n75001 Ville Exemple\nFrance";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not ignore a supplier address row with an appended second company", () => {
    const invoice = completeLayout(); review(invoice).panels[2]!.lines.push({ text: "8 avenue des Nuages Autre Entreprise", tag: "address" });
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not turn a second unmarked name after the issuer postal address into a caption", () => {
    const invoice = completeLayout(); review(invoice).panels[1]!.lines.splice(1, 1); review(invoice).panels[1]!.lines.push({ text: "La maison autre", tag: "other" });
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});
it("withholds a restaurant named inside a bank-labelled panel even without an IBAN", () => {
  const invoice = completeLayout(); review(invoice).panels.push(panel("other-bank", ["Banque Restaurant synthétique"]));
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it.each(["TVA Intracom : FR11 111 111 111", "TVA Intracom : FR11 111 111 111 / TVA Intracom : FR00 000 000 000"])("retains complete repeated abbreviated VAT labels: %s", legal => {
  const invoice = completeLayout(); review(invoice).panels[2]!.lines.push({ text: legal, tag: "legal_id" });
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("does not let a contact token inside a labelled service value authorize unexplained text", () => {
  const invoice = completeLayout(); review(invoice).panels[2]!.lines[2]!.text = "SAV : contact Autre Entreprise";
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("does not interpret the current buyer's name as a supplier brand caption", () => {
  const invoice = completeLayout();
  const name = "Le restaurant synthétique";
  invoice.buyer.name = printed(name);
  buyer(invoice).lines[1]!.text = name;
  native(invoice).text = native(invoice).text.replaceAll("Restaurant synthétique", name);
  review(invoice).panels[1]!.lines[1]!.text = name;
  const configured = structuredClone(identity);
  configured.buyerNames = [name]; configured.buyerPostalIdentities![0]!.buyerNames = [name];
  expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
});

describe("layout review native explicit scope regressions", () => {
  it.each(["Buyer", "Customer", "Bill to", "Billing recipient", "Client", "Facturé à"])("checks a competing %s section even at a different address", role => {
    const invoice = completeLayout();
    native(invoice).text += `\n${role} : Other Company\n98 rue des Tests\n75002 Ville Exemple`;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["Buyer", "Customer"])("withholds an incomplete explicit %s section", role => {
    const invoice = completeLayout(); native(invoice).text += `\n${role} : Other Company`;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["Buyer", "Customer"])("retains a whole same-recipient %s copy", role => {
    const invoice = completeLayout(); native(invoice).text += `\n${role} :\n${buyerLines.slice(1).join("\n")}`;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
});

describe("layout review whole bank identifier regressions", () => {
  it.each([
    ["IBAN : FR7612345987650123456789014 Camille Autre", 4],
    ["IBAN : FR76 1234 5987 6501 2345 6789 014 Camille Autre", 4],
    ["IBAN : Camille Autre", 4],
    ["IBAN : FR761234", 4],
    ["BIC : Camille Autre", 3],
    ["BIC : SYNHFRPP Camille Autre", 3],
    ["SWIFT : SYNHFRPPXXX Camille Autre", 3],
    ["BIC : SYNTHFRPP", 3],
  ] as const)("withholds unexplained or malformed whole bank content: %s", (text, index) => {
    const invoice = completeLayout(); review(invoice).panels[4]!.lines[index]!.text = text;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["FR7612345987650123456789014", "FR76 1234 5987 6501 2345 6789 014"])("retains a complete neutral IBAN observation %s", iban => {
    const invoice = completeLayout(); review(invoice).panels[4]!.lines[3]!.text = "BIC : SYNHFRPP";
    review(invoice).panels[4]!.lines[4]!.text = `IBAN : ${iban}`;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
});

describe("layout review configured branding identities", () => {
  it.each([[false, "La table voisine"], [true, "La table voisine"], [true, " LA TABLÉ  VOISINE "]] as const)("withholds another configured buyer in a caption (postal record: %s, alias: %s)", (withRecord, name) => {
    const invoice = completeLayout();
    const configured = structuredClone(identity);
    configured.buyerNames.push(name);
    if (withRecord) configured.buyerPostalIdentities!.push({ version: "other-record-v1", sourceUrl: "https://example.org/registry/other",
      buyerNames: [name], addressLines: ["42 rue des Archives", "75003 Ville Exemple"], countryNames: ["France"] });
    review(invoice).panels[1]!.lines[1]!.text = "La table voisine";
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
});

describe("whole native brand with non-authoritative product-attribute captions", () => {
  function brandedInvoice(): ExtractedInvoice {
    const invoice = fixture(), name = "GAEC VERGERS LUMIERE - VERGER HORIZON";
    invoice.seller.name = printed(name);
    review(invoice).panels[1]!.lines = [{ text: name, tag: "name" }];
    native(invoice).text = `${name}\n${native(invoice).text.replaceAll(sellerLines[0]!, name)}`;
    return invoice;
  }
  function withLogo(caption: string, brand = ["VERGER HORIZON"]): ExtractedInvoice {
    const invoice = brandedInvoice();
    review(invoice).panels.push(panel("logo", [...brand, caption], "issuer"));
    return invoice;
  }
  it.each([
    ["Producteurs Bio", ["VERGER HORIZON", "PRODUCTEURS BIO DEPUIS 2008"]],
    ["Verger Horizon", ["VERGER", "HORIZON", "GROWERS 100% ORGANIC SINCE 1993"]],
    ["Verger Horizon", ["VERGER", "HORIZON"]],
  ] as const)("retains the whole configured buyer phrase %s across the complete branding panel", (name, lines) => {
    const invoice = brandedInvoice(), configured = structuredClone(identity);
    configured.buyerNames.push(name);
    review(invoice).panels.push(panel("logo", [...lines], "issuer"));
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    ["CULTIVATEURS 80% LOCAUX DEPUIS 1974", ["VERGER HORIZON"]],
    ["PRODUCTION 100% BIOLOGIQUE DEPUIS 2003", ["VERGER", "HORIZON"]],
    ["GROWERS 100% ORGANIC SINCE 1993", ["VERGER HORIZON"]],
    ["FABRICATION 75% ARTISANALE", ["VERGER HORIZON"]],
    ["PRODUCTEURS BIO DEPUIS 1952", ["VERGER HORIZON"]],
  ])("preserves whole ancillary caption %s beside the exact native trade brand", (caption, brand) => {
    expect(visualBillingCorroboration(brandedInvoice(), identity).supported).toBe(true);
    const invoice = withLogo(caption as string, brand as string[]), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    "CONTRIBUTION 5% DEPUIS 1974", "PRODUCTEURS 100% JEAN DUPONT DEPUIS 1974",
    "PRODUCTEURS 100% BIO JEAN DUPONT DEPUIS 1974", "PRODUCTEURS 100% BIO - SARL AUTRE DEPUIS 1974",
    "REMISE 10% DEPUIS 1974", "PRODUCTEURS 100% BIO 1974", "PRODUCTEURS 101% BIO DEPUIS 1974",
    "PRODUCTEURS 1000% BIO DEPUIS 1974", "PRODUCTEURS -5% BIO DEPUIS 1974",
    "PRODUCTEURS +5% BIO DEPUIS 1974", "PRODUCTEURS 100% BIO DEPUIS -1974",
    "PRODUCTEURS 100% BIO DEPUIS 01/01/1974", "PRODUCTEURS 100% BIO DEPUIS 12345",
    "PRODUCTEURS 100% BIO DEPUIS 1974 | Client : Restaurant témoin", "PRODUCTEURS 100% BIO 8 rue Autre",
    "PRODUCTEURS 100% BIO TVA FR11111111111", "PRODUCTEURS 100% BIO IBAN FR7612345987650123456789014",
    "PRODUCTEURS 100% BIO BENEFICIAIRE AUTRE", "PRODUCTEURS 100% BIO CONTACT JEAN DUPONT",
  ])("withholds the complete unclassified or conflicting caption %s", caption => {
    const invoice = withLogo(caption), before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["HORIZON", "VERGER", "VERGER HORIZON AUTRE"])("does not establish a brand from the substring or extended name %s", brand => {
    expect(visualBillingCorroboration(withLogo("PRODUCTEURS 100% BIO DEPUIS 1974", [brand]), identity).supported).toBe(false);
  });
  it.each(["billing_recipient", "shipping", "payment", "contact"] as const)("retains an explicitly hypothesized %s logo scope", role => {
    const invoice = withLogo("PRODUCTEURS 100% BIO DEPUIS 1974");
    review(invoice).panels.at(-1)!.roleHypothesis = role;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["name", "address", "legal_id", "label"] as const)("retains a caption reported as %s", tag => {
    const invoice = withLogo("PRODUCTEURS 100% BIO DEPUIS 1974");
    review(invoice).panels.at(-1)!.lines.at(-1)!.tag = tag;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not substitute a logo and attribute caption for the selected full issuer", () => {
    const invoice = withLogo("PRODUCTEURS 100% BIO DEPUIS 1974");
    review(invoice).selectedIssuerPanelIds = ["logo"];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["uncertain", "extra_person", "no_native_heading", "other_native_heading", "conflicting_legal", "wrong_postal", "configured_buyer"])("does not bypass %s with a product-attribute caption", reason => {
    const invoice = withLogo("PRODUCTEURS 100% BIO DEPUIS 1974"), configured = structuredClone(identity);
    const logo = review(invoice).panels.at(-1)!;
    if (reason === "uncertain") logo.issues.push("Unresolved ownership");
    if (reason === "extra_person") logo.lines.push({ text: "Camille Autre", tag: "other" });
    if (reason === "no_native_heading") invoice.sourceContext!.nativePages = [];
    if (reason === "other_native_heading") native(invoice).text = native(invoice).text.replace(/^GAEC VERGERS LUMIERE - VERGER HORIZON/u, "GAEC AUTRE - AUTRE HORIZON");
    if (reason === "conflicting_legal") review(invoice).panels[2]!.lines.at(-1)!.text = "TVA FR11111111111";
    if (reason === "wrong_postal") review(invoice).panels[2]!.lines[0]!.text = "28 avenue Autre";
    if (reason === "configured_buyer") configured.buyerNames.push(logo.lines.at(-1)!.text);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
});

it("does not need the optional issuer caption for positive legal and postal support", () => {
  const invoice = completeLayout(); review(invoice).panels[1]!.lines.splice(1, 1);
  const before = JSON.stringify(invoice);
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  expect(JSON.stringify(invoice)).toBe(before);
});
it("does not use a caption and abbreviated brand in place of the full legal seller", () => {
  const invoice = completeLayout(); invoice.sourceContext!.nativePages = [];
  review(invoice).panels.splice(2, 1); review(invoice).selectedIssuerPanelIds = ["header"];
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("does not use a caption in place of full matching issuer postal support", () => {
  const invoice = completeLayout(); invoice.sourceContext!.nativePages = [];
  review(invoice).panels[1]!.lines.splice(2, 2);
  review(invoice).panels[2]!.lines.splice(1, 1);
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it("retains an otherwise unknown bounded caption as non-authoritative context under the root ruling", () => {
  const invoice = completeLayout(); review(invoice).panels[1]!.lines[1]!.text = "La maison autre";
  const before = JSON.stringify(invoice);
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  expect(JSON.stringify(invoice)).toBe(before);
});

describe("layout review country-specific complete IBANs", () => {
  it.each([
    "ES91 2100 0418 4502 0005 1332 JOHN DOE",
    "ES9121000418450200051332JOHNDOE",
    "FR76 CAMI LLEA UTRE",
    "FR76 CAMI LLEA UTRE CAMI LLEA 014",
    "ES91 2100 0418 4502 0005 JOHN",
    "FR76 1234 5987 6501 2345 6789 0AB",
    "FR76 1234 5987 6501 2345 6789 014 JOHN",
    "ZZ91 2100 0418 4502 0005 1332",
  ])("withholds incomplete, structurally incompatible, extended or unsupported IBAN %s", value => {
    const invoice = completeLayout(); review(invoice).panels[4]!.lines[4]!.text = `IBAN : ${value}`;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    "ES9121000418450200051332", "ES91 2100 0418 4502 0005 1332",
    "FR1420041010050500013M02606", "FR14 2004 1010 0505 0001 3M02 606",
  ])("retains a complete supported compact or grouped IBAN %s", value => {
    const invoice = completeLayout(); review(invoice).panels[4]!.lines[4]!.text = `IBAN : ${value}`;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
});

describe("opaque numeric bank metadata", () => {
  it.each([13, 24, 26, 32])("accounts for a labelled FR numeric field with %i digits without validating or correcting it", digits => {
    const invoice = completeLayout();
    const value = `FR${"0".repeat(digits)}`;
    review(invoice).panels[4]!.lines[4]!.text = `IBAN : ${value}`;
    review(invoice).panels[5]!.lines = panel("terms", ["IBAN :", value]).lines;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    `FR${"0".repeat(12)}`, `FR${"0".repeat(33)}`, `FR${"0".repeat(26)} Camille Autre`,
    `FR${"0".repeat(26)}CAMILLE`, `FR${"0".repeat(26)} | Client : Camille Autre`,
    `FR${"0".repeat(26)}; Camille Autre`, `Camille Autre FR${"0".repeat(26)}`,
  ])("retains unexplained content and field bounds for %s", value => {
    const invoice = completeLayout();
    review(invoice).panels[4]!.lines[4]!.text = `IBAN : ${value}`;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not turn a numeric account into buyer or issuer proof", () => {
    const invoice = completeLayout();
    review(invoice).panels = [panel("buyer", buyerLines), panel("bank", ["IBAN : FR00000000000000000000000000"])];
    review(invoice).selectedIssuerPanelIds = ["bank"];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("retains an explicit buyer account-holder conflict beside opaque numeric metadata", () => {
    const invoice = completeLayout();
    review(invoice).panels[4]!.lines = panel("bank", ["IBAN : FR00000000000000000000000000", "Bénéficiaire : Restaurant synthétique"]).lines;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});

describe("issuer postal representation", () => {
  it("matches a whole comma-separated issuer street, locality and country against separately printed fields", () => {
    const invoice = fixture();
    invoice.seller.address = printed("8 avenue des Nuages, 69001 Ville Fictive, France");
    review(invoice).panels[2]!.lines.push({ text: "France", tag: "other" });
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["missing country", "foreign country", "appended person", "mixed role", "foreign postcode"])("keeps a country-bearing issuer address whole with %s", mode => {
    const invoice = fixture();
    invoice.seller.address = printed(mode === "foreign country" ? "8 avenue des Nuages, 69001 Ville Fictive, Belgique"
      : mode === "appended person" ? "8 avenue des Nuages, 69001 Ville Fictive, France Camille Autre"
      : mode === "mixed role" ? "8 avenue des Nuages, 69001 Ville Fictive, France | Client: Autre Societe"
      : mode === "foreign postcode" ? "8 avenue des Nuages, 69002 Ville Fictive, France"
      : "8 avenue des Nuages, 69001 Ville Fictive, France");
    if (mode !== "missing country") review(invoice).panels[2]!.lines.push({ text: "France", tag: "other" });
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["VILLE.FICTIVE", "Ville–Fictive", "Ville (Fictive)", "VILLE\u00a0FICTIVE"])("matches the complete combined address with locality formatting %s", city => {
    const invoice = fixture(); invoice.sourceContext!.nativePages = [];
    review(invoice).panels[2]!.lines = panel("postal", [`8 avenue des Nuages, 69001 ${city}`, "TVA FR00000000000"]).lines;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    "8 avenue des Nuages, 69002 VILLE.FICTIVE", "9 avenue des Nuages, 69001 VILLE.FICTIVE",
    "8 avenue des Nuages, 69001 VILLE.FICTIVE Camille Autre", "8 avenue des Nuages Autre Entreprise, 69001 VILLE.FICTIVE",
    "8 avenue des Nuages", "69001 VILLE.FICTIVE",
  ])("withholds changed, extended or incomplete issuer address %s", address => {
    const invoice = fixture(); invoice.sourceContext!.nativePages = [];
    review(invoice).panels[2]!.lines = panel("postal", [address, "TVA FR00000000000"]).lines;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});

describe("source-typed issuer identifiers", () => {
  const sourceIds = "TVA FR00123456789 / SIREN 123456789 / SIRET 12345678900012";
  function typedFixture(current: string): ExtractedInvoice {
    const invoice = fixture(); invoice.sourceContext!.nativePages = [];
    invoice.seller.taxId = printed(current);
    review(invoice).panels[2]!.lines[2]!.text = sourceIds;
    return invoice;
  }
  it.each(["FR00123456789", "123456789", "12345678900012", "123 456 789"])("accepts current %s only through its complete labelled kind", current => {
    const invoice = typedFixture(current); const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["FR00123456788", "123456788", "12345678900013", "12345", "UNKNOWN"])("withholds unmatched current identifier %s", current => {
    expect(visualBillingCorroboration(typedFixture(current), identity).supported).toBe(false);
  });
  it.each(["TVA FR01123456789", "SIREN 123456788", "SIRET 12345678900013"])("retains same-kind contradictory complete %s", contradictory => {
    const invoice = typedFixture("123456789");
    review(invoice).panels[2]!.lines.push({ text: contradictory, tag: "legal_id" });
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each([
    ["123456789", "SIREN 123456789 / TVA FR00987654321"],
    ["12345678900012", "SIRET 12345678900012 / SIREN 987654321"],
    ["FR00123456789", "TVA FR00123456789 / SIRET 98765432100012"],
  ])("retains cross-kind conflict for current %s", (current, source) => {
    const invoice = typedFixture(current!); review(invoice).panels[2]!.lines[2]!.text = source!;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not treat a plausible business-number relation as a matching labelled current ID", () => {
    const invoice = typedFixture("123456789"); review(invoice).panels[2]!.lines[2]!.text = "TVA FR00123456789";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("retains contradictory identifiers in a native issuer block rejected for positive support", () => {
    const invoice = typedFixture("123456789");
    invoice.sourceContext!.nativePages = [{ page: 1, text: "Fournisseur synthétique\nSIREN 987654321\nIBAN FR761234\nGrossiste alimentaire" }];
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});

describe("whole labelled ancillary fields", () => {
  const fields = [
    ["Tel. fixe", "01 23 45 67 89"], ["Tel. mobile", "06 12 34 56 78"], ["Email", "service@example.test"],
    ["Moyen de règlement", "virement bancaire, prélèvement"], ["Délai de règlement", "à 30 jours"],
    ["Date limite de règlement", "30/09/2026"], ["Numéro de suivi", "SYN123456"], ["Url de suivi", "https://tracking.example.test/suivi/123456"],
  ];
  it.each([false, true])("supports a complete standalone contact panel (split: %s)", split => {
    const invoice = completeLayout();
    review(invoice).panels.push(panel("contact", fields.slice(0, 3).flatMap(([key, value]) => split ? [`${key} :`, value!] : [`${key} : ${value}`])));
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([false, true])("supports full contact, terms and tracking alongside accounts (split: %s)", split => {
    const invoice = completeLayout();
    review(invoice).panels[5]!.lines = panel("terms", [...fields.flatMap(([key, value]) => split ? [`${key} :`, value!] : [`${key} : ${value}`]), "Banque : Banque Synthétique", "BIC : SYNHFRPP", "IBAN : FR76 1234 5987 6501 2345 6789 014"]).lines;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    ["Tel. fixe :"], ["Tel. fixe :", "Camille Autre"], ["Tel. fixe :", "01 23 45 67 89 Camille Autre"],
    ["Tel. fixe : 01 23 45 67 89", "Camille Autre"], ["Tel. fixe : 01 23 45 67 89", "Client : Camille Autre"],
    ["Tel. fixe : 01 23 45 67 89", "Bénéficiaire : Autre Entreprise"], ["Tel. fixe :", "....--"],
    ["Email : service@example.test Camille Autre"], ["Moyen de règlement : virement bancaire Camille Autre"],
    ["Délai de règlement : à 30 jours Autre Entreprise"], ["Date limite de règlement : 30/09/2026 Camille Autre"],
    ["Numéro de suivi : SYN123456 Camille Autre"], ["Numéro de suivi : Camille"], ["Numéro de suivi :"],
    ["Url de suivi : https://tracking.example.test/123456 Camille Autre"], ["Url de suivi : javascript:alert(1)"],
    ["Url de suivi :", "https://tracking.example.test/123456", "Titulaire : Camille Autre"],
    ["Url de suivi :", "https://tracking.example.test/123456", "Texte inexpliqué"],
    ["SYN123456"], ["https://tracking.example.test/123456"], ["01 23 45 67 89"],
    ["Tel. fixe : 01 23 45 67 89", "IBAN : FR76 CAMI LLEA UTRE"],
    ["Tel. fixe : 01 23 45 67 89", "IBAN : ES91 2100 0418 4502 0005 1332 JOHN DOE"],
    ["Tel. fixe : 01 23 45 67 89", "BIC : SYNHFRPP JOHN DOE"],
  ])("withholds incomplete or unexplained ancillary fields %j", (...lines) => {
    const invoice = completeLayout(); review(invoice).panels.push(panel("fields", lines));
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each([
    ["Moyen de règlement :", "30/09/2026"], ["Délai de règlement :", "virement bancaire"],
    ["Date limite de règlement :", "01 23 45 67 89"], ["Tel. fixe :", "à 30 jours"],
    ["Banque :", "Camille Autre"], ["Moyen de règlement :"],
  ])("keeps every payment label paired with its own complete value %j", (...lines) => {
    const invoice = completeLayout(); review(invoice).panels[5]!.lines = panel("terms", ["IBAN : FR7612345987650123456789014", ...lines]).lines;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});

it.each(["Tel. fixe : ....--", "Tel. fixe : service@example.test", "Email : 01 23 45 67 89"])("does not bypass field validation through the inline contact alternative: %s", text => {
  const invoice = completeLayout(); review(invoice).panels.push(panel("contact", [text]));
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});
it.each([false, true])("keeps a whole labelled contact email containing a role word (split: %s)", split => {
  const invoice = completeLayout();
  review(invoice).panels.push(panel("contact", split ? ["Email :", "service.client@example.test"] : ["Email : service.client@example.test"]));
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
});

describe("contact field boundaries", () => {
  it.each([
    ["Contact :", "Email : not-an-email"],
    ["Contact :", "Numéro de suivi : Camille Autre"],
    ["Contact : Camille Exemple | Email : not-an-email"],
    ["Contact : Camille Exemple; Email : not-an-email"],
    ["Contact : Camille Exemple Email : not-an-email"],
    ["Contact : Camille Exemple", "Email : not-an-email"],
    ["Contact :", "Email", "service@example.test"],
    ["Contact :", "Numéro de suivi", "SYN123456"],
    ["Contact :", "Champ inconnu : Camille Autre"],
    ["Votre contact : Camille Exemple | Client : Autre Entreprise"],
  ])("does not consume another labelled field as a contact value: %j", (...lines) => {
    const invoice = completeLayout(); review(invoice).panels.push(panel("contact-boundary", lines));
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([false, true])("retains whole named contacts followed by complete separate fields (split: %s)", split => {
    const invoice = completeLayout();
    review(invoice).panels.push(panel("contact-boundary", split
      ? ["Contact :", "Camille Exemple", "Email :", "service@example.test", "Numéro de suivi :", "SYN123456"]
      : ["Contact : Camille Exemple", "Email : service@example.test", "Numéro de suivi : SYN123456"]));
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
});

it.each(["Contact : Camille Exemple | Email : not-an-email", "À l’attention de Camille Exemple; Numéro de suivi : Camille Autre"])("does not hide a second labelled field in the buyer contact: %s", text => {
  const invoice = fixture(); buyer(invoice).lines[2]!.text = text;
  expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
});

describe("explicit native issuer and buyer legal scopes", () => {
  const configured = (): AssessmentIdentity => ({ ...structuredClone(identity), buyerPostalIdentities: [{
    ...structuredClone(identity.buyerPostalIdentities![0]!), legalIds: [{ kind: "siren", value: "123456789" }],
  }] });
  const scoped = () => {
    const invoice = fixture();
    const billing = [...buyerLines, "SIREN : 123456789"];
    buyer(invoice).lines = panel("buyer", billing).lines;
    invoice.buyer.taxId = printed("123456789", "SIREN : 123456789");
    native(invoice).text = ["Facture SYN-2026-001", ...sellerLines, "TVA FR00000000000", ...billing,
      "Description", "Café synthétique 8 kg 195.36"].join("\n");
    return invoice;
  };
  it("keeps complete buyer legal IDs out of an explicitly preceding issuer scope without blank paragraphs", () => {
    const invoice = scoped(); const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("retains independent issuer name and postal proof when only the buyer has a labelled legal ID", () => {
    const invoice = scoped(); invoice.seller.taxId = null;
    review(invoice).panels[2]!.lines.pop();
    native(invoice).text = native(invoice).text.replace("TVA FR00000000000\n", "");
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(true);
  });
  it.each(["IBAN FR761234", "Grossiste alimentaire", "Contact : Camille Exemple"])("retains conflicting seller IDs across %s before the buyer boundary", row => {
    const invoice = scoped(); native(invoice).text = native(invoice).text.replace("Facturé à :", `${row}\nSIREN : 987654321\nFacturé à :`);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it.each(["Contact client :", "Adresse de livraison :", "À l’attention de Camille Exemple"])("does not promote nested %s to an independent billing boundary", row => {
    const invoice = scoped(); native(invoice).text = native(invoice).text.replace("Facturé à :", `${row}\nFacturé à :`);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it.each(["Client :", "Buyer :"])("does not detach a generic %s nested in a contact or shipping scope", heading => {
    for (const scope of ["Contact client :", "Adresse de livraison :"]) {
      const invoice = scoped(); native(invoice).text = native(invoice).text.replace("Facturé à :", `${scope}\n${heading}`);
      expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
    }
  });
  it.each([
    "Contact client : Camille Autre", "Votre contact : Camille Autre", "Attention : Camille Autre",
    "À l’attention de Camille Autre", "Attn: Camille Autre", "Contact client : Camille Autre | Contact livraison : Autre Personne",
  ].flatMap(scope => ["Facturé à :", "Client :", "Buyer :"].map(heading => ({ scope, heading }))))(
    "retains the whole mixed $scope cell before $heading", ({ scope, heading }) => {
      const invoice = scoped();
      native(invoice).text = native(invoice).text.replace("Facturé à :", `${sellerLines[0]}\n${heading}`);
      expect(visualBillingCorroboration(invoice, configured()).supported).toBe(true);
      native(invoice).text = native(invoice).text.replace(`${sellerLines[0]}\n${heading}`, `${sellerLines[0]} | ${scope}\n${heading}`);
      const before = JSON.stringify(invoice);
      expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
      expect(JSON.stringify(invoice)).toBe(before);
    });
  it.each([" | ", "|", "; ", " / "].flatMap(separator => [
    "Contact client : Camille Autre", "À l’attention de Camille Autre", "Attn: Camille Autre",
    "Client : Camille Autre", "Buyer : Camille Autre", "Adresse de livraison : Camille Autre",
  ].map(scope => ({ separator, scope }))))("retains a preceding $scope scope after $separator", ({ separator, scope }) => {
    const invoice = scoped();
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(true);
    native(invoice).text = native(invoice).text.replace("Facturé à :", `${sellerLines[0]}${separator}${scope}\nFacturé à :`);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("does not restart a clean issuer scope at an unmarked seller name within the buyer block", () => {
    const invoice = scoped(); native(invoice).text = native(invoice).text.replace("SIREN : 123456789", "SIREN : 123456789\nFournisseur synthétique\nTVA FR00000000000");
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it.each(["Fournisseur | Facturé à :", "Facturé à : | Fournisseur", "Facturé à : Camille Autre"])("does not partition a mixed or incomplete billing row %s", row => {
    const invoice = scoped(); native(invoice).text = native(invoice).text.replace("Facturé à :", row);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it.each(["SIREN : 987654321", "SIREN : 123456789 Camille Autre", "SIREN : 123456789\nCamille Autre"])("still validates the entire native buyer scope: %s", row => {
    const invoice = scoped(); native(invoice).text = native(invoice).text.replace("SIREN : 123456789", row);
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
  it("retains an actual issuer contradiction repeated after a later complete issuer heading", () => {
    const invoice = scoped(); native(invoice).text += "\nFournisseur synthétique\nTVA FR11111111111";
    expect(visualBillingCorroboration(invoice, configured()).supported).toBe(false);
  });
});

describe("whole invoice currency metadata", () => {
  it.each(["Devise : EUR", "Currency: EUR"])("accounts for matching complete native metadata %s without changing observations", currency => {
    const invoice = fixture(); native(invoice).text = native(invoice).text.replace("France\n\nDescription", `France\n${currency}\nDescription`);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["EUR", "Devise : USD", "Devise : EU", "Devise : EURO", "Devise : EUR Camille Autre", "Devise : EUR | Client : Camille Autre", "Devise : EUR ; SIREN : 123456789", "Devise :"])("retains malformed, mismatching or additional currency content %s", currency => {
    const invoice = fixture(); native(invoice).text = native(invoice).text.replace("France\n\nDescription", `France\n${currency}\nDescription`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});

describe("whole neutral invoice metadata panels", () => {
  const metadata = ["FACTURE SYN-2026-001", "Document parent : BL-2026-003", "Date : 01/09/2026", "Devise : EUR"];
  function withMetadata(location: "issuer" | "unselected", fields = metadata) {
    const invoice = fixture(); invoice.sourceContext!.nativePages = [];
    if (location === "issuer") review(invoice).panels[1]!.lines.unshift(...panel("metadata", fields).lines);
    else review(invoice).panels.push(panel("metadata", fields));
    return invoice;
  }
  it.each(["Date facture : 01/09/2026", "Date facture 01/09/26", "Date facture\n01/09/26", "Date : 01/09/2026"])("recognizes the whole matching evidenced date %s as neutral", field => {
    const invoice = fixture(); invoice.date = printed("2026-09-01");
    expect(neutralInvoiceMetadata(field, invoice)).toBe(true);
  });
  it.each(["issuer", "unselected"] as const)("retains whole-panel support with Date facture in %s", location => {
    const invoice = withMetadata(location, ["FACTURE SYN-2026-001", "Date facture : 01/09/2026", "Devise : EUR"]);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-postal-v1", reasons: [] });
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    "Date facture : 02/09/2026", "Date facture : 31/02/2026", "Date facture : 01/09/2026 Client: Autre Societe",
    "Date facture : 01/09/2026 | Client: Autre Societe", "Client: Autre Societe | Date facture : 01/09/2026",
    "Date facture\n01/09/2026 | Client: Autre Societe", "Date facture : 01/09/2026 ; Facture OTHER-2026-001",
    "Date facture : 01/09/2026 Camille Autre", "Date facture : 01/09/2026 ; SIREN : 987654321",
  ])("does not neutralize foreign, impossible or mixed date field %s", field => {
    const invoice = withMetadata("unselected", [field]);
    expect(neutralInvoiceMetadata(field, invoice)).toBe(false);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each(["issuer", "unselected"] as const)("accounts for complete matching metadata in an image-only %s panel", location => {
    const invoice = withMetadata(location); const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
    expect(invoice.sourceContext!.nativePages).toEqual([]);
  });
  it.each(["En date du : 01.09.2026", "Date : 2026-09-01", "Date : 01-09-2026", "Currency: EUR", "Invoice : SYN-2026-001"])("consumes the entire supported metadata field %s", field => {
    expect(visualBillingCorroboration(withMetadata("unselected", [field]), identity).supported).toBe(true);
  });
  it.each(["issuer", "unselected"] as const)("does not turn a parent reference into legal proof or a conflict in %s", location => {
    const invoice = withMetadata(location, ["Document parent : SIREN123456789"]);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    invoice.seller.taxId = printed("000000000", "Document parent : SIREN000000000");
    if (location === "issuer") review(invoice).panels[1]!.lines[0]!.text = "Document parent : SIREN000000000";
    else review(invoice).panels.at(-1)!.lines[0]!.text = "Document parent : SIREN000000000";
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each([
    "FACTURE OTHER-2026-001", "FACTURE SYN-2026-001 Camille Autre", "FACTURE SYN-2026-001 | Client : Camille Autre",
    "FACTURE", "Invoice OTHER", "Date : 02/09/2026", "Date : 31/02/2026", "Date : 01/09-2026",
    "Date : 01/09/2026 Camille Autre", "Date : 01/09/2026 | Contact : Camille Autre", "Date : 01/09/2026 ; SIREN : 987654321",
    "Devise : USD", "Devise : EUR Camille Autre", "Currency : EUR | Buyer : Camille Autre",
    "Document parent : BL-2026-003 Camille Autre", "Document parent : BL-2026-003 | Client : Camille Autre",
    "Document parent :", "Document parent : Camille", "Document parent : BL(2026)", "Document parent : BL-2026-003 ; TVA FR00000000000", "Date : 01/09/2026 | TVA FR00000000000", "Document parent : BL-2026-003;SIREN123456789",
    "Camille Autre", "Code interne : 1234",
  ].flatMap(field => (["issuer", "unselected"] as const).map(location => ({ field, location }))))(
    "withholds the full $location panel containing $field", ({ field, location }) => {
      const invoice = withMetadata(location, [...metadata, field]);
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    });
  it.each(["Document parent : SIREN123456789", "Document parent : TVA-FR99123456789"])("keeps source metadata %s separate from complete actual legal contradictions", reference => {
    const invoice = withMetadata("issuer", [reference]);
    review(invoice).panels[2]!.lines.push({ text: "TVA FR11111111111 | IBAN FR761234", tag: "other" });
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not interpret a labelled parent VAT-like token as an actual issuer VAT", () => {
    expect(visualBillingCorroboration(withMetadata("issuer", ["Document parent : VATFR99123456789"]), identity).supported).toBe(true);
  });
  it.each(["Date : 02/09/2026", "Date : 31/02/2026", "Date : 01/09/2026 Camille Autre", "Devise : USD"])("retains contradictory or suffixed native metadata %s", field => {
    const invoice = fixture();
    native(invoice).text = native(invoice).text.replace("France\n\nDescription", "France\nDate : 01/09/2026\nDevise : EUR\nDescription");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    native(invoice).text = native(invoice).text.replace("Devise : EUR", `Devise : EUR\n${field}`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not use metadata to excuse an incomplete buyer", () => {
    const invoice = withMetadata("unselected"); buyer(invoice).lines.pop(); buyer(invoice).lines.pop();
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("does not expand neutral panels to production-site fields", () => {
    expect(visualBillingCorroboration(withMetadata("unselected", ["Site de production : ATELIER"]), identity).supported).toBe(false);
  });
  it("still needs a full issuer name independently of the invoice heading", () => {
    const invoice = withMetadata("issuer"); review(invoice).panels[1]!.lines.pop();
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("still needs complete postal proof independently of metadata", () => {
    const invoice = withMetadata("issuer"); review(invoice).panels[2]!.lines.splice(0, 2);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});


describe("invoice-date frame entrypoints", () => {
  it.each(["Date facture 01/09/26", "Date facture\n01/09/26"])("keeps ownership with a complete matching visual field %s", field => {
    const invoice = fixture(); review(invoice).panels.push(panel("invoice-date", [field]));
    expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(true);
    review(invoice).frameEvidence.push({ page: 1, quote: field, rectangle: { ...rectangle } });
    expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(true);
  });
  it("does not turn a date-only frame into a page anchor", () => {
    const invoice = fixture(); review(invoice).frameEvidence[0]!.quote = "Date facture 01/09/26";
    expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(false);
  });
  it.each(["Date facture 02/09/26", "Date facture 01/09/26 Camille Autre", "Date facture 01/09/26 | Facture OTHER-123"])("retains contradictory or mixed visual date evidence %s", field => {
    const invoice = fixture(); review(invoice).panels.push(panel("invoice-date", [field]));
    expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(false);
  });
  it("validates a native standalone date field without rewriting native source", () => {
    const invoice = fixture(); native(invoice).text = native(invoice).text.replace("Facture SYN-2026-001", "Facture SYN-2026-001\nDate facture 01/09/26");
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
    native(invoice).text = native(invoice).text.replace("Date facture 01/09/26", "Date facture 02/09/26");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
});
it("does not make a date-shaped invoice number into ownership through a date-only frame", () => {
  const invoice = fixture(); invoice.number = printed("01/09/26"); review(invoice).invoiceNumber = "01/09/26";
  review(invoice).frameEvidence[0]!.quote = "Date facture 01/09/26";
  expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(false);
});

describe("whole glued invoice-number marker anchors", () => {
  const numbered = (quote = "FACTURE N°915007 du : 01/09/26") => {
    const invoice = fixture(); invoice.number = printed("915007", quote); review(invoice).invoiceNumber = "915007";
    review(invoice).frameEvidence[0]!.quote = quote;
    native(invoice).text = native(invoice).text.replace("Facture SYN-2026-001", quote);
    return invoice;
  };

  it.each([
    "Numéro de facture OTHER", "Numéro de facture unreadable", "Numéro de facture",
    "Numéro de facture :", "Numéro de facture OTHER | Client : Autre",
    "Numéro de facture 915007 Client : Autre", "N°Facture OTHER", "N°Facture",
  ].flatMap(field => (["native", "visual"] as const).map(surface => ({ field, surface }))))(
    "keeps full billing corroboration from hiding another explicitly numbered $surface field: $field", ({ field, surface }) => {
    const invoice = numbered("Numéro de facture 915007");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    if (surface === "native") native(invoice).text += `\n${field}`;
    else review(invoice).panels.push(panel("other-numbered-field", [field]));
    const before = JSON.stringify(invoice);
    if (surface === "visual") expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(false);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["FACTURE N°915007 du : 01/09/26", "Facture N°915007", "Invoice #915007", "Facture n°915007 du 2026-09-01"])("binds a complete matching %s frame without rewriting native or visual text", quote => {
    const invoice = numbered(quote); const before = JSON.stringify(invoice);
    expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(true);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    "FACTURE N°915008 du : 01/09/26", "FACTURE N°9150079 du : 01/09/26", "FACTURE N°915007 du : 02/09/26",
    "FACTURE N°915007 du : 31/02/26", "FACTURE N° 915007 du : 02/09/26", "FACTURE N° 915007 | Client : Camille Autre", "FACTURE N°915007 du : 01/09/26 Camille Autre",
    "FACTURE N°915007 | Client : Camille Autre", "FACTURE N°915007 du : 01/09/26 ; Facture OTHER-123",
    "FACTURE N°915007\nFacture OTHER-123", "FACTURE N°915007 Client : Camille Autre", "FACTURE N°915007 du :",
  ])("does not expand a glued marker into unconsumed or contradictory %s", quote => {
    const invoice = numbered(quote);
    expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(false);
  });
  it.each([
    "FACTURE N°915007 du : 02/09/26", "FACTURE N°915007 du : 31/02/26", "FACTURE N°915007 du : 01/09/26 Camille Autre",
    "FACTURE N°915007\ndu : 02/09/26", "FACTURE N°915007\ndu : 31/02/26", "FACTURE N°915007\ndu : 01/09/26 | Client : Camille Autre",
  ])("keeps a matching visual frame from hiding a contradictory whole native field %s", nativeFrame => {
    const invoice = numbered();
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    native(invoice).text = native(invoice).text.replace("FACTURE N°915007 du : 01/09/26", nativeFrame);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    "FACTURE N° 915007 du : 02/09/26\nPage 1/1",
    "FACTURE N° 915007 du : 02/09/26\nDate facture 01/09/26",
    "FACTURE N° 915007 du : 31/02/26\nPage 1/1",
    "FACTURE N° 915007\nClient : Camille Autre",
    "FACTURE N° 915007 du : 01/09/26\nClient : Camille Autre",
  ])("rejects every unconsumed line of a labelled visual frame %s", frame => {
    const invoice = numbered();
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    review(invoice).frameEvidence[0]!.quote = frame;
    expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(false);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it.each([
    "Original FACTURE N° 915007 du : 02/09/26", "Copie FACTURE N° 915007 du : 01/09/26", "Fournisseur | FACTURE N° 915007 du : 02/09/26",
    "Fournisseur | FACTURE N° 915007 du : 31/02/26", "Fournisseur | FACTURE N° 915007 du : 01/09/26 Camille Autre",
    "FACTURE\nN° 915007 du : 02/09/26", "FACTURE :\nN° 915007 du : 02/09/26", "FACTURE\n\nN° 915007 du : 02/09/26",
    "FACTURE N°\n915007 du : 02/09/26", "FACTURE\nN° 915007 du : 02/09/26\nDate facture 01/09/26",
    "Original FACTURE N° 915007 du : 02/09/26\nDate facture 01/09/26", "Facture 915007 | FACTURE N° 915007 du : 02/09/26",
  ].flatMap(frame => (["native", "visual"] as const).map(surface => ({ frame, surface }))))(
    "does not lose recognized numbered headings through $surface prefix or linebreak: $frame", ({ frame, surface }) => {
      const invoice = numbered();
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
      if (surface === "native") native(invoice).text = native(invoice).text.replace("FACTURE N°915007 du : 01/09/26", frame);
      else review(invoice).frameEvidence[0]!.quote = frame;
      const before = JSON.stringify(invoice);
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
      expect(JSON.stringify(invoice)).toBe(before);
    });
  it.each(["FACTURE\nN° 915007 du : 01/09/26", "FACTURE :\nN° 915007", "FACTURE N°\n915007 du : 01/09/26"])("keeps the complete prefix-free split heading %s bound to its full field", frame => {
    const invoice = numbered(frame);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
  it.each([
    "N°Facture 915007 du : 02/09/26", "N°Facture 915007 du : 31/02/26", "N°Facture 915007 Camille Autre",
    "Client C123 N°Facture 915007 A PAYER TTC 144,79 €", "N°Facture 915008",
    "Facture 915007 — Page 1 / 1 Camille Autre", "Facture 915007 — Page 1 / 1 du : 02/09/26",
    "Facture 915007 — Page 1 / 1 | Client : Camille Autre", "Facture 915007 — Page 1 / 1 ; Facture OTHER-123",
    "Facture 915007 du : 02/09/26", "Facture 915007 du : 31/02/26", "Facture 915007 du : 01/09/26 Camille Autre",
    "Facture 915007 du : 02/09/26\nDate facture 01/09/26", "Facture 915007 | Client : Camille Autre",
    "Facture\n915007 du : 02/09/26", "Original Facture 915007 du : 02/09/26", "Facture 915008 du : 01/09/26",
  ].flatMap(frame => (["native", "visual"] as const).map(surface => ({ frame, surface }))))(
    "validates the full unmarked numeric reference on $surface: $frame", ({ frame, surface }) => {
      const invoice = numbered();
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
      if (surface === "native") native(invoice).text = native(invoice).text.replace("FACTURE N°915007 du : 01/09/26", frame);
      else review(invoice).frameEvidence[0]!.quote = frame;
      const before = JSON.stringify(invoice);
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
      expect(JSON.stringify(invoice)).toBe(before);
    });
  it.each(["N°Facture 915007", "N°Facture 915007 du : 01/09/26", "N° facture 915007 du : 01/09/26", "Facture 915007 — Page 1 / 1", "Facture 915007", "Facture 915007 du : 01/09/26", "Invoice 915007 du 2026-09-01", "Facture\n915007 du : 01/09/26"])("retains a complete unmarked matching reference %s", frame => {
    const invoice = numbered(frame);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
  it.each(["N°Facture", "NºFacture", "NoFacture", "ＮｏＦａｃｔｕｒｅ", "ＮºＦａｃｔｕｒｅ"].flatMap(heading => [
    "915007 du : 02/09/26", "915007 du : 31/02/26", "915007 Camille Autre", "915007 du : 02/09/26\nDate facture 01/09/26",
  ].flatMap(tail => (["native", "visual"] as const).map(surface => ({ frame: `${heading} ${tail}`, surface })))))(
    "retains normalized heading recognition on $surface: $frame", ({ frame, surface }) => {
      const invoice = numbered();
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
      if (surface === "native") native(invoice).text = native(invoice).text.replace("FACTURE N°915007 du : 01/09/26", frame);
      else review(invoice).frameEvidence[0]!.quote = frame;
      const before = JSON.stringify(invoice);
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
      expect(JSON.stringify(invoice)).toBe(before);
    });
  it.each(["N°Facture", "NºFacture", "NoFacture", "ＮｏＦａｃｔｕｒｅ", "ＮºＦａｃｔｕｒｅ"])("validates the whole normalized leading marker %s", heading => {
    const invoice = numbered(`${heading} 915007 du : 01/09/26`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
  it("requires the current invoice date for a dated glued-marker frame", () => {
    const invoice = numbered(); invoice.date = null;
    expect(hasVisualSourceOwnership(invoice, invoice.visualPartyObservation!)).toBe(false);
  });
});
