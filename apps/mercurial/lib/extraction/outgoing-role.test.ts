import { describe, expect, it } from "vitest";
import type { ExtractedInvoice } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { nativeOutgoingRoleCandidate } from "./outgoing-role";
import { mergeProvenRole, type RoleReview } from "./role-recovery";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const name = "Restaurant synthétique";
const address = "12 rue des Fleurs, 75001 Paris";
const legalId = "12345678900012";
const contact = "Votre contact : Alice Exemple / alice@gmail.com / 0123456789";
const legalRows = [
  `${name} | Mme Bob Exemple`, `${address} | bob@example.test`,
  "01 23 45 67 89 / restaurant@gmail.com", `N° SIRET : ${legalId}`,
  "RCS : Paris B 123 456 789", "APE : 5610A", "N° TVA : FR00123456789",
];
const payment = `virement bancaire.\nCoordonnées bancaires de ${name}\nIBAN: FR7612345987650123456789014\nCode BIC / SWIFT: SYNHFRPP\nCode banque: 12345 - Code guichet: 12345 - N° de compte: 12345678901 - Clé: 12`;
function fixture(afterLegal = false): { invoice: ExtractedInvoice; review: RoleReview } {
  const cue = `${contact} | Client Exemple`;
  const heading = ["Facture n° INV-42", "Réception pour Client Exemple"];
  const other = ["Lieu de réception : Salle Exemple | SIRET : 98765432100010", "Adresse : 8 rue du Port, 75002 Paris", "TVA FR00987654321"];
  const text = [...heading, ...(!afterLegal ? [cue] : []), ...other, ...legalRows, ...(afterLegal ? [cue] : []), "Description | Quantité", "Prestation synthétique | 1"].join("\n");
  const invoice = syntheticInvoice({ kind: "purchase_invoice", seller: { name: printed("Client Exemple"), taxId: null, address: null },
    buyer: { name: printed(name), taxId: null, address: null } });
  invoice.id = "outgoing-1"; invoice.documentId = "outgoing-document"; invoice.pages = [1, 2]; invoice.number = printed("INV-42", "Facture n° INV-42");
  invoice.sourceContext = { exclusivePages: [1, 2], nativePages: [{ page: 1, text }, { page: 2, text: payment }] };
  const support = [{ page: 1, text: legalRows.join("\n") }, { page: 1, text: name }, { page: 1, text: contact }];
  return { invoice, review: { invoiceId: invoice.id, pages: invoice.pages, decision: "issuer_established",
    issuer: { name: printed(name, name), address: printed(address, address), taxId: printed(legalId, `N° SIRET : ${legalId}`) },
    billedRecipient: null, issuerSupport: support, recipientSupport: [], paymentContext: { role: "issuer_receives", evidence: [{ page: 2, text: payment }] },
    contradictions: [], unresolvedReasons: [] } };
}
// Keep proposed citations literal when varying source facts; failures must be about proof, not accidental quote mismatch.
function replace(bundle: ReturnType<typeof fixture>, from: string, to: string) {
  return JSON.parse(JSON.stringify(bundle).replaceAll(from, to)) as ReturnType<typeof fixture>;
}
const merge = (bundle: ReturnType<typeof fixture>) => mergeProvenRole(bundle.invoice, bundle.review, identity);
function withheld(bundle: ReturnType<typeof fixture>) {
  const before = JSON.stringify(bundle);
  expect(merge(bundle)).toEqual(bundle.invoice);
  expect(JSON.stringify(bundle)).toBe(before);
}

describe("outgoing-only native contact proof", () => {
  it.each([false, true])("excludes a trusted issuer with independent legal cells/contact/remittance (contact after legal: %s)", after => {
    const bundle = fixture(after), before = JSON.stringify(bundle);
    const result = merge(bundle);
    expect(result.kind).toBe("sales_invoice");
    expect(result.seller.name?.value).toBe(name); expect(result.buyer.name).toBeNull();
    expect(result.priorPartyObservations).toEqual({ kind: bundle.invoice.kind, seller: bundle.invoice.seller, buyer: bundle.invoice.buyer });
    for (const field of ["lines", "totals", "charges", "issues", "sourceContext", "number", "date", "currency"] as const)
      expect(result[field]).toEqual(bundle.invoice[field]);
    expect(JSON.stringify(bundle)).toBe(before);
  });
  it("normalizes a complete explicit French phone prefix without using its email domain as identity", () => {
    const bundle = replace(fixture(), "/ 0123456789", "/ +33 1 23 45 67 89");
    expect(merge(bundle).kind).toBe("sales_invoice");
  });
  it("uses separately exact cells only while checking their complete parent rows", () => {
    const bundle = fixture();
    bundle.review.issuerSupport = [...[name, address, `N° SIRET : ${legalId}`, contact].map(text => ({ page: 1, text }))];
    expect(merge(bundle).kind).toBe("sales_invoice");
  });
  it.each([
    ["mismatched phone", "/ 0123456789", "/ 0123456788"],
    ["partial phone", "/ 0123456789", "/ 123456789"],
    ["long numeric token", "/ 0123456789", "/ 012345678900012"],
    ["two phones", "/ 0123456789", "/ 0123456789 / 0612345678"],
    ["phone from IBAN", "/ 0123456789", "/ IBAN FR7612345987650123456789014"],
    ["customer contact", "Votre contact", "Contact client"],
    ["shipping contact", "Votre contact", "Contact livraison"],
    ["missing complete address", address, "12 rue des Fleurs"],
    ["malformed legal identifier", legalId, "12345"],
    ["untrusted issuer", name, "Autre restaurant"],
    ["wrong column address", `${address} | bob@example.test`, `bob@example.test | ${address}`],
    ["extra adjacent business", "Mme Bob Exemple", "Société concurrente"],
    ["unmarked name in legal block", "RCS : Paris B 123 456 789", "Camille Autre"],
  ])("withholds %s", (_, from, to) => withheld(replace(fixture(), from!, to!)));
  it.each([
    "Téléphone client : 01 23 45 67 89", "Livraison :\n01 23 45 67 89", "Facture n° INV-43\nVotre contact : Bob / bob@example.test / 0123456789",
    "Autre cellule | Client : Restaurant synthétique", "Autre cellule | Fournisseur : Autre entreprise",
  ])("checks all original cells/phone occurrences: %s", extra => {
    const bundle = fixture(); bundle.invoice.sourceContext!.nativePages[0]!.text += `\n${extra}`; withheld(bundle);
  });
  it("does not count duplicated review evidence as independent phone occurrences", () => {
    const bundle = fixture(); bundle.review.issuerSupport.push(...bundle.review.issuerSupport);
    expect(merge(bundle).kind).toBe("sales_invoice");
  });
  it.each(["Client : Client Exemple", "Adresse de livraison : Client Exemple"])("rejects an invoice contact scoped under %s", heading => {
    const bundle = fixture(); bundle.invoice.sourceContext!.nativePages[0]!.text = bundle.invoice.sourceContext!.nativePages[0]!.text.replace(contact, `${heading}\n${contact}`); withheld(bundle);
  });
  it.each(["Compte du débiteur", "Mandat de prélèvement", "Encaissement par un factor", "Affacturage", "Bénéficiaire tiers", "Remboursement au client"])("retains payment qualification outside selected quote: %s", qualifier => {
    const bundle = fixture(); bundle.invoice.sourceContext!.nativePages[1]!.text += `\n${qualifier}`; withheld(bundle);
  });
  it("retains a payment qualification in an adjacent original cell", () => {
    const bundle = fixture(); bundle.invoice.sourceContext!.nativePages[1]!.text += " | Compte du débiteur"; withheld(bundle);
  });
  it.each(["buyer_debit", "refund", "third_party_collection", "unresolved", "absent"] as const)("requires independently consistent payment semantics %s", role => {
    const bundle = fixture(); bundle.review.paymentContext.role = role; withheld(bundle);
  });
  it("requires a full remittance quote, not a detached holder", () => {
    const bundle = fixture(); bundle.review.paymentContext.evidence = [{ page: 2, text: `Coordonnées bancaires de ${name}` }]; withheld(bundle);
  });
  it("does not accept a visually reconstructed legal-column quote", () => {
    const bundle = fixture(); bundle.review.issuerSupport[0]!.text = legalRows.map(row => row.split(" | ")[0]).join("\n"); withheld(bundle);
  });
  it("does not attach a foreign ID to a named legal block", () => {
    const bundle = fixture(); bundle.review.issuer!.taxId = printed("98765432100010", "SIRET : 98765432100010"); withheld(bundle);
  });
  it("does not allow the phone path to establish an untrusted purchase issuer", () => {
    const bundle = replace(fixture(), name, "Fournisseur synthétique");
    bundle.review.decision = "roles_established";
    bundle.review.billedRecipient = { name: printed(name), taxId: null, address: printed(address) };
    withheld(bundle);
  });
  it.each(["missing native", "shared page", "review conflict", "review uncertainty"])("retains %s", kind => {
    const bundle = fixture();
    if (kind === "missing native") bundle.invoice.sourceContext!.nativePages.pop();
    if (kind === "shared page") bundle.invoice.sourceContext!.exclusivePages.pop();
    if (kind === "review conflict") bundle.review.contradictions = [{ page: 1, text: name }];
    if (kind === "review uncertainty") bundle.review.unresolvedReasons = ["ambiguous contact"];
    withheld(bundle);
  });
});

describe("outgoing proof exact evidence and legal ownership", () => {
  it.each(["name", "address", "taxId"] as const)("retains every nonliteral %s evidence quote", field => {
    const bundle = fixture(); bundle.review.issuer![field]!.evidence.push({ page: 1, text: "Not printed anywhere" }); withheld(bundle);
  });
  it.each(["name", "address", "taxId"] as const)("retains every cross-page %s evidence quote", field => {
    const bundle = fixture(); bundle.review.issuer![field]!.evidence.push({ page: 3, text: bundle.review.issuer![field]!.value }); withheld(bundle);
  });
  it.each(["N° SIRET : 12345678900013", "N° TVA : FR01123456789"])("withholds incompatible same-kind complete ID: %s", extra => {
    const bundle = fixture(); bundle.invoice.sourceContext!.nativePages[0]!.text = bundle.invoice.sourceContext!.nativePages[0]!.text.replace("Description |", `${extra}\nDescription |`); withheld(bundle);
  });
  it("does not consume native provenance from unowned pages", () => {
    const bundle = fixture(); bundle.invoice.sourceContext!.nativePages.push({ page: 3, text: "Annexe non assignée" }); withheld(bundle);
  });
  it("retains duplicate source-page ambiguity", () => {
    const bundle = fixture(); bundle.invoice.sourceContext!.nativePages.push({ page: 1, text: "Second contenu ambigu pour la même page" }); withheld(bundle);
  });
  it("does not mistake another explicitly billed customer for an invoice number", () => {
    const bundle = fixture(); bundle.invoice.sourceContext!.nativePages[0]!.text += "\nFacturé à : Client Exemple";
    expect(merge(bundle).kind).toBe("sales_invoice");
  });
});

it.each(["Client :", "Buyer :", "Adresse de livraison :"])("retains a split recipient scope before the proposed legal block: %s", heading => {
  const bundle = fixture(); bundle.invoice.sourceContext!.nativePages[0]!.text = bundle.invoice.sourceContext!.nativePages[0]!.text.replace(`${name} |`, `${heading}\n${name} |`); withheld(bundle);
});
it("withholds a second unlabelled proposed-issuer block instead of choosing the convenient one", () => {
  const bundle = fixture(); bundle.invoice.sourceContext!.nativePages[0]!.text += `\n${name}\n${address}\nSIRET 98765432100010`; withheld(bundle);
});


describe("outgoing contact scope and registry consistency", () => {
  it.each(["Contact client :", "Contact livraison :", "Attention :", "À l’attention de :", "Contact :", "Customer contact :", "Shipping contact :", "Contact du client :", "Contact de livraison :", "À l’attention du client :"])("retains a separate same-column contact scope: %s", heading => {
    for (const afterLegal of [false, true]) {
      const bundle = fixture(afterLegal);
      bundle.invoice.sourceContext!.nativePages[0]!.text = bundle.invoice.sourceContext!.nativePages[0]!.text.replace(contact, `${heading}\n${contact}`);
      withheld(bundle);
    }
  });
  it("does not assign another column's contact heading to the invoice cue", () => {
    const bundle = fixture();
    bundle.invoice.sourceContext!.nativePages[0]!.text = bundle.invoice.sourceContext!.nativePages[0]!.text.replace(contact, ` | Contact client :\n${contact}`);
    expect(merge(bundle).kind).toBe("sales_invoice");
  });
  it.each([
    "RCS : Paris B 987 654 321", "RCS : Paris B 123 456 7890", "RCS : Paris B 123 456 78",
    "RCS : Paris B 123 456 789 Camille Autre", "RCS : Paris B 123 456 789 987 654 321",
  ])("withholds conflicting or unsupported whole registry fields: %s", row => {
    withheld(replace(fixture(), "RCS : Paris B 123 456 789", row));
  });
  it.each(["RCS : Ville-sur-Rive B 123 456 789", "RCS : Paris 123456789"])("retains a complete consistent registry: %s", row => {
    expect(merge(replace(fixture(), "RCS : Paris B 123 456 789", row)).kind).toBe("sales_invoice");
  });
});


describe("server-native outgoing candidate enumeration", () => {
  it.each([false, true])("builds all proof legs from untouched literal source (after legal: %s)", after => {
    const { invoice } = fixture(after), before = JSON.stringify(invoice);
    const candidate = nativeOutgoingRoleCandidate(invoice, identity);
    expect(candidate).not.toBeNull();
    const result = mergeProvenRole(invoice, candidate!, identity);
    expect(result.kind).toBe("sales_invoice");
    expect(result.seller.name?.value).toBe(name);
    expect(result.buyer.name).toBeNull();
    expect(result.lines).toEqual(invoice.lines);
    expect(result.issues).toEqual(invoice.issues);
    expect(result.priorPartyObservations).toEqual({ kind: invoice.kind, seller: invoice.seller, buyer: invoice.buyer });
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    ["missing contact", contact, "Autre champ"],
    ["scoped contact", contact, `Contact client :\n${contact}`],
    ["shipping contact", contact, `Contact livraison :\n${contact}`],
    ["attention contact", contact, `Attention :\n${contact}`],
    ["registry contradiction", "RCS : Paris B 123 456 789", "RCS : Paris B 987 654 321"],
    ["missing address", address, "12 rue des Fleurs"],
    ["wrong address column", `${address} | bob@example.test`, `bob@example.test | ${address}`],
    ["third party legal cell", "Mme Bob Exemple", "Société Autre"],
    ["partial phone", "/ 0123456789", "/ 123456789"],
    ["missing remittance", "virement bancaire.", "Mode indéterminé"],
    ["qualified remittance", "virement bancaire.", "virement bancaire.\nCompte du débiteur"],
    ["untrusted name", name, "Fournisseur indépendant"],
  ])("does not manufacture source proof for %s", (_, from, to) => {
    const { invoice } = fixture();
    for (const page of invoice.sourceContext!.nativePages) page.text = page.text.replaceAll(from!, to!);
    const before = JSON.stringify(invoice);
    expect(nativeOutgoingRoleCandidate(invoice, identity)).toBeNull();
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["missing", "shared", "duplicate"])("refuses %s native page ownership", mode => {
    const { invoice } = fixture();
    if (mode === "missing") invoice.sourceContext!.nativePages.pop();
    if (mode === "shared") invoice.sourceContext!.exclusivePages.pop();
    if (mode === "duplicate") invoice.sourceContext!.nativePages.push(invoice.sourceContext!.nativePages[0]!);
    expect(nativeOutgoingRoleCandidate(invoice, identity)).toBeNull();
  });
  it("does not choose one of several configured native names", () => {
    const { invoice } = fixture();
    invoice.sourceContext!.nativePages[0]!.text += "\nAutre restaurant configuré";
    expect(nativeOutgoingRoleCandidate(invoice, { ...identity, buyerNames: [...identity.buyerNames, "Autre restaurant configuré"] })).toBeNull();
  });
  it("does not let an explicit legacy issuer cue bypass a missing phone leg", () => {
    const { invoice } = fixture();
    invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace(contact, `Fournisseur : ${name}`);
    expect(nativeOutgoingRoleCandidate(invoice, identity)).toBeNull();
  });
});


describe("native candidate complete proof boundaries", () => {
  it.each([
    ["malformed primary ID", "N° SIRET : 12345678900012", "N° SIRET : 12345"],
    ["foreign primary ID", "N° SIRET : 12345678900012", "N° SIRET : 98765432100010"],
    ["foreign VAT", "N° TVA : FR00123456789", "N° TVA : FR00987654321"],
    ["extra primary-ID name", "N° SIRET : 12345678900012", "N° SIRET : 12345678900012 Camille Autre"],
    ["third phone occurrence", "Description |", "Téléphone : 01 23 45 67 89\nDescription |"],
    ["competing billing cell", "Description |", `Autre champ | Client : ${name}\nDescription |`],
    ["competing issuer cell", "Description |", "Autre champ | Fournisseur : Autre entreprise\nDescription |"],
    ["competing invoice cell", "Description |", "Autre champ | Facture n° OTHER\nDescription |"],
    ["competing credit cell", "Description |", "Autre champ | Avoir n° OTHER\nDescription |"],
    ["second identical issuer", "Description |", `${name}\nDescription |`],
  ])("retains %s", (_, from, to) => {
    const { invoice } = fixture();
    for (const page of invoice.sourceContext!.nativePages) page.text = page.text.replaceAll(from!, to!);
    expect(nativeOutgoingRoleCandidate(invoice, identity)).toBeNull();
  });
  it("does not treat a registry-only block as primary identity", () => {
    const { invoice } = fixture();
    invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.split("\n").filter(row => !/^N° (SIRET|TVA)/.test(row)).join("\n");
    expect(nativeOutgoingRoleCandidate(invoice, identity)).toBeNull();
  });
  it("preserves the printed spaced primary ID in its source evidence", () => {
    const { invoice } = fixture();
    invoice.sourceContext!.nativePages[0]!.text = invoice.sourceContext!.nativePages[0]!.text.replace("N° SIRET : 12345678900012", "N° SIRET : 123 456 789 00012");
    const candidate = nativeOutgoingRoleCandidate(invoice, identity);
    expect(candidate?.issuer?.taxId?.value).toBe("123 456 789 00012");
    expect(candidate?.issuer?.taxId?.evidence).toEqual([{ page: 1, text: "N° SIRET : 123 456 789 00012" }]);
  });
});

it.each(["Avoir n° CR-1", "Devis n° Q-1", "Bon de livraison n° BL-1"])("retains a later competing native frame cell: %s", frame => {
  const { invoice } = fixture();
  invoice.sourceContext!.nativePages[0]!.text += `\nAutre cellule | ${frame}`;
  expect(nativeOutgoingRoleCandidate(invoice, identity)).toBeNull();
});
