export const UNIT_OPTIONS = ["kg", "L", "piece"] as const;
export type NormalizedUnit = (typeof UNIT_OPTIONS)[number];

export const PRINTED_UNIT_OPTIONS = [
  "kg",
  "g",
  "L",
  "ml",
  "cl",
  "piece",
  "carton",
  "caisse",
  "colis",
  "boîte",
  "botte",
  "pack",
  "bidon",
  "bouteille",
  "sac",
  "unknown",
] as const;
export type PrintedUnit = (typeof PRINTED_UNIT_OPTIONS)[number];

export type DocumentKind =
  | "invoice"
  | "credit_note"
  | "quote"
  | "statement"
  | "delivery_note"
  | "order"
  | "dunning"
  | "price_list"
  | "invoice_notice"
  | "membership"
  | "tax_admin"
  | "irrelevant"
  | "unknown";

export type ReviewStatus = "confirmed" | "review" | "rejected" | "failed";

export const PRODUCT_CATEGORIES = [
  "fruits-legumes",
  "viandes",
  "poissons",
  "produits-laitiers",
  "epicerie",
  "boissons",
  "entretien",
  "consommables",
  "a-classer",
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export interface Product {
  id: string;
  name: string;
  unit: NormalizedUnit;
  aliases: string[];
  category?: ProductCategory;
  archivedAt?: string;
  createdAt: string;
}

export interface SourceEvidence {
  text: string;
  source: "pdf-text" | "ocr" | "ocr-rotated" | "spreadsheet" | "email" | "manual";
  page?: number;
}

export interface DocumentProvenance {
  source: "upload" | "mailbox";
  sourceMessageId?: string;
  sourceMailboxPath?: string;
  sourceOrdinal?: number;
  sourceByteOffset?: number;
  sourcePartPath?: string;
  sourceSubject?: string;
  sourceFrom?: string;
  capturedAt: string;
}

export interface InvoiceDocument {
  /** Shadow evidence can never enter authoritative valuation, even after a status edit. */
  pipeline?: "legacy" | "shadow-v1";
  id: string;
  /** Opaque generation used to reject a concurrent replay of the same original. */
  retryAttemptId?: string;
  contentHash: string;
  filename: string;
  storagePath: string;
  originalAvailable?: boolean;
  source: "upload" | "mailbox";
  sourceMessageId?: string;
  sourceMailboxPath?: string;
  sourceOrdinal?: number;
  sourceByteOffset?: number;
  sourcePartPath?: string;
  sourceSubject?: string;
  sourceFrom?: string;
  provenance?: DocumentProvenance[];
  supplier?: string;
  issuerKey?: string;
  reference?: string;
  issuerValid?: boolean;
  referenceValid?: boolean;
  businessKey?: string;
  invoiceDate?: string;
  totals?: { ht?: number; vat?: number; ttc?: number };
  reconciliationFailures?: string[];
  kind: DocumentKind;
  status: ReviewStatus;
  kindConfidence?: number;
  kindSource?: "rules" | "typesafe" | "user";
  reviewReason?: string;
  duplicateOf?: string;
  duplicateKind?: "content" | "business";
  duplicateExcluded?: boolean;
  isDuplicatePrint?: boolean;
  extractionState?: "embedded" | "ocr" | "ocr_rotated" | "sparse_text" | "encrypted" | "corrupt" | "empty";
  extractionRotation?: 0 | 90 | 180 | 270;
  extractionMethod?: "embedded-text" | "ocr";
  extractionSource?: SourceEvidence["source"];
  formatFamily?: string;
  twinFormat?: boolean;
  preferredSource?: "pdf" | "spreadsheet";
  structuredContentHash?: string;
  extractedTextPreview?: string;
  lineIds: string[];
  error?: string;
  importedAt: string;
}

export interface InvoiceLine {
  pipeline?: "legacy" | "shadow-v1";
  id: string;
  documentId: string;
  productId?: string;
  supplier?: string;
  invoiceDate?: string;
  invoiceReference?: string;
  originalDescription: string;
  quantity: number;
  quantity2?: number;
  packSizeValue?: number;
  packSizeUnit?: NormalizedUnit;
  packNotation?: string;
  packagingText?: string;
  printedUnit: PrintedUnit;
  unitPriceHT?: number;
  grossUnitPrice?: number;
  netUnitPrice?: number;
  totalHT?: number;
  lineNet?: number;
  discountAmount?: number;
  discountPercent?: number;
  normalizedUnit?: NormalizedUnit;
  normalizedUnitPriceHT?: number;
  normalizedQuantity?: number;
  evidence: SourceEvidence;
  status: ReviewStatus;
  reviewReason?: string;
  ai?: SemanticEvidence;
  /** @deprecated Physical stock lives on Ledger.stocks; never written by import. */
  stockQuantity?: number;
  feeKind?: "product" | "transport" | "consigne" | "deposit" | "rounding" | "free_gift" | "header";
  excludedFromValuation?: boolean;
  currency?: string;
}

export interface SemanticEvidence {
  provider: "typesafe" | "deterministic";
  model?: string;
  confidence?: number;
  probabilities?: Record<string, number>;
  questions?: Record<string, number>;
}

export interface InventorySnapshotLine {
  productId: string;
  productName: string;
  unit: NormalizedUnit;
  /** null = non compté ; 0 = compté vide. Ne jamais confondre les deux. */
  quantity: number | null;
  unitPriceHT?: number;
  valueHT?: number;
}

export interface InventorySnapshot {
  id: string;
  createdAt: string;
  countedAt?: string;
  closedAt?: string;
  closedBy?: string;
  closed?: boolean;
  /** Brouillon créé en rouvrant un instantané clôturé ; la clôture d'origine reste immuable. */
  reopenedFrom?: string;
  valuationMethod?: string;
  coverage?: { counted: number; uncounted: number; missingPrice: number };
  lines: InventorySnapshotLine[];
  totalHT: number;
}

export interface PhysicalStock {
  productId: string;
  /** null = not counted; 0 = counted empty. */
  quantity: number | null;
  version: number;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  aliases?: string[];
  createdAt: string;
}

export interface AlertItem {
  id: string;
  kind: "price_rise" | "unusual_price" | "stale_price" | "review" | "gmail_reauth" | "sync_delay";
  productId?: string;
  documentId?: string;
  message: string;
  status: "open" | "read" | "resolved" | "ignored";
  createdAt: string;
}

export interface ImportRun {
  id: string;
  source: "mailbox" | "upload";
  startedAt: string;
  finishedAt?: string;
  processedMessages: number;
  discoveredDocuments: number;
  importedDocuments: number;
  duplicateDocuments: number;
  failures: string[];
  coverage?: Record<string, {
    messages: number;
    messagesWithAttachments: number;
    attachmentOccurrences: number;
    pdfOccurrences?: number;
    emptyAttachmentOccurrences?: number;
    bodyOnlyMessages: number;
    bodyEvidenceOnly?: number;
    strictInvoiceDocuments?: number;
    priceListDocuments?: number;
    deliveryNoteDocuments?: number;
    attachmentBlackout?: boolean;
    coverageGap?: boolean;
  }>;
  resumeCursor?: { mailboxPath: string; ordinal: number; byteOffset?: number };
}

export interface Ledger {
  version: 1;
  establishmentId?: string;
  demo?: boolean;
  stockProjectionPending?: boolean;
  timezone?: string;
  currency?: string;
  historyMonths?: number;
  historyAfter?: string;
  historyBefore?: string;
  products: Product[];
  documents: InvoiceDocument[];
  lines: InvoiceLine[];
  stocks: PhysicalStock[];
  snapshots: InventorySnapshot[];
  imports: ImportRun[];
  suppliers?: Supplier[];
  alerts?: AlertItem[];
}

export interface NormalizedPrice {
  normalizedUnit: NormalizedUnit;
  normalizedUnitPriceHT: number;
  normalizedQuantity: number;
}
