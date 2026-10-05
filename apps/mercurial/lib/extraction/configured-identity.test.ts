import { describe, expect, it } from "vitest";
import { ExtractionError } from "./errors";
import { configuredAssessmentIdentity } from "./identity";

const postalRecord = {
  version: "official-record-2026-09-01",
  sourceUrl: "https://example.org/official-record",
  buyerNames: ["Restaurant Exemple"],
  addressLines: ["1 rue Exemple", "00000 Ville Exemple"],
  countryNames: ["France"],
};

describe("configured assessment identity", () => {
  it("loads a versioned postal record beside the approved names and tax IDs", () => {
    expect(configuredAssessmentIdentity({
      MERCURIAL_BUYER_NAMES: " Restaurant Exemple | Autre alias approuvé ",
      MERCURIAL_BUYER_TAX_IDS: " TAX-1 | TAX-2 ",
      MERCURIAL_BUYER_POSTAL_IDENTITIES: JSON.stringify([postalRecord]),
    })).toEqual({
      buyerNames: ["Restaurant Exemple", "Autre alias approuvé", "Le Petit Saint Thomas", "SARL Le Petit Saint Thomas"],
      buyerTaxIds: ["TAX-1", "TAX-2"],
      buyerPostalIdentities: [postalRecord],
    });
  });

  it.each([undefined, "", "  "])("preserves the previous identity shape without a postal setting (%j)", setting => {
    expect(configuredAssessmentIdentity({
      MERCURIAL_BUYER_NAMES: " Alias exemple | ",
      MERCURIAL_BUYER_TAX_IDS: " ID-1 | ",
      MERCURIAL_BUYER_POSTAL_IDENTITIES: setting,
    })).toEqual({
      buyerNames: ["Alias exemple", "Le Petit Saint Thomas", "SARL Le Petit Saint Thomas"],
      buyerTaxIds: ["ID-1"],
    });
  });

  it.each([
    ["invalid JSON", "{"],
    ["wrong top-level shape", JSON.stringify(postalRecord)],
    ["unapproved alias", JSON.stringify([{ ...postalRecord, buyerNames: ["Unapproved Buyer"] }])],
    ["unknown record field", JSON.stringify([{ ...postalRecord, privateNote: "SENSITIVE_MARKER" }])],
    ["invalid second record", JSON.stringify([postalRecord, { ...postalRecord, sourceUrl: "http://example.org/invalid" }])],
    ["oversized setting", " ".repeat(65_537)],
  ])("suspends the whole postal configuration on %s without revealing its content", (_case, setting) => {
    let thrown: unknown;
    try {
      configuredAssessmentIdentity({
        MERCURIAL_BUYER_NAMES: "Restaurant Exemple",
        MERCURIAL_BUYER_TAX_IDS: "",
        MERCURIAL_BUYER_POSTAL_IDENTITIES: setting,
      });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ExtractionError);
    expect(thrown).toMatchObject({ code: "suspended", retry: "suspended" });
    expect(String((thrown as Error).message)).toBe("Buyer postal identity configuration is invalid");
    expect(String(thrown)).not.toContain("SENSITIVE_MARKER");
  });
});
