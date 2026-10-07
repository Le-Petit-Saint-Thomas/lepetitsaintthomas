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
  it("maps confirmed abbreviated restaurant names to their own approved postal record", () => {
    const restaurantRecord = { ...postalRecord, buyerNames: ["LE PETIT SAINT THOMAS", "SARL LE PETIT SAINT THOMAS"] };
    const result = configuredAssessmentIdentity({
      MERCURIAL_BUYER_POSTAL_IDENTITIES: JSON.stringify([restaurantRecord]),
    });
    expect(result.buyerNames).toContain("Le Petit St Thomas");
    expect(result.buyerNames).toContain("SARL Le Petit St Thomas");
    expect(result.buyerPostalIdentities?.[0]?.buyerNames).toEqual([
      "LE PETIT SAINT THOMAS", "SARL LE PETIT SAINT THOMAS", "Le Petit St Thomas", "SARL Le Petit St Thomas",
    ]);
    expect(result.buyerPostalIdentities?.[0]?.addressLines).toEqual(postalRecord.addressLines);
    expect(result.buyerPostalIdentities?.[0]?.version).toBe(postalRecord.version);
  });

  it("does not expand Saint abbreviations for an unrelated or separately configured buyer", () => {
    const result = configuredAssessmentIdentity({ MERCURIAL_BUYER_NAMES: "Restaurant Saint Exemple",
      MERCURIAL_BUYER_POSTAL_IDENTITIES: JSON.stringify([{ ...postalRecord, buyerNames: ["Restaurant Saint Exemple"] }]),
    });
    expect(result.buyerNames).not.toContain("Restaurant St Exemple");
    expect(result.buyerPostalIdentities?.[0]?.buyerNames).toEqual(["Restaurant Saint Exemple"]);
  });

  it("loads a versioned postal record beside the approved names and tax IDs", () => {
    expect(configuredAssessmentIdentity({
      MERCURIAL_BUYER_NAMES: " Restaurant Exemple | Autre alias approuvé ",
      MERCURIAL_BUYER_TAX_IDS: " TAX-1 | TAX-2 ",
      MERCURIAL_BUYER_POSTAL_IDENTITIES: JSON.stringify([postalRecord]),
    })).toEqual({
      buyerNames: ["Restaurant Exemple", "Autre alias approuvé", "Le Petit Saint Thomas", "SARL Le Petit Saint Thomas", "Le Petit St Thomas", "SARL Le Petit St Thomas"],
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
      buyerNames: ["Alias exemple", "Le Petit Saint Thomas", "SARL Le Petit Saint Thomas", "Le Petit St Thomas", "SARL Le Petit St Thomas"],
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
