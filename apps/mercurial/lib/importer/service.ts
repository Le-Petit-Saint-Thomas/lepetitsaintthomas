import { logEvent, logRef, observe, setLogContext } from "../server-log";
import { createHash } from "node:crypto";
import { access, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { classifyWithTypeSafe, matchProductWithTypeSafe, requireTypeSafeClient, structureInvoiceWithTypeSafe, TYPESAFE_STRUCTURE_ERROR, verifyLineWithTypeSafe } from "../ai/typesafe";
import { mergePurchaseLines, shouldRecoverInvoiceStructure } from "../ai/structure";
import { attachProductAutonomously } from "../auto-match";
import { isShadowEvidence } from "../acceptance";
import { applyBusinessDuplicateState, BUSINESS_DUPLICATE_LINE_REASON, BUSINESS_DUPLICATE_MISMATCH_REASON, BUSINESS_DUPLICATE_REASON, businessDuplicateTotalsMismatch, clearBusinessDuplicateState, reconcileBusinessDuplicateSet } from "../business-duplicates";
import { findCompatibleProduct } from "../catalogue";
import { applyNormalizedPrice } from "../pricing";
import { readPrivateOriginal, storePrivateOriginal } from "../private-storage";
import { contentHash, mutateLedger, mutateRetryableDocument, readLedgerForWrite } from "../store";
import type { DocumentProvenance, ImportRun, InvoiceDocument, InvoiceLine, Ledger } from "../types";
import { normalizeIssuer, normalizeReference, parseInvoiceText } from "./parser";
import { extractPdfText } from "./pdf";
import { parseMbox, type MailboxMessage } from "./mbox";
import { parseStructuredAttachment, type StructuredInvoiceEvidence } from "./structured";

export interface ImportedPdf {
  content: Buffer;
  filename: string;
  source: InvoiceDocument["source"];
  userId?: string;
  /** Production import leaves this unset so Jev is required. Tests/offline fixtures set false. */
  useExternalAi?: boolean;
  signal?: AbortSignal;
  sourceMessageId?: string;
  sourceMailboxPath?: string;
  sourceOrdinal?: number;
  sourceByteOffset?: number;
  sourcePartPath?: string;
  sourceSubject?: string;
  sourceFrom?: string;
  /** Operator replay: reprocess this stored document in place instead of appending a new record. */
  retryDocumentId?: string;
  /** Background retry (Gmail): reprocess an existing failed document with the same content instead of returning duplicate. */
  retryFailedDocument?: boolean;
  structuredEvidence?: {
    contentHash: string;
    partPath?: string;
    evidence: StructuredInvoiceEvidence;
  };
}

export interface MailboxImportOptions {
  /** Production import leaves this unset so Jev is required. Tests/offline fixtures set false. */
  useExternalAi?: boolean;
}

export interface ImportPdfResult {
  status: "imported" | "duplicate";
  document?: InvoiceDocument;
  error?: string;
  retryableFailure?: boolean;
}

export interface RetryDocumentResult {
  status: "retried" | "not_found" | "not_retryable";
  document?: InvoiceDocument;
  error?: string;
}

export interface RetryDocumentOptions {
  /** Tests/offline fixtures only: production retry requires Jev like any import. */
  useExternalAi?: boolean;
  signal?: AbortSignal;
}

export interface MailboxCoverage {
  messages: number;
  messagesWithAttachments: number;
  attachmentOccurrences: number;
  pdfOccurrences: number;
  bodyOnlyMessages: number;
  emptyAttachmentOccurrences: number;
  bodyEvidenceOnly: number;
  strictInvoiceDocuments: number;
  priceListDocuments: number;
  deliveryNoteDocuments: number;
  attachmentBlackout?: boolean;
  coverageGap?: boolean;
}

export interface MailboxImportProgress {
  id: string;
  state: "running" | "done" | "failed";
  sourceLabel: string;
  userId?: string;
  useExternalAi?: boolean;
  currentFile?: string;
  processedMessages: number;
  discoveredDocuments: number;
  importedDocuments: number;
  duplicateDocuments: number;
  failures: string[];
  coverage: Record<string, MailboxCoverage>;
  resumeCursor?: { mailbox: string; ordinal: number; byteOffset: number };
  startedAt: string;
  finishedAt?: string;
}

const jobs = new Map<string, MailboxImportProgress>();

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${createHash("sha1").update(Math.random().toString()).digest("hex").slice(0, 8)}`;
}

function normalizeIdentityPart(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr-FR").replace(/[^a-z0-9]+/g, " ").trim();
}

export function businessKeyFor(issuer: string | undefined, reference: string | undefined, invoiceDate: string | undefined): string | undefined {
  if (!issuer || !reference || !invoiceDate) return undefined;
  return createHash("sha256").update(`${normalizeIdentityPart(issuer)}|${normalizeIdentityPart(reference)}|${invoiceDate}`).digest("hex");
}

function kindFromDeterministicAndSemantic(deterministic: ReturnType<typeof parseInvoiceText>, semanticKind: InvoiceDocument["kind"] | undefined): InvoiceDocument["kind"] {
  // Explicit document evidence is a safety boundary. TypeSafe may refine an
  // unknown document, but cannot turn a delivery note, credit, quote, or
  // price list into a purchase invoice.
  if (deterministic.kind !== "unknown" && deterministic.kind !== "irrelevant") return deterministic.kind;
  return semanticKind ?? deterministic.kind;
}

function markLineForReview(line: InvoiceLine, reason: string, exclude = false): void {
  line.status = line.status === "failed" ? "failed" : "review";
  line.excludedFromValuation = line.excludedFromValuation || exclude;
  if (!line.reviewReason?.includes(reason)) line.reviewReason = line.reviewReason ? `${line.reviewReason} ${reason}` : reason;
}

function provenanceFromInput(input: ImportedPdf, capturedAt: string): DocumentProvenance {
  return {
    source: input.source,
    sourceMessageId: input.sourceMessageId,
    sourceMailboxPath: input.sourceMailboxPath,
    sourceOrdinal: input.sourceOrdinal,
    sourceByteOffset: input.sourceByteOffset,
    sourcePartPath: input.sourcePartPath,
    sourceSubject: input.sourceSubject,
    sourceFrom: input.sourceFrom,
    capturedAt,
  };
}

function provenanceEntries(input: ImportedPdf, capturedAt: string): DocumentProvenance[] {
  const entries = [provenanceFromInput(input, capturedAt)];
  if (input.structuredEvidence) {
    entries.push({
      source: input.source,
      sourceMessageId: input.sourceMessageId,
      sourceMailboxPath: input.sourceMailboxPath,
      sourceOrdinal: input.sourceOrdinal,
      sourceByteOffset: input.sourceByteOffset,
      sourcePartPath: input.structuredEvidence.partPath,
      sourceSubject: input.sourceSubject,
      sourceFrom: input.sourceFrom,
      capturedAt,
    });
  }
  return entries;
}

function provenanceFromDocument(document: InvoiceDocument): DocumentProvenance {
  return {
    source: document.source,
    sourceMessageId: document.sourceMessageId,
    sourceMailboxPath: document.sourceMailboxPath,
    sourceOrdinal: document.sourceOrdinal,
    sourceByteOffset: document.sourceByteOffset,
    sourcePartPath: document.sourcePartPath,
    sourceSubject: document.sourceSubject,
    sourceFrom: document.sourceFrom,
    capturedAt: document.importedAt,
  };
}

function provenanceKey(entry: DocumentProvenance): string {
  return [entry.source, entry.sourceMessageId, entry.sourceMailboxPath, entry.sourceOrdinal, entry.sourceByteOffset, entry.sourcePartPath, entry.sourceSubject, entry.sourceFrom].join("\u0000");
}

function commitImportedDocument(ledger: Ledger, document: InvoiceDocument, retryTarget: InvoiceDocument | undefined, preserveRetryLines = false): InvoiceDocument {
  if (!retryTarget) {
    ledger.documents.push(document);
    return document;
  }
  const replaced: InvoiceDocument = {
    ...document,
    id: retryTarget.id,
    importedAt: retryTarget.importedAt,
    provenance: mergeProvenance(retryTarget, document),
  };
  const index = ledger.documents.findIndex((candidate) => candidate.id === retryTarget.id);
  if (index === -1) ledger.documents.push(replaced);
  else ledger.documents[index] = replaced;
  if (!preserveRetryLines) ledger.lines = ledger.lines.filter((line) => line.documentId !== retryTarget.id);
  return replaced;
}

function retryDecisionState(ledger: Ledger, documentId: string): string {
  const document = ledger.documents.find((candidate) => candidate.id === documentId);
  return JSON.stringify({
    document: document
      ? {
          status: document.status,
          reviewReason: document.reviewReason,
          error: document.error,
          duplicateKind: document.duplicateKind,
          duplicateOf: document.duplicateOf,
          duplicateExcluded: document.duplicateExcluded,
          isDuplicatePrint: document.isDuplicatePrint,
          pipeline: document.pipeline,
        }
      : undefined,
    lines: ledger.lines
      .filter((line) => line.documentId === documentId)
      .map((line) => ({
        id: line.id,
        status: line.status,
        reviewReason: line.reviewReason,
        excludedFromValuation: line.excludedFromValuation,
        unitPriceHT: line.unitPriceHT,
        totalHT: line.totalHT,
        netUnitPrice: line.netUnitPrice,
        discountAmount: line.discountAmount,
        discountPercent: line.discountPercent,
        lineNet: line.lineNet,
        normalizedUnit: line.normalizedUnit,
        normalizedUnitPriceHT: line.normalizedUnitPriceHT,
        normalizedQuantity: line.normalizedQuantity,
        packSizeValue: line.packSizeValue,
        packSizeUnit: line.packSizeUnit,
        pipeline: line.pipeline,
      })),
  });
}

function hasShadowProvenance(ledger: Ledger, document: InvoiceDocument): boolean {
  return isShadowEvidence(document) || ledger.lines.some((line) => line.documentId === document.id && isShadowEvidence(line));
}

function reconcileImportedDocument(
  ledger: Ledger,
  document: InvoiceDocument,
  lines: InvoiceLine[],
  products: Ledger["products"],
  retryDocumentId?: string,
): { document: InvoiceDocument; lines: InvoiceLine[] } {
  const nextDocument = structuredClone(document);
  const nextLines = structuredClone(lines);
  const hadBusinessDuplicate = nextDocument.duplicateKind === "business";
  const businessDuplicate = nextDocument.businessKey
    ? ledger.documents.find((candidate) => candidate.id !== retryDocumentId && candidate.status !== "rejected" && !candidate.duplicateExcluded && candidate.businessKey === nextDocument.businessKey && candidate.contentHash !== nextDocument.contentHash)
    : undefined;
  if (businessDuplicate) applyBusinessDuplicateState(nextDocument, nextLines, businessDuplicate);
  else if (hadBusinessDuplicate) clearBusinessDuplicateState(nextDocument, nextLines);
  else nextDocument.duplicateExcluded = Boolean(nextDocument.isDuplicatePrint || nextDocument.kind === "credit_note");

  const availableProducts = [...ledger.products];
  for (const line of nextLines) {
    if (!line.productId || availableProducts.some((product) => product.id === line.productId)) continue;
    const proposed = products.find((product) => product.id === line.productId);
    if (!proposed) continue;
    const compatible = findCompatibleProduct(proposed.name, proposed.unit, availableProducts);
    if (compatible.length === 1) {
      line.productId = compatible[0]!.id;
      continue;
    }
    availableProducts.push(proposed);
    ledger.products.push(proposed);
  }
  return { document: nextDocument, lines: nextLines };
}

async function persistImportedDocument(
  input: ImportedPdf,
  document: InvoiceDocument,
  retryTarget: InvoiceDocument | undefined,
  lines: InvoiceLine[] = [],
  products: Ledger["products"] = [],
  expectedReviewState?: string,
  preserveRetryLines = false,
): Promise<{ document: InvoiceDocument; superseded: boolean; retryableFailure: boolean }> {
  if (!retryTarget) {
    let persisted = document;
    let superseded = false;
    let retryableFailure = false;
    await mutateLedger(input.userId, (current) => {
      persisted = document;
      superseded = false;
      retryableFailure = false;
      const existing = current.documents.find((candidate) => candidate.contentHash === document.contentHash);
      if (existing) {
        existing.provenance = mergeProvenance(existing, document);
        persisted = existing;
        superseded = true;
        retryableFailure = Boolean(input.retryFailedDocument) && existing.status === "failed" && !hasShadowProvenance(current, existing);
        return { result: undefined };
      }
      const reconciled = reconcileImportedDocument(current, document, lines, products);
      persisted = commitImportedDocument(current, reconciled.document, undefined);
      current.lines.push(...reconciled.lines.map((line) => ({ ...line, documentId: persisted.id })));
      return { result: undefined };
    });
    return { document: persisted, superseded, retryableFailure };
  }

  const expectedAttemptId = retryTarget.retryAttemptId;
  const attemptId = newId("retry");
  const result = await mutateRetryableDocument(retryTarget.id, (current) => {
    const currentTarget = current.documents.find((candidate) => candidate.id === retryTarget.id);
    if (!currentTarget) throw new Error("Document introuvable.");
    const previousBusinessKey = currentTarget.businessKey;
    const reconciled = preserveRetryLines
      ? { document: { ...currentTarget, ...document, kind: currentTarget.kind, lineIds: currentTarget.lineIds, retryAttemptId: attemptId }, lines: [] }
      : reconcileImportedDocument(current, { ...document, retryAttemptId: attemptId }, lines, products, currentTarget.id);
    const persisted = commitImportedDocument(current, reconciled.document, currentTarget, preserveRetryLines);
    current.lines.push(...reconciled.lines.map((line) => ({ ...line, documentId: persisted.id })));
    if (!preserveRetryLines) {
      if (previousBusinessKey) reconcileBusinessDuplicateSet(current, previousBusinessKey);
      if (persisted.businessKey && persisted.businessKey !== previousBusinessKey) reconcileBusinessDuplicateSet(current, persisted.businessKey);
    }
    return persisted;
  }, input.userId, (current) =>
    current.documents.find((candidate) => candidate.id === retryTarget.id)?.retryAttemptId === expectedAttemptId &&
    (expectedReviewState === undefined || retryDecisionState(current, retryTarget.id) === expectedReviewState));
  const current = result.ledger.documents.find((candidate) => candidate.id === retryTarget.id);
  if (!result.applied || !result.value) {
    if (!current) throw new Error("Document introuvable.");
    return { document: current, superseded: true, retryableFailure: current.status === "failed" && !hasShadowProvenance(result.ledger, current) };
  }
  return { document: result.value, superseded: false, retryableFailure: false };
}

function importOutcome(
  persisted: { document: InvoiceDocument; superseded: boolean; retryableFailure: boolean },
  error?: string,
): ImportPdfResult {
  if (persisted.superseded) return { status: "duplicate", document: persisted.document, retryableFailure: persisted.retryableFailure || undefined };
  return { status: "imported", document: persisted.document, error };
}

function mergeProvenance(target: InvoiceDocument, next: InvoiceDocument): DocumentProvenance[] {
  const merged = [...(target.provenance ?? [provenanceFromDocument(target)])];
  for (const entry of next.provenance ?? []) {
    if (!merged.some((existing) => provenanceKey(existing) === provenanceKey(entry))) merged.push(entry);
  }
  return merged;
}

function extractionStateFromError(error: unknown): InvoiceDocument["extractionState"] {
  const message = error instanceof Error ? error.message : String(error);
  if (/password|encrypted/i.test(message)) return "encrypted";
  if (/corrupt|xref|trailer|not a pdf|syntax error/i.test(message)) return "corrupt";
  return "empty";
}

function failedDocument(input: ImportedPdf, id: string, hash: string, storagePath: string, capturedAt: string, error: string, state: InvoiceDocument["extractionState"]): InvoiceDocument {
  return {
    id,
    contentHash: hash,
    filename: input.filename,
    storagePath,
    source: input.source,
    sourceMessageId: input.sourceMessageId,
    sourceMailboxPath: input.sourceMailboxPath,
    sourceOrdinal: input.sourceOrdinal,
    sourceByteOffset: input.sourceByteOffset,
    sourcePartPath: input.sourcePartPath,
    sourceSubject: input.sourceSubject,
    sourceFrom: input.sourceFrom,
    provenance: provenanceEntries(input, capturedAt),
    structuredContentHash: input.structuredEvidence?.contentHash,
    kind: "unknown",
    status: "failed",
    reviewReason: state === "encrypted" ? "Document chiffré : mot de passe requis." : state === "corrupt" ? "Document PDF corrompu ou tronqué." : "Extraction de texte impossible.",
    extractionState: state,
    lineIds: [],
    error,
    importedAt: capturedAt,
  };
}

export async function importPdf(input: ImportedPdf): Promise<ImportPdfResult> {
  return observe("pdf.import", { counts: { bytes: input.content.length } }, async () => {
    const result = await importPdfImpl(input);
    if (result.document) setLogContext({ documentRef: logRef(result.document.id) });
    return result;
  }, (result) => ({ outcome: result.error ? "failed" : result.status === "duplicate" ? "duplicate" : result.document?.status === "confirmed" ? "success" : "review", counts: { lines: result.document?.lineIds.length ?? 0 } }));
}

async function importPdfImpl(input: ImportedPdf): Promise<ImportPdfResult> {
  input.signal?.throwIfAborted();
  const hash = contentHash(input.content);
  const ledger = await readLedgerForWrite(input.userId);
  const capturedAt = new Date().toISOString();
  let retryTarget = input.retryDocumentId ? ledger.documents.find((document) => document.id === input.retryDocumentId) : undefined;
  if (input.retryDocumentId) {
    if (!retryTarget) throw new Error("Document introuvable.");
    if (retryTarget.contentHash !== hash) throw new Error("L'original ne correspond plus au document enregistré.");
  } else {
    const existing = ledger.documents.find((document) => document.contentHash === hash);
    if (existing && !(input.retryFailedDocument && existing.status === "failed")) {
      let persisted = existing;
      await mutateLedger(input.userId, (current) => {
        const currentExisting = current.documents.find((document) => document.contentHash === hash);
        if (!currentExisting) return { result: undefined, write: false };
        currentExisting.provenance = mergeProvenance(currentExisting, {
          ...existing,
          provenance: provenanceEntries(input, capturedAt),
        });
        persisted = currentExisting;
        return { result: undefined };
      });
      return { status: "duplicate", document: persisted };
    }
    if (existing) retryTarget = existing;
  }
  if (retryTarget && hasShadowProvenance(ledger, retryTarget)) return { status: "duplicate", document: retryTarget };
  const expectedRetryReviewState = retryTarget ? retryDecisionState(ledger, retryTarget.id) : undefined;

  const useAi = input.useExternalAi !== false;
  if (useAi) await abortable(requireTypeSafeClient(), input.signal);

  const id = newId("doc");
  setLogContext({ documentRef: logRef(id) });
  const storagePath = (await observe("pdf.import", { stage: "storage" }, () => storePrivateOriginal(input.content, hash, input.filename, input.signal))).storagePath;
  input.signal?.throwIfAborted();
  let extracted: Awaited<ReturnType<typeof extractPdfText>>;
  try {
    extracted = await extractPdfText(storagePath, input.signal);
  } catch (error) {
    input.signal?.throwIfAborted();
    logEvent("pdf.extract", { outcome: "failed", stage: "extraction", error });
    const message = error instanceof Error && "code" in error && error.code === "OCR_UNAVAILABLE"
      ? "Scan sans texte : OCR indisponible sur ce serveur. Importez une copie PDF avec reconnaissance de texte créée dans un outil de confiance."
      : "Extraction PDF impossible. Importez une copie corrigée du document.";
    const document = failedDocument(input, id, hash, storagePath, capturedAt, message, extractionStateFromError(error));
    const persisted = await persistImportedDocument(input, document, retryTarget, [], [], expectedRetryReviewState, true);
    return importOutcome(persisted, persisted.document.error);
  }

  if (extracted.state === "encrypted" || extracted.state === "corrupt" || extracted.state === "empty") {
    const document: InvoiceDocument = {
      ...failedDocument(input, id, hash, storagePath, capturedAt, extracted.error ?? "Texte PDF indisponible", extracted.state),
      extractionMethod: extracted.method,
      extractionRotation: extracted.rotation,
      extractionSource: input.structuredEvidence ? "spreadsheet" : undefined,
      preferredSource: input.structuredEvidence ? "spreadsheet" : "pdf",
      twinFormat: Boolean(input.structuredEvidence),
      structuredContentHash: input.structuredEvidence?.contentHash,
    };
    const persisted = await persistImportedDocument(input, document, retryTarget, [], [], expectedRetryReviewState, true);
    return importOutcome(persisted, persisted.document.error);
  }

  const preferredText = input.structuredEvidence?.evidence.text || extracted.text;
  const preferredSource = input.structuredEvidence ? "spreadsheet" as const : undefined;
  const deterministic = parseInvoiceText(preferredText, {
    id,
    source: input.source,
    sourceMessageId: input.sourceMessageId,
    sourceMailboxPath: input.sourceMailboxPath,
    sourceOrdinal: input.sourceOrdinal,
    sourceByteOffset: input.sourceByteOffset,
    sourcePartPath: input.sourcePartPath,
    sourceSubject: input.sourceSubject,
    sourceFrom: input.sourceFrom,
    provenance: provenanceEntries(input, capturedAt),
    extractionMethod: extracted.method,
    extractionState: extracted.state,
    extractionSource: preferredSource,
  });
  const semantic = useAi ? await abortable(classifyWithTypeSafe(preferredText), input.signal) : undefined;
  const kind = kindFromDeterministicAndSemantic(deterministic, semantic?.kind);
  const evidenceSource = input.structuredEvidence ? "spreadsheet" as const : extracted.state === "ocr_rotated" ? "ocr-rotated" as const : extracted.method === "ocr" ? "ocr" as const : "pdf-text" as const;
  let recoveredSupplier = deterministic.supplier;
  let recoveredDate = deterministic.invoiceDate;
  let recoveredTotals = deterministic.totals;
  let parsedLines = deterministic.lines;
  if (useAi && shouldRecoverInvoiceStructure({ extractionState: extracted.state, kind, lines: deterministic.lines, text: preferredText })) {
    try {
      const structured = await abortable(structureInvoiceWithTypeSafe(preferredText, {
        id,
        supplier: deterministic.supplier,
        invoiceDate: deterministic.invoiceDate,
        reference: deterministic.reference,
        evidenceSource,
      }), input.signal);
      parsedLines = mergePurchaseLines(deterministic.lines, structured.lines);
      recoveredSupplier = deterministic.supplier ?? structured.supplier;
      recoveredDate = deterministic.invoiceDate ?? structured.invoiceDate;
      recoveredTotals = {
        ht: deterministic.totals?.ht ?? structured.totals?.ht,
        vat: deterministic.totals?.vat ?? structured.totals?.vat,
        ttc: deterministic.totals?.ttc ?? structured.totals?.ttc,
      };
    } catch (error) {
      input.signal?.throwIfAborted();
      logEvent("pdf.import", { outcome: "failed", stage: "structure", error });
      const message = TYPESAFE_STRUCTURE_ERROR;
      const document: InvoiceDocument = {
        ...failedDocument(input, id, hash, storagePath, capturedAt, message, extracted.state),
        extractionMethod: extracted.method,
        extractionRotation: extracted.rotation,
        extractedTextPreview: preferredText.slice(0, 1000),
      };
      const persisted = await persistImportedDocument(input, document, retryTarget, [], [], expectedRetryReviewState, true);
      return importOutcome(persisted, message);
    }
  }
  const products = ledger.products;
  const lines: InvoiceLine[] = [];

  for (const parsedLine of parsedLines) {
    try {
      let line = applyNormalizedPrice(parsedLine);
      const lineSemantic = useAi ? await abortable(verifyLineWithTypeSafe(line, preferredText), input.signal) : undefined;
      if (useAi && kind === "invoice" && semantic?.kind !== "invoice") {
        markLineForReview(line, "TypeSafe : classification absente, incertaine ou contradictoire.");
      }
      if (useAi && !lineSemantic) {
        markLineForReview(line, "TypeSafe : vérification de ligne indisponible.");
      }
      if (lineSemantic) {
        line = { ...line, ai: lineSemantic };
        const supported = lineSemantic.questions?.line_supported ?? 0;
        const packaging = lineSemantic.questions?.packaging_sufficient ?? 0;
        if (supported < 0.72 || packaging < 0.72) markLineForReview(line, "TypeSafe signale une preuve de ligne ou de conditionnement insuffisante.");
      }

      if (kind !== "invoice") {
        markLineForReview(line, `Document classé « ${kind} » : aucune nouvelle ligne de prix n'a été intégrée.`, true);
      } else if (line.status === "confirmed" && (!line.normalizedUnit || typeof line.normalizedUnitPriceHT !== "number")) {
        markLineForReview(line, "Prix ou unité normalisée indisponible : prix conservé hors mercuriale.");
      }
      lines.push(line);
    } catch (error) {
      input.signal?.throwIfAborted();
      logEvent("pdf.import", { outcome: "failed", stage: "verification", error });
      lines.push({
        ...parsedLine,
        status: "failed",
        excludedFromValuation: true,
        reviewReason: "Échec isolé de traitement de ligne : ligne exclue de la valorisation.",
      });
    }
  }

  const issuer = normalizeIssuer(recoveredSupplier);
  const reference = normalizeReference(deterministic.reference);
  const businessKey = businessKeyFor(issuer, reference, recoveredDate);
  const businessDuplicate = businessKey ? ledger.documents.find((document) => document.status !== "rejected" && !document.duplicateExcluded && document.businessKey === businessKey && document.contentHash !== hash) : undefined;
  const duplicateAmountMismatch = businessDuplicate ? businessDuplicateTotalsMismatch(businessDuplicate.totals, recoveredTotals) : false;
  const duplicateExcluded = Boolean(businessDuplicate || deterministic.isDuplicatePrint || kind === "credit_note");

  for (const line of lines) {
    line.supplier = issuer;
    line.invoiceDate = recoveredDate;
    line.invoiceReference = reference;
    if (line.feeKind !== "product") {
      markLineForReview(line, "Frais ou ligne non-produit, exclu de la valorisation.", true);
    }
    if (duplicateExcluded) {
      line.excludedFromValuation = true;
      if (kind === "credit_note") markLineForReview(line, "Avoir exclu de la valorisation.", true);
      else markLineForReview(line, BUSINESS_DUPLICATE_LINE_REASON, true);
    }
  }

  for (const line of lines) {
    if (kind === "invoice") {
      await attachProductAutonomously(line, products, {
        matchProduct: useAi ? (candidate, catalogue) => abortable(matchProductWithTypeSafe(candidate, catalogue), input.signal) : undefined,
      });
    }
    if (kind === "invoice" && line.status === "confirmed" && !line.productId) {
      markLineForReview(line, "Produit du catalogue non reconnu automatiquement : prix conservé hors mercuriale.");
    }
    if ((extracted.state === "sparse_text" || extracted.state === "ocr_rotated") && !(line.status === "confirmed" && line.productId)) {
      markLineForReview(line, "Extraction OCR/texte partiel : validation manuelle requise.");
    }
  }

  const lineFailures = lines.filter((line) => line.status !== "confirmed");
  const autoEligible = kind === "invoice" && lines.length > 0 && lineFailures.length === 0 && deterministic.reconciliationFailures?.length === 0 && Boolean(issuer) && Boolean(recoveredDate) && Boolean(reference) && !duplicateExcluded && extracted.state === "embedded";
  const documentStatus: InvoiceDocument["status"] = duplicateAmountMismatch ? "failed" : autoEligible ? "confirmed" : kind === "irrelevant" ? "rejected" : "review";
  const documentReason = duplicateAmountMismatch
    ? BUSINESS_DUPLICATE_MISMATCH_REASON
    : businessDuplicate
      ? BUSINESS_DUPLICATE_REASON
      : deterministic.reconciliationFailures?.[0]
        ? deterministic.reconciliationFailures[0]
      : deterministic.documentReason ?? (lineFailures.length ? `${lineFailures.length} ligne(s) conservée(s) hors mercuriale.` : undefined);
  const document: InvoiceDocument = {
    id,
    contentHash: hash,
    filename: input.filename,
    storagePath,
    source: input.source,
    sourceMessageId: input.sourceMessageId,
    sourceMailboxPath: input.sourceMailboxPath,
    sourceOrdinal: input.sourceOrdinal,
    sourceByteOffset: input.sourceByteOffset,
    sourcePartPath: input.sourcePartPath,
    sourceSubject: input.sourceSubject,
    sourceFrom: input.sourceFrom,
    provenance: provenanceEntries(input, capturedAt),
    supplier: issuer,
    issuerKey: issuer ? issuer.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr-FR").replace(/[^a-z0-9]+/g, " ").trim() : undefined,
    reference,
    issuerValid: Boolean(issuer),
    referenceValid: deterministic.referenceValid,
    businessKey,
    invoiceDate: recoveredDate,
    totals: recoveredTotals,
    reconciliationFailures: deterministic.reconciliationFailures,
    kind,
    status: documentStatus,
    kindConfidence: semantic?.evidence?.confidence ?? (kind === deterministic.kind ? 1 : 0.62),
    kindSource: semantic?.kind && semantic.kind === kind ? "typesafe" : "rules",
    reviewReason: documentReason,
    duplicateOf: businessDuplicate?.id,
    duplicateKind: businessDuplicate ? "business" : undefined,
    duplicateExcluded,
    isDuplicatePrint: deterministic.isDuplicatePrint,
    extractionState: extracted.state,
    extractionRotation: extracted.rotation,
    extractionMethod: extracted.method,
    extractionSource: preferredSource,
    formatFamily: businessKey ? createHash("sha256").update(`${businessKey}|${kind}`).digest("hex") : undefined,
    twinFormat: Boolean(input.structuredEvidence),
    preferredSource: input.structuredEvidence ? "spreadsheet" : "pdf",
    structuredContentHash: input.structuredEvidence?.contentHash,
    extractedTextPreview: preferredText.slice(0, 1000),
    lineIds: lines.map((line) => line.id),
    error: documentReason,
    importedAt: capturedAt,
  };
  const workingProducts = ledger.products;
  input.signal?.throwIfAborted();
  const persisted = await persistImportedDocument(input, document, retryTarget, lines, workingProducts, expectedRetryReviewState);
  return importOutcome(persisted);
}

function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    void promise.catch(() => undefined);
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
}

/**
 * Operator-driven retry from the stored original. It bypasses the duplicate
 * short-circuit on purpose. A successful retry replaces the same document and
 * its lines; extraction or structuring failure preserves existing lines and
 * operator corrections. Review documents are retryable too:
 * restoring OCR/Jev capability may turn a partial extraction into a usable one.
 */
export async function retryDocumentFromOriginal(documentId: string, userId?: string, options: RetryDocumentOptions = {}): Promise<RetryDocumentResult> {
  const ledger = await readLedgerForWrite(userId);
  const document = ledger.documents.find((candidate) => candidate.id === documentId);
  if (!document) return { status: "not_found" };
  if (hasShadowProvenance(ledger, document) || (document.status !== "failed" && document.status !== "review")) return { status: "not_retryable", document };
  // Gmail admits attachments up to 30 MiB; retries must cover that same corpus.
  const content = await readPrivateOriginal(document.storagePath, options.signal, 30 * 1024 * 1024);
  const result = await importPdf({
    content,
    filename: document.filename,
    source: document.source,
    userId,
    sourceMessageId: document.sourceMessageId,
    sourceMailboxPath: document.sourceMailboxPath,
    sourceOrdinal: document.sourceOrdinal,
    sourceByteOffset: document.sourceByteOffset,
    sourcePartPath: document.sourcePartPath,
    sourceSubject: document.sourceSubject,
    sourceFrom: document.sourceFrom,
    retryDocumentId: document.id,
    useExternalAi: options.useExternalAi,
    signal: options.signal,
  });
  if (result.status === "duplicate") return { status: "not_retryable", document: result.document };
  return { status: "retried", document: result.document, error: result.error };
}

export async function findMailboxFiles(root: string): Promise<string[]> {
  const result: string[] = [];
  async function visit(directory: string): Promise<void> {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        await visit(entryPath);
      } else if (entry.name === "mbox" || entry.name.toLocaleLowerCase().endsWith(".mbox")) {
        result.push(entryPath);
      }
    }
  }
  await access(root);
  await visit(root);
  return result.sort();
}

function createMailboxJob(sourceLabel: string, userId?: string, useExternalAi?: boolean): MailboxImportProgress {
  const job: MailboxImportProgress = {
    id: newId("import"),
    state: "running",
    sourceLabel,
    userId,
    useExternalAi,
    processedMessages: 0,
    discoveredDocuments: 0,
    importedDocuments: 0,
    duplicateDocuments: 0,
    failures: [],
    coverage: {},
    startedAt: new Date().toISOString(),
  };
  jobs.set(job.id, job);
  return job;
}

function updateJob(job: MailboxImportProgress, patch: Partial<MailboxImportProgress>): void {
  Object.assign(job, patch);
  jobs.set(job.id, job);
}

export function getMailboxImport(id: string): MailboxImportProgress | undefined {
  return jobs.get(id);
}

export function startMailboxImport(root: string, userId?: string, options: MailboxImportOptions = {}): MailboxImportProgress {
  const job = createMailboxJob("Dossier mailbox local", userId, options.useExternalAi);
  void runMailboxImport(job, root);
  return job;
}

function monthKey(date: string | undefined): string {
  if (!date) return "unknown";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? "unknown" : parsed.toISOString().slice(0, 7);
}

function recordCoverage(job: MailboxImportProgress, message: MailboxMessage): void {
  const month = monthKey(message.date);
  const entry = job.coverage[month] ?? { messages: 0, messagesWithAttachments: 0, attachmentOccurrences: 0, pdfOccurrences: 0, bodyOnlyMessages: 0, emptyAttachmentOccurrences: 0, bodyEvidenceOnly: 0, strictInvoiceDocuments: 0, priceListDocuments: 0, deliveryNoteDocuments: 0 };
  entry.messages += 1;
  entry.attachmentOccurrences += message.attachments.length + message.nonPdfAttachments.length + message.emptyAttachmentCount;
  entry.emptyAttachmentOccurrences += message.emptyAttachmentCount;
  entry.pdfOccurrences += message.attachments.length;
  if (message.attachments.length + message.nonPdfAttachments.length + message.emptyAttachmentCount > 0) entry.messagesWithAttachments += 1;
  if (message.attachments.length === 0 && (message.bodyText || message.pricedRowCount > 0)) {
    entry.bodyOnlyMessages += 1;
    entry.bodyEvidenceOnly += 1;
  }
  job.coverage[month] = entry;
}

function recordDocumentCoverage(job: MailboxImportProgress, message: MailboxMessage, kind: InvoiceDocument["kind"]): void {
  const entry = job.coverage[monthKey(message.date)];
  if (!entry) return;
  if (kind === "invoice") entry.strictInvoiceDocuments += 1;
  if (kind === "price_list") entry.priceListDocuments += 1;
  if (kind === "delivery_note") entry.deliveryNoteDocuments += 1;
}

async function runMailboxImport(job: MailboxImportProgress, root: string): Promise<void> {
  try {
    const files = await findMailboxFiles(root);
    for (const mailboxPath of files) {
      updateJob(job, { currentFile: path.basename(mailboxPath) });
      for await (const message of parseMbox(mailboxPath)) {
        job.processedMessages += 1;
        job.resumeCursor = { mailbox: path.basename(mailboxPath), ordinal: message.ordinal, byteOffset: message.byteOffset };
        recordCoverage(job, message);
        if (message.parseError) job.failures.push(`message-${message.ordinal}: ${message.parseError}`);
        await processMessage(job, message, "mailbox local");
        if (job.processedMessages % 25 === 0) jobs.set(job.id, { ...job, coverage: { ...job.coverage } });
      }
    }
    for (const entry of Object.values(job.coverage)) {
      if (entry.messages >= 100 && entry.pdfOccurrences === 0) {
        entry.attachmentBlackout = true;
        entry.coverageGap = true;
      }
    }
    updateJob(job, { state: "done", finishedAt: new Date().toISOString(), currentFile: undefined });
  } catch (error) {
    job.failures.push(error instanceof Error ? error.message : "Import mailbox impossible");
    updateJob(job, { state: "failed", finishedAt: new Date().toISOString(), currentFile: undefined });
  }
  await persistImportRun(job);
}

async function persistImportRun(job: MailboxImportProgress): Promise<void> {
  const run = importRunFromJob(job);
  await mutateLedger(job.userId, (ledger) => {
    ledger.imports = [run, ...ledger.imports.filter((existing) => existing.id !== run.id)];
    return { result: undefined };
  });
}

function preferredStructuredTwin(message: MailboxMessage): ImportedPdf["structuredEvidence"] | undefined {
  const candidates = message.nonPdfAttachments
    .filter((attachment) => Boolean(attachment.content) && (attachment.format === "xlsx" || attachment.format === "xls" || attachment.format === "ods"))
    .map((attachment) => ({ attachment, evidence: parseStructuredAttachment(attachment.content as Buffer, attachment.filename) }))
    .filter(({ evidence }) => evidence.kind === "invoice" && evidence.hasInvoiceEvidence && !evidence.rejectionReason);
  if (candidates.length !== 1) return undefined;
  const candidate = candidates[0];
  return {
    contentHash: candidate.attachment.sha256,
    partPath: candidate.attachment.partPath,
    evidence: candidate.evidence,
  };
}

async function processMessage(job: MailboxImportProgress, message: MailboxMessage, mailboxLabel: string): Promise<void> {
  const structuredTwin = preferredStructuredTwin(message);
  for (const attachment of message.attachments) {
    job.discoveredDocuments += 1;
    const result: ImportPdfResult = await importPdf({
      content: attachment.content,
      filename: attachment.filename,
      source: "mailbox",
      userId: job.userId,
      useExternalAi: job.useExternalAi,
      sourceMessageId: message.messageId,
      sourceMailboxPath: mailboxLabel,
      sourceOrdinal: message.ordinal,
      sourceByteOffset: message.byteOffset,
      sourcePartPath: attachment.partPath,
      sourceSubject: message.subject,
      sourceFrom: message.from,
      structuredEvidence: structuredTwin,
    }).catch((error: unknown): ImportPdfResult => ({ status: "imported", error: error instanceof Error ? error.message : "Document impossible à importer" }));
    if (result.status === "duplicate") job.duplicateDocuments += 1;
    else if (result.error) job.failures.push(`${contentHash(attachment.content).slice(0, 12)}: ${result.error}`);
    else {
      job.importedDocuments += 1;
      if (result.document) recordDocumentCoverage(job, message, result.document.kind);
    }
  }
}

export function importRunFromJob(job: MailboxImportProgress): ImportRun {
  return {
    id: job.id,
    source: "mailbox",
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    processedMessages: job.processedMessages,
    discoveredDocuments: job.discoveredDocuments,
    importedDocuments: job.importedDocuments,
    duplicateDocuments: job.duplicateDocuments,
    failures: job.failures,
    coverage: job.coverage,
    resumeCursor: job.resumeCursor ? { mailboxPath: job.resumeCursor.mailbox, ordinal: job.resumeCursor.ordinal, byteOffset: job.resumeCursor.byteOffset } : undefined,
  };
}

export async function fileSize(filePath: string): Promise<number> {
  return (await stat(filePath)).size;
}
