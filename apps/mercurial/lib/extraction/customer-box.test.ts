import { describe, expect, it } from "vitest";
import type { AssessmentIdentity, ExtractedInvoice, ExtractedLine } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice, syntheticLine, withSyntheticCustomerVisualObservation } from "../test-fixtures/mercurial";
import { invoiceFramesAgree, visualSourceOwnershipDiagnostics } from "./visual-source";
import { neutralPayment, visualBillingCorroboration } from "./visual-billing";

const identity: AssessmentIdentity = {
  buyerNames: ["Restaurant témoin"], buyerTaxIds: [],
  buyerPostalIdentities: [{ version: "synthetic", sourceUrl: "https://example.com/identity",
    buyerNames: ["Restaurant témoin"], addressLines: ["14 rue Fictive", "44000 Exemple"],
    countryNames: ["France"], legalIds: [{ kind: "fr_vat", value: "FR00111111111" }] }],
};
const native = `Fournisseur synthétique
20 rue Autre
44100 Autreville
Tél : 02 00 00 00 00
Email : fournisseur@example.com
Numéro
Facture
SYN-2026-001 | Restaurant témoin
14 rue Fictive
Date : 01/09/2026
44000 Exemple
Code client | Date d'échéance | Mode de règlement | contact@example.com
CL00001 | 22/09/2026 | Chèque à 21 jours NET
N° de TVA Intracom : | FR00111111111
Commercial : Alice Exemple
Date de livraison : 01/09/2026
Description | Qté | Unité | P.U. HT | Montant HT | TVA
Café synthétique | 8 kg | 24.42 | 195.36 | 20
Taux | Base HT | Montant TVA | Total HT | 195.36
Autres Taxes | 0.00
20 | 195.36 | 39.07
Total TVA | 39.07
Total TTC | 234.43
Coordonnées bancaires société : | Net à payer | 234.43 €
Siret : 22222222200011 - APE : 4721Z - N° TVA intracom : FR00222222222
1 sur 1`;
const invoice = (text = native, changes: Partial<ExtractedInvoice> = {}): ExtractedInvoice => syntheticInvoice({
  seller: { name: printed("Fournisseur synthétique"), taxId: printed("FR00222222222"), address: null },
  lines: [syntheticLine({ discounts: [], unitPrice: printed("24.42"), unitPriceColumn: printed("PU HT") })],
  buyer: { name: printed("Restaurant témoin", "Restaurant témoin\n14 rue Fictive\n44000 Exemple"),
    address: printed("14 rue Fictive\n44000 Exemple"), taxId: null },
  sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text }] },
  ...changes,
});
const zeroHeadingInvoice = () => {
  const headings = ["Transformé de : Bon de livraison N° BL-SYN-001 du 01/ 09/ 2026.", "Réception ATELIER"];
  const text = native.replace("Café synthétique |", `${headings.map(heading => `${heading} | 0,00 | 0,00 | 0,00 | 0,00`).join("\n")}\nCafé synthétique |`);
  const input = invoice(text);
  input.lines = [...headings.map((heading, index) => syntheticLine({ id: `metadata-${index}`, position: index + 1,
    description: printed(heading), quantity: printed("0.00"), quantityUnit: null, unitPrice: printed("0.00"),
    netAmount: printed("0.00"), discounts: [], packFactors: [], supplierReference: null, packaging: null, priceBasis: null })), ...input.lines];
  return input;
};

describe("complete native invoice customer box", () => {
  it("uses the configured St Thomas policy only for the complete observed customer block", () => {
    const name = "LE PETIT ST THOMAS CAMILLE EXEMPLE";
    const configured = { ...identity, buyerNames: ["Le Petit Saint Thomas"], buyerPostalIdentities:
      identity.buyerPostalIdentities!.map(record => ({ ...record, buyerNames: ["Le Petit Saint Thomas"] })) };
    const input = invoice(native.replace("Restaurant témoin", name), { buyer: {
      name: printed(name, `${name}\n14 rue Fictive\n44000 Exemple`), taxId: null, address: null } });
    expect(assessInvoice(input, configured).lines[0]!.status).toBe("ready");
    input.sourceContext!.nativePages[0]!.text = input.sourceContext!.nativePages[0]!.text.replace(name, "AUTRE RESTAURANT");
    expect(assessInvoice(input, configured).lines[0]!.status).not.toBe("ready");
  });
  it("recognizes the reference cell without discarding its adjacent customer field", () => {
    expect(invoiceFramesAgree(native, "SYN-2026-001", false, "2026-09-01")).toBe(true);
  });

  it("admits the current complete customer scope against independently configured identity", () => {
    const input = invoice();
    expect(assessInvoice(input, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
    expect(input.buyer.taxId).toBeNull();
    expect(input.buyer.name?.evidence[0]?.text).not.toContain("Client:");
  });

  it("corroborates a successful visual inspection against the same complete native customer form", () => {
    const input = invoice();
    const rectangle = { x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.9 };
    const panel = (id: string, lines: string[], roleHypothesis: "issuer" | "billing_recipient") => ({ id, page: 1, rectangle, roleHypothesis,
      lines: lines.map(text => ({ text, tag: "other" as const })), issues: [] });
    input.visualPartyReviewRequested = true;
    input.visualPartyObservation = { version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash", observedAt: "2026-09-01T00:00:00.000Z",
      sourceHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64), images: [{ page: 1, sha256: "d".repeat(64) }], complete: true, issues: [],
      review: { invoiceId: input.id, documentId: input.documentId, pages: [1], invoiceNumber: "SYN-2026-001",
        frameEvidence: [{ page: 1, quote: "Facture\nSYN-2026-001", rectangle }], panels: [
          panel("buyer", ["Restaurant témoin", "14 rue Fictive", "44000 Exemple", "N° de TVA Intracom : FR00111111111"], "billing_recipient"),
          panel("issuer", ["Fournisseur synthétique", "20 rue Autre", "44100 Autreville", "Siret : 22222222200011 - APE : 4721Z - N° TVA intracom : FR00222222222"], "issuer"),
        ], selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["issuer"], issues: [] } };
    expect(visualBillingCorroboration(input, identity)).toEqual({ supported: true, identityVersion: "synthetic", reasons: [] });
    expect(assessInvoice(input, identity).lines[0]?.status).toBe("ready");
    input.sourceContext!.nativePages[0]!.text += "\nJean Dupont";
    expect(visualBillingCorroboration(input, identity).supported).toBe(false);
  });

  it.each(["foreign_street", "foreign_locality", "added_street"])("rejects visual issuer %s against complete native scope when the financial address is absent", condition => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    input.seller.address = null;
    const issuer = input.visualPartyObservation!.review.panels.find(panel => panel.id === "issuer")!;
    if (condition === "foreign_street") issuer.lines[1]!.text = "99 rue Autre Personne";
    if (condition === "foreign_locality") issuer.lines[2]!.text = "75001 Paris";
    if (condition === "added_street") issuer.lines.push({ text: "99 rue Autre Personne", tag: "other" });
    expect(visualBillingCorroboration(input, identity).supported).toBe(false);
    expect(assessInvoice(input, identity).lines[0]?.unitPrice).toBeNull();
  });

  it("exposes fixed frame diagnostic codes without returning observations", () => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    expect(visualSourceOwnershipDiagnostics(input, input.visualPartyObservation!)).toEqual([]);
    input.visualPartyObservation!.review.frameEvidence[0]!.quote = "Facture\nSYN-OTHER-002";
    expect(visualSourceOwnershipDiagnostics(input, input.visualPartyObservation!)).toEqual([
      "visual_source_frame_quote",
      "visual_source_frame_split_title",
      "visual_source_frame_reference_missing",
    ]);
  });

  it.each([
    "Facture — Numéro SYN-2026-001",
    "Facture — Numéro SYN-2026-001 — Date : 01/09/2026 — Code client CL00001 — Date d'échéance 22/09/2026 — Mode de règlement Chèque à 21 jours NET",
    "Facture — Numéro SYN-2026-001 — Date : 01/09/2026 — Code client CL00001 — Date d'échéance 22/09/2026 — Mode de règlement Chèque à 21 jours NET — N° de TVA Intracom : FR00111111111",
    "Facture SYN-2026-001\nDate : 01/09/2026",
    "Facture\nNuméro SYN-2026-001\nDate : 01/09/2026",
    "Facture\nNuméro\nSYN-2026-001\nDate facture\n01/09/26\nPage 1/1",
    "Numéro\nFacture\nSYN-2026-001\nDate : 01/09/2026",
    "Numéro Facture SYN-2026-001\nDate : 01/09/2026",
    "Facture SYN-2026-001\nDate :\n01/09/2026",
    "Facture\nDate : 01/09/2026\nNuméro\nSYN-2026-001",
    "Facture\nDate :\n01/09/2026\nNuméro SYN-2026-001",
    "Facture SYN-2026-001 | Date : 01/09/2026",
  ])("binds the complete grouped reference and date without altering the observed quote: %s", quote => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    input.visualPartyObservation!.review.frameEvidence[0]!.quote = quote;
    const before = JSON.stringify(input);
    expect(visualSourceOwnershipDiagnostics(input, input.visualPartyObservation!)).toEqual([]);
    expect(assessInvoice(input, identity).lines[0]?.status).toBe("ready");
    expect(JSON.stringify(input)).toBe(before);
  });

  it.each([
    "Facture — Numéro OTHER-002 — Date : 01/09/2026",
    "Facture — Numéro SYN-2026-001 — Date : 02/09/2026 — Date d'échéance 01/09/2026",
    "Facture — Numéro SYN-2026-001 — Code client CL00001 Jean Dupont",
    "Facture — Numéro SYN-2026-001 — Date d'échéance 31/02/2026",
    "Facture — Numéro SYN-2026-001 — Mode de règlement Chèque à Jean Dupont",
    "Facture — Numéro SYN-2026-001 — N° de TVA Intracom : FR00999999999",
    "Facture — Numéro SYN-2026-001 — Client : Jean Dupont",
    "Facture — Numéro SYN-2026-001 — Facture OTHER-002",
    "Facture SYN-2026-001\nDate : 02/09/2026",
    "Facture SYN-2026-001\nClient : Jean Dupont",
    "Facture SYN-2026-001\nDate : 01/09/2026 Jean Dupont",
    "Facture SYN-2026-001\nDate : 01/09/2026\nFacture OTHER-002",
    "Date : 01/09/2026\nFacture SYN-2026-001",
    "Numéro\nFacture\nSYN-OTHER-002\nDate : 01/09/2026",
    "Numéro | Facture SYN-2026-001\nDate : 01/09/2026",
    "Facture SYN-2026-001\nDate :\n02/09/2026",
    "Facture\nDate : 01/09/2026\nNuméro OTHER-002\nNuméro SYN-2026-001",
    "Facture\nDate : 01/09/2026\nNuméro SYN-2026-001\nJean Dupont",
    "Facture | Numéro SYN-2026-001 | Date : 01/09/2026",
    "Facture SYN-2026-001 | Date : 02/09/2026",
  ])("keeps every contradictory or unconsumed grouped reference field held: %s", quote => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    input.visualPartyObservation!.review.frameEvidence[0]!.quote = quote;
    expect(visualSourceOwnershipDiagnostics(input, input.visualPartyObservation!).length).toBeGreaterThan(0);
    expect(assessInvoice(input, identity).lines[0]?.unitPrice).toBeNull();
  });

  it("keeps a separately labelled due date separate from the invoice date in a metadata frame", () => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    input.visualPartyObservation!.review.frameEvidence[0]!.quote = "Facture — Numéro SYN-2026-001";
    input.visualPartyObservation!.review.frameEvidence.push({ ...input.visualPartyObservation!.review.frameEvidence[0]!,
      quote: "Date : 01/09/2026 — Code client CL00001 — Date d'échéance 22/09/2026 — Mode de règlement Chèque à 21 jours NET — N° de TVA Intracom : FR00111111111" });
    const before = JSON.stringify(input);
    expect(visualSourceOwnershipDiagnostics(input, input.visualPartyObservation!)).toEqual([]);
    expect(assessInvoice(input, identity).lines[0]?.status).toBe("ready");
    expect(JSON.stringify(input)).toBe(before);
  });

  it.each([true, false])("accepts a repeated recipient/date/file header only when the complete native line binds: %s", bound => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    const header = "Restaurant témoin - 01/09/2026 - FC_SYN-2026-001";
    input.sourceContext!.nativePages[0]!.text = `${header}\n${native}`;
    input.visualPartyObservation!.review.frameEvidence.push({ ...input.visualPartyObservation!.review.frameEvidence[0]!,
      quote: bound ? header : header.replace("01/09/2026", "02/09/2026") });
    expect(visualSourceOwnershipDiagnostics(input, input.visualPartyObservation!).length === 0).toBe(bound);
  });

  it.each([true, false])("binds a wrapped full issuer name without consuming an extra name: %s", bound => {
    const input = withSyntheticCustomerVisualObservation(invoice(native.replace("Fournisseur synthétique", "Maison synthétique"), {
      seller: { name: printed("Maison synthétique"), taxId: printed("FR00222222222"), address: null },
    }));
    const issuer = input.visualPartyObservation!.review.panels.find(panel => panel.id === "issuer")!;
    issuer.lines.splice(0, 1, { text: "Maison", tag: "name" }, { text: bound ? "synthétique" : "synthétique Jean Dupont", tag: "name" });
    expect(visualBillingCorroboration(input, identity).supported).toBe(bound);
  });

  it.each([true, false])("accounts for a complete labelled bank panel without consuming an added person: %s", bound => {
    const lines = ["Coordonnées bancaires société :", "Banque : BANQUE SYNTHETIQUE", "RIB : 12345123451234567890112", "IBAN : FR7612345123451234567890112", "BIC : EXEMFRPPXXX"];
    if (!bound) lines[2] += " Jean Dupont";
    expect(neutralPayment(lines)).toBe(bound);
  });

  it.each([
    "Tél : 02 00 00 00 00 / 06 00 00 00 00",
    "Mail : fournisseur@example.com",
    "Site web : www.example.com",
    "Tél portable :",
    "Siret : 22222222200011 - APE : 4721Z - RCS : 222222222 RCS EXEMPLE - N° TVA intracom : FR00222222222 - Capital : 10 000,00 €",
  ])("consumes the complete ordinary issuer field: %s", field => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    input.visualPartyObservation!.review.panels.find(panel => panel.id === "issuer")!.lines.push({ text: field, tag: "other" });
    expect(visualBillingCorroboration(input, identity).supported).toBe(true);
  });

  it.each([
    "Tél : 02 00 00 00 00 / Jean Dupont",
    "Mail : fournisseur@example.com Jean Dupont",
    "Site web : www.example.com Client : Jean Dupont",
    "Tél portable : Client : Jean Dupont",
    "Siret : 22222222200011 - RCS : 999999999 RCS EXEMPLE - N° TVA intracom : FR00222222222",
    "Siret : 22222222200011 - RCS Exemple 999999999 - N° TVA intracom : FR00222222222",
  ])("withholds an issuer field with unconsumed or conflicting text: %s", field => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    input.visualPartyObservation!.review.panels.find(panel => panel.id === "issuer")!.lines.push({ text: field, tag: "other" });
    expect(visualBillingCorroboration(input, identity).supported).toBe(false);
  });

  it.each(["La Prairie\n44100 Autreville", "20 rue Autre\nZAC des Prés\n44100 Autreville"])("binds every issuer address continuation against the complete current address: %s", address => {
    const input = withSyntheticCustomerVisualObservation(invoice(undefined, {
      seller: { name: printed("Fournisseur synthétique"), taxId: printed("FR00222222222"), address: printed(address) },
    }));
    input.sourceContext!.nativePages = [];
    const issuer = input.visualPartyObservation!.review.panels.find(panel => panel.id === "issuer")!;
    issuer.lines.splice(1, 2, ...address.split("\n").map(text => ({ text, tag: "address" as const })));
    expect(visualBillingCorroboration(input, identity).supported).toBe(true);
    issuer.lines[1]!.text += " Jean Dupont";
    expect(visualBillingCorroboration(input, identity).supported).toBe(false);
  });

  it.each([true, false])("accounts for a brand caption only beside a fully corroborated issuer: %s", bound => {
    const input = withSyntheticCustomerVisualObservation(invoice(native.replace("Fournisseur synthétique", "SARL Café & Compagnie"), {
      seller: { name: printed("SARL Café & Compagnie"), taxId: printed("FR00222222222"), address: null },
    }));
    const issuer = input.visualPartyObservation!.review.panels.find(panel => panel.id === "issuer")!;
    issuer.lines[0]!.text = "SARL Café & Compagnie";
    input.visualPartyObservation!.review.panels.push({ ...issuer, id: "logo", roleHypothesis: "unknown",
      lines: [{ text: bound ? "Café COMPAGNIE" : "Café COMPAGNIE Jean Dupont", tag: "other" }] });
    expect(visualBillingCorroboration(input, identity).supported).toBe(bound);
    if (bound) {
      input.visualPartyObservation!.review.selectedIssuerPanelIds = ["logo"];
      expect(visualBillingCorroboration(input, identity).supported).toBe(false);
    }
  });

  it("keeps an unmarked personal name held when it is merely a substring of the supplier", () => {
    const input = withSyntheticCustomerVisualObservation(invoice(native.replace("Fournisseur synthétique", "SARL Jean Dupont Fruits"), {
      seller: { name: printed("SARL Jean Dupont Fruits"), taxId: printed("FR00222222222"), address: null },
    }));
    const issuer = input.visualPartyObservation!.review.panels.find(panel => panel.id === "issuer")!;
    issuer.lines[0]!.text = "SARL Jean Dupont Fruits";
    input.visualPartyObservation!.review.panels.push({ ...issuer, id: "extra-person", roleHypothesis: "unknown",
      lines: [{ text: "Jean Dupont", tag: "other" }] });
    expect(visualBillingCorroboration(input, identity).supported).toBe(false);
  });

  it.each([true, false])("accounts for the complete native customer control grid while retaining unknown tails: %s", bound => {
    const input = withSyntheticCustomerVisualObservation(invoice());
    const template = input.visualPartyObservation!.review.panels[0]!;
    const fields = ["Facture", "Numéro", "SYN-2026-001", "Date : 01/09/2026", "Code client", "Date d'échéance", "Mode de règlement", "CL00001", "22/09/2026", "Chèque à 21 jours NET", "N° de TVA Intracom : FR00111111111", "Commercial : Alice Exemple", "Date de livraison : 01/09/2026"];
    if (!bound) fields.push("Jean Dupont");
    input.visualPartyObservation!.review.panels.push({ ...template, id: "controls", roleHypothesis: "unknown",
      lines: fields.map(text => ({ text, tag: "other" as const })) });
    expect(visualBillingCorroboration(input, identity).supported).toBe(bound);
  });

  it.each([true, false])("corroborates a complete native certification footer without borrowing extra text: %s", bound => {
    const certification = "Produits issus de l'agriculture biologique - Certifié par ECOCERT FR-BIO-99";
    const text = native.replace("Siret :", `${certification}\nSiret :`);
    const input = withSyntheticCustomerVisualObservation(invoice(text));
    const issuer = input.visualPartyObservation!.review.panels.find(panel => panel.id === "issuer")!;
    issuer.lines.push({ text: bound ? certification : `${certification} Jean Dupont`, tag: "other" });
    expect(visualBillingCorroboration(input, identity).supported).toBe(bound);
  });

  it("keeps observed zero delivery headings unpriced without obscuring the complete customer scope", () => {
    const input = zeroHeadingInvoice();
    const before = JSON.stringify(input);
    const assessed = assessInvoice(input, identity);
    expect(assessed.status).toBe("accepted");
    expect(assessed.lines.slice(0, 2)).toMatchObject([{ status: "incomplete", unitPrice: null }, { status: "incomplete", unitPrice: null }]);
    expect(assessed.lines[2]).toMatchObject({ status: "ready" });
    expect(JSON.stringify(input)).toBe(before);
  });

  it.each<Partial<ExtractedLine>>([
    { quantity: printed("1") }, { unitPrice: printed("1") }, { netAmount: printed("1") },
    { discounts: [{ kind: "percent", value: "0", evidence: [{ page: 1, text: "0%" }] }] },
    { packFactors: [{ factor: "1", fromUnit: "pack", toUnit: "piece", evidence: [{ page: 1, text: "1 piece" }] }] },
    { priceBasis: { quantity: "1", unit: "piece", evidence: [{ page: 1, text: "1 piece" }] } },
    { supplierReference: printed("REF-SYN-001") }, { packaging: printed("paquet") },
    { description: printed("Transformé de : Bon de livraison N° BL-SYN-001 du 01/ 09/ 2026. Jean Dupont") },
  ])("rejects contradictory or additional observed zero-heading claims: %j", changes => {
    const input = zeroHeadingInvoice();
    input.lines[0] = { ...input.lines[0]!, ...changes };
    expect(assessInvoice(input, identity).status).toBe("indeterminate");
  });

  it("does not bind several observations to one neutral source row or erase opaque issues", () => {
    const duplicate = zeroHeadingInvoice();
    duplicate.lines.push({ ...duplicate.lines[0]!, id: "duplicate-metadata" });
    expect(assessInvoice(duplicate, identity).status).toBe("indeterminate");
    const opaque = zeroHeadingInvoice();
    opaque.issues = ["unclassified observation"];
    expect(assessInvoice(opaque, identity).lines.every(line => line.status !== "ready" && line.unitPrice === null)).toBe(true);
    expect(opaque.issues).toEqual(["unclassified observation"]);
  });

  it("consumes a complete statutory field across its printed line wrap", () => {
    const wrapped = native.replace("Taux |", `Escompte pour règlement anticipé : 0%
En cas de retard de paiement, une pénalité égale à 3 fois le taux d'intérêt légal sera exigible ( Arrêté du 26 décembre 2021 - article L. 441-10 du Code de
Commerce)
Pour les professionnels, une indemnité forfaitaire de 40€ pour frais de recouvrement sera exigible (article D. 441-5 du code de commerce)
Taux |`);
    expect(assessInvoice(invoice(wrapped), identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
    expect(assessInvoice(invoice(wrapped.replace("Commerce)", "Commerce) Jean Dupont")), identity).status).toBe("indeterminate");
  });

  it("keeps complete fields when native reading interleaves tax columns or the model joins the postal lines", () => {
    const interleaved = native.replace("Autres Taxes | 0.00\n20 | 195.36 | 39.07", "20 | 195.36 | 39.07\nAutres Taxes | 0.00");
    const input = invoice(interleaved, { seller: { name: printed("Fournisseur synthétique"), taxId: printed("FR00222222222"),
      address: printed("20 rue Autre, 44100 Autreville") } });
    expect(assessInvoice(input, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it.each([
    native.replace("14 rue Fictive\nDate", "Mme Autre Personne\n14 rue Fictive\nDate"),
    native.replace("44000 Exemple\nCode", "44000 Exemple\nAutre Personne\nCode"),
    native.replace("Restaurant témoin\n14", "Restaurant témoin | Autre Personne\n14"),
    native.replace("Restaurant témoin", "Mme Autre Personne"),
    native.replace("Mode de règlement", "Autre destinataire"),
    native.replace("CL00001 |", "CL00001 Autre Personne |"),
    native.replace("FR00111111111", "FR00333333333"),
    native.replace("N° de TVA Intracom : | FR00111111111\n", ""),
    native.replace("Date : 01/09/2026", "Date : 02/09/2026"),
    native.replace("SYN-2026-001 |", "SYN-2026-002 |"),
    `${native}\nFacture SYN-2026-002`,
    `${native}\nDate : 02/09/2026`,
    `${native}\nAdresse de livraison\nClient : Restaurant témoin\n14 rue Fictive\n44000 Exemple`,
    `${native}\nRestaurant témoin\n14 rue Fictive\n44000 Exemple`,
    native.replace("Tél :", "Autre Personne\nTél :"),
    native.replace("Commercial : Alice Exemple", "Autre Personne"),
    native.replace("Restaurant témoin", "Restaurant témoin\u0000"),
    `${native}\nJean Dupont`,
    native.replace("Café synthétique |", "Café synthétique | Jean Dupont |"),
    native.replace("20 rue Autre", "20 rue Autre | Jean Dupont"),
    `${native}\nN° TVA intracom : FR00333333333`,
    `${native}\nCode client : CL00002`,
    native.replace("20 rue Autre", "20 rue Autre; Jean Dupont"),
    native.replace("20 rue Autre", "20 rue Autre Attention: Jean Dupont"),
    native.replace("20 rue Autre", "Ventes de fruits | Jean Dupont\n20 rue Autre"),
    native.replace("20 rue Autre", "Ventes de fruits; Jean Dupont\n20 rue Autre"),
    native.replace("contact@example.com", "contact@example.com;JeanDupont"),
    native.replace("fournisseur@example.com", "fournisseur@example.com;JeanDupont"),
    native.replace("Café synthétique |", "Commercial : Jean Dupont |"),
    ...["\r", "\u0085", "\u2028", "\u2029"].map(separator => native.replace("Commercial : Alice Exemple", `Commercial : Alice Exemple${separator}Jean Dupont`)),
    native.replace("Net à payer | 234.43 €", "Net à payer | 1.00 €"),
    native.replace("20 | 195.36 | 39.07", "20 | 1.00 | 0.20"),
    native.replace("20 | 195.36 | 39.07", "10 | 195.36 | 39.07"),
    native.replace("Café synthétique |", "Jean Dupont |"),
    native.replace("Taux |", "Jean Dupont | 0 kg | 0 | 0 | 0\nTaux |"),
  ])("holds an incomplete, conflicting or mixed customer scope", (text) => {
    expect(assessInvoice(invoice(text), identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it("establishes the customer role with the already-confirmed business name", () => {
    const namesOnly = { buyerNames: identity.buyerNames, buyerTaxIds: [] };
    const noLegal = structuredClone(identity);
    delete noLegal.buyerPostalIdentities![0]!.legalIds;
    for (const configuration of [namesOnly, noLegal, { ...namesOnly, buyerTaxIds: ["FR00111111111"] }])
      expect(assessInvoice(invoice(), configuration)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
    for (const text of [native.replace("14 rue Fictive", "14 rue Fictive; Jean Dupont"),
      native.replace("14 rue Fictive", "14 rue Fictive Attention: Jean Dupont")])
      expect(assessInvoice(invoice(text), namesOnly).status).toBe("indeterminate");
    expect(assessInvoice(invoice(), { ...namesOnly, buyerTaxIds: ["FR00333333333"] }).status).toBe("indeterminate");
  });

  it("retains any configured postal and legal constraints", () => {
    const ambiguous = structuredClone(identity);
    ambiguous.buyerPostalIdentities!.push(structuredClone(ambiguous.buyerPostalIdentities![0]!));
    const wrongStreet = structuredClone(identity);
    wrongStreet.buyerPostalIdentities![0]!.addressLines[0] = "15 rue Fictive";
    const wrongLegal = structuredClone(identity);
    wrongLegal.buyerPostalIdentities![0]!.legalIds![0]!.value = "FR00333333333";
    for (const configuration of [undefined, ambiguous, wrongStreet, wrongLegal]) {
      expect(assessInvoice(invoice(), configuration)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
    }
  });

  it.each([
    { nativePartyReviewRequested: true },
    { visualPartyReviewRequested: true },
    { pages: [1, 2] },
    { sourceContext: { exclusivePages: [], nativePages: [{ page: 1, text: native }] } },
    { sourceContext: undefined },
    { buyer: { name: printed("Restaurant témoin", native), address: null, taxId: printed("FR00333333333") } },
    { lines: [] },
    { lines: [syntheticLine({ discounts: [], netAmount: printed("190"), unitPrice: printed("24.42") })] },
    { seller: { name: printed("Fournisseur synthétique"), taxId: printed("FR00222222222"), address: printed("20 rue Autre\n44100 Autreville\nJean Dupont") } },
    { buyer: { name: printed("Restaurant témoin"), taxId: null, address: printed("14 rue Fictive\n44000 Exemple\nJean Dupont") } },
  ] satisfies Partial<ExtractedInvoice>[])("retains historical obligations and source ownership (%j)", (changes) => {
    const actual = assessInvoice(invoice(native, changes), identity);
    expect(actual.status).toBe("indeterminate");
    expect(actual.lines.every(line => line.unitPrice === null)).toBe(true);
  });

  it.each(["Bénéficiaire", "Titulaire", "Vendeur", "Payee", "Account holder", "Affacturage", "Supplier", "Company"])("holds an explicit %s field even when the model selected it as merchandise", (role) => {
    const description = `${role} : Jean Dupont`;
    const input = invoice(native.replace("Café synthétique", description));
    input.lines[0]!.description = printed(description);
    expect(assessInvoice(input, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });
});
