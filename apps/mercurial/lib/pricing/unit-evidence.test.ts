import { describe, expect, it } from "vitest";
import type { ExtractedLine, NonContentMeasurement, PackFactor } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";

const evidence = (text: string) => [{ page: 1, text }];
const factor = (value: string, fromUnit: PackFactor["fromUnit"], toUnit: PackFactor["toUnit"], text: string): PackFactor => ({
  factor: value, fromUnit, toUnit, evidence: evidence(text),
});
const capacity = (value: string, unit: NonContentMeasurement["unit"], text: string): NonContentMeasurement => ({
  value, unit, kind: "capacity", evidence: evidence(text),
});
const product = (overrides: Partial<ExtractedLine> = {}): ExtractedLine => syntheticLine({
  description: printed("Article synthétique"), supplierReference: null,
  quantity: printed("2"), quantityUnit: printed("piece", "2 pièces"),
  packaging: null, packFactors: [], discounts: [], unitPrice: null,
  unitPriceColumn: null, priceBasis: null, netAmount: printed("10"),
  rawText: "Article synthétique | 2 pièces | 10,00", ...overrides,
});
const assess = (line: ExtractedLine) => assessInvoice(syntheticInvoice({
  lines: [line], totals: { net: line.netAmount, tax: null, gross: null },
}), { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] }).lines[0];

describe("source evidence establishes units before price admission", () => {
  it("supports an observed pouch quantity with its printed metric contents", () => {
    const row = "Café synthétique poche 2 kg";
    expect(assess(product({ description: printed(row), quantity: printed("3", "Qté\n3"),
      quantityUnit: printed("pack", `Qté\n3\n${row}`), packaging: printed("poche 2 kg", row),
      packFactors: [factor("2", "pack", "kg", row)], netAmount: printed("30") })))
      .toMatchObject({ status: "ready", unit: "kg", baseQuantity: "6", unitPrice: "5.00000000" });
  });
  it.each(["boîte de 4 sachets", "Thé glacé Touareg boîte de 4 sachets Dammann", "Coffret Palace bois 4 sachets cristal Dammann"])("supports a complete contained sachet count: %s", row => {
    expect(assess(product({ description: printed(row), quantity: printed("2", "Qté\n2"),
      quantityUnit: printed("pack", `Qté\n2\n${row}`), packaging: printed(row),
      packFactors: [factor("4", "pack", "piece", row)], netAmount: printed("16") })))
      .toMatchObject({ status: "ready", unit: "piece", baseQuantity: "8", unitPrice: "2.00000000" });
  });
  it.each(["Thé 4 sachets", "boîte de 4 sachets ; coffret de 8 sachets", "prix boîte de 4 sachets 16 €", "boîte de 4 kg",
    "Lot de 2 coffrets de 4 sachets", "Boîte sans 4 sachets", "Boîte de 4 sachets plus 2 offerts",
    "Boîte ne contient pas 4 sachets", "Boîte de 4 sachets non inclus", "Boîte de 4 sachets NON INCLUS",
    "Coffret NON INCLUS 4 sachets", "NE CONTIENT PAS Boîte de 4 sachets", "Boîte de 4 sachets manquants",
    "Boîte de 4 sachets minimum", "Boîte de 4 sachets Camille", "Coffret Inconnu bois 4 sachets cristal"])("does not create a count from ambiguous %s", row => {
    expect(assess(product({ description: printed(row), quantity: printed("2", "Qté\n2"),
      quantityUnit: printed("pack", `Qté\n2\n${row}`), packaging: printed(row),
      packFactors: [factor("4", "pack", "piece", row)] })).status).toBe("incomplete");
  });
  it.each(["botte", "bottes", "bunch", "bunches"])("prices a counted produce bunch without inventing its weight (%s)", (unit) => {
    const row = `Persil synthétique en bottes | 3 | ${unit} | 1.30 | 3.90`;
    expect(assess(product({ description: printed("Persil synthétique en bottes", row),
      quantity: printed("3", row), quantityUnit: printed("piece", row),
      unitPrice: printed("1.30"), unitPriceColumn: printed("PU HT"), netAmount: printed("3.90"), rawText: row,
    }))).toMatchObject({ status: "ready", baseQuantity: "3", unit: "piece", unitPrice: "1.30000000" });
    expect(assess(product({ quantity: printed("3", row), quantityUnit: printed("kg", row) })))
      .toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it("establishes a quoted quantity from its neighboring numeric and unit columns", () => {
    const row = "Boisson synthétique | 18 | bouteilles | 75 cL par bouteille | 11.70 | 210.60";
    expect(assess(product({ description: printed("Boisson synthétique", row),
      quantity: printed("18", row), quantityUnit: printed("piece", row),
      packaging: printed("75 cL par bouteille", row), packFactors: [factor("75", "piece", "cL", row)],
      unitPrice: printed("11.70"), unitPriceColumn: printed("PU HT"),
      priceBasis: { quantity: "1", unit: "piece", evidence: evidence(row) }, netAmount: printed("210.60"),
    }))).toMatchObject({ status: "ready", baseQuantity: "13.5", unit: "L", unitPrice: "15.60000000" });
  });

  it.each([
    ["2", "Quantité | 2 | cartons | Prix unitaire HT/kg | 5,00", "Prix unitaire HT/kg"],
    ["2", "Article | 2 | g | sachet | 5,00 | 10,00", "kg"],
    ["200", "Quantité | 2 | kg | Prix unitaire HT | 200", "kg"],
  ])("does not borrow a kg quantity from another pipe column (%s; %s)", (value, row, unitQuote) => {
    expect(assess(product({ quantity: printed(value, row), quantityUnit: printed("kg", unitQuote) })))
      .toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it("does not treat a neighboring P.U. column as a counted unit", () => {
    const row = "Quantité | 2 | P.U. | 5,00 | 10,00";
    expect(assess(product({ quantity: printed("2", row), quantityUnit: printed("piece", row) })))
      .toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it("does not let the same number in a price column override a quoted container quantity", () => {
    const row = "Quantité | 2 | cartons | Prix unitaire HT | 2 | kg";
    expect(assess(product({ quantity: printed("2", row), quantityUnit: printed("kg", row) })))
      .toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it.each([
    ["2", "Quantité | 2 | cartons | Prix / Qté | 2 | kg"],
    ["5", "Article | 2 | cartons | 5.00 | kg | 10.00"],
    ["2", "Prix / Qté | 2 | kg"],
  ])("withholds an ambiguous or competing quantity-like column (%s; %s)", (value, row) => {
    expect(assess(product({ quantity: printed(value, row), quantityUnit: printed("kg", row) })))
      .toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it.each([
    ["5", []],
    ["5", [capacity("130", "L", "Sacs synthétiques 130 L")]],
    ["100", []],
  ] as const)("keeps independent count-factor and capacity guards after pipe quantity support (%s; %j)", (count, roles) => {
    const row = "Sacs synthétiques 130 L | 1 | carton | C/5X20 | 10,00 | 10,00";
    expect(assess(product({ description: printed("Sacs synthétiques 130 L", row),
      quantity: printed("1", row), quantityUnit: printed("pack", row), packaging: printed("C/5X20", row),
      packFactors: [factor(count, "pack", "piece", row)], nonContentMeasurements: [...roles],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it.each(["P.U. HT 5,00", "P. U. HT", "Prix à l'unité"])(
    "does not establish a piece quantity from a price heading: %s",
    (quote) => {
      expect(assess(product({ quantityUnit: printed("piece", quote) })))
        .toMatchObject({ status: "incomplete", unit: null, baseQuantity: null, unitPrice: null });
    },
  );

  it.each([
    ["2 cartons", "Prix unitaire HT / kg"],
    ["2 cartons", "kg"],
    ["2 g", "kg"],
    ["2", "Prix unitaire HT / kg"],
  ])("rejects a quantity quote %s mislabeled kg from %s", (quantityQuote, unitQuote) => {
    expect(assess(product({ quantity: printed("2", quantityQuote), quantityUnit: printed("kg", unitQuote) })))
      .toMatchObject({ status: "incomplete", unit: null, baseQuantity: null, unitPrice: null });
  });

  it("does not replace a contradicted raw quantity with a computed value", () => {
    const input = product({ quantity: printed("200", "Quantité : 2 kg"), quantityUnit: printed("kg") });
    const result = assess(input);
    expect(result).toMatchObject({ status: "incomplete", unit: null, baseQuantity: null, unitPrice: null });
    expect(result.printed).toEqual(input);
  });

  it.each(["Quantité : 1 250,50 kg", "1\u202f250,50 kg", "1250.50 kg"])(
    "preserves the raw quantity through supported printed locale formatting: %s",
    (quote) => {
      expect(assess(product({ quantity: printed("1250.5", quote), quantityUnit: printed("kg", "Poids kg"), netAmount: printed("2501") })))
        .toMatchObject({ status: "ready", baseQuantity: "1250.5", unit: "kg", unitPrice: "2.00000000" });
    },
  );

  it.each([null, printed("C/6")])("keeps unaccounted metric contents incomplete after a count conversion (%j)", (packaging) => {
    expect(assess(product({ description: printed("Boisson synthétique 75 cL C/6"),
      quantity: printed("2", "2 cartons"), quantityUnit: printed("pack", "cartons"),
      packaging, packFactors: [factor("6", "pack", "piece", "C/6")], netAmount: printed("90"),
    }))).toMatchObject({ status: "incomplete", unit: null, baseQuantity: null, unitPrice: null });
  });

  it("supports a counted object whose capacity is separately quoted with source context", () => {
    expect(assess(product({ description: printed("Récipient synthétique capacité 130 L ; modèle compact"),
      nonContentMeasurements: [capacity("130", "L", "Récipient synthétique capacité 130 L")],
    }))).toMatchObject({ status: "ready", baseQuantity: "2", unit: "piece", unitPrice: "5.00000000" });
  });

  it.each([
    capacity("131", "L", "Récipient synthétique capacité 130 L"),
    capacity("130", "cL", "Récipient synthétique capacité 130 L"),
    { ...capacity("130", "L", "Récipient synthétique capacité 130 L"), evidence: [{ page: 2, text: "Récipient synthétique capacité 130 L" }] },
    capacity("130", "L", "Autre objet capacité 130 L"),
    capacity("130", "L", "130 L"),
    capacity("130", "L", "cipient synthétique capacité 130 L"),
  ])("rejects an unsupported non-content interpretation (%j)", (measurement) => {
    expect(assess(product({ description: printed("Récipient synthétique capacité 130 L"),
      quantityUnit: printed("pack", "carton"), packaging: printed("C/6"),
      packFactors: [factor("6", "pack", "piece", "C/6")], nonContentMeasurements: [measurement],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it("does not let one documented capacity account for a separate unresolved metric measurement", () => {
    expect(assess(product({ description: printed("Récipient synthétique capacité 130 L"),
      quantityUnit: printed("pack", "carton"), packaging: printed("C/6 ; 500 g"),
      packFactors: [factor("6", "pack", "piece", "C/6")],
      nonContentMeasurements: [capacity("130", "L", "Récipient synthétique capacité 130 L")],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it("never consumes an annotated object capacity as a metric contents factor", () => {
    expect(assess(product({ description: printed("Récipient synthétique capacité 130 L"),
      packFactors: [factor("130", "piece", "L", "Récipient synthétique capacité 130 L")],
      nonContentMeasurements: [capacity("130", "L", "Récipient synthétique capacité 130 L")],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it("never consumes an annotated object capacity as a direct product quantity", () => {
    expect(assess(product({ description: printed("Récipient synthétique capacité 130 L"),
      quantity: printed("130", "Récipient synthétique capacité 130 L"), quantityUnit: printed("L"),
      nonContentMeasurements: [capacity("130", "L", "Récipient synthétique capacité 130 L")],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unit: null, unitPrice: null });
  });

  it.each(["2", "500 g", "1 L", "7 kg", "boîte", "bouteilles", "sachet", "0.750"])(
    "withholds a final piece price when its unit evidence is only %s",
    (quote) => {
      const input = product({ quantityUnit: printed("piece", quote) });
      const result = assess(input);
      expect(result).toMatchObject({ status: "incomplete", unit: null, baseQuantity: null, unitPrice: null });
      expect(result.reasons).toContain("base_quantity_unestablished");
      expect(result.printed).toEqual(input);
    },
  );

  it.each(["2 pièces", "PCE", "2 pcs", "unité", "à l'unité", "U.", "2 each"])(
    "retains independently documented piece quantities: %s",
    (quote) => {
      expect(assess(product({ quantityUnit: printed("piece", quote) }))).toMatchObject({
        status: "ready", unit: "piece", baseQuantity: "2", unitPrice: "5.00000000",
      });
    },
  );

  it("does not reinterpret an unlabelled format as litres", () => {
    const input = product({ description: printed("Boisson synthétique 0.750"),
      quantityUnit: printed("piece", "bouteilles"),
      packFactors: [factor("0.750", "piece", "L", "0.750")],
    });
    expect(assess(input)).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it.each([
    ["kg", "g"], ["kg", "2"], ["L", "cL"], ["L", "bouteilles"],
  ] as const)("rejects %s when its observed unit evidence instead says %s", (unit, quote) => {
    expect(assess(product({ quantityUnit: printed(unit, quote) }))).toMatchObject({
      status: "incomplete", baseQuantity: null, unitPrice: null,
    });
  });

  it.each([
    ["kg", "kilogrammes", "kg", "2"], ["g", "grammes", "kg", "0.002"],
    ["g", "gr", "kg", "0.002"], ["g", "gr.", "kg", "0.002"],
    ["g", "grs", "kg", "0.002"], ["g", "grs.", "kg", "0.002"],
    ["L", "litres", "L", "2"], ["cL", "centilitres", "L", "0.02"],
  ] as const)("accepts the printed metric alias %s / %s", (unit, quote, normalizedUnit, quantity) => {
    expect(assess(product({ quantityUnit: printed(unit, quote) }))).toMatchObject({
      status: "ready", unit: normalizedUnit, baseQuantity: quantity,
    });
  });

  it("allows a container count when a documented metric conversion establishes its contents", () => {
    expect(assess(product({ quantity: printed("18"), quantityUnit: printed("piece", "bouteilles"),
      packFactors: [factor("75", "piece", "cL", "bouteille de 75 cL")],
      netAmount: printed("210.60"),
    }))).toMatchObject({ status: "ready", unit: "L", baseQuantity: "13.5", unitPrice: "15.60000000" });
  });

  it("does not accept an invented conversion factor from unrelated numeric evidence", () => {
    expect(assess(product({ quantityUnit: printed("piece", "bouteille"),
      packFactors: [factor("75", "piece", "cL", "bouteille de 50 cL")],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it("does not borrow a factor from an unrelated number beside a different metric quantity", () => {
    expect(assess(product({ quantityUnit: printed("piece", "sachet"),
      packFactors: [factor("500", "piece", "g", "référence 500 ; sachet de 50 g")],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it.each(["5", "20"])("does not truncate count-pack notation to the factor %s", (value) => {
    expect(assess(product({ quantityUnit: printed("pack", "carton"),
      packFactors: [factor(value, "pack", "piece", "C/5X20")],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it("accepts the complete count product when the extractor records it as one evidenced factor", () => {
    expect(assess(product({ quantity: printed("1"), quantityUnit: printed("pack", "carton"),
      packFactors: [factor("100", "pack", "piece", "C/5X20")],
    }))).toMatchObject({ status: "ready", unit: "piece", baseQuantity: "100", unitPrice: "0.10000000" });
  });

  it("does not accept a metric measurement as evidence for a final piece conversion", () => {
    expect(assess(product({ quantityUnit: printed("pack", "carton"),
      packFactors: [factor("500", "pack", "piece", "500 g")],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it("retains count notation followed by a descriptive source word", () => {
    expect(assess(product({ quantity: printed("1"), quantityUnit: printed("pack", "carton"),
      packaging: printed("C/500 feuilles"), packFactors: [factor("500", "pack", "piece", "C/500 feuilles")],
    }))).toMatchObject({ status: "ready", unit: "piece", baseQuantity: "500", unitPrice: "0.02000000" });
  });

  it.each(["C/500 g", "C/500g", "C/500 grammes", "C/500 x"])(
    "does not turn metric or incomplete notation into counted pieces: %s", (quote) => {
      expect(assess(product({ quantity: printed("1"), quantityUnit: printed("pack", "carton"),
        packFactors: [factor("500", "pack", "piece", quote)],
      }))).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
    },
  );

  it.each(["gr", "gr.", "grs", "grs."])(
    "does not reinterpret the printed mass abbreviation %s as a count word", (unit) => {
      expect(assess(product({ description: printed(`Préparation synthétique 500 ${unit}`),
        quantity: printed("1"), quantityUnit: printed("pack", "carton"),
        packaging: printed(`C/500 ${unit}`), packFactors: [factor("500", "pack", "piece", `C/500 ${unit}`)],
      }))).toMatchObject({ status: "incomplete", unit: null, baseQuantity: null, unitPrice: null });
    },
  );

  it("does not let a capacity annotation turn a metric package size into a piece count", () => {
    expect(assess(product({ description: printed("Récipient synthétique capacité 500 mL"),
      quantity: printed("1"), quantityUnit: printed("pack", "carton"),
      packaging: printed("C/500 mL"), packFactors: [factor("500", "pack", "piece", "C/500 mL")],
      nonContentMeasurements: [capacity("500", "mL", "Récipient synthétique capacité 500 mL")],
    }))).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it.each([
    ["Sacs synthétiques 130 L", "C/5X20", [factor("5", "pack", "pack", "C/5X20"), factor("20", "pack", "piece", "C/5X20")], "100", "0.10000000", [capacity("130", "L", "Sacs synthétiques 130 L")]],
    ["Feuilles synthétiques", "C/500", [factor("500", "pack", "piece", "C/500")], "500", "0.02000000", []],
  ] as const)("preserves evidenced count-pack notation for %s", (description, packaging, factors, quantity, price, measurements) => {
    expect(assess(product({ description: printed(description), quantity: printed("1"),
      quantityUnit: printed("pack", "carton"), packaging: printed(packaging), packFactors: [...factors],
      nonContentMeasurements: [...measurements],
    }))).toMatchObject({ status: "ready", unit: "piece", baseQuantity: quantity, unitPrice: price });
  });

  it("preserves complete piece counts when the packaging quote also contains object capacity", () => {
    expect(assess(product({ description: printed("Sacs synthétiques capacité 130 L"),
      quantity: printed("1"), quantityUnit: printed("pack", "carton"),
      packaging: printed("C/5X20", "Sacs capacité 130 L C/5X20"),
      nonContentMeasurements: [capacity("130", "L", "Sacs synthétiques capacité 130 L")],
      packFactors: [factor("5", "pack", "pack", "C/5X20"), factor("20", "pack", "piece", "C/5X20")],
      netAmount: printed("20"),
    }))).toMatchObject({ status: "ready", unit: "piece", baseQuantity: "100", unitPrice: "0.20000000" });
  });

  it("uses an explicit per-piece net basis after a complete piece-count conversion despite capacity text", () => {
    expect(assess(product({ description: printed("Sacs synthétiques capacité 130 L"),
      quantity: printed("1"), quantityUnit: printed("pack", "carton"), packaging: printed("C/5X20"),
      nonContentMeasurements: [capacity("130", "L", "Sacs synthétiques capacité 130 L")],
      packFactors: [factor("5", "pack", "pack", "C/5X20"), factor("20", "pack", "piece", "C/5X20")],
      unitPrice: printed("0.20"), unitPriceColumn: printed("PU net HT / PCE"),
      priceBasis: { quantity: "1", unit: "piece", evidence: evidence("PU net HT / PCE") },
      netAmount: printed("20"),
    }))).toMatchObject({ status: "ready", unit: "piece", baseQuantity: "100", unitPrice: "0.20000000" });
  });

  it("leaves an explicit metric package incomplete when no conversion from pieces was extracted", () => {
    expect(assess(product({ packaging: printed("500 g"), quantityUnit: printed("piece", "PCE") })))
      .toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it("withholds direct piece valuation when a metric designation remains unaccounted for", () => {
    const input = product({ description: printed("Préparation synthétique 500 g"),
      quantityUnit: printed("piece", "PCE"), packaging: null, packFactors: [],
    });
    expect(assess(input)).toMatchObject({ status: "incomplete", unit: null, baseQuantity: null, unitPrice: null });
    expect(assess(input).printed).toEqual(input);
  });

  it("does not authorize a printed net basis from a number alone", () => {
    expect(assess(product({ quantityUnit: printed("kg"), quantity: printed("0.333"),
      unitPrice: printed("15"), unitPriceColumn: printed("PU NET HT"),
      priceBasis: { quantity: "1", unit: "kg", evidence: evidence("15") }, netAmount: printed("5.00"),
    }))).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("does not invent a per-hundred price basis to make a net rate reconcile", () => {
    expect(assess(product({ quantityUnit: printed("kg"), quantity: printed("0.333"),
      unitPrice: printed("1500"), unitPriceColumn: printed("PU NET HT / kg"),
      priceBasis: { quantity: "100", unit: "kg", evidence: evidence("PU NET HT / kg") }, netAmount: printed("5.00"),
    }))).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("retains coherent printed net precision through an evidenced metric package conversion", () => {
    expect(assess(product({ quantityUnit: printed("piece", "sachet"),
      packFactors: [factor("500", "piece", "g", "sachet de 500 g")],
      unitPrice: printed("4.237"), unitPriceColumn: printed("Prix net HT"),
      priceBasis: { unit: "piece", quantity: "1", evidence: evidence("par sachet") },
      netAmount: printed("8.47"),
    }))).toMatchObject({ status: "ready", unit: "kg", baseQuantity: "1", unitPrice: "8.47400000" });
  });
});
