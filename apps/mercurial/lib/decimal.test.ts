import { describe, expect, test } from "vitest";
import { Dec, roundMoney, roundQuantity, roundUnitPrice } from "./decimal";

describe("calculs décimaux exacts", () => {
  test("conserve 0,002 €/pièce et 0,002 × 1500 = 3,00", () => {
    const unit = Dec.from("0.002");
    expect(roundUnitPrice(unit)).toBe(0.002);
    expect(roundMoney(unit.mul(1500))).toBe(3);
  });

  test("arrondit les montants à 2 décimales sans perdre les prix unitaires", () => {
    expect(roundMoney("1.235")).toBe(1.24);
    expect(roundQuantity("2.5")).toBe(2.5);
    expect(roundUnitPrice(Dec.from(1).div(500))).toBe(0.002);
  });

  test("accepte la virgule française", () => {
    expect(Dec.from("2,5").toNumber()).toBe(2.5);
  });
});
