import { describe, expect, test } from "vitest";
import { comparableBasketIndex, netPurchasesHT, periodWeightedAverage, priceRises } from "./analytics";
import { createSeedLedger } from "./fixtures";
import { createPriceHistoryLedger, PRICE_HISTORY_AS_OF, rejectedPriceObservations } from "./price-history.test-fixtures";
import { mercuriale, valueInventory } from "./pricing";

describe("indicateurs métier", () => {
  test("calcule un indice de panier comparable ≈ 107,69", () => {
    const ledger = createSeedLedger();
    ledger.lines[0]!.invoiceDate = "2026-01-01";
    ledger.lines[0]!.normalizedUnitPriceHT = 1.3;
    ledger.lines.push({
      ...ledger.lines[0]!,
      id: "later-farine",
      invoiceDate: "2026-06-01",
      normalizedUnitPriceHT: 1.4,
    });
    const index = comparableBasketIndex(ledger, new Date("2026-01-15"), new Date("2026-06-15"), { "product-farine-t65": 1 });
    expect(index?.index).toBeCloseTo(107.69, 2);
  });

  test("moyenne pondérée de période à 2,80 €", () => {
    const ledger = createSeedLedger();
    ledger.lines[0]!.invoiceDate = "2026-03-01";
    ledger.lines[0]!.normalizedQuantity = 10;
    ledger.lines[0]!.normalizedUnitPriceHT = 3;
    ledger.lines.push({
      ...ledger.lines[0]!,
      id: "second-farine",
      invoiceDate: "2026-03-10",
      normalizedQuantity: 10,
      normalizedUnitPriceHT: 2.6,
    });
    expect(periodWeightedAverage(ledger, "product-farine-t65", new Date("2026-03-01"), new Date("2026-03-31"))).toBe(2.8);
  });

  test("un stock positif sans prix n'est pas valorisé à zéro", () => {
    const ledger = createSeedLedger();
    const result = valueInventory(ledger, { "product-farine-t65": 7, "product-huile-olive": 2, "product-serviette": 0 }, new Date("2026-09-20"));
    expect(result.lines.find((line) => line.product.id === "product-farine-t65")?.value).toBe(87.5);
    expect(result.lines.find((line) => line.product.id === "product-huile-olive")?.missingPrice).toBe(true);
    expect(result.lines.find((line) => line.product.id === "product-huile-olive")?.value).toBeUndefined();
    expect(result.lines.find((line) => line.product.id === "product-serviette")?.value).toBe(0);
    expect(result.total).toBe(87.5);
  });
});

describe("accepted price history in analytics", () => {
  test.each(rejectedPriceObservations)("price rises exclude $name", (rejection) => {
    const ledger = createPriceHistoryLedger(rejection);
    expect(mercuriale(ledger, 12, PRICE_HISTORY_AS_OF)[0]?.history.map((line) => line.id)).toEqual(["latest", "before"]);
    expect(priceRises(ledger, PRICE_HISTORY_AS_OF)).toEqual([
      { product: ledger.products[0], previous: 10, latest: 12, change: 0.2 },
    ]);
  });

  test.each(rejectedPriceObservations)("period averages exclude $name", (rejection) => {
    const ledger = createPriceHistoryLedger(rejection);
    expect(periodWeightedAverage(ledger, ledger.products[0]!.id, new Date("2026-09-01"), PRICE_HISTORY_AS_OF)).toBe(11);
  });

  test("keeps daily weighting for latest, strict earlier dates and stable ties for previous", () => {
    const ledger = createPriceHistoryLedger();
    ledger.lines[1]!.normalizedUnitPriceHT = 10;
    ledger.lines.push(
      { ...ledger.lines[1]!, id: "same-previous-date", normalizedUnitPriceHT: 50, normalizedQuantity: 3 },
      { ...ledger.lines[2]!, id: "same-latest-date", normalizedUnitPriceHT: 16, normalizedQuantity: 3 },
    );
    expect(priceRises(ledger, PRICE_HISTORY_AS_OF)).toEqual([
      { product: ledger.products[0], previous: 10, latest: 15, change: 0.5 },
    ]);
  });

  test("allows an old previous price and ignores late import order", () => {
    const ledger = createPriceHistoryLedger({ name: "review", document: { status: "review" } });
    ledger.lines[0]!.invoiceDate = "2020-01-01";
    ledger.lines.reverse();
    expect(priceRises(ledger, PRICE_HISTORY_AS_OF)[0]).toMatchObject({ previous: 10, latest: 12, change: 0.2 });
  });

  test("requires an earlier positive price, with the threshold inclusive", () => {
    const ledger = createPriceHistoryLedger({ name: "review", document: { status: "review" } });
    expect(priceRises(ledger, PRICE_HISTORY_AS_OF, 0.2)).toHaveLength(1);
    expect(priceRises(ledger, PRICE_HISTORY_AS_OF, 0.21)).toEqual([]);
    ledger.lines[0]!.normalizedUnitPriceHT = 0;
    expect(priceRises(ledger, PRICE_HISTORY_AS_OF)).toEqual([]);
    ledger.lines[0]!.invoiceDate = ledger.lines[2]!.invoiceDate;
    expect(priceRises(ledger, PRICE_HISTORY_AS_OF)).toEqual([]);
  });

  test("period bounds are inclusive and quantities remain the averaging weights", () => {
    const ledger = createPriceHistoryLedger();
    ledger.lines[1]!.normalizedQuantity = 0;
    ledger.lines[2]!.normalizedQuantity = 3;
    const productId = ledger.products[0]!.id;
    expect(periodWeightedAverage(ledger, productId, new Date("2026-09-01"), new Date("2026-09-15"))).toBe(11.5);
    expect(periodWeightedAverage(ledger, productId, new Date("2026-09-02"), new Date("2026-09-15"))).toBe(12);
    expect(periodWeightedAverage(ledger, productId, new Date("2026-09-02"), new Date("2026-09-14"))).toBeUndefined();
    expect(periodWeightedAverage(ledger, productId, new Date("2026-09-16"), new Date("2026-09-15"))).toBeUndefined();
  });

  test("purchases keep document totals and credit-note deductions independently of price admission", () => {
    const ledger = createPriceHistoryLedger();
    ledger.documents[0]!.totals = { ht: 100 };
    ledger.documents[1]!.kind = "credit_note";
    ledger.documents[1]!.totals = { ht: 25 };
    ledger.documents[2]!.totals = { ht: 50 };
    ledger.lines.forEach((line) => { line.normalizedUnitPriceHT = undefined; });
    expect(priceRises(ledger, PRICE_HISTORY_AS_OF)).toEqual([]);
    expect(netPurchasesHT(ledger, new Date("2026-09-01"), new Date("2026-09-15"))).toEqual({
      amount: 125, invoiceCount: 2, creditNotes: 1,
    });
    ledger.documents.forEach((document) => { document.totals = undefined; });
    ledger.lines[0]!.lineNet = 100;
    ledger.lines[1]!.lineNet = 25;
    ledger.lines[2]!.lineNet = 50;
    expect(netPurchasesHT(ledger, new Date("2026-09-01"), new Date("2026-09-15"))).toEqual({
      amount: 125, invoiceCount: 2, creditNotes: 1,
    });
  });
});
