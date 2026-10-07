import { describe, expect, it } from "vitest";
import { matchesBuyerName } from "./buyer-name";
import { printed, syntheticInvoice } from "./test-fixtures/mercurial";
import { assessInvoice } from "./pricing/assessment";
import { matchesTrustedParty, sourceRoleConflicts } from "./extraction/source-role";

const identity = { buyerNames: ["Le Petit Saint Thomas"], buyerTaxIds: [] };
const party = (name: string, taxId: string | null = null) => ({
  name: printed(name, `Facturé à : ${name}`),
  taxId: taxId === null ? null : printed(taxId),
  address: null,
});

describe("configured buyer-name recognition", () => {
  it.each([
    "Le Petit Saint Thomas",
    "SARL LE PETIT ST THOMAS",
    "FAMILLE EXEMPLE / CAMILLE ET LE PETIT ST THOMAS",
    "SARL LE PETIT SAINT THOMAS / CAMILLE EXEMPLE",
    "famille.stock — St. Thomas",
    "famille.stock — St.Thomas",
    "Restaurant Saint-Thomas",
    "RESTAURANT saint–THOMAS",
    "  sT .   tHoMaS  ",
  ])("recognizes the configured St Thomas identity in the full name %s", (name) => {
    expect(matchesBuyerName(name, identity.buyerNames)).toBe(true);
  });

  it.each(["St Thomas", "Saint-Thomas", "SARL Le Petit St. Thomas"])(
    "enables that phrase only from a configured alias %s", (alias) => {
      expect(matchesBuyerName("FAMILLE EXEMPLE / SAINT THOMAS", [alias])).toBe(true);
    },
  );

  it.each([
    "Le Petit St Thomasine",
    "SAINT THOMASIAN / CAMILLE EXEMPLE",
    "Family Thomas",
    "Restaurant Sainte Thomas",
    "Restaurant Christ Thomas",
    "FAMILY GAST THOMAS",
    "SAINT / THOMAS",
  ])("does not recognize unrelated or partial names %s", (name) => {
    expect(matchesBuyerName(name, identity.buyerNames)).toBe(false);
  });

  it.each([
    { aliases: [] },
    { aliases: ["Restaurant synthétique"] },
    { aliases: ["Le Petit St Thomasine"] },
  ])(
    "does not enable the St Thomas phrase for unrelated configuration $aliases", ({ aliases }) => {
      expect(matchesBuyerName("Le Petit Saint Thomas", aliases)).toBe(false);
    },
  );

  it("keeps exact configured aliases without broad matching for other identities", () => {
    expect(matchesBuyerName("  RESTAURANT   synthétique ", ["Restaurant synthétique"])).toBe(true);
    expect(matchesBuyerName("FAMILLE EXEMPLE / Restaurant synthétique", ["Restaurant synthétique"])).toBe(false);
  });

  it.each([null, undefined, "", "   "])("does not infer a missing name %j", (name) => {
    expect(matchesBuyerName(name, identity.buyerNames)).toBe(false);
  });
});

describe("recipient matching keeps tax and source-role gates", () => {
  const fullName = "FAMILLE EXEMPLE / CAMILLE ET LE PETIT ST THOMAS";

  it("shares full-name recognition between extraction roles and assessment", () => {
    const buyer = party(fullName);
    expect(matchesTrustedParty(buyer, identity)).toBe(true);
    expect(assessInvoice(syntheticInvoice({ buyer }), identity).reasons)
      .not.toContain("buyer_identity_unestablished");
  });

  it("does not rescue a contradictory tax identity with the St Thomas phrase", () => {
    const buyer = party(fullName, "FR 99 999");
    const configured = { ...identity, buyerTaxIds: ["FR 12 345"] };
    expect(matchesTrustedParty(buyer, configured)).toBe(false);
    expect(assessInvoice(syntheticInvoice({ buyer }), configured).reasons)
      .toContain("buyer_identity_unestablished");
  });

  it("keeps a matching configured tax identity authoritative", () => {
    expect(matchesTrustedParty(party("Printed legal name", "FR 12 345"), {
      ...identity, buyerTaxIds: ["FR12345"],
    })).toBe(true);
  });

  it("keeps the restaurant excluded when it is the seller", () => {
    const seller = { ...party(fullName), name: printed(fullName, `Émetteur : ${fullName}`) };
    expect(assessInvoice(syntheticInvoice({ seller }), identity)).toMatchObject({
      status: "excluded", reasons: ["restaurant_is_seller"],
    });
  });

  it("does not reinterpret the recognized recipient's sales claim as a purchase", () => {
    const invoice = syntheticInvoice({ kind: "sales_invoice", buyer: party(fullName) });
    expect(sourceRoleConflicts(invoice, identity).map((conflict) => conflict.code)).toContain("sales_role");
    expect(assessInvoice(invoice, identity).status).toBe("indeterminate");
  });

  it("keeps a contradictory seller label blocking the recognized name", () => {
    const buyer = { ...party(fullName), name: printed(fullName, `Fournisseur : ${fullName}`) };
    const invoice = syntheticInvoice({ buyer });
    expect(sourceRoleConflicts(invoice, identity).map((conflict) => conflict.code)).toContain("party_role");
    expect(assessInvoice(invoice, identity).status).toBe("indeterminate");
  });
});
