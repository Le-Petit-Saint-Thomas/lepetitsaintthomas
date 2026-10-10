import { resolveNativeSourceV3Context } from "../extraction/source-proof-receipts";
import { createProviderAttemptCapture, type CaptureCommit, type ProviderAttemptCapture } from "../extraction/provider-attempt-capture";
import type { ExtractionModel } from "../contracts";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { PrismaClient } from "@lpst/mercurial-database";
import { Prisma } from "@lpst/mercurial-database/generated/client";
import {
  assessedInvoiceSchema,
  extractedInvoiceSchema,
  extractedLineSchema,
  extractionResultSchema,
  importOriginSchema,
  type AccessContext,
  type AssessmentIdentity,
  type AssessedInvoice,
  type ExtractedInvoice,
  type ExtractionResult,
  type ImportInput,
  type ImportReceipt,
  type PdfSource,
} from "../contracts";
import { withMercurialTransaction, type MercurialTransaction } from "../mercurial/data";
import { MercurialHttpError } from "../mercurial/http";
import { ExtractionError } from "../extraction/errors";
import { configuredAssessmentIdentity } from "../extraction/identity";
import { EXTRACTION_TIMEOUT_MS, extractionTimeoutMs } from "../extraction/timeouts";
import { resolveModelProfile, type ModelProfile, type InvoiceAiProvider, type InvoiceAiReasoningEffort } from "../extraction/model-profile";
import type { CodexInferenceClient } from "../codex/contracts";
import type { ExtractionDependencies } from "../extraction";
import { nativeCustomerInvoice } from "../extraction/native-customer-invoice";
import { readPdf } from "../extraction/pdf";
import { invoiceBillingDiagnostics } from "../extraction/billing-support";
import { assessInvoice } from "../pricing/assessment";
import { invoiceFingerprint } from "./fingerprint";
import type { ProviderDiagnosticObserver } from "../extraction/provider-diagnostics";
import { logEvent, logRef, observe, setLogContext } from "../server-log";
import { authorizeCodexDocument, type SourceAuthorization } from './codex/source-authorization';

export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_ATTEMPTS = 3;
export const IMPORT_DRAIN_RESERVE_MS = 35_000;
const IMPORT_ASSESSMENT_RESERVE_MS = 1_000;
export const IMPORT_MIN_WORKER_BUDGET_MS = EXTRACTION_TIMEOUT_MS + IMPORT_ASSESSMENT_RESERVE_MS;
const LEASE_MS = EXTRACTION_TIMEOUT_MS + 40_000;
const DEFAULT_WORKER_BUDGET_MS = LEASE_MS - IMPORT_DRAIN_RESERVE_MS;
export function importTiming(profile: ModelProfile) {
  return profile.provider === 'codex-subscription'
    ? { minimumWorkerBudgetMs: 901_000, leaseMs: 960_000, defaultWorkerBudgetMs: 925_000 }
    : { minimumWorkerBudgetMs: IMPORT_MIN_WORKER_BUDGET_MS, leaseMs: LEASE_MS, defaultWorkerBudgetMs: DEFAULT_WORKER_BUDGET_MS };
}
export interface DocumentSummary {
  id: string;
  filename: string;
  status: string;
  issues: string[];
  createdAt: string;
  task: {
    status: string;
    attempts: number;
    lastErrorCode: string | null;
  } | null;
  invoices: Array<{ id: string; status: string; reasons: string[] }>;
}
export interface ImportDependencies {
  signal?: AbortSignal;
  codexInfer?: CodexInferenceClient;
  nativeSourceVersion?: "native-source-v3";
  onProviderDiagnostic?: ProviderDiagnosticObserver;
  documentIds?: readonly string[];
  provider?: InvoiceAiProvider;
  model?: ExtractionModel;
  reasoningEffort?: InvoiceAiReasoningEffort;
  providerFetch?: typeof globalThis.fetch;
  screeningFetch?: typeof globalThis.fetch;
  db?: PrismaClient;
  timeLimitMs?: number;
  beforeEnqueueCommit?: (tx: MercurialTransaction) => Promise<void>;
  store?: (bytes: Uint8Array, hash: string) => Promise<string>;
  read?: (locator: string, signal?: AbortSignal) => Promise<Uint8Array>;
  extract?: (source: PdfSource, options?: Pick<ExtractionDependencies, "codexInfer" | "timeBudgetMs" | "signal" | "trustedIdentity" | "provider" | "model" | "reasoningEffort" | "providerFetch" | "screeningFetch" | "onProviderDiagnostic" | "nativeSourceVersion" | "establishmentId">) => Promise<ExtractionResult>;
  assess?: (
    invoice: ExtractedInvoice,
    identity?: AssessmentIdentity,
    capability?: object,
  ) => AssessedInvoice;
  identity?: AssessmentIdentity;
}
const json = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const codes = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter(
        (v): v is string =>
          typeof v === "string" && /^[a-z0-9_.-]{1,100}$/.test(v),
      )
    : [];
const hashOf = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");

// Original observations remain private document metadata, independent of the
// fresh provider schema and business fingerprints. At most two recoveries can
// be requested; retries of one pending recovery do not append another copy.
const MAX_REEXTRACTION_AUDITS = 2;
const reextractionAuditSchema = z.strictObject({
  kind: z.literal("operator_reextraction"), version: z.literal(1),
  establishmentId: z.string().min(1).max(200), documentId: z.string().min(1).max(200),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/), storageLocator: z.string().min(1),
  byteSize: z.number().int().min(5).max(MAX_PDF_BYTES), actorUserId: z.string().min(1).max(200),
  recordedAt: z.iso.datetime(), completedAt: z.iso.datetime().optional(),
  priorAttempts: z.number().int().min(0).max(MAX_ATTEMPTS - 1), taskRevision: z.number().int().nonnegative(),
  pending: z.boolean(), invoices: z.array(z.record(z.string(), z.unknown())).min(1),
  lines: z.array(z.record(z.string(), z.unknown())),
});
type ReextractionAudit = z.infer<typeof reextractionAuditSchema>;
function auditValues(issues: unknown): Record<string, unknown>[] {
  return Array.isArray(issues) ? issues.filter((value): value is Record<string, unknown> =>
    Boolean(value && typeof value === "object" && value.kind === "operator_reextraction")) : [];
}
function issuesWithAudits(issues: unknown, current: string[], completed = false): Prisma.InputJsonValue {
  return json([...current, ...auditValues(issues).map(audit => completed && audit.pending === true
    ? { ...audit, pending: false, completedAt: new Date().toISOString() } : audit)]);
}
function pendingReextraction(document: { id: string; establishmentId: string; contentHash: string; storageLocator: string; byteSize: number; issues: unknown }): ReextractionAudit | null {
  const values = auditValues(document.issues);
  if (values.length > MAX_REEXTRACTION_AUDITS) throw new ExtractionError("invalid_response", "Invalid recovery audit");
  const audits = values.map(value => {
    const parsed = reextractionAuditSchema.safeParse(value);
    if (!parsed.success || parsed.data.establishmentId !== document.establishmentId || parsed.data.documentId !== document.id
      || parsed.data.contentHash !== document.contentHash || parsed.data.storageLocator !== document.storageLocator || parsed.data.byteSize !== document.byteSize)
      throw new ExtractionError("invalid_response", "Invalid recovery binding");
    return parsed.data;
  });
  const pending = audits.filter(audit => audit.pending);
  if (pending.length > 1 || pending.length && !audits.at(-1)!.pending) throw new ExtractionError("invalid_response", "Invalid recovery state");
  return pending[0] ?? null;
}
const notReextractable = () => new MercurialHttpError(409, "Ce document ne peut pas être réextrait.", "not_reextractable");
async function recoverySnapshot(tx: MercurialTransaction, context: AccessContext, documentId: string) {
  await tx.$queryRaw`SELECT id FROM invoice WHERE "establishmentId"=${context.establishmentId} AND "documentId"=${documentId} ORDER BY ordinal FOR UPDATE`;
  const invoices = await tx.mercurialInvoice.findMany({ where: { establishmentId: context.establishmentId, documentId }, orderBy: { ordinal: "asc" } });
  if (!invoices.length || invoices.some(invoice => !["accepted", "indeterminate"].includes(invoice.status))) throw notReextractable();
  const ids = invoices.map(invoice => invoice.id);
  await tx.$queryRaw`SELECT id FROM invoice_line WHERE "establishmentId"=${context.establishmentId} AND "invoiceId" IN (${Prisma.join(ids)}) ORDER BY "invoiceId",position FOR UPDATE`;
  const lines = await tx.mercurialInvoiceLine.findMany({ where: { establishmentId: context.establishmentId, invoiceId: { in: ids } }, orderBy: [{ invoiceId: "asc" }, { position: "asc" }] });
  if (lines.some(line => line.status === "ready") || !invoices.some(invoice => invoice.status === "indeterminate") && !lines.some(line => line.status === "incomplete")) throw notReextractable();
  if (lines.length) {
    const lineIds = lines.map(line => line.id);
    if (await tx.mercurialInventoryLine.count({ where: { establishmentId: context.establishmentId, sourceLineId: { in: lineIds } } })) throw notReextractable();
    // Removing an editable inventory line does not remove its immutable export.
    const exports = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM export_snapshot s WHERE s."establishmentId"=${context.establishmentId} AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.lines)='array' THEN s.lines ELSE '[]'::jsonb END) line WHERE line->>'sourceLineId' IN (${Prisma.join(lineIds)})) LIMIT 1`;
    if (exports.length) throw notReextractable();
  }
  return { invoices, lines };
}
const filenameOf = (name: string) =>
  name
    .split(/[\\/]/)
    .at(-1)
    ?.replace(/[\u0000-\u001f\u007f";]/g, "_")
    .slice(0, 160) || "document.pdf";
async function store(bytes: Uint8Array, hash: string): Promise<string> {
  const storage = await import("../private-storage");
  // No fallback: Mercurial always writes new originals to private R2, including operator imports.
  if (!storage.r2Configured())
    throw new MercurialHttpError(
      503,
      "Le stockage privé R2 doit être configuré.",
      "storage_unavailable",
    );
  return (
    await storage.storePrivateOriginal(
      Buffer.from(bytes),
      hash,
      "document.pdf",
      AbortSignal.timeout(25_000),
    )
  ).storagePath;
}
async function read(locator: string, signal?: AbortSignal) {
  return (await import("../private-storage")).readPrivateOriginal(
    locator,
    signal ? AbortSignal.any([signal, AbortSignal.timeout(25_000)]) : AbortSignal.timeout(25_000),
    MAX_PDF_BYTES,
  );
}
async function identityFor(
  deps: ImportDependencies,
): Promise<AssessmentIdentity> {
  if (deps.identity) return deps.identity;
  return configuredAssessmentIdentity();
}
export async function enqueuePdf(
  input: ImportInput,
  deps: ImportDependencies = {},
): Promise<ImportReceipt> {
  const { context, bytes } = input;
  importOriginSchema.parse(input.origin);
  if (bytes.length > MAX_PDF_BYTES)
    throw new MercurialHttpError(
      413,
      "Ce PDF dépasse la taille autorisée.",
      "pdf_too_large",
    );
  if (
    bytes.length < 5 ||
    Buffer.from(bytes.subarray(0, 5)).toString("ascii") !== "%PDF-"
  )
    throw new MercurialHttpError(400, "Un fichier PDF est requis.", "invalid_pdf");
  await withMercurialTransaction(context, async () => undefined, deps.db);
  const hash = hashOf(bytes);
  const locator = await (deps.store ?? store)(bytes, hash);
  return withMercurialTransaction(
    context,
    async (tx) => {
      // Serialize hash duplicates before checking origin and creating the task.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${context.establishmentId}:document:${hash}`},0))`;
      await deps.beforeEnqueueCommit?.(tx);
      const existing = await tx.mercurialDocument.findFirst({
        where: { establishmentId: context.establishmentId, contentHash: hash },
      });
      const document =
        existing ??
        (await tx.mercurialDocument.create({
          data: {
            id: randomUUID(),
            establishmentId: context.establishmentId,
            contentHash: hash,
            storageLocator: locator,
            filename: filenameOf(input.filename),
            byteSize: bytes.length,
          },
        }));
      const origin = input.origin;
      // Prefixes from collectors include connection/archive identity to avoid collisions.
      const previous = origin.externalId
        ? await tx.mercurialDocumentOrigin.findFirst({
            where: {
              establishmentId: context.establishmentId,
              kind: origin.kind,
              externalId: origin.externalId,
            },
          })
        : null;
      if (previous && previous.documentId !== document.id)
        throw new MercurialHttpError(409, "Cette source a changé.", "origin_conflict");
      if (!previous)
        await tx.mercurialDocumentOrigin.create({
          data: {
            id: randomUUID(),
            establishmentId: context.establishmentId,
            documentId: document.id,
            ...origin,
          },
        });
      const task = await tx.mercurialImportTask.upsert({
        where: {
          establishmentId_documentId: {
            establishmentId: context.establishmentId,
            documentId: document.id,
          },
        },
        create: {
          id: randomUUID(),
          establishmentId: context.establishmentId,
          documentId: document.id,
        },
        update: {},
      });
      return {
        documentId: document.id,
        taskId: task.id,
        status: existing ? "duplicate" : "queued",
      };
    },
    deps.db,
  );
}
/** Absence means the tenant queue; an explicit empty selection means no work. */
function normalizedDocumentIds(documentIds: readonly string[] | undefined): string[] | undefined {
  if (documentIds === undefined) return undefined;
  if (!Array.isArray(documentIds) || documentIds.length > 100)
    throw new MercurialHttpError(422, "La sélection de documents n’est pas valide.", "invalid_document_ids");
  for (const id of documentIds)
    if (typeof id !== "string" || !id.trim() || id.length > 200)
      throw new MercurialHttpError(422, "La sélection de documents n’est pas valide.", "invalid_document_ids");
  return [...new Set(documentIds)];
}
function documentSelection(documentIds: string[] | undefined): Prisma.Sql {
  if (documentIds === undefined) return Prisma.empty;
  return documentIds.length
    ? Prisma.sql`AND "documentId" IN (${Prisma.join(documentIds)})`
    : Prisma.sql`AND FALSE`;
}
class LostLease extends Error {}
class ImportBudgetDeferred extends Error {}
function canStartExtraction(deadline: number, minimum = IMPORT_MIN_WORKER_BUDGET_MS): boolean {
  return Number.isFinite(deadline) && deadline - Date.now() >= minimum;
}
async function fence(
  tx: MercurialTransaction,
  context: AccessContext,
  id: string,
  token: string,
  revision?: number,
) {
  const expectedRevision = revision === undefined ? Prisma.empty : Prisma.sql`AND revision=${revision}`;
  const count =
    await tx.$executeRaw`UPDATE import_task SET revision=revision+1, "updatedAt"=NOW() WHERE id=${id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${token} AND status='processing' AND "leaseUntil">NOW() ${expectedRevision}`;
  if (count !== 1) throw new LostLease();
}
function invoiceIdentity(invoice: AssessedInvoice) {
  return invoice.supplierKey && invoice.invoiceNumber && invoice.invoiceDate
    ? hashOf(
        JSON.stringify([
          invoice.supplierKey,
          invoice.invoiceNumber,
          invoice.invoiceDate,
        ]),
      )
    : null;
}
export async function processNextImport(
  context: AccessContext,
  deps: ImportDependencies = {},
): Promise<ImportReceipt | null> {
  const selectedNativeSource = deps.nativeSourceVersion ?? process.env.INVOICE_AI_NATIVE_SOURCE_VERSION;
  if (selectedNativeSource && selectedNativeSource !== "native-source-v3")
    throw new ExtractionError("invalid_response", "Unsupported native source version");
  const nativeSourceVersion = selectedNativeSource === "native-source-v3" ? selectedNativeSource : undefined;
  const observer = deps.onProviderDiagnostic;
  const documentIds = normalizedDocumentIds(deps.documentIds);
  const selection = documentSelection(documentIds);
  const profile = resolveModelProfile(deps.model, deps.provider, deps.reasoningEffort), timing = importTiming(profile);
  const admitted = (deadline: number) => canStartExtraction(deadline, timing.minimumWorkerBudgetMs);
  // Claiming and loading extraction dependencies consume the caller's budget.
  const budgetMs = deps.timeLimitMs ?? timing.defaultWorkerBudgetMs;
  const deadline = Date.now() + (Number.isFinite(budgetMs) ? Math.min(timing.defaultWorkerBudgetMs, budgetMs) : Number.NaN);
  const token = randomUUID();
  const claim = await withMercurialTransaction(
    context,
    async (tx) => {
      // Recheck after membership and transaction acquisition, before any task
      // mutation. Tiny/invalid budgets still receive the usual access check.
      if (!admitted(deadline) || deps.signal?.aborted) return null;
      const abandoned = await tx.$queryRaw<
        Array<{ documentId: string }>
      >`UPDATE import_task SET status='failed',"lastErrorCode"='timeout',"leaseToken"=NULL,"leaseUntil"=NULL,revision=revision+1,"updatedAt"=NOW() WHERE "establishmentId"=${context.establishmentId} AND status='processing' AND "leaseUntil"<=NOW() AND attempts>=${MAX_ATTEMPTS} ${selection} RETURNING "documentId"`;
      for (const row of abandoned) {
        const document = await tx.mercurialDocument.findFirstOrThrow({ where: { id: row.documentId, establishmentId: context.establishmentId } });
        await tx.mercurialDocument.update({
          where: {
            establishmentId_id: {
              establishmentId: context.establishmentId,
              id: row.documentId,
            },
          },
          data: { status: "failed", issues: issuesWithAudits(document.issues, ["timeout"]) },
        });
      }
      if (!admitted(deadline)) throw new ImportBudgetDeferred();
      const rows = await tx.$queryRaw<
        Array<{ id: string; documentId: string; attempts: number; revision: number }>
      >`UPDATE import_task SET status='processing',attempts=attempts+1,"leaseToken"=${token},"leaseUntil"=NOW()+${timing.leaseMs}*INTERVAL '1 millisecond',revision=revision+1,"updatedAt"=NOW() WHERE id=(SELECT id FROM import_task WHERE "establishmentId"=${context.establishmentId} AND ((status='queued' AND "nextAttemptAt"<=NOW()) OR (status='processing' AND "leaseUntil"<=NOW())) AND attempts<${MAX_ATTEMPTS} ${selection} ORDER BY "nextAttemptAt",id FOR UPDATE SKIP LOCKED LIMIT 1) AND "establishmentId"=${context.establishmentId} ${selection} RETURNING id,"documentId",attempts,revision`;
      if (!rows[0]) return null;
      const document = await tx.mercurialDocument.findFirstOrThrow({
        where: {
          id: rows[0].documentId,
          establishmentId: context.establishmentId,
        },
      });
      const origins = await tx.mercurialDocumentOrigin.findMany({
        where: {
          documentId: document.id,
          establishmentId: context.establishmentId,
        },
        orderBy: { createdAt: "asc" },
      });
      await tx.mercurialDocument.update({
        where: {
          establishmentId_id: {
            establishmentId: context.establishmentId,
            id: document.id,
          },
        },
        data: { status: "processing" },
      });
      // Roll back the attempt, lease, revision and document status together if
      // the claim itself used the extraction window before any work started.
      if (!admitted(deadline)) throw new ImportBudgetDeferred();
      return { task: rows[0], document, origin: origins[0] ?? null, hasCodexOrigin: origins.some(o => o.kind === 'gmail' && o.externalId?.startsWith('codex-gmail:')) };
    },
    deps.db,
  ).catch(error => {
    if (error instanceof ImportBudgetDeferred) return null;
    throw error;
  });
  if (!claim) return null;
  const receipt = { documentId: claim.document.id, taskId: claim.task.id };
  let capture: ProviderAttemptCapture | undefined;
  let committed: CaptureCommit | undefined;
  let sourceAuthorization: SourceAuthorization | undefined;
  try {
    if (profile.provider === 'codex-subscription' || claim.hasCodexOrigin)
      sourceAuthorization = await withMercurialTransaction(context, tx => authorizeCodexDocument(tx, context, claim.document.id), deps.db);
    const recovery = pendingReextraction(claim.document);
    if (recovery && claim.task.revision <= recovery.taskRevision) throw new ExtractionError("invalid_response", "Invalid recovery revision");
    const identity = await identityFor(deps);
    // Read injected setup once, inside the business failure path and its deadline.
    const injectedExtract = deps.extract;
    const extract =
      injectedExtract ?? (await import("../extraction")).extractInvoices;
    try {
      const scope = Object.freeze({ tenantRef: logRef(context.establishmentId), documentRef: logRef(claim.document.id), taskRef: logRef(claim.task.id) });
      capture = createProviderAttemptCapture({ tenantId: context.establishmentId, documentId: claim.document.id, taskId: claim.task.id,
        attempt: claim.task.attempts, claimRevision: claim.task.revision, scope, eligible: injectedExtract === undefined },
        providerCaptureEvent => logEvent("ai.provider.capture.event", { outcome: providerCaptureEvent.diagnostic.phase === "start" ? "started" : providerCaptureEvent.diagnostic.outcome === "success" ? "success" : "failed", providerCaptureEvent }));
    } catch { /* Capture setup must not affect the claimed business attempt. */ }
    if (!admitted(deadline)) {
      capture?.discard();
      // Commit/setup can expire admission after the claim transaction. Refund
      // only our still-owned unstarted attempt, preserving prior errors/backoff.
      await withMercurialTransaction(context, async tx => {
        const released = await tx.$executeRaw`UPDATE import_task SET status='queued',attempts=attempts-1,"leaseToken"=NULL,"leaseUntil"=NULL,revision=revision+1,"updatedAt"=NOW() WHERE id=${claim.task.id} AND "establishmentId"=${context.establishmentId} AND status='processing' AND "leaseToken"=${token} AND "leaseUntil">NOW() AND attempts=${claim.task.attempts}`;
        if (released !== 1) throw new LostLease();
        await tx.mercurialDocument.update({
          where: { establishmentId_id: { establishmentId: context.establishmentId, id: claim.document.id } },
          data: { status: "queued" },
        });
      }, deps.db);
      return null;
    }
    const timeLimitMs = deadline - Date.now();
    const extractionAbort = new AbortController();
    const extractionSignal = deps.signal ? AbortSignal.any([extractionAbort.signal, deps.signal]) : extractionAbort.signal;
    let result: ExtractionResult;
    try {
      result = extractionResultSchema.parse(
        await withDeadline(
          observe("pdf.extract", { stage: "extraction" }, async () => {
            setLogContext({ actorRef: logRef(context.userId), tenantRef: logRef(context.establishmentId), documentRef: logRef(claim.document.id) });
            const onProviderDiagnostic: ProviderDiagnosticObserver = event => {
              logEvent("ai.provider", {
                outcome: event.phase === "start" ? "started" : event.outcome === "success" ? "success" : "failed",
                stage: "extraction", attempt: claim.task.attempts, providerCall: event,
              });
              try { void Promise.resolve(observer?.(event)).catch(() => undefined); } catch { /* Observers cannot affect the import. */ }
            };
            const extraction = () => extract(
            {
              id: claim.document.id,
              hash: claim.document.contentHash,
              origin: importOriginSchema.parse(
                claim.origin
                  ? {
                      kind: claim.origin.kind,
                      externalId: claim.origin.externalId,
                      connectionId: claim.origin.connectionId,
                    }
                  : { kind: "upload", externalId: null, connectionId: null },
              ),
              readBytes: async () => {
                const bytes = await (deps.read ?? read)(claim.document.storageLocator, extractionSignal);
                if ((recovery || profile.provider === 'codex-subscription') && (bytes.byteLength !== claim.document.byteSize || bytes.byteLength > MAX_PDF_BYTES || hashOf(bytes) !== claim.document.contentHash))
                  throw new ExtractionError("corrupt_pdf", "Stored original does not match");
                return bytes;
              },
            },
            { nativeSourceVersion, establishmentId: context.establishmentId, timeBudgetMs: extractionTimeoutMs(profile), signal: extractionSignal, trustedIdentity: identity, provider: profile.provider, model: profile.model, reasoningEffort: profile.effort, codexInfer: deps.codexInfer, providerFetch: deps.providerFetch, screeningFetch: deps.screeningFetch, onProviderDiagnostic },
            );
            return capture ? capture.run(extraction) : extraction();
          }),
          timeLimitMs,
          extractionSignal,
        ),
      );
    } finally {
      extractionAbort.abort();
    }
    if (
      !result.complete ||
      result.documentId !== claim.document.id ||
      !result.invoices.length
    )
      throw new ExtractionError("incomplete", "Incomplete");
    capture?.seal({ documentAgreement: true, complete: result.complete, pageCount: result.pageCount, invoiceCount: result.invoices.length, issueCount: result.issues.length });
    const assess =
      recovery ? assessInvoice : deps.assess ?? (await import("../pricing/assessment")).assessInvoice;
    const assessed = await Promise.all(result.invoices.map(async invoice => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new ExtractionError("timeout", "Import deadline exceeded before assessment");
      const capability = invoice.nativeSourceV3 ? await withDeadline(resolveNativeSourceV3Context(invoice, identity,
        { establishmentId: context.establishmentId, documentId: claim.document.id }, AbortSignal.timeout(remaining)), remaining) : null;
      return assessedInvoiceSchema.parse(assess(invoice, identity, capability ?? undefined));
    }));
    committed = await withMercurialTransaction(
      context,
      async (tx) => {
        await fence(tx, context, claim.task.id, token, recovery ? claim.task.revision : undefined);
        if (deps.signal?.aborted) throw new ExtractionError('timeout', 'Import cancelled');
        if (sourceAuthorization) await authorizeCodexDocument(tx, context, claim.document.id, sourceAuthorization);
        let retained: Awaited<ReturnType<typeof recoverySnapshot>> | undefined;
        if (recovery) {
          await tx.$queryRaw`SELECT id FROM document WHERE id=${claim.document.id} AND "establishmentId"=${context.establishmentId} FOR UPDATE`;
          const document = await tx.mercurialDocument.findFirstOrThrow({ where: { id: claim.document.id, establishmentId: context.establishmentId } });
          const pending = pendingReextraction(document);
          if (document.status !== "processing" || !pending || !isDeepStrictEqual(pending, recovery)) throw notReextractable();
          retained = await recoverySnapshot(tx, context, claim.document.id);
          if (!isDeepStrictEqual(json(retained.invoices), recovery.invoices) || !isDeepStrictEqual(json(retained.lines), recovery.lines)) throw notReextractable();
        }
        // Locks cover identities from different PDF hashes, ordered to avoid deadlocks.
        for (const key of [
          ...new Set(
            [...assessed.map(invoiceIdentity), ...(retained?.invoices.map(invoice => invoice.identityKey) ?? [])].filter((k): k is string => !!k),
          ),
        ].sort())
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${context.establishmentId}:invoice:${key}`},0))`;
        if (retained) {
          const invoiceIds = retained.invoices.map(invoice => invoice.id);
          await tx.mercurialInvoiceLine.deleteMany({ where: { establishmentId: context.establishmentId, invoiceId: { in: invoiceIds } } });
          await tx.mercurialInvoice.deleteMany({ where: { establishmentId: context.establishmentId, documentId: claim.document.id, id: { in: invoiceIds } } });
        }
        let conflict = false;
        for (const [ordinal, invoice] of assessed.entries()) {
          const identityKey = invoiceIdentity(invoice);
          const previous = identityKey
            ? await tx.mercurialInvoice.findMany({
                where: {
                  establishmentId: context.establishmentId,
                  identityKey,
                  status: { notIn: ["duplicate", "conflict"] },
                },
              })
            : [];
          const status = previous.length
            ? previous.some(
                (i) =>
                  invoiceFingerprint(
                    i.extracted as unknown as ExtractedInvoice,
                  ) === invoiceFingerprint(invoice.extracted),
              )
              ? "duplicate"
              : "conflict"
            : invoice.status;
          conflict ||= status === "conflict";
          const id = randomUUID();
          await tx.mercurialInvoice.create({
            data: {
              id,
              establishmentId: context.establishmentId,
              documentId: claim.document.id,
              ordinal,
              identityKey,
              supplierKey: invoice.supplierKey,
              supplierName: invoice.supplierName,
              invoiceNumber: invoice.invoiceNumber,
              invoiceDate: invoice.invoiceDate
                ? new Date(invoice.invoiceDate)
                : null,
              status,
              reconciliation: invoice.reconciliation,
              reasons: json(
                status === "conflict"
                  ? ["invoice_version_conflict"]
                  : status === "duplicate"
                    ? ["invoice_duplicate"]
                    : invoice.reasons,
              ),
              extracted: json(invoice.extracted),
            },
          });
          // Printed positions can repeat across product/charge sections or pages.
          // Rank a stable copy so later observed positions still win price ties;
          // equal positions retain assessment order. Raw evidence stays untouched.
          const orderedLines = [...invoice.lines].sort((a, b) => a.position - b.position);
          for (const [index, line] of orderedLines.entries())
            await tx.mercurialInvoiceLine.create({
              data: {
                id: randomUUID(),
                establishmentId: context.establishmentId,
                invoiceId: id,
                position: index + 1,
                variantKey: line.variantKey,
                description: line.description,
                supplierReference: line.supplierReference,
                unit: line.unit,
                baseQuantity: line.baseQuantity,
                netAmount: line.netAmount,
                unitPrice: line.unitPrice,
                status: status === "accepted" ? line.status : "excluded",
                reasons: json(line.reasons),
                printed: json(line.printed),
              },
            });
        }
        await tx.mercurialDocument.update({
          where: {
            establishmentId_id: {
              establishmentId: context.establishmentId,
              id: claim.document.id,
            },
          },
          data: {
            status: conflict ? "conflict" : "completed",
            issues: issuesWithAudits(claim.document.issues, conflict ? ["invoice_version_conflict"] : [], Boolean(recovery)),
          },
        });
        const completedTask = await tx.mercurialImportTask.update({
          where: {
            establishmentId_id: {
              establishmentId: context.establishmentId,
              id: claim.task.id,
            },
          },
          data: {
            status: "completed",
            leaseToken: null,
            leaseUntil: null,
            lastErrorCode: null,
          },
          select: { id: true, documentId: true, establishmentId: true, attempts: true, revision: true, status: true },
        });
        return completedTask ? { id: completedTask.id, documentId: completedTask.documentId, establishmentId: completedTask.establishmentId,
          attempts: completedTask.attempts, revision: completedTask.revision, status: completedTask.status, documentStatus: conflict ? "conflict" : "completed" } : undefined;
      },
      deps.db,
    );
  } catch (error) {
    capture?.discard();
    if (error instanceof LostLease) return { ...receipt, status: "processing" };
    if (deps.signal?.aborted) error = new ExtractionError('timeout', 'Import cancelled');
    const code =
      error instanceof ExtractionError ? error.code : "internal_error";
    const status =
      error instanceof ExtractionError && error.retry === "suspended"
        ? "suspended"
        : error instanceof ExtractionError &&
            error.retry === "later" &&
            claim.task.attempts < MAX_ATTEMPTS
          ? "queued"
          : "failed";
    try {
      await withMercurialTransaction(
        context,
        async (tx) => {
          await fence(tx, context, claim.task.id, token);
          await tx.mercurialImportTask.update({
            where: {
              establishmentId_id: {
                establishmentId: context.establishmentId,
                id: claim.task.id,
              },
            },
            data: {
              status,
              lastErrorCode: code,
              leaseToken: null,
              leaseUntil: null,
              nextAttemptAt: new Date(
                Date.now() + 30_000 * 2 ** (claim.task.attempts - 1),
              ),
            },
          });
          await tx.mercurialDocument.update({
            where: {
              establishmentId_id: {
                establishmentId: context.establishmentId,
                id: claim.document.id,
              },
            },
            data: { status, issues: issuesWithAudits(claim.document.issues, [code]) },
          });
        },
        deps.db,
      );
    } catch (failure) {
      if (!(failure instanceof LostLease)) throw failure;
      return { ...receipt, status: "processing" };
    }
    return { ...receipt, status };
  }
  // Separate from the failure path: no instrumentation failure may requeue a committed task.
  try {
    if (committed) {
      const providerCapture = capture?.publish(committed);
      if (providerCapture) logEvent("ai.provider.capture", { outcome: "success", providerCapture });
    } else capture?.discard();
  } catch { capture?.discard(); }
  return { ...receipt, status: "completed" };
}
export async function drainImports(
  context: AccessContext,
  options: ImportDependencies & { budgetMs?: number; maxTasks?: number; onAttempt?: (receipt: ImportReceipt) => void } = {},
): Promise<{ processed: number; pending: number; suspended: boolean }> {
  const documentIds = normalizedDocumentIds(options.documentIds);
  const timing = importTiming(resolveModelProfile(options.model, options.provider, options.reasoningEffort));
  // HTTP callers supply the remaining request budget; operators use this default.
  const budgetMs = options.budgetMs ?? timing.leaseMs;
  const deadline = Date.now() + (Number.isFinite(budgetMs) ? budgetMs : Number.NaN);
  const workerBudgetMs = options.timeLimitMs ?? timing.defaultWorkerBudgetMs;
  let processed = 0;
  const queueState = () => withMercurialTransaction(context, async (tx) => {
    const pending = await tx.mercurialImportTask.count({
      where: {
        establishmentId: context.establishmentId,
        status: { in: ["queued", "processing"] },
        ...(documentIds === undefined ? {} : { documentId: { in: documentIds } }),
      },
    });
    // Provider denial remains a tenant-wide stop, including empty selections.
    const suspended = await tx.mercurialImportTask.count({
      where: { establishmentId: context.establishmentId, status: "suspended" },
    });
    return { pending, suspended: suspended > 0 };
  }, options.db);
  let state = await queueState();
  while (
    !options.signal?.aborted &&
    !state.suspended &&
    processed < (options.maxTasks ?? 25) &&
    canStartExtraction(deadline - IMPORT_DRAIN_RESERVE_MS, timing.minimumWorkerBudgetMs)
  ) {
    const result = await processNextImport(context, {
      ...options,
      documentIds,
      timeLimitMs: Number.isFinite(workerBudgetMs)
        ? Math.min(workerBudgetMs, deadline - Date.now() - IMPORT_DRAIN_RESERVE_MS)
        : workerBudgetMs,
    });
    if (result) {
      processed++;
      // A real failed attempt can remain queued for backoff or be retried
      // concurrently. Report its acknowledged outcome, never a refunded claim.
      try { options.onAttempt?.(result); } catch { /* Reporting cannot change durable work. */ }
    }
    // Check durable suspension after each attempt and on every invocation.
    // Other workers may have discovered a provider denial in the meantime.
    state = await queueState();
    if (!result || result.status === "suspended") break;
  }
  return { processed, ...state };
}
export interface DocumentPage {
  documents: DocumentSummary[];
  nextCursor: string | null;
  total: number;
  start: number;
}
const PAGE_SIZE = 50;
type PageCursor = [1, "documents" | "issues", string, string, string?, number?];
function cursorFor(value: PageCursor) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
function invalidCursor(): never {
  throw new MercurialHttpError(
    400,
    "Cette page est indisponible. Revenez à la première page.",
    "invalid_cursor",
  );
}
function pageCursor(
  value: string | null | undefined,
  kind: PageCursor[1],
): PageCursor | null {
  if (!value) return null;
  try {
    if (value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value))
      return invalidCursor();
    const c = JSON.parse(
      Buffer.from(value, "base64url").toString(),
    ) as PageCursor;
    if (
      !Array.isArray(c) ||
      c[0] !== 1 ||
      c[1] !== kind ||
      typeof c[2] !== "string" ||
      !Number.isFinite(Date.parse(c[2])) ||
      new Date(c[2]).toISOString() !== c[2] ||
      typeof c[3] !== "string" ||
      !c[3] ||
      c[3].length > 200 ||
      (kind === "documents"
        ? c.length !== 4
        : c.length !== 6 ||
          !["archive", "gmail", "codex"].includes(c[4]!) ||
          !Number.isSafeInteger(c[5]) ||
          c[5]! < 0)
    )
      return invalidCursor();
    return c;
  } catch {
    return invalidCursor();
  }
}
export async function listDocuments(
  context: AccessContext,
  deps: ImportDependencies = {},
): Promise<DocumentSummary[]> {
  return (await listDocumentPage(context, {}, deps)).documents;
}
export async function listDocumentPage(
  context: AccessContext,
  options: { cursor?: string | null } = {},
  deps: ImportDependencies = {},
): Promise<DocumentPage> {
  const cursor = pageCursor(options.cursor, "documents");
  return withMercurialTransaction(
    context,
    async (tx) => {
      if (
        cursor &&
        !(await tx.mercurialDocument.findFirst({
          where: {
            establishmentId: context.establishmentId,
            id: cursor[3],
            createdAt: new Date(cursor[2]),
          },
          select: { id: true },
        }))
      )
        invalidCursor();
      // Rank/count and page share one statement snapshot while imports append new rows.
      const found = await tx.$queryRaw<
        Array<{
          id: string;
          filename: string;
          status: string;
          issues: Prisma.JsonValue;
          createdAt: Date;
          total: bigint;
          rank: bigint;
        }>
      >`
        WITH ranked AS (
          SELECT id,filename,status,issues,"createdAt",COUNT(*) OVER() AS total,
            ROW_NUMBER() OVER(ORDER BY "createdAt" DESC,id DESC) AS rank
          FROM document WHERE "establishmentId"=${context.establishmentId}
        )
        SELECT * FROM ranked WHERE ${!cursor} OR "createdAt"<${cursor ? new Date(cursor[2]) : new Date(0)}
          OR ("createdAt"=${cursor ? new Date(cursor[2]) : new Date(0)} AND id<${cursor?.[3] ?? ""})
        ORDER BY "createdAt" DESC,id DESC LIMIT ${PAGE_SIZE + 1}`;
      const documents = found.slice(0, PAGE_SIZE);
      const total = found.length
        ? Number(found[0].total)
        : await tx.mercurialDocument.count({
            where: { establishmentId: context.establishmentId },
          });
      const ids = documents.map((d) => d.id);
      const tasks = await tx.mercurialImportTask.findMany({
        where: {
          establishmentId: context.establishmentId,
          documentId: { in: ids },
        },
      });
      const invoices = await tx.mercurialInvoice.findMany({
        where: {
          establishmentId: context.establishmentId,
          documentId: { in: ids },
        },
        select: { id: true, documentId: true, status: true, reasons: true, extracted: true },
      });
      const identity = invoices.some(invoice => invoice.status === "indeterminate") ? await identityFor(deps) : null;
      const summaries = documents.map((d) => {
        const t = tasks.find((t) => t.documentId === d.id);
        return {
          id: d.id,
          filename: d.filename,
          status: d.status,
          issues: codes(d.issues),
          createdAt: d.createdAt.toISOString(),
          task: t
            ? {
                status: t.status,
                attempts: t.attempts,
                lastErrorCode: t.lastErrorCode,
              }
            : null,
          invoices: invoices
            .filter((i) => i.documentId === d.id)
            .map((i) => ({
              id: i.id,
              status: i.status,
              reasons: [...new Set([...codes(i.reasons), ...(identity && i.status === "indeterminate" && codes(i.reasons).includes("buyer_billing_role_unestablished")
                ? (() => { const parsed = extractedInvoiceSchema.safeParse(i.extracted); return parsed.success ? invoiceBillingDiagnostics(parsed.data, identity) : []; })() : [])])],
            })),
        };
      });
      const last = documents.at(-1);
      return {
        documents: summaries,
        total,
        start: documents.length ? Number(documents[0].rank) : 0,
        nextCursor:
          found.length > PAGE_SIZE && last
            ? cursorFor([1, "documents", last.createdAt.toISOString(), last.id])
            : null,
      };
    },
    deps.db,
  );
}
export async function readOriginal(
  context: AccessContext,
  id: string,
  deps: ImportDependencies = {},
) {
  const document = await withMercurialTransaction(
    context,
    (tx) =>
      tx.mercurialDocument.findFirst({
        where: { id, establishmentId: context.establishmentId },
      }),
    deps.db,
  );
  if (!document)
    throw new MercurialHttpError(404, "Document introuvable.", "not_found");
  return {
    bytes: await (deps.read ?? read)(document.storageLocator),
    filename: filenameOf(document.filename),
  };
}
/** Operator-only fresh extraction: preserve original observations before queueing
 * the selected completed document. Ordinary retry and saved reassessment keep
 * their existing meaning. Publication still belongs to the fenced worker. */
export async function reextractDocument(
  context: AccessContext,
  id: string,
  deps: ImportDependencies = {},
): Promise<ImportReceipt> {
  normalizedDocumentIds([id]);
  return withMercurialTransaction(context, async tx => {
    const owners = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM establishment_member WHERE "establishmentId"=${context.establishmentId} AND "userId"=${context.userId} AND role='owner' FOR SHARE`;
    if (!owners.length) throw new MercurialHttpError(403, "Le propriétaire doit demander cette réextraction.", "owner_required");
    if (await tx.mercurialImportTask.count({ where: { establishmentId: context.establishmentId, status: "suspended" } })) throw notReextractable();
    const tasks = await tx.$queryRaw<Array<{ id: string; attempts: number; revision: number }>>`SELECT id,attempts,revision FROM import_task WHERE "documentId"=${id} AND "establishmentId"=${context.establishmentId} AND status='completed' AND "leaseToken" IS NULL AND "leaseUntil" IS NULL AND "lastErrorCode" IS NULL AND attempts<${MAX_ATTEMPTS} FOR UPDATE`;
    const task = tasks[0];
    if (!task) throw notReextractable();
    await tx.$queryRaw`SELECT id FROM document WHERE id=${id} AND "establishmentId"=${context.establishmentId} FOR UPDATE`;
    const document = await tx.mercurialDocument.findFirst({ where: { id, establishmentId: context.establishmentId, status: "completed" } });
    if (!document || pendingReextraction(document) || auditValues(document.issues).length >= MAX_REEXTRACTION_AUDITS) throw notReextractable();
    const snapshot = await recoverySnapshot(tx, context, id);
    const audit = reextractionAuditSchema.parse({
      kind: "operator_reextraction", version: 1, establishmentId: context.establishmentId, documentId: id,
      contentHash: document.contentHash, storageLocator: document.storageLocator, byteSize: document.byteSize,
      actorUserId: context.userId, recordedAt: new Date().toISOString(), priorAttempts: task.attempts,
      taskRevision: task.revision, pending: true, invoices: json(snapshot.invoices), lines: json(snapshot.lines),
    });
    const changed = await tx.$executeRaw`UPDATE import_task SET status='queued',"nextAttemptAt"=NOW(),revision=revision+1,"updatedAt"=NOW() WHERE id=${task.id} AND "documentId"=${id} AND "establishmentId"=${context.establishmentId} AND status='completed' AND revision=${task.revision} AND attempts=${task.attempts} AND "leaseToken" IS NULL AND "leaseUntil" IS NULL`;
    if (changed !== 1) throw notReextractable();
    await tx.mercurialDocument.update({
      where: { establishmentId_id: { establishmentId: context.establishmentId, id } },
      data: { status: "queued", issues: json([...codes(document.issues), ...auditValues(document.issues), audit]) },
    });
    return { documentId: id, taskId: task.id, status: "queued" };
  }, deps.db);
}
export async function reassessDocument(context: AccessContext, id: string, deps: ImportDependencies = {}): Promise<{ documentId: string; readyPrices: number }> {
  return withMercurialTransaction(context, async tx => {
    const tasks = await tx.$queryRaw<Array<{ id: string; revision: number }>>`SELECT id,revision FROM import_task WHERE "documentId"=${id} AND "establishmentId"=${context.establishmentId} AND status='completed' AND "leaseToken" IS NULL AND "leaseUntil" IS NULL AND EXISTS(SELECT 1 FROM document WHERE id=${id} AND "establishmentId"=${context.establishmentId} AND status='completed') FOR UPDATE`;
    const task = tasks[0];
    if (!task) throw new MercurialHttpError(409, "Ce document ne peut pas être réévalué.", "not_reassessable");
    const identity = await identityFor(deps);
    const invoices = await tx.mercurialInvoice.findMany({ where: { documentId: id, establishmentId: context.establishmentId, status: "indeterminate" }, orderBy: { ordinal: "asc" } });
    const assessed = invoices.map(invoice => {
      const parsed = extractedInvoiceSchema.safeParse(invoice.extracted);
      if (!parsed.success) throw new MercurialHttpError(409, "L’analyse enregistrée doit être vérifiée.", "not_reassessable");
      // Always run the current validator. Test extraction overrides, prior
      // interpretations and a changed provider setting cannot grant admission.
      return { invoice, result: assessInvoice(parsed.data, identity) };
    }).filter(({ result }) => result.status === "accepted");
    const keys = [...new Set(assessed.map(({ result }) => invoiceIdentity(result)).filter((key): key is string => Boolean(key)))].sort();
    for (const key of keys) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${context.establishmentId}:invoice:${key}`},0))`;
    let readyPrices = 0;
    for (const { invoice, result } of assessed) {
      const key = invoiceIdentity(result);
      if (!key || key !== invoice.identityKey || result.supplierKey !== invoice.supplierKey
        || await tx.mercurialInvoice.count({ where: { establishmentId: context.establishmentId, identityKey: key, id: { not: invoice.id }, status: { notIn: ["duplicate", "conflict"] } } }))
        throw new MercurialHttpError(409, "L’identité de cette facture doit être vérifiée.", "invoice_version_conflict");
      const stored = await tx.mercurialInvoiceLine.findMany({ where: { invoiceId: invoice.id, establishmentId: context.establishmentId } });
      const ordered = [...result.lines].sort((a, b) => a.position - b.position);
      if (stored.length !== ordered.length) throw new MercurialHttpError(409, "Les lignes enregistrées doivent être vérifiées.", "not_reassessable");
      const used = new Set<string>();
      for (const [position, line] of ordered.entries()) {
        const target = stored.find(row => { const parsed = extractedLineSchema.safeParse(row.printed); return parsed.success && parsed.data.id === line.id && isDeepStrictEqual(parsed.data, line.printed); });
        if (!target || used.has(target.id) || target.position !== position + 1) throw new MercurialHttpError(409, "Les lignes enregistrées doivent être vérifiées.", "not_reassessable");
        used.add(target.id);
        await tx.mercurialInvoiceLine.update({ where: { establishmentId_id: { establishmentId: context.establishmentId, id: target.id } }, data: {
          variantKey: line.variantKey, description: line.description, supplierReference: line.supplierReference, unit: line.unit,
          baseQuantity: line.baseQuantity, netAmount: line.netAmount, unitPrice: line.unitPrice, status: line.status, reasons: json(line.reasons),
        } });
        if (line.status === "ready") readyPrices++;
      }
      await tx.mercurialInvoice.update({ where: { establishmentId_id: { establishmentId: context.establishmentId, id: invoice.id } }, data: {
        status: result.status, reconciliation: result.reconciliation, reasons: json(result.reasons),
      } });
    }
    if (assessed.length) {
      const changed = await tx.$executeRaw`UPDATE import_task SET revision=revision+1,"updatedAt"=NOW() WHERE id=${task.id} AND "establishmentId"=${context.establishmentId} AND status='completed' AND revision=${task.revision}`;
      if (changed !== 1) throw new MercurialHttpError(409, "Le traitement a changé. Actualisez les documents.", "revision_conflict");
    }
    return { documentId: id, readyPrices };
  }, deps.db);
}

export async function retryDocument(
  context: AccessContext,
  id: string,
  deps: ImportDependencies = {},
): Promise<ImportReceipt> {
  // A malformed model response can be repaired by the new complete native
  // reader. Inspect the same private original before queueing; never replace a
  // stored invoice or reset its historical inspection obligation.
  const repair = await withMercurialTransaction(context, async tx => {
    const task = await tx.mercurialImportTask.findFirst({ where: { documentId: id, establishmentId: context.establishmentId,
      status: "failed", lastErrorCode: { in: ["invalid_response", "incomplete"] }, attempts: { lt: MAX_ATTEMPTS } } });
    if (!task || await tx.mercurialInvoice.count({ where: { documentId: id, establishmentId: context.establishmentId } })) return null;
    const document = await tx.mercurialDocument.findFirst({ where: { id, establishmentId: context.establishmentId } });
    return document ? { task, document } : null;
  }, deps.db);
  let nativeRepair = false;
  if (repair && !(deps.nativeSourceVersion ?? process.env.INVOICE_AI_NATIVE_SOURCE_VERSION)) {
    try {
      const bytes = await (deps.read ?? read)(repair.document.storageLocator);
      if (bytes.byteLength === repair.document.byteSize && bytes.byteLength <= MAX_PDF_BYTES && hashOf(bytes) === repair.document.contentHash) {
        const pages = await readPdf(bytes);
        nativeRepair = pages.length === 1 && Boolean(nativeCustomerInvoice(pages[0]!, id, await identityFor(deps)));
      }
    } catch (error) {
      if (!(error instanceof ExtractionError)) throw error;
      // An unsupported original remains a permanent visible failure.
    }
  }
  return withMercurialTransaction(
    context,
    async (tx) => {
      const rows = nativeRepair && repair
        ? await tx.$queryRaw<Array<{ id: string }>>`UPDATE import_task SET status='queued',"leaseToken"=NULL,"leaseUntil"=NULL,"nextAttemptAt"=NOW(),revision=revision+1,"updatedAt"=NOW() WHERE id=${repair.task.id} AND "documentId"=${id} AND "establishmentId"=${context.establishmentId} AND status='failed' AND revision=${repair.task.revision} AND attempts=${repair.task.attempts} AND attempts<${MAX_ATTEMPTS} AND "lastErrorCode"=${repair.task.lastErrorCode} AND EXISTS(SELECT 1 FROM document WHERE id=${id} AND "establishmentId"=${context.establishmentId} AND "contentHash"=${repair.document.contentHash}) AND NOT EXISTS(SELECT 1 FROM invoice WHERE "documentId"=${id} AND "establishmentId"=${context.establishmentId}) RETURNING id`
        : await tx.$queryRaw<Array<{ id: string }>>`UPDATE import_task SET status='queued',"leaseToken"=NULL,"leaseUntil"=NULL,"nextAttemptAt"=NOW(),attempts=0,revision=revision+1,"updatedAt"=NOW() WHERE "documentId"=${id} AND "establishmentId"=${context.establishmentId} AND status IN ('failed','suspended') AND "lastErrorCode" IN ('network','timeout','suspended') RETURNING id`;
      if (!rows[0])
        throw new MercurialHttpError(
          409,
          "Ce document ne peut pas être relancé.",
          "not_retryable",
        );
      const document = await tx.mercurialDocument.findFirstOrThrow({ where: { id, establishmentId: context.establishmentId } });
      await tx.mercurialDocument.update({
        where: {
          establishmentId_id: { establishmentId: context.establishmentId, id },
        },
        data: { status: "queued", issues: issuesWithAudits(document.issues, []) },
      });
      return { documentId: id, taskId: rows[0].id, status: "queued" };
    },
    deps.db,
  );
}

async function withDeadline<T>(
  work: Promise<T>,
  milliseconds: number,
  signal?: AbortSignal,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        onAbort = () => reject(new ExtractionError('timeout', 'Import cancelled'));
        if (signal?.aborted) onAbort(); else signal?.addEventListener('abort', onAbort, { once: true });
        timer = setTimeout(
          () =>
            reject(new ExtractionError("timeout", "Import deadline exceeded")),
          Math.max(1, milliseconds),
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
}

export interface ImportIssue {
  kind: "archive" | "gmail";
  sourceId: string;
  code: string;
  offset?: number;
}
export interface ImportIssues {
  items: ImportIssue[];
  total: number;
  nextCursor?: string | null;
  start?: number;
}
/** Bounded public diagnostics for failures that could not produce a PDF document. */
export async function listImportIssues(
  context: AccessContext,
  deps: ImportDependencies = {},
  options: { cursor?: string | null } = {},
): Promise<ImportIssues> {
  const cursor = pageCursor(options.cursor, "issues");
  return withMercurialTransaction(
    context,
    async (tx) => {
      if (cursor) {
        const args = {
          where: {
            establishmentId: context.establishmentId,
            id: cursor[3],
            createdAt: new Date(cursor[2]),
          },
          select: { id: true },
        };
        const found =
          cursor[4] === "archive"
            ? await tx.mercurialArchiveCheckpoint.findFirst(args)
            : cursor[4] === "codex" ? await tx.codexMessage.findFirst(args) : await tx.mercurialGmailMessage.findFirst(args);
        if (!found) invalidCursor();
      }
      const rows = await tx.$queryRaw<
        Array<{
          kind: "archive" | "gmail" | "codex";
          id: string;
          sourceId: string;
          code: string;
          offset: number | null;
          ordinal: bigint;
          createdAt: Date;
          total: bigint;
          rank: bigint;
        }>
      >`
   WITH errors AS (
    SELECT 'archive' AS kind,cp.id,cp.id AS "sourceId",issue->>'code' AS code,(issue->>'offset')::float8 AS offset,ordinal,cp."createdAt" FROM archive_checkpoint cp CROSS JOIN LATERAL jsonb_array_elements(cp.issues) WITH ORDINALITY AS entry(issue,ordinal) WHERE cp."establishmentId"=${context.establishmentId}
    UNION ALL
    SELECT 'gmail',m.id,m.id || ':' || (issue->>'partPath'),issue->>'code',NULL,ordinal,m."createdAt" FROM gmail_message m CROSS JOIN LATERAL jsonb_array_elements(m.issues) WITH ORDINALITY AS entry(issue,ordinal) WHERE m."establishmentId"=${context.establishmentId}
    UNION ALL
    SELECT 'gmail',m.id,m.id,m."lastErrorCode",NULL,0::bigint,m."createdAt" FROM gmail_message m WHERE m."establishmentId"=${context.establishmentId} AND m.status IN ('failed','suspended') AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m.issues) issue WHERE issue->>'code'=m."lastErrorCode")
    UNION ALL
    SELECT 'codex',m.id,m.id || ':' || ordinal::text,CASE WHEN issue->>'errorCode' IN ('pdf_too_large','invalid_pdf','download_failed','storage_unavailable','invalid_response','source_failed','origin_conflict') THEN issue->>'errorCode' ELSE 'collection_failed' END,NULL,ordinal,m."createdAt" FROM codex_message m CROSS JOIN LATERAL jsonb_array_elements(m.acknowledgments) WITH ORDINALITY AS entry(issue,ordinal) WHERE m."establishmentId"=${context.establishmentId} AND issue->>'status'='failed'
    UNION ALL
    SELECT 'codex',m.id,m.id,CASE WHEN m."lastErrorCode" IN ('source_failed','codex_suspended') THEN m."lastErrorCode" ELSE 'collection_failed' END,NULL,0::bigint,m."createdAt" FROM codex_message m WHERE m."establishmentId"=${context.establishmentId} AND m.status IN ('failed','suspended') AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m.acknowledgments) issue WHERE issue->>'status'='failed')
   ), ranked AS (SELECT *,COUNT(*) OVER() AS total,ROW_NUMBER() OVER(ORDER BY "createdAt" DESC,kind,id,ordinal) AS rank FROM errors)
   SELECT * FROM ranked WHERE ${!cursor} OR "createdAt"<${cursor ? new Date(cursor[2]) : new Date(0)} OR ("createdAt"=${cursor ? new Date(cursor[2]) : new Date(0)} AND (kind,id,ordinal)>(${cursor?.[4] ?? ""},${cursor?.[3] ?? ""},${BigInt(cursor?.[5] ?? 0)})) ORDER BY "createdAt" DESC,kind,id,ordinal LIMIT ${PAGE_SIZE + 1}`;
      const visible = rows.slice(0, PAGE_SIZE),
        last = visible.at(-1);
      // A recovered/deleted last issue may leave an empty continuation; return the live total.
      let total = Number(rows[0]?.total ?? 0);
      if (cursor && !rows.length) {
        const count = await tx.$queryRaw<
          Array<{ total: bigint }>
        >`SELECT (COALESCE((SELECT SUM(jsonb_array_length(issues)) FROM archive_checkpoint WHERE "establishmentId"=${context.establishmentId}),0)+COALESCE((SELECT SUM(jsonb_array_length(m.issues)+CASE WHEN m.status IN ('failed','suspended') AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m.issues) issue WHERE issue->>'code'=m."lastErrorCode") THEN 1 ELSE 0 END) FROM gmail_message m WHERE m."establishmentId"=${context.establishmentId}),0)+COALESCE((SELECT SUM((SELECT COUNT(*) FROM jsonb_array_elements(m.acknowledgments) issue WHERE issue->>'status'='failed')+CASE WHEN m.status IN ('failed','suspended') AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m.acknowledgments) issue WHERE issue->>'status'='failed') THEN 1 ELSE 0 END) FROM codex_message m WHERE m."establishmentId"=${context.establishmentId}),0))::bigint AS total`;
        total = Number(count[0].total);
      }
      return {
        items: visible.map((row) => ({
          kind: row.kind === "codex" ? "gmail" : row.kind,
          sourceId: row.sourceId,
          code: codes([row.code])[0] ?? "collection_failed",
          ...(row.kind === "archive" && row.offset !== null
            ? { offset: row.offset }
            : {}),
        })),
        total,
        start: visible.length ? Number(visible[0].rank) : 0,
        nextCursor:
          rows.length > PAGE_SIZE && last
            ? cursorFor([
                1,
                "issues",
                last.createdAt.toISOString(),
                last.id,
                last.kind,
                Number(last.ordinal),
              ])
            : null,
      };
    },
    deps.db,
  );
}
