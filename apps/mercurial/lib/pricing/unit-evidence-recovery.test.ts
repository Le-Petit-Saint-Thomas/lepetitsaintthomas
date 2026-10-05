import { describe, expect, it } from "vitest";
import type { ExtractedLine, PackFactor } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";

const evidence = (text: string) => [{ page: 1, text }];
const factor = (
  value: string,
  fromUnit: PackFactor["fromUnit"],
  toUnit: PackFactor["toUnit"],
  text: string,
): PackFactor => ({
  factor: value,
  fromUnit,
  toUnit,
  evidence: evidence(text),
});
const product = (overrides: Partial<ExtractedLine> = {}) =>
  syntheticLine({
    description: printed("Article synthétique"),
    supplierReference: null,
    quantity: printed("4", "4 pièces"),
    quantityUnit: printed("piece", "4 pièces"),
    packaging: null,
    packFactors: [],
    discounts: [],
    unitPrice: null,
    unitPriceColumn: null,
    priceBasis: null,
    netAmount: printed("24"),
    rawText: "",
    ...overrides,
  });
const assess = (line: ExtractedLine) =>
  assessInvoice(
    syntheticInvoice({
      lines: [line],
      totals: { net: line.netAmount, tax: null, gross: null },
    }),
    { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] },
  ).lines[0];
const withheld = { status: "incomplete", baseQuantity: null, unitPrice: null };

describe("scoped contents headers and count-pack recovery", () => {
  it.each([
    "Cont (L) 0,60",
    "Cont. (L) | 0,60",
    "Contenance (L)\n0,60",
    "Contents (L): 0.60",
  ])("establishes contents from a scoped header and its value: %s", (quote) => {
    const line = product({
      quantity: printed("4", "Nb. Bout 4"),
      quantityUnit: printed("piece", "Nb. Bout 4"),
      packFactors: [factor("0.6", "piece", "L", quote)],
    });
    const result = assess(line);
    expect(result).toMatchObject({
      status: "ready",
      baseQuantity: "2.4",
      unit: "L",
      unitPrice: "10.00000000",
    });
    expect(result.printed).toEqual(line);
  });
  it("preserves the printed metric unit instead of accepting a silently rescaled factor", () => {
    expect(
      assess(
        product({ packFactors: [factor("60", "piece", "cL", "Cont (cL) 60")] }),
      ),
    ).toMatchObject({ status: "ready", baseQuantity: "2.4", unit: "L" });
    expect(
      assess(
        product({ packFactors: [factor("0.6", "piece", "L", "Cont (cL) 60")] }),
      ),
    ).toMatchObject(withheld);
  });
  it.each([
    "L 0,60",
    "Cont 0,60",
    "Prix / L 0,60",
    "Prix Cont (L) 0,60",
    "Cont (L) Prix 0,60",
    "Cont (L) | Prix | 0,60",
    "Cont (L) | 0,40 | 0,60",
    "Cont (L)\n0,40\n0,60",
    "Référence 0,60 | Cont (L) | 0,40",
    "Dimensions (L) 0,60",
    "Capacité (L) 0,60",
  ])(
    "does not borrow a factor from ambiguous or unrelated header context: %s",
    (quote) => {
      expect(
        assess(product({ packFactors: [factor("0.6", "piece", "L", quote)] })),
      ).toMatchObject(withheld);
    },
  );
  it("cannot use the bottle abbreviation as a final piece unit or borrow its count from price context", () => {
    expect(
      assess(
        product({
          quantity: printed("4", "Nb. Bout 4"),
          quantityUnit: printed("piece", "Nb. Bout 4"),
        }),
      ),
    ).toMatchObject(withheld);
    expect(
      assess(
        product({
          quantity: printed("4", "Prix Nb. Bout 4"),
          quantityUnit: printed("piece", "Prix Nb. Bout 4"),
          packFactors: [factor("60", "piece", "cL", "60 cL")],
        }),
      ),
    ).toMatchObject(withheld);
  });
  it.each([
    "SACS synthétiques PAR 80",
    "Boîtes de rangement synthétiques PAR 80",
    "SACS 150 X 250 PAR 80",
  ])("establishes explicit contextual count packaging: %s", (quote) => {
    expect(
      assess(
        product({
          quantity: printed("3", "Quantité 3"),
          quantityUnit: printed("pack", quote),
          packFactors: [factor("80", "pack", "piece", quote)],
        }),
      ),
    ).toMatchObject({
      status: "ready",
      baseQuantity: "240",
      unit: "piece",
      unitPrice: "0.10000000",
    });
  });
  it("requires the full ordered count product for contextual compound packs", () => {
    const quote = "SACS synthétiques PAR 4 X 15";
    const input = product({
      quantity: printed("1", "1 carton"),
      quantityUnit: printed("pack", "carton"),
      packFactors: [
        factor("4", "pack", "pack", quote),
        factor("15", "pack", "piece", quote),
      ],
    });
    expect(assess(input)).toMatchObject({
      status: "ready",
      baseQuantity: "60",
      unit: "piece",
    });
    expect(
      assess({ ...input, packFactors: [factor("60", "pack", "piece", quote)] }),
    ).toMatchObject({ status: "ready", baseQuantity: "60", unit: "piece" });
    for (const n of ["4", "15"])
      expect(
        assess({ ...input, packFactors: [factor(n, "pack", "piece", quote)] }),
      ).toMatchObject(withheld);
    expect(
      assess({
        ...input,
        packFactors: [
          factor("15", "piece", "pack", quote),
          factor("4", "pack", "piece", quote),
        ],
      }),
    ).toMatchObject(withheld);
  });
  it.each([
    "PAR 80",
    "PAR 80 pièces",
    "Article référence 80",
    "SACS 150 X 250",
    "SACS Prix PAR 80",
    "SACS PAR 80 kg",
    "SACS PAR 80g",
    "SACS | PAR 80",
    "SACS PAR 80 | Prix / kg 5",
    "SACS PAR 80 pièces et PAR 40 pièces",
    "SACS PAR 80 X",
    "SACS PAR 80 X 2",
    "SACS PAR 80 mm",
    "SACS PAR 80 X 2 cm",
    "SACS tarif PAR 80",
    "Prix | SACS PAR 80",
  ])("does not invent or truncate a contextual count: %s", (quote) => {
    // The price-neighbor case deliberately asks for kg, not the printed piece count.
    const unit = quote.includes("Prix / kg") ? "kg" : "piece";
    expect(
      assess(
        product({
          quantity: printed("4", "4 cartons"),
          quantityUnit: printed("pack", "cartons"),
          packFactors: [
            factor(
              quote.endsWith("X 2 cm") ? "160" : "80",
              "pack",
              unit,
              quote,
            ),
          ],
        }),
      ),
    ).toMatchObject(withheld);
  });
  it("keeps contents in a scoped header from becoming an unexplained final piece count", () => {
    const line = product({
      description: printed("SACS synthétiques"),
      packaging: printed("Cont (L) 0,60"),
      quantity: printed("4", "4 cartons"),
      quantityUnit: printed("pack", "cartons"),
      packFactors: [factor("80", "pack", "piece", "SACS PAR 80")],
    });
    expect(assess(line)).toMatchObject(withheld);
  });
  it("retains capacity and broad competing-measurement vetoes", () => {
    const quote = "SACS capacité 120 L PAR 80";
    expect(
      assess(
        product({
          description: printed("SACS capacité 120 L"),
          quantity: printed("4", "4 cartons"),
          quantityUnit: printed("pack", "carton"),
          packFactors: [factor("80", "pack", "piece", quote)],
        }),
      ),
    ).toMatchObject(withheld);
    const row = "BARQUETTE 250G | Quantité | 3";
    expect(
      assess(
        product({
          description: printed("BARQUETTE 250G"),
          quantity: printed("3", row),
          quantityUnit: printed("piece", row),
          packFactors: [factor("250", "piece", "g", "BARQUETTE 250G")],
        }),
      ),
    ).toMatchObject(withheld);
  });
  it.each([{ roles: undefined }, { roles: [] }] as const)(
    "rejects printed empty-container capacity without model roles (%j)",
    ({ roles }) => {
      const description = "Récipients vides, capacité 0,80 L";
      expect(
        assess(
          product({
            description: printed(description),
            quantity: printed("3", "Nb. Bout 3"),
            quantityUnit: printed("piece", "Nb. Bout 3"),
            packFactors: [factor("0.8", "piece", "L", "Cont (L) 0,80")],
            nonContentMeasurements: roles ? [...roles] : undefined,
          }),
        ),
      ).toMatchObject(withheld);
    },
  );
  it("also preserves the annotated empty-container veto", () => {
    const description = "Récipients vides, capacité 0,80 L";
    expect(
      assess(
        product({
          description: printed(description),
          quantity: printed("3", "Nb. Bout 3"),
          quantityUnit: printed("piece", "Nb. Bout 3"),
          packFactors: [factor("0.8", "piece", "L", "Cont (L) 0,80")],
          nonContentMeasurements: [
            {
              value: "0.8",
              unit: "L",
              kind: "capacity",
              evidence: evidence(description),
            },
          ],
        }),
      ),
    ).toMatchObject(withheld);
  });
  it.each([
    "Bouteilles vides 0,80 L",
    "Bouteilles vides de 0,80 L",
    "Empty bottles 0.80 L",
    "Capacity of 0.80 L",
    "Capacité totale du récipient 0,80 L",
    "Récipients 0,80 L de capacité",
    "Dimension nominale 0,80 L",
    "Récipients vides, capacité 800 mL",
    "Capacité (L) 0,80",
  ])("vetoes a source-associated capacity or dimension: %s", (description) => {
    expect(
      assess(
        product({
          description: printed("Article synthétique", description),
          packFactors: [factor("0.8", "piece", "L", "Cont (L) 0,80")],
        }),
      ),
    ).toMatchObject(withheld);
  });
  it("checks packaging evidence and direct quantities as well as conversion factors", () => {
    expect(
      assess(
        product({
          packaging: printed("Capacité 0,80 L"),
          packFactors: [factor("0.8", "piece", "L", "Cont (L) 0,80")],
        }),
      ),
    ).toMatchObject(withheld);
    expect(
      assess(
        product({
          description: printed("Récipient vide, capacité 0,80 L"),
          quantity: printed("0.8", "0,80 L"),
          quantityUnit: printed("L", "L"),
        }),
      ),
    ).toMatchObject(withheld);
  });
  it.each([
    "Boisson synthétique 0,80 L",
    "Boisson 0,80 L ; capacité du casier 8 L",
    "Capacité 0,80 kg ; boisson 0,80 L",
    "Dimensions 8 kg ; boisson 0,80 L",
    "Capacité non précisée. Boisson synthétique 0,80 L",
  ])(
    "does not suppress beverage contents due to an unrelated role or measurement: %s",
    (description) => {
      expect(
        assess(
          product({
            description: printed(description),
            packFactors: [factor("0.8", "piece", "L", "Cont (L) 0,80")],
          }),
        ),
      ).toMatchObject({
        status: "ready",
        baseQuantity: "3.2",
        unit: "L",
        unitPrice: "7.50000000",
      });
    },
  );

  it("does not borrow a printed object capacity as a coherent-looking price denominator", () => {
    const result = assess(
      product({
        description: printed("Récipient synthétique, capacité 0,80 L"),
        quantity: printed("4", "4 L"),
        quantityUnit: printed("L", "L"),
        unitPrice: printed("4.8"),
        unitPriceColumn: printed("Prix NET"),
        priceBasis: {
          quantity: "0.8",
          unit: "L",
          evidence: evidence("0,80 L"),
        },
      }),
    );
    expect(result).toMatchObject({
      status: "incomplete",
      baseQuantity: "4",
      unitPrice: null,
    });
    expect(result.reasons).toContain("line_arithmetic_mismatch");
  });
  it.each([
    "rawText", "supplierReference", "quantity", "quantityUnit", "unitPrice",
    "unitPriceColumn", "netAmount", "packFactor", "priceBasis", "discount",
  ])("retains negative row evidence even when narrow descriptions omit it: %s", (placement) => {
    const quote = "Récipients vides, capacité 0,80 L";
    const line = product({ packFactors: [factor("0.8", "piece", "L", "Cont (L) 0,80")] });
    if (placement === "rawText") line.rawText = quote + " | Cont (L) 0,80";
    else if (placement === "packFactor") line.packFactors[0].evidence.push(...evidence(quote));
    else if (placement === "priceBasis") {
      line.priceBasis = { quantity: "1", unit: "piece", evidence: [...evidence("pièces"), ...evidence(quote)] };
    } else if (placement === "discount") {
      line.discounts = [{ kind: "percent", value: "0", evidence: evidence(quote) }];
    } else {
      const key = placement as "supplierReference" | "quantity" | "quantityUnit" | "unitPrice" | "unitPriceColumn" | "netAmount";
      if (key === "supplierReference") line.supplierReference = printed("SYN-REF");
      if (key === "unitPrice") line.unitPrice = printed("6");
      if (key === "unitPriceColumn") line.unitPriceColumn = printed("PU HT");
      line[key]!.evidence.push(...evidence(quote));
    }
    expect(assess(line)).toMatchObject(withheld);
  });
  it("recognizes only the adjacent negative capacity-header cell in a complete row", () => {
    const line = product({
      packFactors: [factor("0.8", "piece", "L", "Cont (L) 0,80")],
      rawText: "Récipient synthétique | Capacité (L) | 0,80 | Cont (L) | 0,80",
    });
    expect(assess(line)).toMatchObject(withheld);
    expect(assess({ ...line, rawText: "Capacité (L) | 8 | 0,80 | Boisson 0,80 L" }))
      .toMatchObject({ status: "ready", baseQuantity: "3.2", unit: "L" });
  });
  it("conservatively withholds equal-value object collisions but retains different-value contents", () => {
    const line = product({
      packFactors: [factor("0.8", "piece", "L", "Cont (L) 0,80")],
      rawText: "Boisson 0,80 L ; capacité du casier 0,80 L",
    });
    expect(assess(line)).toMatchObject(withheld);
    expect(assess({ ...line, rawText: "Boisson 0,80 L ; capacité du casier 8 L" }))
      .toMatchObject({ status: "ready", baseQuantity: "3.2", unit: "L" });
  });
  it("never treats raw row text as positive quantity or conversion proof", () => {
    const line = product({
      rawText: "4 bouteilles de 0,80 L",
      quantity: printed("4"),
      quantityUnit: printed("piece", "Quantité"),
      packFactors: [factor("0.8", "piece", "L", "0,80")],
    });
    expect(assess(line)).toMatchObject(withheld);
  });
});
