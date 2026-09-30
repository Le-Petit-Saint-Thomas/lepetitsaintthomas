import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema, nativePartyObservationAnySchema, type AssessmentIdentity, type ExtractedInvoice,
  type NativePartyCatalog, type NativePartyObservationV2, type NativePartySelection, type NativePartySelectionV2 } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/v2";
import { nativePartyPdf, type NativePartyPdfOptions } from "../testing/native-party-pdf";
import { assessInvoice } from "../pricing-v2/assessment";
import { nativePartyAtoms } from "./native-party-atoms";
import { nativePartyCorroboration } from "./native-party-billing";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { readPdf } from "./pdf";

const seller = "FOURNISSEUR SYNTHETIQUE DES CHAMPS";
const legal = "SARL au capital de 10 000 EUR ; R.C.S. Paris 123 456 789 ; SIRET : 123 456 789 00012";
const identity: AssessmentIdentity = { buyerNames: ["Restaurant Exemple"], buyerTaxIds: [], buyerPostalIdentities: [{
  version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant Exemple"],
  addressLines: ["9 rue des Jardins", "75001 Paris"], countryNames: ["France"],
  legalIds: [{ kind: "siren", value: "987654321" }],
}] };
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
function choice(catalog: NativePartyCatalog): NativePartySelectionV2 {
  const atoms = nativePartyAtoms(catalog)!;
  const billing = catalog.regions.find(region => region.rows.some(row => row.text.startsWith("Facture a")))!;
  const header = catalog.baselineRows.find(row => /Designation/.test(row.text))!;
  const body = catalog.baselineRows.filter(row => /Farine exemple|Pommes exemple/.test(row.text));
  const totals = catalog.baselineRows.filter(row => /Total HT/.test(row.text));
  const role = (atom: typeof atoms[number]): NativePartySelectionV2["assignments"][number]["role"] => {
    if (atom.parentRegionId === billing.id) return "billing";
    if (atom.baselineId === header.id || body.some(row => row.id === atom.baselineId)) return "merchandise";
    if (totals.some(row => row.id === atom.baselineId)) return "totals";
    if (/^(?:Facture |Date facture|Commande|Reference client|Bon de livraison)/.test(atom.text)) return "invoice_metadata";
    if (atom.text === seller || /^(?:12 rue|75002)/.test(atom.text)) return "issuer_header";
    if (/^(?:SARL|TVA :|SIRET|SIREN|R.C.S.|APE :)/.test(atom.text)) return "legal_issuer";
    if (/^(?:Telephone|Fax|Contact|E-mail)/.test(atom.text) || catalog.baselineRows.find(row => row.id === atom.baselineId)?.text.startsWith("E-mail :")) return "contact";
    if (/^(?:Banque|IBAN|BIC|Paiement|Penalites)/.test(atom.text)) return "payment";
    return "administrative";
  };
  const assignments = atoms.map(atom => ({ atomId: atom.atomId, role: role(atom) }));
  const ids = (type: string) => assignments.filter(item => item.role === type).map(item => item.atomId);
  return { version: 2, assignments, billingRegionId: billing.id, issuerNameAddressAtomIds: ids("issuer_header"),
    issuerLegalAtomIds: ids("legal_issuer"), invoiceAnchorAtomIds: atoms.filter(atom => role(atom) === "invoice_metadata" && /^(?:Facture |Date facture)/.test(atom.text)).map(atom => atom.atomId),
    table: { headerBaselineId: header.id, bodyBaselineIds: body.map(row => row.id), totalsBaselineIds: totals.map(row => row.id) },
    judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
      imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
}
async function fixture(options: NativePartyPdfOptions = {}) {
  const bytes = nativePartyPdf({ ...options, replacements: { "6,125": "10", "12,25": "20", "15,75": "23,50", ...options.replacements } });
  const [page] = await readPdf(bytes);
  const catalog = buildNativePartyCatalog(page!, hash(bytes))!;
  expect(catalog).not.toBeNull();
  const selection = choice(catalog);
  const observation: NativePartyObservationV2 = { version: 2, provenance: "native-anchored-model-role",
    sourceHash: catalog.sourceHash, catalogHash: catalog.catalogHash, imageHash: "a".repeat(64), requestHash: "b".repeat(64),
    responseHash: "c".repeat(64), model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z",
    documentId: "document-synthetic", invoiceId: "invoice-synthetic", page: 1, complete: true, selection };
  const header = catalog.baselineRows.find(row => row.id === selection.table.headerBaselineId)!;
  const sourceLine = catalog.baselineRows.find(row => row.text.includes("Farine exemple"))?.text ?? "Farine exemple 2 kg 10 20 A";
  const sourceApples = catalog.baselineRows.find(row => row.text.includes("Pommes exemple"))?.text ?? "Pommes exemple 1 kg 3,5 3,50 B";
  const lineEvidence = `${header.text}\n${sourceLine}`;
  const line = syntheticLine({ description: printed("Farine exemple", sourceLine), supplierReference: null, quantity: printed("2", lineEvidence),
    quantityUnit: printed("kg", lineEvidence), discounts: [], unitPrice: printed("10", lineEvidence), unitPriceColumn: printed("Prix HT", header.text),
    priceBasis: null,
    netAmount: printed("20", lineEvidence), rawText: sourceLine });
  const invoice = syntheticInvoice({ seller: { name: printed(seller), taxId: printed("FR00123456789"), address: null },
    buyer: { name: printed("Restaurant Exemple"), taxId: null, address: null }, lines: [line, syntheticLine({ ...line, id: "line-apples", position: 2, description: printed("Pommes exemple", sourceApples), quantity: printed("1", `${header.text}\n${sourceApples}`), unitPrice: printed("3.5", sourceApples), netAmount: printed("3.5", `${header.text}\n${sourceApples}`), rawText: sourceApples })],
    totals: { net: printed("23.5"), tax: null, gross: null }, nativePartySource: catalog,
    nativePartyObservation: observation as never, nativePartyReviewRequested: true,
    sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text: catalog.nativeText }] } });
  return { invoice, selection, catalog, atoms: nativePartyAtoms(catalog)! };
}
const supported = (invoice: ExtractedInvoice) => nativePartyCorroboration(invoice, identity).supported;

describe("native atom party corroboration", () => {
  // Catches falling back to whole-region validation or using fused parent bottom as the anchor.
  it("represents fused frame/seller/header without repairing the reader catalog and admits ordinary 10/kg", async () => {
    const { invoice, selection, catalog, atoms } = await fixture();
    const frame = atoms.find(atom => atom.text === "Facture SYN-2026-001")!;
    expect(atoms.filter(atom => atom.parentRegionId === frame.parentRegionId).map(atom => atom.text)).toEqual(expect.arrayContaining([seller, "Designation"]));
    expect(supported(invoice)).toBe(true);
    const assessment = assessInvoice(invoice, identity);
    expect(assessment.status).toBe("accepted");
    expect(assessment.lines[0]!.unitPrice).toBe("10.00000000");
    const legacy = structuredClone(invoice);
    const legalRegion = catalog.regions.find(region => region.rows.some(row => row.text.startsWith("SARL")))!.id;
    const legacySelection: NativePartySelection = {
      assignments: catalog.regions.map(region => ({ regionId: region.id,
        role: region.id === selection.billingRegionId ? "billing" : region.id === frame.parentRegionId ? "invoice_metadata"
          : region.id === legalRegion ? "legal_issuer" : selection.assignments.find(item =>
            atoms.find(atom => atom.atomId === item.atomId)?.parentRegionId === region.id)?.role ?? "unknown" })),
      billingRegionId: selection.billingRegionId, issuerLegalRegionIds: [legalRegion],
      invoiceAnchorRegionIds: [frame.parentRegionId], judgments: selection.judgments, issues: [], conflicts: [],
    };
    legacy.nativePartyObservation = { ...invoice.nativePartyObservation!, version: 1, selection: legacySelection };
    expect(supported(legacy)).toBe(false);
  });

  it("round-trips strict v2 observations through extraction without accepting mixed versions", async () => {
    const { invoice } = await fixture();
    expect(extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(invoice))).nativePartyObservation).toEqual(invoice.nativePartyObservation);
    expect(nativePartyObservationAnySchema.safeParse({ ...invoice.nativePartyObservation, version: 1 }).success).toBe(false);
    expect(nativePartyObservationAnySchema.safeParse({ ...invoice.nativePartyObservation, version: 3 }).success).toBe(false);
  });

  it.each(["Beneficiaire", "Titulaire"])("rejects self-consistent %s text as seller-name proof", async qualifier => {
    const name = `${qualifier} : ${seller}`;
    const { invoice, selection, atoms } = await fixture({ replacements: { [seller]: name } });
    invoice.seller.name = printed(name);
    const atom = atoms.find(atom => atom.text === name)!;
    selection.assignments.find(item => item.atomId === atom.atomId)!.role = "issuer_header";
    selection.issuerNameAddressAtomIds.push(atom.atomId);
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    "Contact : Camille Exemple et Mme Autre",
    "Contact : Camille Exemple et Autre Personne",
    "Contact : Camille Exemple SAS Autre",
    "Commande : CMD-2026-001 ; Contact : Camille Exemple et Mme Autre",
    "Commande : CMD-2026-001 ; Contact : Camille Exemple SAS Autre",
  ])("bounds one named contact inside a complete field: %s", async text => {
    const { invoice } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["Commande : CMD-2026-001 ; Contact : Mme Camille Exemple", true],
    ["Commande : CMD-2026-001 ; Contact : Camille Exemple SA Autre", false],
    ["Commande : CMD-2026-001 ; Contact : Camille Exemple SAS Autre", false],
    ["Commande : CMD-2026-001 ; Contact : Camille Exemple Company Autre", false],
    ["Contact : Camille Exemple SA Autre", false],
  ] as const)("bounds company qualifications in the shared complete contact consumer: %s", async (text, want) => {
    const { invoice, atoms } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(atoms.some(atom => atom.text === text)).toBe(true);
    expect(supported(invoice)).toBe(want);
  });

  it("rejects a personal title split across the complete header baseline", async () => {
    const { invoice, catalog, selection } = await fixture({ replacements: { "Prix HT": "M.", "Montant HT": "Camille" } });
    expect(catalog.baselineRows.find(row => row.id === selection.table.headerBaselineId)!.text).toBe("Designation | Quantite | Unite | M. | Camille | TVA");
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["NAF clause", { replacements: { "TVA : FR00123456789 ; APE : 4639B": "TVA : FR00123456789 ; NAF : 4639B" } }],
    ["dated order", { additions: [{ text: "Commande : CMD-2026-001 ; Date : 01/09/2026", x: 40, y: 350 }] }],
    ["dated client reference", { additions: [{ text: "Reference client : CLI-2026-001 ; Date : 01/09/2026", x: 40, y: 350 }] }],
    ["dated delivery reference", { additions: [{ text: "Bon de livraison : LIV-2026-001 ; Date : 01/09/2026", x: 40, y: 350 }] }],
    ["order acknowledgment", { replacements: { "Merci pour votre confiance": "Merci pour votre commande" } }],
    ["titled order contact", { additions: [{ text: "Commande : CMD-2026-001 ; Contact : Mme Camille Exemple", x: 40, y: 350 }] }],
  ] satisfies Array<[string, NativePartyPdfOptions]>)("supports the specified finite %s", async (_name, options) => {
    const { invoice } = await fixture(options);
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    ["NAF person suffix", { replacements: { "TVA : FR00123456789 ; APE : 4639B": "TVA : FR00123456789 ; NAF : 4639B Mme Autre" } }],
    ["malformed NAF", { replacements: { "TVA : FR00123456789 ; APE : 4639B": "TVA : FR00123456789 ; NAF : 4639" } }],
    ["dated reference person suffix", { additions: [{ text: "Commande : CMD-2026-001 ; Date : 01/09/2026 Mme Autre", x: 40, y: 350 }] }],
    ["dated reference extra invoice frame", { additions: [{ text: "Commande : CMD-2026-001 ; Date : 01/09/2026 ; Facture AUTRE-2026-002", x: 40, y: 350 }] }],
    ["acknowledgment person suffix", { replacements: { "Merci pour votre confiance": "Merci pour votre commande Mme Autre" } }],
    ["acknowledgment company suffix", { replacements: { "Merci pour votre confiance": "Merci pour votre commande SAS Autre" } }],
  ] satisfies Array<[string, NativePartyPdfOptions]>)("withholds proof for finite %s", async (_name, options) => {
    const { invoice } = await fixture(options);
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["same-line coaddressee", "Restaurant Exemple", "Restaurant Exemple Mme Camille"],
    ["buyer address suffix", "9 rue des Jardins", "9 rue des Jardins Societe Inconnue"],
    ["conflicting seller SIRET", legal, legal.replace("123 456 789 00012", "987 654 321 00012")],
    ["malformed SIRET", legal, legal.replace("123 456 789 00012", "1234")],
    ["conflicting RCS", legal, legal.replace("Paris 123 456 789", "Paris 987 654 321")],
    ["malformed RCS", legal, legal.replace("Paris 123 456 789", "Paris 1234")],
    ["conflicting VAT", "TVA : FR00123456789 ; APE : 4639B", "TVA : FR00987654321 ; APE : 4639B"],
    ["malformed VAT", "TVA : FR00123456789 ; APE : 4639B", "TVA : FR1234 ; APE : 4639B"],
    ["legal company suffix", legal, `${legal} ; Societe Inconnue`],
    ["legal person suffix", legal, `${legal} ; Mme Camille`],
    ["seller person suffix", seller, `${seller} Mme Camille`],
    ["beneficiary issuer", seller, `Beneficiaire : ${seller}`],
    ["frame conflict", "Facture SYN-2026-001", "Facture AUTRE-2026-002"],
    ["date conflict", "Date facture : 01/09/2026", "Date facture : 02/09/2026"],
    ["arbitrary prose", "Merci pour votre confiance", "Votre partenaire exceptionnel accompagne votre activite"],
    ["acknowledgment name suffix", "Merci pour votre confiance", "Merci pour votre confiance Mme Camille"],
    ["bank beneficiary suffix", "Banque : Banque Exemple", "Banque : Banque Exemple ; Beneficiaire : Societe Inconnue"],
    ["bank legal ID suffix", "Banque : Banque Exemple", "Banque : Banque Exemple ; SIREN : 987654321"],
    ["table hides person", "Farine exemple", "Mme Camille"],
    ["table hides buyer", "Farine exemple", "Restaurant Exemple"],
    ["mixed totals recipient", "Total HT", "Total HT Restaurant Exemple"],
    ["payment name suffix", "Paiement : virement ; Echeance : 30/09/2026", "Paiement : virement ; Echeance : 30/09/2026 ; Societe Inconnue"],
  ])("positive role tags cannot hide %s", async (_name, old, replacement) => {
    const { invoice } = await fixture({ replacements: { [old]: replacement } });
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["neighbor person", 365, 734, "Mme Camille"], ["side-by-side company", 505, 776, "Autre SAS"],
    ["boundary recipient", 365, 723.75, "Societe Inconnue"],
    ["remote buyer payment", 40, 340, "Beneficiaire : Restaurant Exemple"],
    ["conflicting buyer SIREN", 365, 734, "SIREN : 123456789"],
    ["hidden table legal", 40, 643, "SIREN : 987654321"],
    ["skipped payment baseline", 40, 643, "Paiement : virement"],
  ] as const)("complete source rejects %s", async (_name, x, y, text) => {
    const { invoice } = await fixture({ bodyGap: _name.includes("baseline") || _name.includes("table legal") ? 30 : 14, additions: [{ x, y, text }] });
    expect(supported(invoice)).toBe(false);
  });

  it("allows one complete labelled attention line in the buyer parent", async () => {
    const { invoice } = await fixture({ additions: [{ text: "A l'attention de Camille Exemple", x: 365, y: 734 }] });
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    ["bank heading and credentials", "Banque : Banque Exemple ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX"],
    ["both explicit credentials without heading", "Banque Exemple ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX"],
    ["empty Fax", "Fax :"],
    ["complete contact", "Contact : Camille Exemple"],
    ["order reference", "Commande : CMD-2026-001 ; Contact : Camille Exemple"],
    ["client reference", "Reference client : CLI-2026-001"],
    ["delivery reference", "Bon de livraison : LIV-2026-001"],
    ["name-free acknowledgment", "Nous vous remercions de votre confiance"],
  ])("consumes %s as a whole finite field", async (_name, text) => {
    const { invoice } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(true);
  });

  it("account credentials do not establish an unknown name's bank/issuer identity", async () => {
    const { invoice, selection } = await fixture({ replacements: { "Banque : Banque Exemple": "Camille Exemple ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX" } });
    selection.judgments.nativeRemainder = "unknown";
    expect(supported(invoice)).toBe(false);
  });

  it("cannot borrow an empty contact value from an unrelated next baseline", async () => {
    const { invoice } = await fixture({ additions: [{ text: "Contact :", x: 40, y: 350 }, { text: "Camille Exemple", x: 40, y: 320 }] });
    expect(supported(invoice)).toBe(false);
  });

  it("consumes a split complete contact through its original shared baseline", async () => {
    const { invoice } = await fixture({ additions: [{ text: "E-mail :", x: 40, y: 350 }, { text: "exemple@test.invalid", x: 245, y: 350 }] });
    expect(supported(invoice)).toBe(true);
  });

  // Each extra case mutates printed PDF source, never a success catalog.
  it.each([[365, true], [364.999, false], [408.33, true], [408.331, false]] as const)("bounds horizontal run anchor %s at half a glyph", async (x, want) => {
    const { invoice } = await fixture({ replacements: { "6,125": "" }, additions: [{ text: "10", x, y: 644 }] });
    expect(supported(invoice)).toBe(want);
  });

  it.each([[26.171875, true], [26.172, false]] as const)("bounds adjacent same-parent bank fields at 1.5 glyphs (%s)", async (distance, want) => {
    const { invoice } = await fixture({ replacements: { "Banque : Banque Exemple": "", "IBAN : FR76 0000 0000 0000 0000 0000 000": "", "BIC : EXEMFRPPXXX": "" }, additions: [
      { text: "Banque : Banque Exemple", x: 40, y: 350 },
      { text: "IBAN : FR76 0000 0000 0000 0000 0000 000", x: 40, y: 350 - distance },
      { text: "BIC : EXEMFRPPXXX", x: 40, y: 350 - 2 * distance },
    ] });
    expect(supported(invoice)).toBe(want);
  });

  it("supports one body atom containing two distinct original runs in separate columns", async () => {
    const { invoice, catalog } = await fixture({ replacements: {
      "Farine exemple": "Farine exemple en sac pour cuisine locale", "kg": "", "6,125": "", "12,25": "", "A": "",
      "Pommes exemple": "", "1": "", "3,5": "", "3,50": "", "B": "",
    } });
    const body = catalog.baselineRows.find(row => row.text.startsWith("Farine exemple"))!;
    expect(body.fragments).toHaveLength(1);
    expect(body.fragments[0]!.itemIds).toHaveLength(2);
    expect(supported(invoice)).toBe(true);
  });

  it.each(["header", "body"])("rejects a single unsegmented %s run that cannot establish two columns", async part => {
    const replacements: Record<string, string> = part === "header"
      ? { "Designation": "Designation Quantite Unite Prix HT Montant HT TVA", "Quantite": "", "Unite": "", "Prix HT": "", "Montant HT": "", "TVA": "" }
      : { "Farine exemple": "Farine exemple 2 kg 10 20 A", "2": "", "kg": "", "6,125": "", "12,25": "", "A": "", "Pommes exemple": "", "1": "", "3,5": "", "3,50": "", "B": "" };
    const { invoice } = await fixture({ replacements });
    expect(supported(invoice)).toBe(false);
  });

  it("totals are complete baselines without merchandise column alignment", async () => {
    const { invoice } = await fixture({ replacements: { "15,75": "" }, additions: [{ text: "23,5", x: 545, y: 602 }] });
    expect(supported(invoice)).toBe(true);
  });

  it.each(["partial header", "partial totals", "skipped body", "invented baseline", "totals before body"])("rejects %s even with plausible positive roles", async mutation => {
    const { invoice, selection, atoms } = await fixture();
    if (mutation === "partial header") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.text === "Quantite")!.atomId)!.role = "administrative";
    if (mutation === "partial totals") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.text === "23,50")!.atomId)!.role = "administrative";
    if (mutation === "skipped body") selection.table.bodyBaselineIds.shift();
    if (mutation === "invented baseline") selection.table.bodyBaselineIds[0] = "invented";
    if (mutation === "totals before body") selection.table.totalsBaselineIds = [selection.table.headerBaselineId];
    expect(supported(invoice)).toBe(false);
  });

  it("supports a whole literal seller name containing a company word", async () => {
    const name = "Societe Synthetique des Champs";
    const { invoice, selection, atoms } = await fixture({ replacements: { [seller]: name } });
    invoice.seller.name = printed(name);
    const atom = atoms.find(atom => atom.text === name)!;
    selection.assignments.find(item => item.atomId === atom.atomId)!.role = "issuer_header";
    selection.issuerNameAddressAtomIds.push(atom.atomId);
    expect(supported(invoice)).toBe(true);
  });

  it("accounts for an explicitly bounded configured buyer contact without making it buyer proof", async () => {
    const { invoice } = await fixture({ additions: [{ text: "Contact : Restaurant Exemple", x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    "Commande : CMD-2026-001 ; Contact : Camille Exemple ; Contact : Autre Personne",
    "Contact : Camille Exemple ; Contact : Autre Personne",
    "Banque Exemple ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX ; Camille Exemple",
  ])("rejects a second name-bearing field in one complete ancillary atom: %s", async text => {
    const { invoice } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["labelled titled contact", "Contact : Mme Camille Exemple"],
    ["email containing a company word", "E-mail : facture@societe.invalid"],
  ])("consumes %s within the whole contact field", async (_name, text) => {
    const { invoice } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(true);
  });

  it.each(["12 rue des Sources Mme Camille", "12 rue des Sources SAS Autre", "75002 Paris Mme Camille", "12 rue des Sources M. Camille"])("rejects explicit party suffix in an issuer postal atom: %s", async text => {
    const old = text.startsWith("12") ? "12 rue des Sources" : "75002 Paris";
    const { invoice } = await fixture({ replacements: { [old]: text } });
    expect(supported(invoice)).toBe(false);
  });

  it("cannot use RCS/capital/APE alone as the required labelled seller identifier", async () => {
    const { invoice } = await fixture({ replacements: {
      [legal]: "SARL au capital de 10 000 EUR ; R.C.S. Paris 123 456 789",
      "TVA : FR00123456789 ; APE : 4639B": "APE : 4639B",
    } });
    invoice.seller.taxId = null;
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    "Banque : Banque Exemple SAS Autre ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX",
    "Farine exemple SAS Autre",
  ])("cannot hide a company-form suffix in complete bank/table syntax: %s", async text => {
    const { invoice } = await fixture(text.startsWith("Farine") ? { replacements: { "Farine exemple": text } }
      : { additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["number marker", { "Facture SYN-2026-001": "Facture n° SYN-2026-001" }],
    ["leading number marker", { "Facture SYN-2026-001": "N° Facture SYN-2026-001" }],
    ["ISO invoice date", { "Date facture : 01/09/2026": "Date facture : 2026-09-01" }],
    ["date without colon", { "Date facture : 01/09/2026": "Date facture 01/09/2026" }],
    ["complete combined reference/date", { "Facture SYN-2026-001": "Facture SYN-2026-001 du 01/09/2026", "Date facture : 01/09/2026": "" }],
  ])("reuses complete frame agreement for %s", async (_name, replacements) => {
    const { invoice, selection, atoms } = await fixture({ replacements });
    const sourceFrame = atoms.find(atom => /^(?:N° )?Facture /.test(atom.text) && !atom.text.startsWith("Facture a"))!;
    selection.assignments.find(item => item.atomId === sourceFrame.atomId)!.role = "invoice_metadata";
    if (!selection.invoiceAnchorAtomIds.includes(sourceFrame.atomId)) selection.invoiceAnchorAtomIds.push(sourceFrame.atomId);
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    ["Farine exemple", "Farine exemple M. Camille"],
    ["Banque : Banque Exemple", "Banque : Banque Exemple M. Camille"],
  ])("retains the abbreviated personal title inside the complete field: %s", async (old, text) => {
    const { invoice } = await fixture({ replacements: { [old]: text } });
    expect(supported(invoice)).toBe(false);
  });

  it("cannot skip a complete ancillary baseline between merchandise and totals", async () => {
    const { invoice, catalog, selection } = await fixture({ additions: [{ text: "Paiement : virement", x: 40, y: 616 }] });
    const intervening = catalog.baselineRows.findIndex(row => row.text === "Paiement : virement");
    expect(intervening).toBe(catalog.baselineRows.findIndex(row => row.id === selection.table.bodyBaselineIds.at(-1)) + 1);
    expect(supported(invoice)).toBe(false);
  });

  it("inspects a personal title split between complete merchandise atoms on a shared baseline", async () => {
    const { invoice, selection, catalog, atoms } = await fixture({ replacements: { "Farine exemple": "M.", "2": "Camille" } });
    const title = atoms.find(atom => atom.text === "M.")!;
    const row = catalog.baselineRows.find(row => row.id === title.baselineId)!;
    expect(row.fragments.some(fragment => fragment.text === "Camille")).toBe(true);
    selection.table.bodyBaselineIds.unshift(row.id);
    for (const atom of atoms.filter(atom => atom.baselineId === row.id)) selection.assignments.find(item => item.atomId === atom.atomId)!.role = "merchandise";
    expect(supported(invoice)).toBe(false);
  });

  it.each(["recipientRole", "legalIssuerRelation", "nativeRemainder", "imageNativeAgreement", "nonNativeContent"] as const)("requires independent %s judgment", async field => {
    const { invoice, selection } = await fixture();
    (selection.judgments as Record<string, string>)[field] = "unknown";
    expect(supported(invoice)).toBe(false);
  });

  it.each(["missing atom", "duplicate atom", "buyer snippet", "unknown", "other_party", "missing baseline", "duplicate baseline", "extra header role"])("rejects %s ownership", async mutation => {
    const { invoice, selection, atoms } = await fixture();
    if (mutation === "missing atom") selection.assignments.pop();
    if (mutation === "duplicate atom") selection.assignments.push(selection.assignments[0]!);
    if (mutation === "buyer snippet") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.text === "9 rue des Jardins")!.atomId)!.role = "administrative";
    if (mutation === "unknown" || mutation === "other_party") selection.assignments[0]!.role = mutation;
    if (mutation === "missing baseline") selection.table.bodyBaselineIds.pop();
    if (mutation === "duplicate baseline") selection.table.bodyBaselineIds.push(selection.table.bodyBaselineIds[0]!);
    if (mutation === "extra header role") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.text === "Fax :")!.atomId)!.role = "issuer_header";
    expect(supported(invoice)).toBe(false);
  });

  it.each([[30, true], [41.171875, true], [41.172, false], [45, false]] as const)("bounds table baseline gap %s", async (bodyGap, want) => {
    const { invoice } = await fixture({ bodyGap });
    expect(supported(invoice)).toBe(want);
  });

  it("keeps non-monetary syntax out of party proof", async () => {
    const { invoice } = await fixture({ replacements: { "6,125": "10,0", "12,25": "20,0", "3,5": "", "3,50": "" } });
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    ["footer-only IDs", (invoice: ExtractedInvoice, selection: NativePartySelectionV2) => { selection.issuerNameAddressAtomIds = selection.issuerNameAddressAtomIds.slice(1); }],
    ["seller tax mismatch", (invoice: ExtractedInvoice) => { invoice.seller.taxId = printed("FR00987654321"); }],
    ["personal buyer", (invoice: ExtractedInvoice) => { invoice.buyer.name = printed("Mme Camille"); }],
    ["foreign buyer", (invoice: ExtractedInvoice) => { invoice.buyer.name = printed("Restaurant Etranger"); }],
  ])("withholds proof for %s", async (_name, change) => {
    const { invoice, selection } = await fixture();
    (change as (invoice: ExtractedInvoice, selection: NativePartySelectionV2) => void)(invoice, selection);
    expect(supported(invoice)).toBe(false);
  });

  it.each(["missing unit", "unsupported HT", "unsupported NET amount", "asserted unsupported basis", "arithmetic conflict", "provider issue"])("party proof leaves %s financially blocked", async mutation => {
    const { invoice } = await fixture();
    const line = invoice.lines[0]!;
    if (mutation === "missing unit") line.quantityUnit = null;
    if (mutation === "unsupported HT") line.netAmount = printed("20", "Montant TTC ligne : 20");
    if (mutation === "unsupported NET amount") { line.unitPriceColumn = printed("NET HT"); line.priceBasis = null; line.netAmount = printed("20"); }
    if (mutation === "asserted unsupported basis") line.priceBasis = { unit: "kg", quantity: "100", evidence: [{ page: 1, text: line.rawText }] };
    if (mutation === "arithmetic conflict") line.netAmount = printed("25");
    if (mutation === "provider issue") invoice.issues = ["provider original issue"];
    expect(supported(invoice)).toBe(true);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.lines[0]!.unitPrice).toBeNull();
    expect(assessed.extracted.issues).toEqual(invoice.issues);
  });
});
