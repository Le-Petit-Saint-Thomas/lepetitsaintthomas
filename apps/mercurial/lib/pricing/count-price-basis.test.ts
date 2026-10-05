import { describe, expect, it } from "vitest";
import type { ExtractedLine, PackFactor } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";

const evidence = (text: string) => [{ page: 1, text }];
const factor = (count: string, text: string, fromUnit: PackFactor["fromUnit"] = "pack", toUnit: PackFactor["toUnit"] = "piece"): PackFactor => ({
  factor: count, fromUnit, toUnit, evidence: evidence(text),
});
const counted = (overrides: Partial<ExtractedLine> = {}): ExtractedLine => {
  const text = "SACS synthétiques PAR 80";
  return syntheticLine({
    description: printed(text), supplierReference: null, packaging: printed(text),
    quantity: printed("3", "Quantité 3"), quantityUnit: printed("pack", text),
    packFactors: [factor("80", text)], nonContentMeasurements: [], discounts: [],
    unitPrice: printed("8"), unitPriceColumn: printed("Net"),
    priceBasis: { unit: "piece", quantity: "80", evidence: evidence(text) },
    netAmount: printed("24"), rawText: text, ...overrides,
  });
};
const assess = (line: ExtractedLine) => assessInvoice(syntheticInvoice({
  lines: [line], totals: { net: line.netAmount, tax: null, gross: null },
}), { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] }).lines[0];

describe("printed count packaging establishes an asserted price denominator", () => {
  // Rejecting PAR's terminal piece meaning would lose a coherent printed rate.
  it("values a complete contextual count without inventing a piece noun", () => {
    const line = counted();
    const result = assess(line);
    expect(result).toMatchObject({ status: "ready", baseQuantity: "240", unit: "piece", unitPrice: "0.10000000" });
    expect(result.printed).toEqual(line);
  });

  it("retains the equivalent explicitly recorded pack denominator", () => {
    expect(assess(counted({ priceBasis: { unit: "pack", quantity: "1", evidence: evidence("SACS synthétiques PAR 80") } })))
      .toMatchObject({ status: "ready", baseQuantity: "240", unit: "piece", unitPrice: "0.10000000" });
  });

  it.each([false, true])("uses the whole compound count with an ordered conversion (split=%s)", (split) => {
    const text = "SACS synthétiques PAR 4 X 15";
    expect(assess(counted({
      description: printed(text), packaging: printed(text), rawText: text,
      quantity: printed("1", "Quantité 1"), quantityUnit: printed("pack", text),
      packFactors: split ? [factor("4", text, "pack", "pack"), factor("15", text)] : [factor("60", text)],
      priceBasis: { unit: "piece", quantity: "60", evidence: evidence(text) },
      unitPrice: printed("12"), netAmount: printed("12"),
    }))).toMatchObject({ status: "ready", baseQuantity: "60", unit: "piece", unitPrice: "0.20000000" });
  });

  // A partial denominator can numerically reconcile with a different rate;
  // arithmetic must never rescue the unsupported part of a compound count.
  it.each(["4", "15"])("withholds a partial compound price denominator %s", (part) => {
    const text = "SACS synthétiques PAR 4 X 15 pieces";
    expect(assess(counted({
      description: printed(text), packaging: printed(text), rawText: text,
      quantity: printed("1", "Quantité 1"), quantityUnit: printed("pack", text),
      packFactors: [factor("60", text)],
      priceBasis: { unit: "piece", quantity: part, evidence: evidence(text) },
      unitPrice: printed(part), netAmount: printed("60"),
    }))).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it.each([
    "PAR 80", "PAR 80 pieces", "SACS Prix PAR 80", "SACS tarif PAR 80 pieces",
    "Prix | SACS PAR 80", "SACS PAR 80 | Prix / kg 5", "SACS PAR 80 kg",
    "SACS PAR 80g", "SACS PAR 80 mm", "SACS | PAR 80 pieces",
    "SACS PAR 80 pieces et PAR 40 pieces", "SACS PAR 80 X", "SACS PAR 40 pieces",
  ])("does not price from ambiguous or unrelated count-basis evidence: %s", (quote) => {
    expect(assess(counted({ priceBasis: { unit: "piece", quantity: "80", evidence: evidence(quote) } })))
      .toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("still withholds a genuine rate-times-count mismatch", () => {
    const result = assess(counted({ netAmount: printed("25") }));
    expect(result).toMatchObject({ status: "incomplete", unitPrice: null });
    expect(result.reasons).toContain("line_arithmetic_mismatch");
  });

  it("cannot use a count price basis to rescue an unsupported pack factor", () => {
    expect(assess(counted({ packFactors: [factor("79", "SACS synthétiques PAR 80")] })))
      .toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it("withholds crossed contextual package counts even when the rate reconciles", () => {
    expect(assess(counted({
      priceBasis: { unit: "piece", quantity: "40", evidence: evidence("SACS synthétiques PAR 40") },
      netAmount: printed("48"),
    }))).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("does not let an explicit piece suffix hide a contradictory contextual pack count", () => {
    expect(assess(counted({
      priceBasis: { unit: "piece", quantity: "40", evidence: evidence("SACS synthétiques PAR 40 pieces") },
      netAmount: printed("48"),
    }))).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("preserves an explicit piece denominator when the billed quantity is independently counted pieces", () => {
    expect(assess(counted({
      quantity: printed("240", "Quantité 240 pieces"), quantityUnit: printed("piece", "240 pieces"),
      priceBasis: { unit: "piece", quantity: "40", evidence: evidence("SACS synthétiques PAR 40 pieces") },
      netAmount: printed("48"),
    }))).toMatchObject({ status: "ready", baseQuantity: "240", unit: "piece", unitPrice: "0.20000000" });
  });

  it("retains an independently explicit price denominator differing from package contents", () => {
    expect(assess(counted({
      priceBasis: { unit: "piece", quantity: "40", evidence: evidence("Prix pour 40 pieces") },
      netAmount: printed("48"),
    }))).toMatchObject({ status: "ready", baseQuantity: "240", unit: "piece", unitPrice: "0.20000000" });
  });

  it.each([null, printed("piece", "Prix à l'unité")])("cannot use count-basis evidence to replace a missing or unsupported billed unit (%j)", (quantityUnit) => {
    expect(assess(counted({ quantityUnit }))).toMatchObject({
      status: "incomplete", baseQuantity: null, unitPrice: null,
    });
  });

  it("keeps the net-amount evidence gate when a printed net rate has no asserted basis", () => {
    expect(assess(counted({ priceBasis: null }))).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it.each(["SACS capacité 120 L PAR 80", "Boisson synthétique 75 cL PAR 80"])("does not make unresolved capacity or metric contents into a piece price: %s", (text) => {
    expect(assess(counted({
      description: printed(text), packaging: printed(text), rawText: text,
      quantityUnit: printed("pack", text), packFactors: [factor("80", text)],
      priceBasis: { unit: "piece", quantity: "80", evidence: evidence(text) },
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });
});
