import { describe, expect, it } from "vitest";
import { wholeBuyerFields } from "./visual-billing";

const address = ["12 rue des Tests", "75001 Ville Exemple"];
const record = { version: "synthetic-confirmed-v1", sourceUrl: "https://example.org/registry",
  buyerNames: ["Restaurant synthétique Camille et Alex Exemple"], addressLines: address, countryNames: ["France"] };

describe("complete configured buyer names across literal panel lines", () => {
  it("recognizes the authorized St Thomas phrase while retaining unmarked co-addressees", () => {
    const restaurant = { ...record, buyerNames: ["Le Petit Saint Thomas"] };
    expect(wholeBuyerFields(["LE PETIT ST THOMAS", "Camille et Alex Exemple", ...address], restaurant)).toEqual([]);
    expect(wholeBuyerFields(["Maison Saint-Thomas", "Camille Exemple", ...address], restaurant)).toEqual([]);
  });

  it("keeps explicit conflicting recipient fields and foreign postal addresses blocking", () => {
    const restaurant = { ...record, buyerNames: ["Le Petit Saint Thomas"] };
    expect(wholeBuyerFields(["Le Petit St Thomas", "Facturé à Autre Restaurant", ...address], restaurant)).toBeNull();
    expect(wholeBuyerFields(["Le Petit St Thomas", "Camille Exemple", "14 rue des Tests", address[1]!], restaurant)).toBeNull();
    expect(wholeBuyerFields(["À l’attention de Le Petit St Thomas", ...address], restaurant)).toBeNull();
  });

  it.each(["TVA FR999", "SIRET 999", "VAT XX999", "VAT BE1234567890", "TVA inconnue", "N° TVA FR999", "RCS inconnu"])(
    "retains a hold for the malformed legal field %s", field => {
      const restaurant = { ...record, buyerNames: ["Le Petit Saint Thomas"],
        legalIds: [{ kind: "fr_vat" as const, value: "FR12987654321" }] };
      expect(wholeBuyerFields(["LE PETIT ST THOMAS", field, ...address], restaurant)).toBeNull();
    });

  it.each(["BE-1000 BRUXELLES", "1000 BRUXELLES", "DE-10115 BERLIN", "Adresse : 14 rue des Tests"])(
    "keeps the explicit foreign postal field %s separate from the name", field => {
      expect(wholeBuyerFields(["LE PETIT ST THOMAS", field, ...address],
        { ...record, buyerNames: ["Le Petit Saint Thomas"] })).toBeNull();
    });

  it.each(["LE PETIT ST THOMAS VAT BE1234567890", "LE PETIT ST THOMAS TVA FR999", "LE PETIT ST THOMAS SIRET999",
    "LE PETIT ST THOMAS 1000 BRUXELLES", "SW1A 1AA LONDON", "SW1A1AA LONDON"])(
    "does not absorb a legal or postal field in the name line %s", field => {
      const nameLines = field.startsWith("LE PETIT") ? [field] : ["LE PETIT ST THOMAS", field];
      expect(wholeBuyerFields([...nameLines, ...address],
        { ...record, buyerNames: ["Le Petit Saint Thomas"] }, false, nameLines.join(" "))).toBeNull();
    });

  it("requires the observation to retain every actual recipient name line", () => {
    const restaurant = { ...record, buyerNames: ["Le Petit Saint Thomas"] };
    const source = ["LE PETIT ST THOMAS", "Camille et Alex Exemple", ...address];
    expect(wholeBuyerFields(source, restaurant, false, "Le Petit St Thomas Camille et Alex Exemple")).toEqual([]);
    expect(wholeBuyerFields(source, restaurant, false, "Le Petit St Thomas")).toBeNull();
    expect(wholeBuyerFields(source, restaurant, false, "Le Petit St Thomas Camille et Morgan Autre")).toBeNull();
    expect(wholeBuyerFields([source[0]!, ...address], restaurant, false, "Le Petit St Thomas Camille Exemple")).toBeNull();
  });

  it("requires the full approved composite name before its exact postal address", () => {
    expect(wholeBuyerFields(["Restaurant synthétique", "Camille et Alex Exemple", ...address], record)).toEqual([]);
  });

  it.each([
    ["different co-addressee", ["Restaurant synthétique", "Camille et Morgan Autre", ...address]],
    ["missing co-addressee", ["Restaurant synthétique", ...address]],
    ["unapproved extra name", ["Restaurant synthétique", "Camille et Alex Exemple", "Morgan Autre", ...address]],
    ["different address", ["Restaurant synthétique", "Camille et Alex Exemple", "14 rue des Tests", address[1]]],
    ["delivery recipient", ["Livraison", "Restaurant synthétique", "Camille et Alex Exemple", ...address]],
    ["contact prefix", ["À l’attention de Restaurant synthétique", "Camille et Alex Exemple", ...address]],
  ])("rejects %s without discarding a printed identity line", (_name, lines) => {
    expect(wholeBuyerFields(lines as string[], record)).toBeNull();
  });

  it("does not interpret an unapproved adjacent personal name as contact", () => {
    expect(wholeBuyerFields(["Restaurant synthétique", "Camille et Alex Exemple", ...address],
      { ...record, buyerNames: ["Restaurant synthétique"] })).toBeNull();
  });
});
