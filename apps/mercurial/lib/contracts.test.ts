import { describe, expect, it } from "vitest";
import {
  businessDateSchema,
  decimalSchema,
  inventoryPatchSchema,
  extractedLineSchema,
  packFactorSchema,
  priceBasisSchema,
  unitSchema,
} from "./contracts";
import { printed, syntheticLine } from "./test-fixtures/mercurial";

describe("Mercurial boundary contracts", () => {
  it("preserves an evidenced object capacity separately from purchased quantity and conversion factors", () => {
    const measurement = { value: "96", unit: "L", kind: "capacity", evidence: [{ page: 1, text: "Récipient vide, capacité 96 L" }] };
    const line = { ...syntheticLine(), nonContentMeasurements: [measurement] };
    expect(extractedLineSchema.parse(line)).toEqual(line);
    expect(extractedLineSchema.parse(syntheticLine())).not.toHaveProperty("nonContentMeasurements");
  });

  it.each([
    { value: "0" }, { value: "-96" }, { unit: "piece" },
    { kind: "contents" }, { evidence: [] }, { baseQuantity: "24" },
  ])("rejects unsupported non-content measurement metadata: %j", (invalid) => {
    const measurement = { value: "96", unit: "L", kind: "capacity", evidence: [{ page: 1, text: "Récipient vide, capacité 96 L" }], ...invalid };
    expect(extractedLineSchema.safeParse({ ...syntheticLine(), nonContentMeasurements: [measurement] }).success).toBe(false);
  });

  it("bounds the number of non-content observations per row", () => {
    const measurement = { value: "96", unit: "L", kind: "capacity", evidence: [{ page: 1, text: "Récipient vide, capacité 96 L" }] };
    expect(extractedLineSchema.safeParse({ ...syntheticLine(), nonContentMeasurements: Array.from({ length: 17 }, () => measurement) }).success).toBe(false);
  });

  it("rejects lossy numbers, exponent notation and malformed decimal strings", () => {
    for (const value of [1.2, "1e3", "NaN", " 1", "01", ".5"])
      expect(decimalSchema.safeParse(value).success).toBe(false);
    expect(decimalSchema.parse("195.36000000")).toBe("195.36000000");
  });
  it("requires a real calendar day without a time or timezone", () => {
    expect(businessDateSchema.safeParse("2025-02-29").success).toBe(false);
    expect(businessDateSchema.parse("2024-02-29")).toBe("2024-02-29");
    expect(businessDateSchema.safeParse("2024-02-29T00:00:00Z").success).toBe(
      false,
    );
  });
  it("requires an expected revision and preserves blank versus counted zero", () => {
    const base = {
      inventoryId: "i",
      expectedRevision: 0,
      operation: "update",
      lineId: "l",
      changes: { quantity: null },
    };
    expect(inventoryPatchSchema.parse(base)).toEqual(base);
    expect(
      inventoryPatchSchema.parse({ ...base, changes: { quantity: "0" } }),
    ).toMatchObject({ changes: { quantity: "0" } });
    expect(
      inventoryPatchSchema.safeParse({ ...base, expectedRevision: undefined })
        .success,
    ).toBe(false);
    expect(
      inventoryPatchSchema.safeParse({ ...base, changes: { quantity: "-1" } })
        .success,
    ).toBe(false);
  });
  it.each([
    ["75", "cL"],
    ["500", "g"],
    ["250", "mL"],
    ["5", "mg"],
    ["2", "dL"],
    ["1", "l"],
    ["75", "cl"],
    ["250", "ml"],
    ["2", "dl"],
  ])(
    "preserves printed %s %s without silently normalizing the measurement",
    (value, unit) => {
      const observation = {
        quantity: printed(value),
        quantityUnit: printed(unit),
      };
      const result = extractedLineSchema.parse({
        ...syntheticLine(),
        ...observation,
      });
      expect(result.quantity?.value).toBe(value);
      expect(result.quantityUnit?.value).toBe(unit);
      expect(unitSchema.safeParse(unit).success).toBe(false);
    },
  );
  it("preserves a 75 cL packaging factor and its raw source-unit endpoint", () => {
    const evidence = [{ page: 1, text: "Bouteille 75 cL" }];
    expect(
      packFactorSchema.parse({
        factor: "75",
        fromUnit: "piece",
        toUnit: "cL",
        evidence,
      }),
    ).toEqual({ factor: "75", fromUnit: "piece", toUnit: "cL", evidence });
    expect(
      packFactorSchema.parse({
        factor: "10",
        fromUnit: "cL",
        toUnit: "mL",
        evidence: [{ page: 1, text: "1 cL = 10 mL" }],
      }),
    ).toMatchObject({ factor: "10", fromUnit: "cL", toUnit: "mL" });
  });
  it("preserves the printed per-100-g price basis without deriving a per-kg price", () => {
    const evidence = [{ page: 1, text: "Prix HT pour 100 g" }];
    expect(
      priceBasisSchema.parse({ quantity: "100", unit: "g", evidence }),
    ).toEqual({ quantity: "100", unit: "g", evidence });
  });
  it("refuses invented base quantities and observations without printed evidence", () => {
    const line = {
      id: "l",
      position: 1,
      description: { value: "Coffee", evidence: [{ page: 1, text: "Coffee" }] },
      supplierReference: null,
      packaging: null,
      discounts: [],
      quantity: null,
      quantityUnit: null,
      packFactors: [],
      unitPrice: null,
      unitPriceColumn: null,
      issues: [],
      priceBasis: null,
      netAmount: null,
      kind: "product",
      rawText: "Coffee",
    };
    expect(extractedLineSchema.safeParse(line).success).toBe(true);
    expect(
      extractedLineSchema.safeParse({ ...line, baseQuantity: "8" }).success,
    ).toBe(false);
    expect(
      extractedLineSchema.safeParse({
        ...line,
        quantity: { value: "8", evidence: [] },
      }).success,
    ).toBe(false);
  });
});
