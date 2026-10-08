import { describe, expect, it } from "vitest";
import type { BuyerPostalIdentity } from "../contracts";
import { buyerLegalField, sameBuyerLegalIdentity } from "./buyer-legal-fields";
import { wholeBuyerFields } from "./visual-billing";

const record: BuyerPostalIdentity = { version: "synthetic-postal-v1", sourceUrl: "https://example.test/registry",
  buyerNames: ["Restaurant synthétique"], addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"],
  legalIds: [{ kind: "fr_vat", value: "FR00123456789" }] };
const recipient = ["Facturé à :", "Restaurant synthétique", ...record.addressLines, "France"];

it("requires configured country facts before resolving overlapping legal-entity postal variants", () => {
  const unknownCountry = { ...record, countryNames: [] };
  expect(sameBuyerLegalIdentity([unknownCountry, { ...unknownCountry, addressLines: ["12 rue des Test", "75001 Ville Exemple"] }])).toBe(false);
});

describe("complete labelled buyer VAT fields", () => {
  it.each(["Numéro de TVA : FR00123456789", "Numero de TVA : FR00123456789", "Numéro de TVA :\nFR00123456789"])("consumes the literal whole field %s", field => {
    expect(buyerLegalField(field)).toEqual({ kind: "fr_vat", value: "FR00123456789" });
  });
  it("consumes one adjacent label/value pair after the complete buyer postal block without changing its lines", () => {
    const lines = [...recipient, "Numéro de TVA :", "FR00123456789"], before = structuredClone(lines);
    expect(wholeBuyerFields(lines, record)).toEqual([{ kind: "fr_vat", value: "FR00123456789" }]);
    expect(lines).toEqual(before);
  });
  it.each([
    ["Numéro de TVA :"], ["FR00123456789"], ["Numéro de TVA :", "FR00987654321"],
    ["Numéro de TVA :", "FR00123456789 Camille Autre"], ["Numéro de TVA :", "FR00123456789 | Client : Autre"],
    ["Numéro de TVA :", "FR00123456789", "Adresse de livraison : Autre"],
    ["Numéro de TVA :", "FR00987654321", "Numéro de TVA :", "FR00123456789"],
    ["Numéro de TVA :", "FR00123456789", "Numéro de TVA :"],
  ].map(fields => ({ fields })))("keeps every incomplete, foreign or neighbouring field unresolved: $fields", ({ fields }) => {
    expect(wholeBuyerFields([...recipient, ...fields], record)).toBeNull();
  });
  it("does not use a legal field to substitute for a missing postal line", () => {
    expect(wholeBuyerFields(["Restaurant synthétique", record.addressLines[0]!, "Numéro de TVA :", "FR00123456789"], record)).toBeNull();
  });
});

describe("a configured country on the complete buyer locality line", () => {
  it("consumes the exact terminal country and retains the original postal and legal observations", () => {
    const lines = ["Restaurant synthétique", "12 rue des Tests", "75001 Ville Exemple France", "Numéro de TVA :", "FR00123456789"];
    const before = structuredClone(lines);
    expect(wholeBuyerFields(lines, record)).toEqual([{ kind: "fr_vat", value: "FR00123456789" }]);
    expect(lines).toEqual(before);
  });
  it.each([
    "75001 Ville Exemple Belgique", "75001 Ville Exemple France Belgique", "75001 Ville Exemple France Camille Autre",
    "75001 Ville Exemple France | Client: Autre", "75002 Ville Exemple France", "75001 Autre Ville France",
    "75001 Ville Exemple France France", "75001 Ville Exemple France TVA FR00987654321",
  ])("retains every foreign or appended field in %s", locality => {
    expect(wholeBuyerFields(["Restaurant synthétique", "12 rue des Tests", locality], record)).toBeNull();
  });
  it("does not discard the country from a street or accept a second country field", () => {
    expect(wholeBuyerFields(["Restaurant synthétique", "12 rue des Tests France", "75001 Ville Exemple"], record)).toBeNull();
    expect(wholeBuyerFields(["Restaurant synthétique", "12 rue des Tests", "75001 Ville Exemple France", "France"], record)).toBeNull();
  });
});
