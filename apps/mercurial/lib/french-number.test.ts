import { describe, expect, test } from "vitest";
import { parseCountedQuantity, parseFrenchNumber } from "./french-number";

describe("saisie numérique française", () => {
  test("accepte 2,5 L et refuse une valeur négative", () => {
    expect(parseFrenchNumber("2,5")).toBe(2.5);
    expect(parseCountedQuantity("2,5")).toEqual({ status: "ok", value: 2.5 });
    expect(parseCountedQuantity("")).toEqual({ status: "empty" });
    expect(parseCountedQuantity("abc").status).toBe("invalid");
    expect(parseCountedQuantity("-1").status).toBe("invalid");
    expect(parseCountedQuantity("0")).toEqual({ status: "ok", value: 0 });
  });
});
