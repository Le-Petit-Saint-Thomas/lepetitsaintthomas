import type {
  AssessmentIdentity,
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

export const syntheticNativeCustomerIdentity: AssessmentIdentity = { buyerNames: ["Restaurant témoin"], buyerTaxIds: ["FR00111111111"] };
export const syntheticNativeCustomerText = `Fournisseur synthétique
Ventes de fruits et légumes biologiques
20 rue Autre
44100 Autreville
Tél : 02 00 00 00 00
Numéro
Facture
SYN-2026-001 | Restaurant témoin
14 rue Fictive
Date : 01/09/2026
44000 Exemple
Code client | Date d'échéance | Mode de règlement
CL00001 | 22/09/2026 | Chèque à 21 jours NET
N° de TVA Intracom : | FR00111111111
Commercial : Alice Exemple
Date de livraison : 01/09/2026
Description | Qté | Unité | P.U. HT | Montant HT | TVA
Transformé de : Bon de livraison N° BL-SYN-001 du 01/ 09/ 2026. | 0,00 | 0,00 | 0,00 | 0,00
Réception ATELIER | 0,00 | 0,00 | 0,00 | 0,00
Carotte | 2 KG | 3,00 | 6,00 | 5,50
Coriandre | 4 BOTTE | 1,10 | 4,40 | 5,50
Taux | Base HT | Montant TVA | Total HT | 10,40
Autres Taxes | 0,00
5,50 | 10,40 | 0,57
Total TVA | 0,57
Total TTC | 10,97
Coordonnées bancaires société : | Net à payer | 10,97 €
Siret : 22222222200011 - APE : 4721Z - N° TVA intracom : FR00222222222
1 sur 1`;

export function withSyntheticCustomerVisualObservation(input: ExtractedInvoice): ExtractedInvoice {
  const rectangle = { x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.9 };
  const panel = (id: string, lines: string[], roleHypothesis: "issuer" | "billing_recipient") => ({ id, page: 1, rectangle, roleHypothesis,
    lines: lines.map(text => ({ text, tag: "other" as const })), issues: [] });
  return { ...input, visualPartyReviewRequested: true, visualPartyObservation: {
    version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash", observedAt: "2026-09-01T00:00:00.000Z",
    sourceHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64), images: [{ page: 1, sha256: "d".repeat(64) }], complete: true, issues: [],
    review: { invoiceId: input.id, documentId: input.documentId, pages: [1], invoiceNumber: "SYN-2026-001",
      frameEvidence: [{ page: 1, quote: "Facture\nSYN-2026-001", rectangle }], panels: [
        panel("buyer", ["Restaurant témoin", "14 rue Fictive", "44000 Exemple", "N° de TVA Intracom : FR00111111111"], "billing_recipient"),
        panel("issuer", ["Fournisseur synthétique", "20 rue Autre", "44100 Autreville", "Siret : 22222222200011 - APE : 4721Z - N° TVA intracom : FR00222222222"], "issuer"),
      ], selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["issuer"], issues: [] },
  } };
}
