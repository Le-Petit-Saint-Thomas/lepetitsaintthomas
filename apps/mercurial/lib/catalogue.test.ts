import { describe, expect, test } from "vitest";
import { createProductFromLine, shouldAutoCreateProduct } from "./catalogue";

describe("catalogue autonome", () => {
  test("crée un produit depuis une ligne fiable et refuse un conditionnement ambigu", () => {
    expect(shouldAutoCreateProduct({
      originalDescription: "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
      status: "confirmed",
      normalizedUnit: "kg",
      normalizedUnitPriceHT: 12.5,
    })).toBe(true);
    expect(shouldAutoCreateProduct({
      originalDescription: "Courgette | 5 | 1 kg | kg | 2,40 | 12,00",
      status: "review",
      normalizedUnit: "kg",
      normalizedUnitPriceHT: 2.4,
    })).toBe(true);
    expect(shouldAutoCreateProduct({
      originalDescription: "Tomates | 1 | carton",
      status: "review",
      printedUnit: "carton",
    } as never)).toBe(false);
    expect(shouldAutoCreateProduct({
      originalDescription: "Port | 1 | piece | piece | 8,00 | 8,00",
      status: "review",
      normalizedUnit: "piece",
      normalizedUnitPriceHT: 8,
      feeKind: "transport",
      excludedFromValuation: true,
    })).toBe(false);
    const created = createProductFromLine({ originalDescription: "Farine T65 | 10 | 1 kg", normalizedUnit: "kg" });
    expect(created?.name).toBe("Farine T65");
    expect(created?.unit).toBe("kg");
    expect(created?.category).toBe("a-classer");
  });
});
