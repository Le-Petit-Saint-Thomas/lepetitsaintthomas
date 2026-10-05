import { describe, expect, test } from "vitest";
import { convertInvoiceLine } from "./units";

describe("conversions déterministes de conditionnement", () => {
  test("4 sacs 5 kg, 80 € net HT → 20 kg, 4 €/kg", () => {
    expect(convertInvoiceLine({ billedQuantity: 4, netHT: 80, packSizeValue: 5, packSizeUnit: "kg", printedUnit: "unknown" })).toEqual({
      status: "ok",
      normalizedUnit: "kg",
      normalizedQuantity: 20,
      normalizedUnitPriceHT: 4,
      netHT: 80,
    });
  });

  test("2 cartons 6×75 cL, 54 € → 9 L, 6 €/L", () => {
    expect(convertInvoiceLine({ billedQuantity: 2, netHT: 54, packSizeValue: 4.5, packSizeUnit: "L", printedUnit: "carton" })).toEqual({
      status: "ok",
      normalizedUnit: "L",
      normalizedQuantity: 9,
      normalizedUnitPriceHT: 6,
      netHT: 54,
    });
  });

  test("3 plateaux de 30 œufs, 27 € → 90 pièces, 0,30 €/pièce", () => {
    expect(convertInvoiceLine({ billedQuantity: 3, netHT: 27, packSizeValue: 30, packSizeUnit: "piece", printedUnit: "unknown" })).toEqual({
      status: "ok",
      normalizedUnit: "piece",
      normalizedQuantity: 90,
      normalizedUnitPriceHT: 0.3,
      netHT: 27,
    });
  });

  test("10 sachets 250 g, 20 € → 2,5 kg, 8 €/kg", () => {
    expect(convertInvoiceLine({ billedQuantity: 10, netHT: 20, packSizeValue: 0.25, packSizeUnit: "kg", printedUnit: "unknown" })).toEqual({
      status: "ok",
      normalizedUnit: "kg",
      normalizedQuantity: 2.5,
      normalizedUnitPriceHT: 8,
      netHT: 20,
    });
  });

  test("2 bidons 5 L à 20 € HT, remise 10 % → 10 L, 36 € net, 3,60 €/L", () => {
    expect(convertInvoiceLine({ billedQuantity: 2, unitPriceHT: 20, discountPercent: 10, packSizeValue: 5, packSizeUnit: "L", printedUnit: "bidon" })).toEqual({
      status: "ok",
      normalizedUnit: "L",
      normalizedQuantity: 10,
      normalizedUnitPriceHT: 3.6,
      netHT: 36,
    });
  });

  test("500 serviettes, 1 € → 500 pièces, 0,002 €/pièce", () => {
    expect(convertInvoiceLine({ billedQuantity: 500, netHT: 1, packSizeValue: 1, packSizeUnit: "piece", printedUnit: "piece" })).toEqual({
      status: "ok",
      normalizedUnit: "piece",
      normalizedQuantity: 500,
      normalizedUnitPriceHT: 0.002,
      netHT: 1,
    });
  });

  test("facturé 3 kg, mention colis 6 kg → 3 kg, 6 €/kg", () => {
    expect(convertInvoiceLine({ billedQuantity: 3, netHT: 18, packSizeValue: 6, packSizeUnit: "kg", printedUnit: "kg" })).toEqual({
      status: "ok",
      normalizedUnit: "kg",
      normalizedQuantity: 3,
      normalizedUnitPriceHT: 6,
      netHT: 18,
    });
  });

  test("1 carton tomates 18 € sans poids → revue, pas d'€/kg inventé", () => {
    expect(convertInvoiceLine({ billedQuantity: 1, netHT: 18, printedUnit: "carton" })).toEqual({
      status: "review",
      reason: "Conditionnement ou unité ambiguë.",
    });
  });

  test("2 sacs 10 kg, 24 € → 20 kg, 1,20 €/kg", () => {
    expect(convertInvoiceLine({ billedQuantity: 2, netHT: 24, packSizeValue: 10, packSizeUnit: "kg", printedUnit: "sac" })).toEqual({
      status: "ok",
      normalizedUnit: "kg",
      normalizedQuantity: 20,
      normalizedUnitPriceHT: 1.2,
      netHT: 24,
    });
  });

  test("2 colis x4 kg, 12 € → 8 kg, 1,50 €/kg", () => {
    expect(convertInvoiceLine({ billedQuantity: 2, netHT: 12, packSizeValue: 4, packSizeUnit: "kg", printedUnit: "unknown" })).toEqual({
      status: "ok",
      normalizedUnit: "kg",
      normalizedQuantity: 8,
      normalizedUnitPriceHT: 1.5,
      netHT: 12,
    });
  });
});
