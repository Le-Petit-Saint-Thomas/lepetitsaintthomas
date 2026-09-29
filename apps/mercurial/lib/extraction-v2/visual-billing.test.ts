import { describe, expect, it } from "vitest";
import type { AssessmentIdentity, ExtractedInvoice, VisualPartyReview } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/v2";
import { visualBillingCorroboration } from "./visual-billing";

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

describe("visual billing corroboration", () => {
  it("corroborates a whole independently configured buyer and split issuer without mutating any observation", () => {
    const invoice = fixture();
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-postal-v1", reasons: [] });
    expect(JSON.stringify(invoice)).toBe(before);
    expect(invoice.sourceContext!.nativePages[0]!.text).not.toContain("Facturé à");
    expect(invoice.visualPartyObservation!.provenance).toBe("visual-model");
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
