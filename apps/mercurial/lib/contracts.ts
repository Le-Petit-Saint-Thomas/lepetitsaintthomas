import { z } from "zod";
import { decimalSchema, nonnegativeDecimalSchema } from "./decimal-contract";
import { clefScreeningReceiptSchema } from "./extraction/screening-receipt";
import { invoiceScreeningReceiptSchema } from "./extraction/screening-receipt";
import { nativePartyCatalogSchema } from "./extraction/native-source";
export { nativeLayoutSchema, nativePartyCatalogSchema } from "./extraction/native-source";
export type { NativeLayout, NativePartyCatalog } from "./extraction/native-source";
export { decimalSchema, nonnegativeDecimalSchema };
export const businessDateSchema = z.iso.date();
export const unitSchema = z.enum(["kg", "L", "piece"]);
/** Printed measurements retain their value and unit spelling; assessment alone converts
 * metric quantities to the normalized Unit. Evidence retains any other printed alias. */
export const rawMeasurementUnitSchema = z.enum([
  "kg",
  "g",
  "mg",
  "L",
  "l",
  "dL",
  "dl",
  "cL",
  "cl",
  "mL",
  "ml",
  "piece",
  "pack",
]);
export const quantityUnitSchema = rawMeasurementUnitSchema;
const id = z.string().min(1).max(200);
export const evidenceSchema = z.strictObject({
  page: z.number().int().positive(),
  text: z.string().min(1).max(10000),
});
export const evidenceListSchema = z.array(evidenceSchema).min(1);
const observed = <T extends z.ZodType>(value: T) =>
  z.strictObject({ value, evidence: evidenceListSchema });
export const observedDecimalSchema = observed(decimalSchema);
export const observedTextSchema = observed(z.string().min(1));
/** Each factor means units per one parent unit, e.g. 6 piece/pack then 75 cL/piece.
 * Product dimensions (130 L bin liner capacity) are never conversion factors. */
export const packFactorSchema = z.strictObject({
  factor: nonnegativeDecimalSchema.refine((value) => /[1-9]/.test(value)),
  fromUnit: quantityUnitSchema,
  toUnit: quantityUnitSchema,
  evidence: evidenceListSchema,
});
export const priceBasisSchema = z.strictObject({
  unit: quantityUnitSchema,
  quantity: nonnegativeDecimalSchema.refine((value) => /[1-9]/.test(value)),
  evidence: evidenceListSchema,
});
/** Source-supported object attributes, never product contents or count factors.
 * Their semantic role and exact quote remain auditable; omission cannot imply a role. */
export const nonContentMeasurementSchema = z.strictObject({
  value: nonnegativeDecimalSchema.refine((value) => /[1-9]/.test(value)),
  unit: rawMeasurementUnitSchema.exclude(["piece", "pack"]),
  kind: z.enum(["capacity", "dimension"]),
  evidence: evidenceListSchema,
});
export const extractedLineSchema = z.strictObject({
  id,
  position: z.number().int().positive(),
  description: observedTextSchema,
  supplierReference: observedTextSchema.nullable(),
  packaging: observedTextSchema.nullable(),
  nonContentMeasurements: z.array(nonContentMeasurementSchema).max(16).optional(),
  discounts: z.array(
    z.strictObject({
      kind: z.enum(["percent", "amount"]),
      value: decimalSchema,
      evidence: evidenceListSchema,
    }),
  ),
  quantity: observedDecimalSchema.nullable(),
  quantityUnit: observed(quantityUnitSchema).nullable(),
  packFactors: z.array(packFactorSchema),
  unitPrice: observedDecimalSchema.nullable(),
  unitPriceColumn: observedTextSchema.nullable(),
  issues: z.array(z.string()),
  priceBasis: priceBasisSchema.nullable(),
  netAmount: observedDecimalSchema.nullable(),
  kind: z.enum(["product", "fee", "tax", "discount", "unknown"]),
  rawText: z.string(),
});
export const partySchema = z.strictObject({
  name: observedTextSchema.nullable(),
  taxId: observedTextSchema.nullable(),
  address: observedTextSchema.nullable(),
});
const invoiceKindSchema = z.enum([
  "purchase_invoice",
  "credit_note",
  "delivery_note",
  "order",
  "quote",
  "price_list",
  "membership",
  "sales_invoice",
  "non_invoice",
  "unknown",
]);
const panelRectangleSchema = z.strictObject({
  x0: z.number().min(0).max(1), y0: z.number().min(0).max(1),
  x1: z.number().min(0).max(1), y1: z.number().min(0).max(1),
});
const panelIssuesSchema = z.array(z.string().min(1).max(1500)).max(40);
/** Literal model observations. Role labels and rectangles are not verified proof. */
export const visualPartyReviewSchema = z.strictObject({
  invoiceId: id, documentId: id,
  pages: z.array(z.number().int().positive()).min(1).max(16),
  invoiceNumber: z.string().max(300).nullable(),
  frameEvidence: z.array(z.strictObject({
    page: z.number().int().positive(), quote: z.string().min(1).max(1500), rectangle: panelRectangleSchema,
  })).max(32),
  panels: z.array(z.strictObject({
    id: z.string().min(1).max(120), page: z.number().int().positive(), rectangle: panelRectangleSchema,
    roleHypothesis: z.enum(["issuer", "billing_recipient", "shipping", "contact", "payment", "unknown"]),
    lines: z.array(z.strictObject({
      text: z.string().min(1).max(1500),
      tag: z.enum(["name", "address", "attention", "label", "contact", "legal_id", "other"]),
    })).min(1).max(160),
    issues: panelIssuesSchema,
  })).max(64),
  selectedIssuerPanelIds: z.array(z.string().min(1).max(120)).max(32),
  selectedBillingPanelIds: z.array(z.string().min(1).max(120)).max(32),
  issues: panelIssuesSchema,
});
const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);
export const visualPartyObservationSchema = z.strictObject({
  version: z.literal(1), provenance: z.literal("visual-model"),
  model: z.string().min(1).max(128), observedAt: z.iso.datetime(),
  sourceHash: sha256Schema, requestHash: sha256Schema, responseHash: sha256Schema,
  images: z.array(z.strictObject({ page: z.number().int().positive(), sha256: sha256Schema })).min(1).max(16),
  complete: z.boolean(), issues: panelIssuesSchema, review: visualPartyReviewSchema,
});
export type VisualPartyReview = z.infer<typeof visualPartyReviewSchema>;
export type VisualPartyObservation = z.infer<typeof visualPartyObservationSchema>;
export const nativePartySelectionSchema = z.strictObject({
  assignments: z.array(z.strictObject({ regionId: id, role: z.enum(["billing", "legal_issuer", "issuer_header", "shipping", "payment", "contact", "administrative", "invoice_metadata", "merchandise", "totals", "other_party", "unknown"]) })).max(128),
  billingRegionId: id,
  issuerLegalRegionIds: z.array(id).min(1).max(32),
  invoiceAnchorRegionIds: z.array(id).min(1).max(32),
  judgments: z.strictObject({
    recipientRole: z.enum(["billing", "shipping", "unknown", "conflicting"]),
    legalIssuerRelation: z.enum(["same_issuer", "different_party", "unknown", "conflicting"]),
    nativeRemainder: z.enum(["accounted", "unreadable", "unknown", "conflicting"]),
    imageNativeAgreement: z.enum(["agrees", "disagrees", "unknown"]),
    nonNativeContent: z.enum(["no_relevant_text", "relevant_text", "unknown"]),
  }),
  conflicts: panelIssuesSchema, issues: panelIssuesSchema,
});
export const nativePartyObservationSchema = z.strictObject({
  version: z.literal(1), provenance: z.literal("native-anchored-model-role"),
  sourceHash: sha256Schema, catalogHash: sha256Schema, imageHash: sha256Schema,
  requestHash: sha256Schema, responseHash: sha256Schema, model: z.string().min(1).max(128),
  observedAt: z.iso.datetime(), documentId: id, invoiceId: id, page: z.number().int().positive(),
  complete: z.boolean(), selection: nativePartySelectionSchema,
});
export type NativePartySelection = z.infer<typeof nativePartySelectionSchema>;
export type NativePartyObservation = z.infer<typeof nativePartyObservationSchema>;
const nativePartyAtomIdsSchema = z.array(id).min(1).max(2_000)
  .refine(values => new Set(values).size === values.length, "Source IDs must be unique");
const nativePartyBaselineIdsSchema = z.array(id).max(2_000)
  .refine(values => new Set(values).size === values.length, "Baseline IDs must be unique");
/** Source-only atom selection. Source existence/exhaustiveness is verified by its consumer. */
export const nativePartySelectionMercurialSchema = z.strictObject({
  version: z.literal(2),
  assignments: z.array(z.strictObject({ atomId: id, role: nativePartySelectionSchema.shape.assignments.element.shape.role }))
    .max(2_000).refine(values => new Set(values.map(value => value.atomId)).size === values.length, "Atom assignments must be unique"),
  billingRegionId: id,
  issuerNameAddressAtomIds: nativePartyAtomIdsSchema,
  issuerLegalAtomIds: nativePartyAtomIdsSchema,
  invoiceAnchorAtomIds: nativePartyAtomIdsSchema,
  table: z.strictObject({
    headerBaselineId: id,
    bodyBaselineIds: z.array(id).min(1).max(2_000)
      .refine(values => new Set(values).size === values.length, "Baseline IDs must be unique"),
    totalsBaselineIds: nativePartyBaselineIdsSchema,
  }),
  judgments: nativePartySelectionSchema.shape.judgments,
  conflicts: panelIssuesSchema, issues: panelIssuesSchema,
});
export const nativePartyObservationMercurialSchema = nativePartyObservationSchema.extend({
  version: z.literal(2), selection: nativePartySelectionMercurialSchema,
});
/** Strict version-aware contract; legacy JSON is retained without reinterpretation. */
export const nativePartyObservationAnySchema = z.discriminatedUnion("version", [
  nativePartyObservationSchema, nativePartyObservationMercurialSchema,
]);
export type NativePartySelectionMercurial = z.infer<typeof nativePartySelectionMercurialSchema>;
export type NativePartyObservationMercurial = z.infer<typeof nativePartyObservationMercurialSchema>;
export type NativePartyObservationAny = z.infer<typeof nativePartyObservationAnySchema>;
export const reviewFindingSchema = z.strictObject({
  code: z.string(),
  message: z.string(),
  lineId: id.optional(),
  blocksInvoice: z.boolean(),
  evidence: z.array(evidenceSchema).optional(),
  scope: z.enum(["eligibility", "financial"]),
});
export type ReviewFinding = z.infer<typeof reviewFindingSchema>;
export const extractionModelSchema = z.enum(["deepseek-v4.1-flash", "gpt-6-luna", "gpt-6.1-sol"]);
export type ExtractionModel = z.infer<typeof extractionModelSchema>;
const role = z.enum(["buyer", "issuer-header", "registered-issuer", "frame", "shipping", "contact", "payment", "table", "unknown"]);
const verdict = z.enum(["supported", "conflict", "unknown"]);
const identifier = z.string().min(1).max(100);
export const nativeSourceV3ResponseSchema = z.strictObject({
  version: z.literal(3), complete: z.boolean(),
  groups: z.array(z.strictObject({ id: identifier, role })).max(2000),
  rows: z.array(z.strictObject({ id: identifier, billedRole: z.enum(["product", "recipient", "other", "unknown"]),
    amountRole: z.enum(["explicit_ht", "extended_net_before_tax", "inclusive_of_tax", "unknown"]),
    continuations: z.array(z.enum(["same_billed_row", "other_role", "unknown"])).max(3) })).max(20),
  banks: z.array(z.strictObject({ id: identifier, role: z.enum(["bank_institution_only", "beneficiary_or_person", "unknown"]) })).max(2000),
  buyer: verdict, frame: verdict, issuerLink: verdict,
  image: z.enum(["none", "nontext_decoration", "issuer_mark_only", "competing_party_or_frame", "unrepresented_financial_text", "unknown"]),
  imageIssuerLink: verdict,
  issues: z.array(z.string().min(1).max(300)).max(32), conflicts: z.array(z.string().min(1).max(300)).max(32),
});
export type NativeSourceV3Response = z.infer<typeof nativeSourceV3ResponseSchema>;

export const extractedInvoiceSchema = z.strictObject({
  id,
  documentId: id,
  pages: z.array(z.number().int().positive()).min(1),
  clefScreening: clefScreeningReceiptSchema.optional(),
  invoiceScreening: invoiceScreeningReceiptSchema.optional(),
  // Added only by the server from the complete PDF/assignment result. An
  // exclusive assignment is not proof that the source contains one invoice.
  // Native pages are complete, unaltered and bounded; visual quotes never enter
  // this field. The provider response schema explicitly omits it.
  sourceContext: z.strictObject({
    providerModel: extractionModelSchema.optional(),
    exclusivePages: z.array(z.number().int().positive()),
    nativePages: z.array(evidenceSchema.extend({ text: z.string().min(1).max(8192) })).max(16),
  }).optional(),
  // Server-owned audit of the interpretation before a validated role recovery.
  // It preserves observations, including missing values, and is never proof of
  // current party roles. The provider cannot supply or request this field.
  priorPartyObservations: z.strictObject({
    kind: invoiceKindSchema,
    seller: partySchema,
    buyer: partySchema,
  }).optional(),
  // Added only by the server with the actual source/image/request hashes.
  // A model's panel selection or completeness claim never grants admission.
  visualPartyObservation: visualPartyObservationSchema.optional(),
  // A replaced inspection remains private audit data; it is not current proof.
  priorVisualPartyObservations: z.array(visualPartyObservationSchema).max(2).optional(),
  // Server-owned inspection obligation, retained even when no usable panel
  // response attaches. It never grants admission or comes from the provider.
  visualPartyReviewRequested: z.literal(true).optional(),
  nativePartySource: nativePartyCatalogSchema.optional(),
  nativePartyObservation: nativePartyObservationAnySchema.optional(),
  nativePartyReviewRequested: z.literal(true).optional(),
  nativeSourceV3: z.strictObject({
    version: z.literal(3), establishmentId: id, sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
    catalogHash: z.string().regex(/^[a-f0-9]{64}$/), imageHash: z.string().regex(/^[a-f0-9]{64}$/),
    registryHash: z.string().regex(/^[a-f0-9]{64}$/), response: nativeSourceV3ResponseSchema,
    manifestRef: z.string().min(1).max(300).optional(),
  }).optional(),
  // Server-computed audit snapshot. Assessment recomputes it from current
  // observations and trusted identity; provider responses cannot supply it.
  reviewFindings: z.array(reviewFindingSchema).optional(),
  kind: invoiceKindSchema,
  seller: partySchema,
  buyer: partySchema,
  number: observedTextSchema.nullable(),
  date: observed(businessDateSchema).nullable(),
  currency: z.literal("EUR").nullable(),
  lines: z.array(extractedLineSchema),
  charges: z.array(extractedLineSchema),
  // Literal informational money, not a billed row, fee or discount. Admission
  // verifies its free-transport label and amount against complete native source.
  nonBilledAmounts: z.array(z.strictObject({
    reason: z.literal("free_transport"),
    description: observedTextSchema,
    amount: observedDecimalSchema,
  })).max(32).optional(),
  totals: z.strictObject({
    net: observedDecimalSchema.nullable(),
    tax: observedDecimalSchema.nullable(),
    gross: observedDecimalSchema.nullable(),
  }),
  evidence: z.array(evidenceSchema),
  issues: z.array(z.string()),
});
export const extractionResultSchema = z.strictObject({
  documentId: id,
  invoices: z.array(extractedInvoiceSchema),
  pageCount: z.number().int().positive(),
  complete: z.boolean(),
  issues: z.array(z.string()),
});
export const assessedLineSchema = z.strictObject({
  id,
  position: z.number().int().positive(),
  description: z.string(),
  supplierReference: z.string().nullable(),
  variantKey: id,
  unit: unitSchema.nullable(),
  baseQuantity: nonnegativeDecimalSchema.nullable(),
  netAmount: decimalSchema.nullable(),
  unitPrice: nonnegativeDecimalSchema.nullable(),
  status: z.enum(["ready", "incomplete", "excluded"]),
  reasons: z.array(z.string()),
  printed: extractedLineSchema,
});
export const assessedInvoiceSchema = z.strictObject({
  id,
  documentId: id,
  status: z.enum(["accepted", "excluded", "indeterminate"]),
  reasons: z.array(z.string()),
  supplierKey: z.string().nullable(),
  supplierName: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  invoiceDate: businessDateSchema.nullable(),
  currency: z.literal("EUR"),
  lines: z.array(assessedLineSchema),
  reconciliation: z.enum(["matched", "mismatch", "incomplete"]),
  extracted: extractedInvoiceSchema,
});
export const mercurialeRowSchema = z.strictObject({
  id,
  variantKey: id,
  supplierKey: id,
  supplierName: z.string(),
  supplierReference: z.string().nullable(),
  description: z.string(),
  unit: unitSchema.nullable(),
  unitPrice: nonnegativeDecimalSchema.nullable(),
  invoiceDate: businessDateSchema,
  invoiceId: id,
  documentId: id,
  lineId: id,
  position: z.number().int().positive(),
  status: z.enum(["ready", "incomplete"]),
  reasons: z.array(z.string()),
});
export const inventoryLineSchema = z.strictObject({
  id,
  sourceLineId: id.nullable(),
  variantKey: id.nullable(),
  supplierName: z.string().nullable(),
  supplierReference: z.string().nullable(),
  description: z.string(),
  unit: unitSchema.nullable(),
  unitPrice: nonnegativeDecimalSchema.nullable(),
  quantity: nonnegativeDecimalSchema.nullable(),
  position: z.number().int().nonnegative(),
});
export const inventorySchema = z.strictObject({
  id,
  date: businessDateSchema,
  revision: z.number().int().nonnegative(),
  lines: z.array(inventoryLineSchema),
  incompleteCount: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
const patchBase = {
  inventoryId: id,
  expectedRevision: z.number().int().nonnegative(),
};
const editableLine = z.strictObject({
  supplierName: z.string().nullable().optional(),
  supplierReference: z.string().nullable().optional(),
  description: z.string(),
  unit: unitSchema.nullable(),
  unitPrice: nonnegativeDecimalSchema.nullable(),
  quantity: nonnegativeDecimalSchema.nullable(),
});
export const inventoryPatchSchema = z.discriminatedUnion("operation", [
  z.strictObject({
    ...patchBase,
    operation: z.literal("add-manual"),
    line: editableLine,
  }),
  z.strictObject({
    ...patchBase,
    operation: z.literal("add-from-mercuriale"),
    sourceLineId: id,
  }),
  z.strictObject({
    ...patchBase,
    operation: z.literal("update"),
    lineId: id,
    changes: editableLine.partial(),
  }),
  z.strictObject({ ...patchBase, operation: z.literal("remove"), lineId: id }),
]);
export const exportSnapshotSchema = z.strictObject({
  id,
  inventoryId: id,
  revision: z.number().int().nonnegative(),
  date: businessDateSchema,
  lines: z.array(
    inventoryLineSchema.extend({
      quantity: nonnegativeDecimalSchema,
      value: decimalSchema,
    }),
  ),
  total: decimalSchema,
  createdAt: z.iso.datetime(),
});
export const importOriginSchema = z.strictObject({
  kind: z.enum(["upload", "gmail", "archive", "legacy"]),
  externalId: id.nullable(),
  connectionId: id.nullable(),
});
export const importReceiptSchema = z.strictObject({
  documentId: id,
  taskId: id,
  status: z.enum([
    "queued",
    "duplicate",
    "processing",
    "completed",
    "failed",
    "suspended",
  ]),
});
export const pdfSourceSchema = z.strictObject({
  id,
  origin: importOriginSchema,
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  readBytes: z.custom<() => Promise<Uint8Array>>(
    (value) => typeof value === "function",
  ),
});

export type Unit = z.infer<typeof unitSchema>;
export type RawMeasurementUnit = z.infer<typeof rawMeasurementUnitSchema>;
export type QuantityUnit = z.infer<typeof quantityUnitSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type ObservedDecimal = z.infer<typeof observedDecimalSchema>;
export type ObservedText = z.infer<typeof observedTextSchema>;
export type PackFactor = z.infer<typeof packFactorSchema>;
export type NonContentMeasurement = z.infer<typeof nonContentMeasurementSchema>;
export type ExtractedLine = z.infer<typeof extractedLineSchema>;
export type ExtractedInvoice = z.infer<typeof extractedInvoiceSchema>;
export type ExtractionResult = z.infer<typeof extractionResultSchema>;
export type AssessedLine = z.infer<typeof assessedLineSchema>;
export type AssessedInvoice = z.infer<typeof assessedInvoiceSchema>;
export type MercurialeRow = z.infer<typeof mercurialeRowSchema>;
export type InventoryLine = z.infer<typeof inventoryLineSchema>;
export type Inventory = z.infer<typeof inventorySchema>;
export type InventoryPatch = z.infer<typeof inventoryPatchSchema>;
export type ExportSnapshot = z.infer<typeof exportSnapshotSchema>;
export type ImportOrigin = z.infer<typeof importOriginSchema>;
export type ImportReceipt = z.infer<typeof importReceiptSchema>;
export type PdfSource = z.infer<typeof pdfSourceSchema>;
/** Created only after authenticated membership verification; never accept this from JSON. */
export interface AccessContext {
  readonly userId: string;
  readonly establishmentId: string;
}
export interface ImportInput {
  context: AccessContext;
  bytes: Uint8Array;
  origin: ImportOrigin;
  filename: string;
}

/** Trusted server configuration, never model-produced evidence. */
export const buyerLegalIdentifierSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("siren"), value: z.string().regex(/^\d{9}$/) }),
  z.strictObject({ kind: z.literal("siret"), value: z.string().regex(/^\d{14}$/) }),
  z.strictObject({ kind: z.literal("fr_vat"), value: z.string().regex(/^FR[A-Z0-9]{2}\d{9}$/) }),
]);
export type BuyerLegalIdentifier = z.infer<typeof buyerLegalIdentifierSchema>;
/** Independently verified server configuration, never supplied to an extractor. */
export const buyerPostalIdentitySchema = z.strictObject({
  version: z.string().trim().min(1).max(120),
  sourceUrl: z.url({ protocol: /^https$/ }).max(2000),
  buyerNames: z.array(z.string().trim().min(1).max(300)).min(1).max(16),
  addressLines: z.array(z.string().trim().min(1).max(300)).min(1).max(8),
  countryNames: z.array(z.string().trim().min(1).max(120)).max(16),
  legalIds: z.array(buyerLegalIdentifierSchema).min(1).max(8).optional(),
}).superRefine((record, context) => {
  const ids = record.legalIds ?? [];
  const entities = ids.map(id => id.kind === "fr_vat" ? id.value.slice(-9) : id.value.slice(0, 9));
  if (new Set(entities).size > 1 || ids.some(id => new Set(ids.filter(other => other.kind === id.kind).map(other => other.value)).size > 1))
    context.addIssue({ code: "custom", path: ["legalIds"], message: "Legal identifiers must describe one compatible entity" });
});
export type BuyerPostalIdentity = z.infer<typeof buyerPostalIdentitySchema>;
export const assessmentIdentitySchema = z.strictObject({
  buyerNames: z.array(z.string().min(1)),
  buyerTaxIds: z.array(z.string().min(1)),
  buyerPostalIdentities: z.array(buyerPostalIdentitySchema).max(16).optional(),
}).superRefine((identity, context) => {
  const normalize = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  const approved = new Set(identity.buyerNames.map(normalize));
  for (const [index, record] of (identity.buyerPostalIdentities ?? []).entries()) {
    if (record.buyerNames.some(name => !approved.has(normalize(name))))
      context.addIssue({ code: "custom", path: ["buyerPostalIdentities", index, "buyerNames"],
        message: "Postal records must use already approved buyer names" });
  }
});
export type AssessmentIdentity = z.infer<typeof assessmentIdentitySchema>;
