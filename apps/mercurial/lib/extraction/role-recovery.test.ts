import { describe, expect, it } from "vitest";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import type { ExtractedInvoice } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { mergeProvenRole, parseRoleResponse } from "./role-recovery";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const native = `Facture n° INV-42\nÉmetteur : Restaurant synthétique\n12 rue des Fleurs, 75001 Paris\nSIRET 12345678900012\nFacturé à : Client synthétique\n8 rue du Port, 75002 Paris\nRèglement par virement bancaire\nBénéficiaire : Restaurant synthétique`;
const quote = (text: string) => [{ page: 1, text }];
const party = (name: string, block: string, address: string) => ({
  name: printed(name, block), taxId: null, address: printed(address, block),
});
const issuerBlock = `Émetteur : Restaurant synthétique\n12 rue des Fleurs, 75001 Paris\nSIRET 12345678900012`;
const buyerBlock = `Facturé à : Client synthétique\n8 rue du Port, 75002 Paris`;
function original(text = native): ExtractedInvoice {
  const base = syntheticInvoice({ kind: "purchase_invoice" });
  return { ...base, id: "i1", documentId: "d1", pages: [1], number: printed("INV-42", "Facture n° INV-42"),
    seller: party("Client synthétique", buyerBlock, "8 rue du Port, 75002 Paris"),
    buyer: party("Restaurant synthétique", issuerBlock, "12 rue des Fleurs, 75001 Paris"),
    sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text }] },
  };
}
function response(overrides: Record<string, unknown> = {}) {
  return { documentId: "d1", complete: true, reviews: [{ invoiceId: "i1", pages: [1], decision: "roles_established",
    issuer: party("Restaurant synthétique", issuerBlock, "12 rue des Fleurs, 75001 Paris"),
    billedRecipient: party("Client synthétique", buyerBlock, "8 rue du Port, 75002 Paris"),
    issuerSupport: quote(issuerBlock), recipientSupport: quote(buyerBlock),
    paymentContext: { role: "issuer_receives", evidence: quote("Règlement par virement bancaire\nBénéficiaire : Restaurant synthétique") },
    contradictions: [], unresolvedReasons: [], ...overrides }] };
}

describe("bounded source-role proof", () => {
  it("rejects extra fields and changed invoice/page identities", () => {
    expect(parseRoleResponse({ ...response(), answer: "sales" }, original())).toBeNull();
    expect(parseRoleResponse(response({ invoiceId: "other" }), original())).toBeNull();
    expect(parseRoleResponse(response({ pages: [2] }), original())).toBeNull();
  });
  it("requires exact native source and ignores model support categories", () => {
    expect(mergeProvenRole(original(), parseRoleResponse(response({ issuerSupport: quote("Émetteur : Restaurant synthétique\nSIRET 12345678900012") }), original())!, identity)).toEqual(original());
    expect(mergeProvenRole(original(), parseRoleResponse(response(), original())!, identity).seller.name?.value).toBe("Restaurant synthétique");
  });
  it("keeps all financial and provider observations and audits prior parties", () => {
    const before = original();
    const role = parseRoleResponse(response(), before)!;
    const after = mergeProvenRole(before, role, identity);
    expect(after.kind).toBe("sales_invoice");
    expect(after.priorPartyObservations).toEqual({ kind: before.kind, seller: before.seller, buyer: before.buyer });
    for (const field of ["lines", "charges", "totals", "issues", "sourceContext", "number", "date", "currency"] as const)
      expect(after[field]).toEqual(before[field]);
  });
  it("rejects a bank-holder-only issuer and a second invoice heading", () => {
    const bank = response({ issuerSupport: quote("Bénéficiaire : Restaurant synthétique") });
    expect(mergeProvenRole(original(), parseRoleResponse(bank, original())!, identity)).toEqual(original());
    const second = original(`${native}\nFacture n° INV-43`);
    expect(mergeProvenRole(second, parseRoleResponse(response(), second)!, identity)).toEqual(second);
    const credit = original(`Avoir n° AV-1\n${native}`);
    expect(mergeProvenRole(credit, parseRoleResponse(response(), credit)!, identity)).toEqual(credit);
  });
  it("can exclude a proven restaurant issuer when the customer is unreadable", () => {
    const before = original();
    const role = parseRoleResponse(response({ decision: "issuer_established", billedRecipient: null, recipientSupport: [] }), before)!;
    const after = mergeProvenRole(before, role, identity);
    expect(after.kind).toBe("sales_invoice");
    expect(after.buyer.name).toBeNull();
  });
  it("admits a supplier purchase only with the complete trusted billing block", () => {
    const supplier = "Émetteur : Fournisseur synthétique\n3 rue du Marché, 75003 Paris\nSIRET 98765432100010";
    const billed = "Facturé à : Restaurant synthétique\n12 rue des Fleurs, 75001 Paris";
    const text = `Facture n° INV-42\n${supplier}\n${billed}\nRèglement par virement bancaire\nBénéficiaire : Fournisseur synthétique`;
    const before = { ...original(text), kind: "sales_invoice" as const };
    const proposed = response({ issuer: party("Fournisseur synthétique", supplier, "3 rue du Marché, 75003 Paris"),
      billedRecipient: party("Restaurant synthétique", billed, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: quote(supplier), recipientSupport: quote(billed),
      paymentContext: { role: "issuer_receives", evidence: quote("Règlement par virement bancaire\nBénéficiaire : Fournisseur synthétique") } });
    const after = mergeProvenRole(before, parseRoleResponse(proposed, before)!, identity);
    expect(after.kind).toBe("purchase_invoice");
    expect(after.buyer.name?.value).toBe("Restaurant synthétique");
    const incomplete = response({ ...proposed.reviews[0], billedRecipient: party("Restaurant synthétique", "Facturé à : Restaurant synthétique", "12 rue des Fleurs, 75001 Paris"),
      recipientSupport: quote("Facturé à : Restaurant synthétique") });
    expect(mergeProvenRole(before, parseRoleResponse(incomplete, before)!, identity)).toEqual(before);
  });
  it("rejects a second complete native bill-to even when the initial buyer is null or wrong", () => {
    const supplier = "Émetteur : Fournisseur synthétique\n3 rue du Marché, 75003 Paris\nSIRET 98765432100010";
    const billed = "Facturé à : Restaurant synthétique\n12 rue des Fleurs, 75001 Paris";
    const foreign = "Facturé à : Société différente\n8 rue du Port, 75002 Paris";
    const payment = "Règlement par virement bancaire\nBénéficiaire : Fournisseur synthétique";
    const text = `Facture n° INV-42\nCustomer : Ancien candidat\n${supplier}\n${billed}\n${foreign}\n${payment}`;
    const base = { ...original(text), seller: { name: printed("Ancien candidat", "Customer : Ancien candidat"), taxId: null, address: null },
      buyer: { name: null, taxId: null, address: null } };
    const proposed = response({ issuer: party("Fournisseur synthétique", supplier, "3 rue du Marché, 75003 Paris"),
      billedRecipient: party("Restaurant synthétique", billed, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: quote(supplier), recipientSupport: quote(billed),
      paymentContext: { role: "issuer_receives", evidence: quote(payment) } });
    for (const before of [base, { ...base, buyer: party("Société différente", foreign, "8 rue du Port, 75002 Paris") }]) {
      const after = mergeProvenRole(before, parseRoleResponse(proposed, before)!, identity);
      expect(after).toEqual(before);
      expect(assessInvoice(after, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
    }
    const shipping = { ...base, sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text: text.replace(foreign, "Livraison : Société différente\n8 rue du Port, 75002 Paris") }] } };
    expect(mergeProvenRole(shipping, parseRoleResponse(proposed, shipping)!, identity).kind).toBe("purchase_invoice");
  });
  it("rejects an extra recipient name appended to the native address row", () => {
    const supplier = "Émetteur : Fournisseur synthétique\n3 rue du Marché, 75003 Paris\nSIRET 98765432100010";
    const billed = "Facturé à : Restaurant synthétique\n12 rue des Fleurs, 75001 Paris / Société différente";
    const text = `Facture n° INV-42\nCustomer : Ancien candidat\n${supplier}\n${billed}`;
    const before = { ...original(text), seller: { name: printed("Ancien candidat", "Customer : Ancien candidat"), taxId: null, address: null },
      buyer: { name: null, taxId: null, address: null } };
    const proposed = response({ issuer: party("Fournisseur synthétique", supplier, "3 rue du Marché, 75003 Paris"),
      billedRecipient: party("Restaurant synthétique", billed, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: quote(supplier), recipientSupport: quote(billed), paymentContext: { role: "absent", evidence: [] } });
    expect(mergeProvenRole(before, parseRoleResponse(proposed, before)!, identity)).toEqual(before);
  });
  it("rejects shared, missing, altered and cross-page source observations", () => {
    const before = original();
    const altered = response({ issuerSupport: quote(issuerBlock.replace("Fleurs", "Bleues")) });
    expect(mergeProvenRole(before, parseRoleResponse(altered, before)!, identity)).toEqual(before);
    const recased = response({ issuerSupport: quote(issuerBlock.replace("Restaurant", "RESTAURANT")) });
    expect(mergeProvenRole(before, parseRoleResponse(recased, before)!, identity)).toEqual(before);
    const shared = { ...before, sourceContext: { exclusivePages: [], nativePages: before.sourceContext!.nativePages } };
    expect(mergeProvenRole(shared, parseRoleResponse(response(), shared)!, identity)).toEqual(shared);
    const wrongPage = response({ issuerSupport: [{ page: 2, text: issuerBlock }] });
    expect(mergeProvenRole(before, parseRoleResponse(wrongPage, before)!, identity)).toEqual(before);
  });
  it("does not treat delivery/customer contact as a complete billed recipient", () => {
    const text = native.replace("Facturé à : Client synthétique", "Livraison : Client synthétique");
    const before = original(text);
    const proposed = response({ billedRecipient: party("Client synthétique", "Livraison : Client synthétique\n8 rue du Port, 75002 Paris", "8 rue du Port, 75002 Paris"),
      recipientSupport: quote("Livraison : Client synthétique\n8 rue du Port, 75002 Paris") });
    const after = mergeProvenRole(before, parseRoleResponse(proposed, before)!, identity);
    expect(after.kind).toBe("sales_invoice");
    expect(after.buyer.name).toBeNull();
  });
  it("rejects a second explicit issuer even when the model omits it", () => {
    const before = original(`${native}\nFournisseur : Autre société`);
    expect(mergeProvenRole(before, parseRoleResponse(response(), before)!, identity)).toEqual(before);
  });
  it("does not treat a trusted name prefix as the complete printed issuer", () => {
    const sourceText = native.replaceAll("Restaurant synthétique", "Restaurant synthétique Services");
    const before = original(sourceText);
    const partial = response({ issuer: party("Restaurant synthétique", issuerBlock.replaceAll("Restaurant synthétique", "Restaurant synthétique Services"), "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: quote(issuerBlock.replaceAll("Restaurant synthétique", "Restaurant synthétique Services")),
      paymentContext: { role: "issuer_receives", evidence: quote("Règlement par virement bancaire\nBénéficiaire : Restaurant synthétique Services") } });
    expect(mergeProvenRole(before, parseRoleResponse(partial, before)!, identity)).toEqual(before);
  });
  it("requires an unlabelled legal block plus a separate issuing cue", () => {
    const legal = "Restaurant synthétique\n12 rue des Fleurs, 75001 Paris\nSIRET 12345678900012";
    const cue = "Service fourni par Restaurant synthétique";
    const text = native.replace(issuerBlock, `${legal}\n${cue}`);
    const before = original(text);
    const proposed = response({ issuer: party("Restaurant synthétique", legal, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: [...quote(legal), ...quote(cue)] });
    expect(mergeProvenRole(before, parseRoleResponse(proposed, before)!, identity).kind).toBe("sales_invoice");
    const repeated = response({ issuer: party("Restaurant synthétique", legal, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: [...quote(legal), ...quote(legal)] });
    expect(mergeProvenRole(before, parseRoleResponse(repeated, before)!, identity)).toEqual(before);
  });
  it("does not use a payment quote that conceals an attached qualification", () => {
    const text = `${native}\nEncaissement par un factor`;
    const before = original(text);
    expect(mergeProvenRole(before, parseRoleResponse(response(), before)!, identity)).toEqual(before);
    const preceding = original(native.replace("Règlement par virement bancaire", "Règlement par virement bancaire\nEncaissement par un factor"));
    const falseInstruction = response({ paymentContext: { role: "issuer_receives",
      evidence: quote("Règlement par virement bancaire\nEncaissement par un factor\nBénéficiaire : Restaurant synthétique") } });
    expect(mergeProvenRole(preceding, parseRoleResponse(falseInstruction, preceding)!, identity)).toEqual(preceding);
    const unrelated = original(`${native}\n\nConditions générales : en cas de remboursement, contacter le service client.`);
    expect(mergeProvenRole(unrelated, parseRoleResponse(response(), unrelated)!, identity).kind).toBe("sales_invoice");
  });
  it("resolves a buyer-payee contradiction only with the full evidenced instruction", () => {
    const before = { ...original(), evidence: quote("Règlement par virement bancaire\nBénéficiaire : Restaurant synthétique") };
    const proven = mergeProvenRole(before, parseRoleResponse(response(), before)!, identity);
    expect(proven.kind).toBe("sales_invoice");
    const detached = response({ paymentContext: { role: "issuer_receives", evidence: quote("Bénéficiaire : Restaurant synthétique") } });
    expect(mergeProvenRole(before, parseRoleResponse(detached, before)!, identity)).toEqual(before);
  });
  it("rejects an unrelated business hidden in an unlabelled issuing-cue quote", () => {
    const legal = "Restaurant synthétique\n12 rue des Fleurs, 75001 Paris\nSIRET 12345678900012";
    const cue = "Prestataire : Entreprise différente. Contact : Restaurant synthétique";
    const before = original(native.replace(issuerBlock, `${legal}\n${cue}`));
    const proposed = response({ issuer: party("Restaurant synthétique", legal, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: [...quote(legal), ...quote(cue)] });
    expect(mergeProvenRole(before, parseRoleResponse(proposed, before)!, identity)).toEqual(before);
  });
  it("uses a distinct business billing contact only with a unique domain and issuer remittance", () => {
    const legal = "Restaurant synthétique\n12 rue des Fleurs, 75001 Paris\nSIRET 12345678900012\ncontact@restaurant-example.fr";
    const contact = "Service facturation : bureau@restaurant-example.fr";
    const text = native.replace(issuerBlock, `${legal}\n${contact}`);
    const before = original(text);
    const proposed = response({ issuer: party("Restaurant synthétique", legal, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: [...quote(legal), ...quote(contact)] });
    expect(mergeProvenRole(before, parseRoleResponse(proposed, before)!, identity).kind).toBe("sales_invoice");
    const generic = original(text.replaceAll("restaurant-example.fr", "gmail.com"));
    const genericRole = response({ issuer: party("Restaurant synthétique", legal.replaceAll("restaurant-example.fr", "gmail.com"), "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: [...quote(legal.replaceAll("restaurant-example.fr", "gmail.com")), ...quote(contact.replaceAll("restaurant-example.fr", "gmail.com"))] });
    expect(mergeProvenRole(generic, parseRoleResponse(genericRole, generic)!, identity)).toEqual(generic);
    const unbound = original(text.replaceAll("restaurant-example.fr", "unrelated-example.fr"));
    const unboundRole = response({ issuer: party("Restaurant synthétique", legal.replaceAll("restaurant-example.fr", "unrelated-example.fr"), "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: [...quote(legal.replaceAll("restaurant-example.fr", "unrelated-example.fr")), ...quote(contact.replaceAll("restaurant-example.fr", "unrelated-example.fr"))] });
    expect(mergeProvenRole(unbound, parseRoleResponse(unboundRole, unbound)!, identity)).toEqual(unbound);
    const shared = original(`${text}\nContact client : client@restaurant-example.fr`);
    expect(mergeProvenRole(shared, parseRoleResponse(proposed, shared)!, identity)).toEqual(shared);
    const scoped = original(native.replace(issuerBlock, `${legal}\nFacturé à : Client synthétique\n${contact}`));
    expect(mergeProvenRole(scoped, parseRoleResponse(proposed, scoped)!, identity)).toEqual(scoped);
    const noRemittance = response({ ...proposed.reviews[0], paymentContext: { role: "absent", evidence: [] } });
    expect(mergeProvenRole(before, parseRoleResponse(noRemittance, before)!, identity)).toEqual(before);
  });
  it("can corroborate a disjoint invoice contact only with the same unique domain and phone", () => {
    const legal = "Restaurant synthétique\n12 rue des Fleurs, 75001 Paris\nSIRET 12345678900012\ncontact@restaurant-example.fr\nTél : +33 1 23 45 67 89";
    const contact = "Votre contact : Alice\nalice@restaurant-example.fr\nTéléphone : +33 1 23 45 67 89";
    const text = native.replace(issuerBlock, `${legal}\n${contact}`);
    const before = original(text);
    const proposed = response({ issuer: party("Restaurant synthétique", legal, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: [...quote(legal), ...quote(contact)] });
    expect(mergeProvenRole(before, parseRoleResponse(proposed, before)!, identity).kind).toBe("sales_invoice");
    const changed = original(text.replace("Téléphone : +33 1 23 45 67 89", "Téléphone : +33 1 23 45 67 90"));
    const mismatch = response({ issuer: party("Restaurant synthétique", legal, "12 rue des Fleurs, 75001 Paris"),
      issuerSupport: [...quote(legal), ...quote(contact.replace("67 89", "67 90"))] });
    expect(mergeProvenRole(changed, parseRoleResponse(mismatch, changed)!, identity)).toEqual(changed);
    const reused = original(`${text}\nTéléphone client : +33 1 23 45 67 89`);
    expect(mergeProvenRole(reused, parseRoleResponse(proposed, reused)!, identity)).toEqual(reused);
  });
});

it.each(["Client : Restaurant synthétique", "Fournisseur : Autre société"])("retains an explicit role conflict in another native cell: %s", conflict => {
  const before = original(`${native}\nAutre cellule | ${conflict}`);
  expect(mergeProvenRole(before, parseRoleResponse(response(), before)!, identity)).toEqual(before);
});
