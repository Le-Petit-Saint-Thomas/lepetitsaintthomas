import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { syntheticInvoice, syntheticLine, printed } from "../test-fixtures/mercurial";
import { nonContentMeasurementSchema, packFactorSchema, priceBasisSchema } from "../contracts";
import { responseJsonSchema, responseSchema } from "./response-schema";
import {
  openaiFinancialFormat, openaiFinancialJsonSchema,
  openaiFinancialResponseSchema, validateOpenAiFinancialResponse,
} from "./openai-financial-schema";

function payload() {
  return { complete: true, processedPages: [1], invoices: [syntheticInvoice({
    nonBilledAmounts: [], lines: [syntheticLine({ nonContentMeasurements: [] })],
    charges: [syntheticLine({ id: "delivery", kind: "fee", nonContentMeasurements: [] })],
  })] };
}
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const readPointer = (root: Record<string, unknown>, reference: string): Record<string, unknown> => {
  expect(reference.startsWith("#/")).toBe(true);
  let node: unknown = root;
  for (const name of reference.slice(2).split("/")) {
    node = (node as Record<string, unknown>)[name.replace(/~1/g, "/").replace(/~0/g, "~")];
  }
  expect(node).toBeTypeOf("object");
  return node as Record<string, unknown>;
};

describe("ordinary OpenAI financial wire schema", () => {
  it("keeps observed tax IDs and canonical units with literal evidence", () => {
    const value = payload();
    value.invoices[0]!.lines[0]!.quantityUnit = printed("piece", "Qté bouteilles");
    expect(openaiFinancialResponseSchema.parse(value)).toEqual(value);
    expect(() => validateOpenAiFinancialResponse(value)).not.toThrow();
    expect(openaiFinancialFormat).toEqual({
      type: "json_schema", name: "mercurial_financial_v1", strict: true, schema: openaiFinancialJsonSchema,
    });
    expect(Object.isFrozen(openaiFinancialFormat)).toBe(true);
  });

  it.each([
    ["scalar tax ID", (v: any) => { v.invoices[0].seller.taxId = "FR00000000000"; }],
    ["unsupported alias", (v: any) => { v.invoices[0].lines[0].quantityUnit.value = "bouteille"; }],
    ["computed quantity", (v: any) => { v.invoices[0].lines[0].baseQuantity = "8"; }],
    ["provider source context", (v: any) => { v.invoices[0].sourceContext = {}; }],
    ["extra party key", (v: any) => { v.invoices[0].buyer.confidence = 1; }],
    ["extra row key", (v: any) => { v.invoices[0].lines[0].price = "2"; }],
    ["numeric money", (v: any) => { v.invoices[0].lines[0].netAmount.value = 195.36; }],
    ["missing evidence", (v: any) => { v.invoices[0].lines[0].netAmount.evidence = []; }],
    ["invalid decimal", (v: any) => { v.invoices[0].lines[0].netAmount.value = "19,53"; }],
    ["product role in charges", (v: any) => { v.invoices[0].charges[0].kind = "product"; }],
    ["fee role in products", (v: any) => { v.invoices[0].lines[0].kind = "fee"; }],
  ])("rejects %s without rewriting the input", (_name, change) => {
    const value = payload(); change(value);
    const before = structuredClone(value);
    expect(openaiFinancialResponseSchema.safeParse(value).success).toBe(false);
    expect(responseSchema.safeParse(value).success).toBe(false);
    expect(() => validateOpenAiFinancialResponse(value)).toThrow(/OpenAI financial response/);
    expect(value).toEqual(before);
  });

  it.each(["invoice", "product", "charge"])("requires %s arrays only on the new wire", (scope) => {
    const value: any = payload();
    const object = scope === "invoice" ? value.invoices[0] : value.invoices[0][scope === "product" ? "lines" : "charges"][0];
    const key = scope === "invoice" ? "nonBilledAmounts" : "nonContentMeasurements";
    delete object[key];
    expect(responseSchema.safeParse(value).success).toBe(true);
    expect(openaiFinancialResponseSchema.safeParse(value).success).toBe(false);
    object[key] = [];
    expect(openaiFinancialResponseSchema.safeParse(value).success).toBe(true);
    expect(responseSchema.safeParse(value).success).toBe(true);
    object[key] = null;
    expect(openaiFinancialResponseSchema.safeParse(value).success).toBe(false);
    expect(responseSchema.safeParse(value).success).toBe(false);
  });

  it("retains supported non-content/non-billed observations and explicit unknowns", () => {
    const value = payload();
    value.invoices[0]!.lines[0]!.nonContentMeasurements = [{
      value: "130", unit: "L", kind: "capacity", evidence: [{ page: 1, text: "Sac vide capacité 130 L" }],
    }];
    value.invoices[0]!.nonBilledAmounts = [{
      reason: "free_transport", description: printed("Transport Franco de port"), amount: printed("9.00"),
    }];
    value.invoices[0]!.buyer.taxId = null;
    Object.assign(value.invoices[0]!.lines[0]!, { quantity: null, quantityUnit: null, priceBasis: null });
    const before = structuredClone(value);
    validateOpenAiFinancialResponse(value);
    expect(value).toEqual(before);
    expect(openaiFinancialResponseSchema.parse(value)).toEqual(value);
  });

  it.each(["0", "-1"])("retains genuine positive refinements for %s", (amount) => {
    const evidence = [{ page: 1, text: "Valeur imprimée" }];
    expect(packFactorSchema.safeParse({ factor: amount, fromUnit: "piece", toUnit: "L", evidence }).success).toBe(false);
    expect(priceBasisSchema.safeParse({ quantity: amount, unit: "kg", evidence }).success).toBe(false);
    expect(nonContentMeasurementSchema.safeParse({ value: amount, unit: "L", kind: "capacity", evidence }).success).toBe(false);
    const value = payload();
    value.invoices[0]!.lines[0]!.packFactors = [{ factor: amount, fromUnit: "piece", toUnit: "L", evidence }];
    expect(() => validateOpenAiFinancialResponse(value)).toThrow(/packFactors/);
  });

  it("bounds validation paths without exposing original observations", () => {
    const value: any = payload(); value.invoices[0].seller.taxId = "private-unprinted-value";
    try { validateOpenAiFinancialResponse(value); throw new Error("Validation unexpectedly passed"); }
    catch (error: any) {
      expect(error.code).toBe("invalid_response");
      expect(error.message).toContain("invoices.0.seller.taxId");
      expect(error.message).not.toContain("private-unprinted-value");
      expect(error.message.length).toBeLessThanOrEqual(800);
    }
  });

  it("generates a required compatible schema without weakening the legacy dialect", () => {
    const legacyBefore = hash(responseJsonSchema);
    const root = openaiFinancialJsonSchema as Record<string, unknown>;
    expect(root.type).toBe("object"); expect(root.anyOf).toBeUndefined();
    const forbidden = new Set(["allOf", "not", "if", "then", "else", "dependentRequired", "dependentSchemas"]);
    let objects = 0; let properties = 0; let depth = 0;
    function visit(node: unknown, level = 0, trail = new Set<string>()) {
      if (Array.isArray(node)) { for (const item of node) visit(item, level, trail); return; }
      if (!node || typeof node !== "object") return;
      const entry = node as Record<string, unknown>;
      for (const key of Object.keys(entry)) expect(forbidden.has(key), key).toBe(false);
      if (typeof entry.$ref === "string") {
        // The real Responses endpoint rejects $ref siblings, including the
        // type/pattern emitted for reused refined decimal schemas by Zod.
        expect(Object.keys(entry), entry.$ref).toEqual(["$ref"]);
        expect(trail.has(entry.$ref)).toBe(false);
        visit(readPointer(root, entry.$ref), level, new Set([...trail, entry.$ref]));
      }
      const container = entry.type === "object" || entry.type === "array";
      const next = level + (container ? 1 : 0); depth = Math.max(depth, next);
      if (entry.type === "object") {
        const keys = Object.keys(entry.properties as object);
        expect(entry.additionalProperties).toBe(false);
        expect([...(entry.required as string[])].sort()).toEqual(keys.sort());
        objects++; properties += keys.length;
      }
      for (const [key, child] of Object.entries(entry)) {
        if (key !== "$defs" && key !== "definitions" && key !== "$ref") visit(child, next, trail);
      }
    }
    visit(root);
    expect(objects).toBeGreaterThan(0); expect(properties).toBeLessThanOrEqual(5000); expect(depth).toBeLessThanOrEqual(10);
    expect(JSON.stringify(root)).toContain('"null"');
    expect(JSON.stringify(responseJsonSchema)).toContain('"allOf"');
    expect(hash(responseJsonSchema)).toBe(legacyBefore);
    expect(responseJsonSchema).toEqual(z.toJSONSchema(responseSchema, { target: "draft-7", reused: "ref" }));
  });
});
