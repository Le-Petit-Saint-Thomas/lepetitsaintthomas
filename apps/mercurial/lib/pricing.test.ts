import { describe, expect, test } from "vitest";
import { createSeedLedger } from "./fixtures";
import { latestValidatedPrice, mercuriale, normalizePrice, valueInventory } from "./pricing";
import type { InvoiceLine } from "./types";

const baseLine: InvoiceLine = {
  id: "test-line",
  documentId: "test-document",
  originalDescription: "Bidon d'huile",
  quantity: 4,
  packSizeValue: 0.75,
  packSizeUnit: "L",
  packagingText: "4 x 0,75 L",
  printedUnit: "unknown",
  unitPriceHT: 10,
  totalHT: 36,
  evidence: { text: "Bidon d'huile", source: "manual" },
  status: "confirmed",
};

describe("normalisation déterministe des prix", () => {
  test("applique le montant HT net et le conditionnement", () => {
    expect(normalizePrice(baseLine)).toEqual({
      normalizedUnit: "L",
      normalizedUnitPriceHT: 12,
      normalizedQuantity: 3,
    });
  });

  test("applique une remise en pourcentage quand le total HT manque", () => {
    expect(normalizePrice({ ...baseLine, totalHT: undefined, discountPercent: 10 })).toEqual({
      normalizedUnit: "L",
      normalizedUnitPriceHT: 12,
      normalizedQuantity: 3,
    });
  });

  test("refuse un carton dont le contenu est inconnu", () => {
    expect(normalizePrice({ ...baseLine, packSizeValue: undefined, packSizeUnit: undefined, printedUnit: "carton" })).toBeNull();
  });
});

describe("sélection et valorisation", () => {
  test("conserve l'ordre du catalogue, l'historique récent et les périodes vides", () => {
    const entries = mercuriale(createSeedLedger(), 12, new Date("2026-09-20"));

    expect(entries.map(({ product }) => product.id)).toEqual([
      "product-farine-t65",
      "product-huile-olive",
      "product-serviette",
    ]);
    expect(entries[0]?.history).toHaveLength(1);
    expect(entries[0]?.latest?.supplier).toBe("Maison du Lac");
    expect(entries[1]?.history).toEqual([]);
    expect(entries[1]?.latest).toBeUndefined();
  });

  test("choisit le dernier prix validé dans la fenêtre historique", () => {
    const ledger = createSeedLedger();
    const latest = latestValidatedPrice(ledger, "product-farine-t65", { asOf: new Date("2026-09-20"), months: 12 });
    expect(latest?.line.normalizedUnitPriceHT).toBe(12.5);
    expect(latest?.line.invoiceDate).toBe("2026-07-22");
  });

  test("ignore les lignes d'avoirs et de doublons dans la mercuriale", () => {
    const ledger = createSeedLedger();
    ledger.lines.push({
      ...ledger.lines[0],
      id: "excluded-line",
      normalizedUnitPriceHT: 999,
      excludedFromValuation: true,
      invoiceDate: "2026-09-19",
    });
    expect(latestValidatedPrice(ledger, "product-farine-t65", { asOf: new Date("2026-09-20"), months: 12 })?.line.id).not.toBe("excluded-line");
  });

  test("un instantané clôturé reste figé après un nouveau prix", () => {
    const ledger = createSeedLedger();
    const closed = valueInventory(ledger, { "product-farine-t65": 7 }, new Date("2026-09-20"));
    ledger.snapshots.push({
      id: "snap-closed",
      createdAt: "2026-09-20T10:00:00.000Z",
      closed: true,
      totalHT: closed.total,
      lines: closed.lines.map((line) => ({
        productId: line.product.id,
        productName: line.product.name,
        unit: line.product.unit,
        quantity: line.quantity,
        unitPriceHT: line.price,
        valueHT: line.value,
      })),
    });
    ledger.lines[0]!.normalizedUnitPriceHT = 99;
    expect(ledger.snapshots[0]?.totalHT).toBe(87.5);
    expect(ledger.snapshots[0]?.lines[0]?.unitPriceHT).toBe(12.5);
  });

  test("calcule le total stock HT sans muter les prix historiques", () => {
    const ledger = createSeedLedger();
    const result = valueInventory(ledger, { "product-farine-t65": 7, "product-huile-olive": 2, "product-serviette": 3 }, new Date("2026-09-20"));
    expect(result.lines.find((line) => line.product.id === "product-farine-t65")?.value).toBe(87.5);
    expect(result.total).toBe(87.5);
  });
});
