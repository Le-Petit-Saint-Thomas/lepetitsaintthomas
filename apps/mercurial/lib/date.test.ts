import { describe, expect, test } from "vitest";
import { shortDate } from "./date";

describe("formatage des dates de facture", () => {
  test("préserve le format français pour une date valide", () => {
    expect(shortDate("2026-06-12T12:00:00.000Z")).toBe("12 juin 2026");
  });

  test("affiche un tiret pour une date manquante", () => {
    expect(shortDate(undefined)).toBe("—");
    expect(shortDate("")).toBe("—");
  });

  test("affiche un fallback français pour une date invalide", () => {
    expect(shortDate("not-a-date")).toBe("Date invalide");
  });
});
