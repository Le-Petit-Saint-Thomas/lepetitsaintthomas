import { describe, expect, test } from "vitest";
import { createSeedLedger } from "./fixtures";
import { matchProductDeterministically } from "./matching";

describe("matching déterministe du catalogue", () => {
  test("reconnaît un libellé fournisseur accentué et respecte l'unité", () => {
    const { products } = createSeedLedger();
    expect(matchProductDeterministically({ originalDescription: "Huile d'olive 6 bouteilles", normalizedUnit: "L", packSizeUnit: "L" }, products)?.id).toBe("product-huile-olive");
    expect(matchProductDeterministically({ originalDescription: "Huile d'olive 6 bouteilles", normalizedUnit: "kg", packSizeUnit: "kg" }, products)).toBeUndefined();
  });

  test("ne choisit pas entre deux produits portant le même libellé", () => {
    const { products } = createSeedLedger();
    products.push({ ...products[0], id: "product-farine-other", name: "Farine T65", aliases: [], unit: "kg" });
    expect(matchProductDeterministically({ originalDescription: "Farine T65 | 10 | 1 kg", normalizedUnit: "kg", packSizeUnit: "kg" }, products)).toBeUndefined();
  });
});
