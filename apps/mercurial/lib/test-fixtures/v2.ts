import type {
  ExtractedInvoice,
  ExtractedLine,
  ObservedDecimal,
  ObservedText,
} from "../contracts";
export const printed = <T extends string>(value: T, text: string = value) => ({
  value,
  evidence: [{ page: 1, text }],
});
export function syntheticLine(
  overrides: Partial<ExtractedLine> = {},
): ExtractedLine {
  return {
    id: "line-coffee",
    position: 1,
    description: printed("Café synthétique") as ObservedText,
    supplierReference: printed("COF-01"),
    packaging: null,
    discounts: [
      {
        kind: "percent",
        value: "20",
        evidence: [{ page: 1, text: "remise 20%" }],
      },
    ],
    quantity: printed("8") as ObservedDecimal,
    quantityUnit: printed("kg"),
    packFactors: [],
    unitPrice: printed("30.52"),
    unitPriceColumn: printed("PU HT avant remise"),
    issues: [],
    priceBasis: {
      unit: "kg",
      quantity: "1",
      evidence: [{ page: 1, text: "PU HT / kg" }],
    },
    netAmount: printed("195.36"),
    kind: "product",
    rawText: "COF-01 Café synthétique 8 kg 30.52 remise 20% 195.36",
    ...overrides,
  };
}
export function syntheticInvoice(
  overrides: Partial<ExtractedInvoice> = {},
): ExtractedInvoice {
  return {
    id: "invoice-synthetic",
    documentId: "document-synthetic",
    pages: [1],
    kind: "purchase_invoice",
    seller: {
      name: printed("Fournisseur synthétique"),
      taxId: printed("FR00000000000"),
      address: null,
    },
    buyer: {
      name: printed("Restaurant synthétique", "Facturé à : Restaurant synthétique"),
      taxId: null,
      address: null,
    },
    number: printed("SYN-2026-001"),
    date: printed("2026-09-01"),
    currency: "EUR",
    lines: [syntheticLine()],
    charges: [],
    totals: {
      net: printed("195.36"),
      tax: printed("39.07"),
      gross: printed("234.43"),
    },
    evidence: [],
    issues: [],
    ...overrides,
  };
}
