import { describe, expect, test } from "vitest";
import { createSeedLedger } from "./fixtures";
import { applyNormalizedPrice } from "./pricing";
import { applyCountedQuantities, setPhysicalStock, stockQuantities } from "./stock";

describe("stock physique indépendant des achats", () => {
  test("un import de prix ne modifie pas la quantité comptée", () => {
    const ledger = createSeedLedger();
    const before = stockQuantities(ledger)["product-farine-t65"];
    const line = ledger.lines.find((candidate) => candidate.productId === "product-farine-t65");
    if (line) Object.assign(line, applyNormalizedPrice({ ...line, totalHT: 200, unitPriceHT: 20 }));
    expect(stockQuantities(ledger)["product-farine-t65"]).toBe(before);
    expect(before).toBe(7);
  });

  test("la saisie de stock ne change pas les quantités facturées", () => {
    const ledger = createSeedLedger();
    const billed = ledger.lines.find((line) => line.productId === "product-farine-t65")?.quantity;
    setPhysicalStock(ledger, "product-farine-t65", 42);
    expect(ledger.lines.find((line) => line.productId === "product-farine-t65")?.quantity).toBe(billed);
    expect(stockQuantities(ledger)["product-farine-t65"]).toBe(42);
  });

  test("cellule vide, zéro et positif sans prix restent distincts", () => {
    const ledger = createSeedLedger();
    applyCountedQuantities(ledger, { "product-farine-t65": 7, "product-huile-olive": 0, "product-serviette": null });
    const quantities = stockQuantities(ledger);
    expect(quantities["product-farine-t65"]).toBe(7);
    expect(quantities["product-huile-olive"]).toBe(0);
    expect(quantities["product-serviette"]).toBeNull();
  });
});
