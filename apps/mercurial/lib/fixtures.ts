import type { InvoiceDocument, InvoiceLine, Ledger, Product } from "./types";

const createdAt = "2026-09-01T09:00:00.000Z";

const products: Product[] = [
  {
    id: "product-farine-t65",
    name: "Farine T65",
    unit: "kg",
    aliases: ["farine t65", "farine de blé t65"],
    createdAt,
  },
  {
    id: "product-huile-olive",
    name: "Huile d'olive",
    unit: "L",
    aliases: ["huile olive", "huile d'olive vierge"],
    createdAt,
  },
  {
    id: "product-serviette",
    name: "Serviette papier",
    unit: "piece",
    aliases: ["serviettes", "serviette papier"],
    createdAt,
  },
];

const documents: InvoiceDocument[] = [
  {
    id: "document-synthetic-001",
    contentHash: "synthetic-hash-001",
    filename: "exemple-facture-juin.pdf",
    storagePath: "fixtures/exemple-facture-juin.pdf",
    source: "upload",
    supplier: "Maison du Lac",
    reference: "FAC-2026-0612",
    invoiceDate: "2026-07-22",
    kind: "invoice",
    status: "confirmed",
    extractionMethod: "embedded-text",
    extractedTextPreview: "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
    lineIds: ["line-synthetic-001", "line-synthetic-002"],
    importedAt: createdAt,
  },
  {
    id: "document-synthetic-002",
    contentHash: "synthetic-hash-002",
    filename: "exemple-facture-aout.pdf",
    storagePath: "fixtures/exemple-facture-aout.pdf",
    source: "mailbox",
    sourceMessageId: "synthetic-message-002",
    sourceSubject: "Facture fournisseur août",
    supplier: "Comptoir des Saveurs",
    reference: "FAC-2026-0819",
    invoiceDate: "2026-08-19",
    kind: "invoice",
    status: "review",
    extractionMethod: "ocr",
    extractedTextPreview: "Huile d'olive 6 bouteilles de 0,75 L",
    lineIds: ["line-synthetic-003"],
    importedAt: createdAt,
  },
];

const lines: InvoiceLine[] = [
  {
    id: "line-synthetic-001",
    documentId: "document-synthetic-001",
    productId: "product-farine-t65",
    supplier: "Maison du Lac",
    invoiceDate: "2026-07-22",
    invoiceReference: "FAC-2026-0612",
    originalDescription: "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
    quantity: 10,
    packSizeValue: 1,
    packSizeUnit: "kg",
    packagingText: "1 kg",
    printedUnit: "kg",
    unitPriceHT: 12.5,
    totalHT: 125,
    normalizedUnit: "kg",
    normalizedUnitPriceHT: 12.5,
    normalizedQuantity: 10,
    evidence: {
      text: "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
      source: "pdf-text",
    },
    status: "confirmed",
  },
  {
    id: "line-synthetic-002",
    documentId: "document-synthetic-001",
    productId: "product-serviette",
    supplier: "Maison du Lac",
    invoiceDate: "2026-07-22",
    invoiceReference: "FAC-2026-0612",
    originalDescription: "Serviette papier | 5 | carton | piece | 20,00 | 100,00",
    quantity: 5,
    packagingText: "carton (conditionnement absent)",
    printedUnit: "carton",
    unitPriceHT: 20,
    totalHT: 100,
    evidence: {
      text: "Serviette papier | 5 | carton | piece | 20,00 | 100,00",
      source: "pdf-text",
    },
    status: "review",
    reviewReason: "Le nombre de pièces par carton doit être confirmé.",
  },
  {
    id: "line-synthetic-003",
    documentId: "document-synthetic-002",
    productId: "product-huile-olive",
    supplier: "Comptoir des Saveurs",
    invoiceDate: "2026-08-19",
    invoiceReference: "FAC-2026-0819",
    originalDescription: "Huile d'olive 6 bouteilles de 0,75 L",
    quantity: 6,
    packSizeValue: 4.5,
    packSizeUnit: "L",
    packagingText: "6 × 0,75 L",
    printedUnit: "unknown",
    unitPriceHT: 24,
    totalHT: 24,
    discountPercent: 10,
    evidence: {
      text: "Huile d'olive 6 bouteilles de 0,75 L",
      source: "ocr",
    },
    status: "review",
    reviewReason: "Le conditionnement est détecté, mais la validation OCR est requise.",
  },
];

export function createSeedLedger(): Ledger {
  return {
    version: 1,
    establishmentId: "demo-establishment",
    demo: true,
    timezone: "Europe/Paris",
    currency: "EUR",
    historyMonths: 12,
    products: structuredClone(products),
    documents: structuredClone(documents),
    lines: structuredClone(lines),
    stocks: [
      {
        productId: "product-farine-t65",
        quantity: 7,
        version: 1,
        updatedAt: createdAt,
      },
    ],
    snapshots: [],
    imports: [],
    suppliers: [
      { id: "supplier-maison-du-lac", name: "Maison du Lac", createdAt },
      { id: "supplier-comptoir", name: "Comptoir des Saveurs", createdAt },
    ],
    alerts: [],
  };
}

/**
 * First-run catalogue for a storage root that has no ledger yet. Example
 * documents, lines and prices intentionally stay out: they are display-only
 * demo data and must never be persisted next to real imports.
 */
export function createInitialLedger(): Ledger {
  return {
    version: 1,
    demo: false,
    timezone: "Europe/Paris",
    currency: "EUR",
    historyMonths: 12,
    products: [],
    documents: [],
    lines: [],
    stocks: [],
    snapshots: [],
    imports: [],
    suppliers: [],
    alerts: [],
  };
}
