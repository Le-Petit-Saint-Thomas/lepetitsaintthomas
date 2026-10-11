import type { CodexInferenceClient } from "../codex/contracts";
import { recordNativeSourceV3Selection, runNativeSourceV3Session, prepareNativeSourceV3Context, type NativeSourceV3Capability } from "./source-proof-receipts";
import { buildNativeSourceV3Registry } from "./native-source-v3";
import { inferNativeSourceV3 } from "./native-party-atom-provider";
import { persistedProviderModel, resolveModelProfile, type InvoiceAiProvider, type InvoiceAiReasoningEffort, type InvoiceAiApiRegion } from "./model-profile";
import { createHash } from "node:crypto";
import { nativePartyObservationAnySchema, pdfSourceSchema, visualPartyObservationSchema, type AssessmentIdentity, type ExtractedInvoice, type ExtractionModel, type ExtractionResult, type NativePartyCatalog, type PdfSource } from "../contracts";
import { ExtractionError, ProviderModelMismatchError } from "./errors";
import { defaultProviderTimeoutMs, inferWithDeepSeek } from "./provider";
import { PDF_LIMITS, readPdf, renderPdfPage, renderPdfPageJpeg, type PdfPage } from "./pdf";
import { ClefScreeningError, screenInvoiceWithClef } from "./clef";
import { DecisionsScreeningError, readScreeningConfig, screenInvoiceWithDecisions } from "./decisions";
import type { InvoiceScreeningReceipt } from "./screening-receipt";
import type { ClefScreeningReceipt } from "./clef-receipt";
import { qualifiedScreeningNonInvoice } from "./clef-skip";
import { responseSchema } from "./response-schema";
import { reviewFindings, reviewReasons } from "./review";
import { withNativeBillingEvidence } from "./billing";
import { withNativePaymentEvidence } from "./payment-role";
import { sourceRoleConflicts } from "./source-role";
import { mergeProvenRole, parseRoleResponses } from "./role-recovery";
import { nativeOutgoingRoleCandidate } from "./outgoing-role";
import { inferRolesWithDeepSeek } from "./role-provider";
import { inferVisualPartyPanels } from "./visual-party-provider";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { canInspectNativePartyCatalog } from "./native-party-billing";
import { nativePartyAtoms } from "./native-party-atoms";
import { inferNativePartyAtomSelection } from "./native-party-atom-provider";
import { extractionTimeoutMs, inferenceTimeoutMs } from "./timeouts";
import { nativeCustomerInvoice } from "./native-customer-invoice";
import { assessInvoice } from "../pricing/assessment";
import { visualSourceOwnershipDiagnostics } from "./visual-source";

import type { ProviderDiagnosticObserver } from "./provider-diagnostics";

type PartyLocator = { id: string; pages: number[]; observedNumber?: string };

export interface ExtractionDependencies {
  codexInfer?: CodexInferenceClient;
  nativeSourceVersion?: "native-source-v3";
  establishmentId?: string;
  onProviderDiagnostic?: ProviderDiagnosticObserver;
  provider?: InvoiceAiProvider;
  model?: ExtractionModel;
  reasoningEffort?: InvoiceAiReasoningEffort;
  apiRegion?: InvoiceAiApiRegion;
  partyReviewMode?: "native" | "visual";
  providerFetch?: typeof globalThis.fetch;
  timeBudgetMs?: number;
  signal?: AbortSignal;
  trustedIdentity?: AssessmentIdentity;
  readPdf?: (bytes: Uint8Array, signal?: AbortSignal) => Promise<PdfPage[]>;
  renderPage?: (bytes: Uint8Array, page: number, signal?: AbortSignal) => Promise<string>;
  renderJpegPage?: (bytes: Uint8Array, page: number, signal?: AbortSignal) => Promise<string>;
  clefFetch?: typeof globalThis.fetch;
  screeningFetch?: typeof globalThis.fetch;
  infer?: (pages: PdfPage[], hash: string, reason?: string, signal?: AbortSignal) => Promise<unknown>;
  inferRoles?: (pages: PdfPage[], hash: string, invoices: Array<{ id: string; pages: number[] }>, signal?: AbortSignal) => Promise<unknown>;
  inferPartyPanels?: (pages: PdfPage[], hash: string, invoices: PartyLocator[], signal?: AbortSignal, frameReinspection?: boolean) => Promise<unknown>;
  inferNativeParties?: (page: PdfPage, catalog: NativePartyCatalog,
    locator: { documentId: string; invoiceId: string }, signal?: AbortSignal) => Promise<unknown>;
}

type PriorIdentity = { invoice: string; lines: string[]; charges: string[] };
const priorIdentities = (invoices: ExtractedInvoice[]): PriorIdentity[] => invoices.map((invoice) => ({
  invoice: invoice.id, lines: invoice.lines.map((line) => line.id), charges: invoice.charges.map((line) => line.id),
}));

function preserveIdentities(before: PriorIdentity[], after: ExtractedInvoice[]): void {
  for (const original of before) {
    const revised = after.find((candidate) => candidate.id === original.invoice);
    const rowIds = new Set(revised ? [...revised.lines, ...revised.charges].map((line) => line.id) : []);
    if (!revised || [...original.lines, ...original.charges].some((id) => !rowIds.has(id)))
      throw new ExtractionError("incomplete", "Recovery omitted an invoice or printed row");
  }
}

function boundedIdentityContext(identities: PriorIdentity[]): string {
  const context = JSON.stringify(identities);
  if (context.length > 12_000) throw new ExtractionError("limit", "Recovery identities exceed limit");
  return context;
}

/** Only a fully inspected response with an assignment gap gets this repair path.
 * No amounts, names or other document text are carried on the error. */
class UnassignedPageError extends ExtractionError {
  constructor(readonly identities: PriorIdentity[], readonly unassignedPages: number[]) {
    super("incomplete", "A PDF page is not assigned to a document");
  }
}

/** Array placement is redundant with the observed row kind. Repair only that
 * placement; strict validation still checks every field and identity below. */
function normalizeRowPlacement(invoice: Record<string, unknown>): void {
  const { lines, charges } = invoice;
  if (!Array.isArray(lines) || !Array.isArray(charges)) return;
  const hasKind = (row: unknown, kinds: string[]) => Boolean(row && typeof row === "object"
    && "kind" in row && typeof row.kind === "string" && kinds.includes(row.kind));
  const misplacedCharges = lines.filter((row) => hasKind(row, ["fee", "tax", "discount"]));
  const misplacedProducts = charges.filter((row) => hasKind(row, ["product"]));
  if (!misplacedCharges.length && !misplacedProducts.length) return;
  const position = (row: unknown) => row && typeof row === "object" && "position" in row
    && typeof row.position === "number" && Number.isFinite(row.position) ? row.position : 0;
  // Stable sort keeps destination-array order for ties; invalid positions are
  // left invalid and cannot survive the schema check.
  const byPosition = (a: unknown, b: unknown) => position(a) - position(b);
  invoice.lines = [...lines.filter((row) => !misplacedCharges.includes(row)), ...misplacedProducts].sort(byPosition);
  invoice.charges = [...charges.filter((row) => !misplacedProducts.includes(row)), ...misplacedCharges].sort(byPosition);
}

function parseCompleteResponse(raw: unknown, source: PdfSource, pages: PdfPage[], model: ExtractionModel): ExtractedInvoice[] {
  // These two syntax repairs do not invent an observation: EUR is the only
  // supported currency, and rawText is a copy of the line's own evidence.
  if (raw && typeof raw === "object" && "invoices" in raw && Array.isArray(raw.invoices)) {
    for (const candidate of raw.invoices) {
      if (!candidate || typeof candidate !== "object") continue;
      const invoice = candidate as Record<string, unknown>;
      normalizeRowPlacement(invoice);
      const currency = invoice.currency;
      if (currency === "€" || currency === "EURO" ||
        (currency && typeof currency === "object" && "value" in currency &&
          (currency.value === "EUR" || currency.value === "€"))) invoice.currency = "EUR";
      for (const key of ["lines", "charges"]) {
        if (!Array.isArray(invoice[key])) continue;
        for (const item of invoice[key]) {
          if (!item || typeof item !== "object") continue;
          const line = item as Record<string, unknown>;
          if (typeof line.rawText === "string") continue;
          const description = line.description as { evidence?: Array<{ text?: string }> } | undefined;
          const quote = description?.evidence?.[0]?.text;
          if (typeof quote === "string") line.rawText = quote;
        }
      }
    }
  }
  const parsed = responseSchema.safeParse(raw);
  if (!parsed.success) {
    const paths = [...new Set(parsed.error.issues.map((issue) =>
      `${issue.path.map((part) => typeof part === "number" ? "[]" : part).join(".").replaceAll(".[]", "[]")}: ${issue.code}`,
    ))].slice(0, 16);
    throw new ExtractionError("invalid_response", `Extraction JSON does not match the contract: ${paths.join("; ")}`);
  }
  const value = parsed.data;
  if (!value.complete) throw new ExtractionError("incomplete", "Provider reported incomplete extraction");
  const expected = pages.map((page) => page.page).sort((a, b) => a - b);
  const reported = [...value.processedPages].sort((a, b) => a - b);
  if (JSON.stringify(expected) !== JSON.stringify(reported)) throw new ExtractionError("incomplete", "Provider omitted or duplicated a page");
  if (!value.invoices.length) throw new ExtractionError("incomplete", "No document classified");
  const seen = new Set<string>();
  const covered = new Set<number>();
  const pageOwners = new Map<number, number>();
  for (const invoice of value.invoices) {
    if (invoice.documentId !== source.id || seen.has(invoice.id)) throw new ExtractionError("invalid_response", "Invoice identity is inconsistent");
    seen.add(invoice.id);
    const ownPages = new Set(invoice.pages);
    if (ownPages.size !== invoice.pages.length)
      throw new ExtractionError("invalid_response", "Invoice repeats a page assignment");
    for (const page of ownPages) {
      if (!expected.includes(page)) throw new ExtractionError("invalid_response", "Invoice references a nonexistent page");
      covered.add(page);
      pageOwners.set(page, (pageOwners.get(page) ?? 0) + 1);
    }
    if (invoice.issues.includes("classification_only_non_invoice")
      && ((invoice.kind !== "price_list" && invoice.kind !== "non_invoice")
        || invoice.lines.length > 0 || invoice.charges.length > 0
        || [...ownPages].some((page) => !invoice.evidence.some((quote) => quote.page === page))))
      throw new ExtractionError("invalid_response", "Classification-only output requires a known non-invoice, no financial rows, and evidence for every assigned page");
    const lineIds = new Set<string>();
    for (const line of [...invoice.lines, ...invoice.charges]) {
      if (lineIds.has(line.id)) throw new ExtractionError("invalid_response", "Duplicate line identity");
      lineIds.add(line.id);
    }
    const checkEvidence = (node: unknown): void => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) { node.forEach(checkEvidence); return; }
      const record = node as Record<string, unknown>;
      if ("page" in record && "text" in record && typeof record.page === "number" && !ownPages.has(record.page))
        throw new ExtractionError("invalid_response", "Evidence references another invoice page");
      for (const child of Object.values(record)) checkEvidence(child);
    };
    checkEvidence(invoice);
  }
  if (covered.size !== expected.length)
    throw new UnassignedPageError(priorIdentities(value.invoices), expected.filter((page) => !covered.has(page)));
  const invoices = value.invoices.map((invoice) => {
    const exclusivePages = [...new Set(invoice.pages)].filter((page) => pageOwners.get(page) === 1);
    const sourceContext = { providerModel: model, exclusivePages,
      nativePages: pages.filter((page) => exclusivePages.includes(page.page) && page.text.trim().length > 0
        && page.text.length <= 8192).map(({ page, text }) => ({ page, text })),
    };
    return withNativePaymentEvidence(withNativeBillingEvidence({ ...invoice, sourceContext }, pages), pages);
  });
  recordNativeSourceV3Selection(raw);
  return invoices;
}

function attachReviewFindings(invoice: ExtractedInvoice, identity?: AssessmentIdentity, capability?: NativeSourceV3Capability): ExtractedInvoice {
  return { ...invoice, reviewFindings: reviewFindings(invoice, identity, capability) };
}

function imageBytes(image: string): number {
  if (!image.startsWith("data:image/png;base64,")) throw new ExtractionError("invalid_response", "Rendered page is not PNG");
  const encoded = image.slice("data:image/png;base64,".length);
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new ExtractionError("invalid_response", "Rendered page is not base64");
  return Math.floor(encoded.length * 3 / 4) - (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
}

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const samePages = (left: number[], right: number[]) => left.length === right.length
  && new Set(left).size === left.length && new Set(right).size === right.length
  && left.every(page => right.includes(page));

/** Bind only a whole server observation batch to the actual source images and
 * the final financial assignment. Visual text never becomes native evidence. */
function attachPartyObservations(invoices: ExtractedInvoice[], observations: unknown, locators: PartyLocator[],
  source: PdfSource, imageHashes: ReadonlyMap<number, string>): ExtractedInvoice[] {
  // A failed inspection still applies to its original invoice and to any final
  // invoice assigned one of the inspected pages after financial recovery.
  const requestedPages = new Set(locators.flatMap(locator => locator.pages));
  const requestedIds = new Set(locators.map(locator => locator.id));
  invoices = invoices.map(invoice => requestedIds.has(invoice.id) || invoice.pages.some(page => requestedPages.has(page))
    ? { ...invoice, visualPartyReviewRequested: true } : invoice);
  const parsed = visualPartyObservationSchema.array().max(PDF_LIMITS.pages).safeParse(observations);
  if (!parsed.success || parsed.data.length !== locators.length
    || new Set(parsed.data.map(item => item.review.invoiceId)).size !== locators.length) return invoices;
  for (const observation of parsed.data) {
    const review = observation.review;
    const locator = locators.find(item => item.id === review.invoiceId);
    const current = invoices.find(invoice => invoice.id === review.invoiceId);
    if (!locator || !current || observation.sourceHash !== source.hash || observation.model !== persistedProviderModel(current)
      || review.documentId !== source.id || current.documentId !== source.id
      || !samePages(review.pages, locator.pages) || !samePages(review.pages, current.pages)
      || !samePages(observation.images.map(image => image.page), review.pages)
      || observation.images.some(image => image.sha256 !== imageHashes.get(image.page))) return invoices;
  }
  return invoices.map(invoice => {
    const observation = parsed.data.find(item => item.review.invoiceId === invoice.id);
    return observation ? { ...invoice, visualPartyObservation: observation } : invoice;
  });
}

/** Financial transcription cannot settle an already observed party conflict.
 * Keep those roles and their evidence active until guarded role recovery does. */
function preservePartyConflicts(before: ExtractedInvoice[], after: ExtractedInvoice[], identity?: AssessmentIdentity): ExtractedInvoice[] {
  return after.map(invoice => {
    const original = before.find(previous => previous.id === invoice.id);
    if (!original) return invoice;
    const conflicts = sourceRoleConflicts(original, identity);
    if (!conflicts.length) return invoice;
    if (!samePages(original.pages, invoice.pages))
      throw new ExtractionError("invalid_response", "Financial recovery reassigned a conflicted invoice's evidence pages");
    const evidence = [...invoice.evidence];
    for (const quote of original.evidence)
      if (!evidence.some(current => current.page === quote.page && current.text === quote.text)) evidence.push(quote);
    return { ...invoice, kind: original.kind, buyer: original.buyer, seller: original.seller, evidence };
  });
}

/** Canonical Mercurial extraction entrypoint. It returns only fully accounted PDF documents. */
export async function extractInvoices(source: PdfSource, dependencies: ExtractionDependencies = {}): Promise<ExtractionResult> {
  const nativeSourceVersion = dependencies.nativeSourceVersion;
  if (nativeSourceVersion !== undefined && nativeSourceVersion !== "native-source-v3")
    throw new ExtractionError("invalid_response", "Unsupported native source version");
  const v3Selected = nativeSourceVersion === "native-source-v3";
  if (v3Selected && dependencies.trustedIdentity && dependencies.establishmentId)
    return runNativeSourceV3Session(source, dependencies.trustedIdentity, { establishmentId: dependencies.establishmentId, documentId: source.id },
      () => extractInvoicesInSession(source, dependencies, v3Selected));
  return extractInvoicesInSession(source, dependencies, v3Selected);
}
async function extractInvoicesInSession(source: PdfSource, dependencies: ExtractionDependencies, v3Selected: boolean): Promise<ExtractionResult> {
  const profile = resolveModelProfile(dependencies.model, dependencies.provider, dependencies.reasoningEffort, dependencies.apiRegion);
  if (profile.protocol === "codex-cli" && v3Selected) throw new ExtractionError("invalid_response", "Codex cannot select native source V3");
  let screeningConfig;
  if (profile.protocol !== "codex-cli") {
    try { screeningConfig = readScreeningConfig(); }
    catch { throw new ExtractionError("invalid_response", "Invalid invoice screening configuration"); }
  }
  const partyReviewMode = dependencies.partyReviewMode === undefined
    ? process.env.INVOICE_AI_PARTY_REVIEW_MODE ?? "native" : dependencies.partyReviewMode;
  if (partyReviewMode !== "native" && partyReviewMode !== "visual")
    throw new ExtractionError("invalid_response", "Unsupported invoice AI party review mode");
  const providerOptions = { provider: profile.provider, model: profile.model, reasoningEffort: profile.effort, apiRegion: profile.apiRegion, fetch: dependencies.providerFetch, onProviderDiagnostic: dependencies.onProviderDiagnostic, codexInfer: dependencies.codexInfer };
  const financialOptions = { ...providerOptions,
    ...(profile.provider === "openai" && !v3Selected ? { openaiFinancialStructuredOutput: true as const } : {}) };
  const requestedBudget = dependencies.timeBudgetMs ?? extractionTimeoutMs(profile);
  if (!Number.isFinite(requestedBudget) || requestedBudget <= 0)
    throw new ExtractionError("timeout", "Extraction time budget exhausted");
  const deadline = Date.now() + Math.min(requestedBudget, extractionTimeoutMs(profile));
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (dependencies.signal?.aborted) controller.abort();
  else dependencies.signal?.addEventListener("abort", onExternalAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), Math.max(1, deadline - Date.now()));
  const assertBudget = () => {
    if (controller.signal.aborted || Date.now() >= deadline) {
      controller.abort();
      throw new ExtractionError("timeout", "Extraction time budget exhausted");
    }
  };
  const withinBudget = async <T>(work: () => Promise<T>): Promise<T> => {
    assertBudget();
    let onAbort: (() => void) | undefined;
    const aborted = new Promise<never>((_resolve, reject) => {
      onAbort = () => reject(new ExtractionError("timeout", "Extraction time budget exhausted"));
      controller.signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      const result = await Promise.race([Promise.resolve().then(() => {
        assertBudget();
        return work();
      }), aborted]);
      assertBudget();
      return result;
    } finally {
      if (onAbort) controller.signal.removeEventListener("abort", onAbort);
    }
  };
  try {
    if (!pdfSourceSchema.safeParse(source).success) throw new ExtractionError("invalid_response", "Invalid PDF source");
    const bytes = await withinBudget(() => source.readBytes());
    const pdf = dependencies.readPdf ?? readPdf;
    const pages = await withinBudget(() => pdf(bytes, controller.signal));
    if (!pages.length || pages.some((page, index) => page.page !== index + 1)) throw new ExtractionError("incomplete", "PDF pages are missing");
    if (pages.length > PDF_LIMITS.pages) throw new ExtractionError("limit", "PDF exceeds page limit");
    let clefScreening: ClefScreeningReceipt | undefined;
    let invoiceScreening: InvoiceScreeningReceipt | undefined;
    // Longer supported PDFs use complete ordinary extraction. Never screen a
    // prefix and present its classification as covering the whole document.
    if (screeningConfig && pages.length <= 4) {
      if (sha256(bytes) !== source.hash || !dependencies.trustedIdentity)
        throw new ExtractionError("invalid_response", "Invoice screening requires verified source identity and configured buyer identity");
      const render = dependencies.renderJpegPage ?? renderPdfPageJpeg;
      const images: { page: number; image: string }[] = [];
      for (const page of pages) images.push({ page: page.page,
        image: await withinBudget(() => render(bytes, page.page, controller.signal)) });
      try {
        const document = { pageCount: pages.length, pages: images, trustedIdentity: dependencies.trustedIdentity! };
        // Image bytes are hashed only after the adapter has accepted complete
        // membership and canonical bounded JPEG data URLs.
        const bindings = () => ({ documentId: source.id, sourceHash: source.hash, observedAt: new Date().toISOString(),
          images: images.map(image => ({ page: image.page, sha256: sha256(Buffer.from(image.image.split(",")[1]!, "base64")) })) });
        if (screeningConfig.provider === "openai-decisions") {
          const screened = await withinBudget(() => screenInvoiceWithDecisions(document, {
            config: screeningConfig, fetch: dependencies.screeningFetch, signal: controller.signal }));
          invoiceScreening = { ...bindings(), version: 1, provider: "openai-decisions", model: "gpt-6-luna", region: screeningConfig.region, ...screened };
        } else {
          const result = await withinBudget(() => screenInvoiceWithClef(document, { config: screeningConfig,
            fetch: dependencies.clefFetch ?? dependencies.screeningFetch, signal: controller.signal }));
          clefScreening = { ...bindings(), result };
        }
      } catch (error) {
        if (error instanceof ClefScreeningError || error instanceof DecisionsScreeningError)
          throw new ExtractionError(error.code === "configuration" || error.code === "invalid_request" ? "invalid_response" : error.code, error.message);
        throw error;
      }
    }
    const screeningReceipt = invoiceScreening ?? clefScreening;
    const screeningFields = invoiceScreening ? { invoiceScreening } : clefScreening ? { clefScreening } : {};
    const nonInvoice = screeningReceipt && qualifiedScreeningNonInvoice(source, pages, screeningReceipt);
    if (nonInvoice) {
      const invoices = parseCompleteResponse({ complete: true, processedPages: pages.map(page => page.page),
        invoices: [nonInvoice] }, source, pages, profile.model);
      assertBudget();
      return { documentId: source.id, invoices: invoices.map(invoice => attachReviewFindings({ ...invoice, ...screeningFields }, dependencies.trustedIdentity)),
        pageCount: pages.length, complete: true, issues: [] };
    }
    const infer = dependencies.infer ?? ((inputPages: PdfPage[], hash: string, reason?: string, signal?: AbortSignal) => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new ExtractionError("timeout", "Extraction time budget exhausted");
      return inferWithDeepSeek(inputPages, hash, {
        ...financialOptions, documentId: source.id, reason, signal, trustedIdentity: dependencies.trustedIdentity,
        timeoutMs: Math.min(inferenceTimeoutMs(profile, defaultProviderTimeoutMs(inputPages.length)), remaining),
      });
    });
    const v3Catalog = v3Selected && pages.length === 1 && sha256(bytes) === source.hash ? buildNativePartyCatalog(pages[0]!, source.hash) : null;
    const v3Registry = v3Catalog && dependencies.trustedIdentity && dependencies.establishmentId
      ? buildNativeSourceV3Registry(v3Catalog, dependencies.trustedIdentity) : null;
    const capabilities = new Map<string, NativeSourceV3Capability>();
    const nativeFinancial = !v3Selected && pages.length === 1 && dependencies.trustedIdentity && sha256(bytes) === source.hash
      ? nativeCustomerInvoice(pages[0]!, source.id, dependencies.trustedIdentity) : null;
    const nativeImageReview = Boolean(nativeFinancial && pages[0]!.image);
    let invoices: ExtractedInvoice[];
    let repairedFinancial = false;
    try {
      if (nativeFinancial) {
        const { sourceContext: _sourceContext, ...observation } = nativeFinancial;
        invoices = parseCompleteResponse({ complete: true, processedPages: [1], invoices: [observation] }, source, pages, profile.model);
      } else invoices = parseCompleteResponse(await withinBudget(() => infer(pages, source.hash, undefined, controller.signal)), source, pages, profile.model);
    }
    catch (error) {
      repairedFinancial = true;
      if (error instanceof UnassignedPageError) {
        const identities = boundedIdentityContext(error.identities);
        invoices = parseCompleteResponse(await withinBudget(() => infer(pages, source.hash,
          `Every page was reported processed, but pages ${error.unassignedPages.join(", ")} were not assigned to a document. Inspect those pages and return a complete response assigning every page, including continuations and excluded or unknown documents. Preserve every previous document and row ID exactly. Prior identities: ${identities}`,
          controller.signal)), source, pages, profile.model);
        preserveIdentities(error.identities, invoices);
      } else {
        if (error instanceof ProviderModelMismatchError || !(error instanceof ExtractionError) || error.code !== "invalid_response") throw error;
        invoices = parseCompleteResponse(await withinBudget(() => infer(pages, source.hash,
          `Your previous JSON violated the exact schema. Correct these validation paths without omitting documents or rows: ${error.message.slice(0, 2000)}. Return all required keys on every line and charge, with evidence and no shorthand.`,
          controller.signal)), source, pages, profile.model);
      }
    }
    // Server-native sales proof precedes model role recovery. Keep proof state
    // local to this extraction; priorPartyObservations alone is never authority.
    const nativeSales = new Map<string, { pages: number[]; audit: NonNullable<ExtractedInvoice["priorPartyObservations"]>; issues: string[] }>();
    const applyNativeSales = (current: ExtractedInvoice[]): ExtractedInvoice[] => current.map(invoice => {
      const previous = nativeSales.get(invoice.id);
      if (previous && !samePages(previous.pages, invoice.pages))
        throw new ExtractionError("invalid_response", "Financial recovery reassigned a natively proved invoice");
      const candidate = nativeOutgoingRoleCandidate(invoice, dependencies.trustedIdentity);
      if (candidate && sha256(bytes) !== source.hash)
        throw new ExtractionError("invalid_response", "PDF source hash does not match its bytes");
      const merged = candidate ? mergeProvenRole(invoice, candidate, dependencies.trustedIdentity) : invoice;
      if (merged === invoice || merged.kind !== "sales_invoice") {
        if (previous) throw new ExtractionError("invalid_response", "Financial recovery invalidated native sales proof");
        return invoice;
      }
      const proof = previous ?? { pages: [...invoice.pages], audit: merged.priorPartyObservations!, issues: [...invoice.issues] };
      nativeSales.set(invoice.id, proof);
      return { ...merged, priorPartyObservations: proof.audit, issues: [...new Set([...proof.issues, ...merged.issues])] };
    });
    invoices = applyNativeSales(invoices);
    const needsRetry = v3Selected ? invoices : invoices.filter((invoice) => nativeImageReview || reviewReasons(invoice, dependencies.trustedIdentity).length);
    if (needsRetry.length) {
      const before = invoices;
      const partyEnabled = nativeImageReview || Boolean(dependencies.inferPartyPanels || dependencies.inferNativeParties)
        || (!dependencies.infer && Boolean(dependencies.trustedIdentity?.buyerPostalIdentities?.length));
      const partyInvoices = v3Selected ? needsRetry.filter(invoice => invoice.kind === "purchase_invoice") : partyEnabled ? needsRetry.filter(invoice => nativeImageReview || reviewFindings(invoice, dependencies.trustedIdentity)
        .some(finding => ["billing_role", "party_role", "sales_role", "buyer_payment_role", "document_role"].includes(finding.code))) : [];
      // Billing evidence alone is handled by the bound panel inspection; it
      // does not require retranscribing otherwise unchanged financial fields.
      const billingOnly = partyInvoices.length > 0 && needsRetry.every(invoice =>
        reviewFindings(invoice, dependencies.trustedIdentity).every(finding => finding.code === "billing_role"));
      if (partyInvoices.length && sha256(bytes) !== source.hash)
        throw new ExtractionError("invalid_response", "PDF source hash does not match its bytes");
      const roleOnly = (Boolean(dependencies.inferRoles) || !dependencies.infer)
        && needsRetry.every((invoice) => sourceRoleConflicts(invoice, dependencies.trustedIdentity).length > 0
          && invoice.sourceContext && invoice.pages.every((page) => invoice.sourceContext!.exclusivePages.includes(page)
            && invoice.sourceContext!.nativePages.some((native) => native.page === page && native.text.trim())));
      const identities = priorIdentities(before).map((identity, index) => ({
        ...identity, review: reviewFindings(before[index]!, dependencies.trustedIdentity).map(({ scope: _scope, ...finding }) => finding),
      }));
      const identityText = boundedIdentityContext(identities);
      const numbers = new Set(needsRetry.flatMap((invoice) => invoice.pages));
      const render = dependencies.renderPage ?? renderPdfPage;
      const visual: PdfPage[] = [];
      let totalImages = 0;
      for (const page of pages) {
        const image = numbers.has(page.page) ? page.image ?? await withinBudget(() => render(bytes, page.page, controller.signal)) : page.image;
        if (image) {
          const size = imageBytes(image);
          if (size > PDF_LIMITS.imageBytes) throw new ExtractionError("limit", "Rendered page exceeds image limit");
          totalImages += size;
          if (totalImages > PDF_LIMITS.totalImageBytes) throw new ExtractionError("limit", "Rendered PDF exceeds image limit");
        }
        visual.push({ ...page, image });
      }
      const nativeCandidate = needsRetry.length === 1 && invoices.length === 1 && pages.length === 1
        && partyInvoices.length === 1 && partyInvoices[0]!.kind === "purchase_invoice"
        && partyInvoices[0]!.pages.length === 1 && partyInvoices[0]!.sourceContext?.exclusivePages[0] === pages[0]!.page
        && partyInvoices[0]!.sourceContext?.nativePages[0]?.text === pages[0]!.text
        ? buildNativePartyCatalog(pages[0]!, source.hash) : null;
      const nativeCatalog = nativeCandidate && canInspectNativePartyCatalog(nativeCandidate) && nativePartyAtoms(nativeCandidate) ? nativeCandidate : null;
      const localCodes = new Set(["quantity_missing", "unit_missing", "quantity_support", "price_basis_support", "package_missing"]);
      const initialFindings = before.flatMap(invoice => reviewFindings(invoice, dependencies.trustedIdentity));
      // Only complete first observations with line-local uncertainties can
      // survive an optional reread timeout. Required repairs and invoice-wide
      // doubts still fail, and the bound party inspection must finish below.
      const localRecoveryCandidate = !v3Selected && !repairedFinancial && !nativeFinancial
        && before.length === 1 && partyInvoices.length === 1 && before[0]!.kind === "purchase_invoice"
        && before[0]!.currency === "EUR" && before[0]!.lines.every(line => line.kind === "product")
        && samePages(before[0]!.pages, pages.map(page => page.page))
        && samePages(before[0]!.sourceContext!.exclusivePages, before[0]!.pages)
        && initialFindings.some(finding => finding.code === "billing_role")
        && initialFindings.some(finding => localCodes.has(finding.code))
        && initialFindings.every(finding => finding.code === "billing_role"
          || (localCodes.has(finding.code) && finding.scope === "financial" && !finding.blocksInvoice
            && before[0]!.lines.some(line => line.kind === "product" && line.id === finding.lineId)));
      const baselineAssessment = localRecoveryCandidate ? assessInvoice(before[0]!, dependencies.trustedIdentity) : null;
      const optionalRecovery = baselineAssessment?.status === "indeterminate" && baselineAssessment.reconciliation === "matched"
        && baselineAssessment.reasons.length === 1 && baselineAssessment.reasons[0] === "buyer_billing_role_unestablished";
      const readFinancial = async () => {
        const reason = `Recheck the listed observation problems on the supplied images. Read the actual billing/issuer blocks and complete payment instructions across continuation pages, table column headers, shared product headings and each row's quantity, unit, complete compound conditionnement, unit rate and net HT amount. Resolve units and non-content roles only from printed evidence. Do not change a printed number to force arithmetic to balance. The review findings are inspection requests, not source issues to copy: retain only unresolved source uncertainties in issues. A missing optional price basis alone is not an issue when quantity, unit and net HT amount are clear, including for a printed NET rate; preserve the rate and leave an unestablished basis null. Keep any genuinely unresolved value absent or flagged. Preserve every previous invoice and row ID exactly, including repeated rows; additional observed rows may be added. Prior identities and review reasons: ${identityText}`;
        const recovery = optionalRecovery ? new AbortController() : controller;
        const relayAbort = () => recovery.abort();
        const cutoffError = new ExtractionError("timeout", "Optional financial recovery time budget exhausted");
        let cutoff: ReturnType<typeof setTimeout> | undefined;
        let raw: unknown;
        try {
          if (optionalRecovery) {
            controller.signal.addEventListener("abort", relayAbort, { once: true });
            const remaining = deadline - Date.now();
            const reserve = Math.min(5_000, Math.max(1, Math.floor(remaining * 0.05)));
            const expired = new Promise<never>((_resolve, reject) => {
              cutoff = setTimeout(() => {
                // Reject our own race before aborting transport, so only this
                // cutoff (never a provider timeout) permits the baseline.
                reject(cutoffError);
                recovery.abort();
              }, Math.max(1, remaining - reserve));
            });
            raw = await withinBudget(() => Promise.race([infer(visual, source.hash, reason, recovery.signal), expired]));
          } else raw = await withinBudget(() => infer(visual, source.hash, reason, controller.signal));
        } catch (error) {
          if (optionalRecovery && error === cutoffError && !controller.signal.aborted) {
            assertBudget();
            return before;
          }
          throw error;
        } finally {
          if (cutoff) clearTimeout(cutoff);
          if (optionalRecovery) controller.signal.removeEventListener("abort", relayAbort);
        }
        const financial = parseCompleteResponse(raw, source, pages, profile.model);
        preserveIdentities(priorIdentities(before), financial);
        return applyNativeSales(partyInvoices.length ? preservePartyConflicts(before, financial, dependencies.trustedIdentity) : financial);
      };
      const readRoles = async () => {
        const locators = needsRetry.map((invoice) => ({ id: invoice.id, pages: invoice.pages }));
        const selected = visual.filter((page) => numbers.has(page.page));
        const roleInfer = dependencies.inferRoles ?? ((rolePages: PdfPage[], hash: string,
          selectedInvoices: Array<{ id: string; pages: number[] }>, signal?: AbortSignal) => {
          const remaining = deadline - Date.now();
          if (remaining <= 0) throw new ExtractionError("timeout", "Extraction time budget exhausted");
          return inferRolesWithDeepSeek(rolePages, hash, { ...providerOptions, documentId: source.id, invoices: selectedInvoices,
            signal, timeoutMs: Math.min(inferenceTimeoutMs(profile, 60_000), remaining) });
        });
        let candidate: unknown = null;
        try { candidate = await withinBudget(() => roleInfer(selected, source.hash, locators, controller.signal)); }
        catch (error) {
          // A malformed/truncated compact answer is an unresolved role result.
          // Provider refusal, transport and cancellation remain real failures.
          if (!(error instanceof ExtractionError) || !["invalid_response", "incomplete", "limit"].includes(error.code)) throw error;
        }
        const reviews = parseRoleResponses(candidate, needsRetry);
        const merged = reviews ? before.map((invoice) => {
          const review = reviews.find((entry) => entry.invoiceId === invoice.id);
          return review ? mergeProvenRole(invoice, review, dependencies.trustedIdentity) : invoice;
        }) : before;
        if (merged.some((invoice, index) => invoice !== before[index])) recordNativeSourceV3Selection(candidate);
        return merged;
      };
      const readReviewed = billingOnly ? async () => before : roleOnly ? readRoles : readFinancial;
      if (v3Selected) {
        // The version was frozen before reading source. Unavailable V3 keeps
        // the obligation and cannot enter the visual or legacy-native branch.
        const eligible = v3Catalog && v3Registry && invoices.length === 1 && partyInvoices.length === 1
          && profile.provider === "deepseek" && profile.effort === "high" && profile.model === "deepseek-v4.1-flash";
        const [financial, response] = await Promise.all([readReviewed(), eligible ? withinBudget(() => inferNativeSourceV3(visual[0]!, v3Catalog, v3Registry, {
          ...providerOptions, documentId: source.id, invoiceId: invoices[0]!.id, signal: controller.signal,
          timeoutMs: Math.min(inferenceTimeoutMs(profile, 120_000), deadline - Date.now()),
        })).catch(error => {
          if (error instanceof ExtractionError && ["invalid_response", "incomplete", "limit"].includes(error.code)) return null;
          throw error;
        }) : Promise.resolve(null)]);
        if (response) recordNativeSourceV3Selection(response);
        invoices = financial.map(invoice => ({ ...invoice, nativePartyReviewRequested: true,
          ...(v3Catalog ? { nativePartySource: v3Catalog } : {}),
          ...(eligible && response ? { nativeSourceV3: { version: 3 as const, establishmentId: dependencies.establishmentId!,
            sourceHash: source.hash, catalogHash: v3Catalog.catalogHash, registryHash: v3Registry.registryHash,
            imageHash: sha256(Buffer.from(visual[0]!.image!.split(",")[1]!, "base64")), response } } : {}),
        }));
        if (eligible && response && invoices.length === 1) {
          const prepared = await withinBudget(() => prepareNativeSourceV3Context(invoices[0]!, v3Registry, visual[0]!, controller.signal));
          if (prepared) {
            invoices[0]!.nativeSourceV3!.manifestRef = prepared.manifestRef;
            capabilities.set(invoices[0]!.id, prepared.capability);
          }
        }
      } else if (partyReviewMode === "native" && nativeCatalog) {
        const original = partyInvoices[0]!;
        const page = visual[0]!;
        const locator = { documentId: source.id, invoiceId: original.id };
        const imageHash = sha256(Buffer.from(page.image!.slice("data:image/png;base64,".length), "base64"));
        const inferNative = dependencies.inferNativeParties ?? ((inputPage: PdfPage, catalog: NativePartyCatalog,
          inputLocator: typeof locator, signal?: AbortSignal) => inferNativePartyAtomSelection(inputPage, catalog, {
          ...providerOptions, ...inputLocator, signal, timeoutMs: Math.min(inferenceTimeoutMs(profile, 120_000), deadline - Date.now()),
        }));
        const readNative = async () => {
          try { return await withinBudget(() => inferNative(page, nativeCatalog, locator, controller.signal)); }
          catch (error) {
            if (error instanceof ExtractionError && ["invalid_response", "incomplete", "limit"].includes(error.code)) return undefined;
            throw error;
          }
        };
        try {
          // The source-only inspection replaces the party request; existing
          // financial/guarded-role recovery retains authority over final facts.
          const reviewed = readReviewed();
          const native = profile.provider === 'codex-subscription' ? reviewed.then(() => readNative()) : readNative();
          const [financial, candidate] = await Promise.all([reviewed, native]);
          const observation = nativePartyObservationAnySchema.safeParse(candidate);
          const bound = observation.success && observation.data.sourceHash === source.hash
            && observation.data.catalogHash === nativeCatalog.catalogHash && observation.data.imageHash === imageHash
            && observation.data.documentId === source.id && observation.data.invoiceId === original.id
            && observation.data.page === page.page && observation.data.model === persistedProviderModel(original);
          invoices = financial.map(invoice => invoice.id === original.id || invoice.pages.includes(page.page)
            ? { ...invoice, nativePartySource: nativeCatalog, nativePartyReviewRequested: true,
              // Valid but foreign/failed observations remain private audit data.
              // Never retarget their bindings to the recovered invoice.
              ...(observation.success ? { nativePartyObservation: observation.data } : {}),
              // Image binding cannot be rebuilt at assessment from text alone.
              // Preserve a safe mismatch veto alongside the unchanged receipt.
              ...(observation.success && !bound
                ? { issues: [...new Set([...invoice.issues, "native_party_inspection_binding_mismatch"])] } : {}),
            } : invoice);
        } catch (error) {
          controller.abort();
          throw error;
        }
      } else if (partyInvoices.length) {
        const locators = partyInvoices.map(invoice => ({ id: invoice.id, pages: [...invoice.pages],
          ...(invoice.number ? { observedNumber: invoice.number.value } : {}) }));
        const selected = visual.filter(page => locators.some(locator => locator.pages.includes(page.page)))
          .map(page => ({ page: page.page, image: page.image, text: "" }));
        const imageHashes = new Map(selected.filter(page => page.image)
          .map(page => [page.page, sha256(Buffer.from(page.image!.slice("data:image/png;base64,".length), "base64"))]));
        const inferPanels = dependencies.inferPartyPanels ?? ((inputPages: PdfPage[], hash: string,
          selectedInvoices: PartyLocator[], signal?: AbortSignal, frameReinspection?: boolean) => inferVisualPartyPanels(inputPages, hash, {
          ...providerOptions, ...(profile.provider === "openai" && !v3Selected ? { openaiVisualLiteralBoundaries: true as const } : {}),
          documentId: source.id, invoices: selectedInvoices, signal, frameReinspection, timeoutMs: Math.min(inferenceTimeoutMs(profile, 120_000), deadline - Date.now()),
        }));
        let unusableVisualResponse = false;
        const readParties = async (frameReinspection = false) => {
          try { return await withinBudget(() => inferPanels(selected, source.hash, locators, controller.signal, frameReinspection)); }
          catch (error) {
            if (error instanceof ExtractionError && ["invalid_response", "incomplete", "limit"].includes(error.code)) {
              unusableVisualResponse = error.code !== "limit";
              return [];
            }
            throw error;
          }
        };
        try {
          const reviewed = readReviewed();
          const parties = profile.provider === 'codex-subscription' ? reviewed.then(() => readParties()) : readParties();
          const [financial, observations] = await Promise.all([reviewed, parties]);
          invoices = attachPartyObservations(financial, observations, locators, source, imageHashes);
          // Re-read an unusable response or invalid combined frame once from
          // the same original images and the remaining shared deadline.
          // Never rewrite a quote, retarget a binding or relax source ownership.
          const invalidFrame = invoices.some(invoice => invoice.visualPartyObservation
            && visualSourceOwnershipDiagnostics(invoice, invoice.visualPartyObservation).includes("visual_source_frame_quote"));
          if (unusableVisualResponse || invalidFrame) {
            const previous = invoices;
            invoices = attachPartyObservations(financial, await readParties(invalidFrame), locators, source, imageHashes)
              .map(invoice => {
                const first = previous.find(item => item.id === invoice.id)?.visualPartyObservation;
                return first ? { ...invoice, priorVisualPartyObservations: [first] } : invoice;
              });
          }
        } catch (error) {
          controller.abort();
          throw error;
        }
      } else invoices = await readReviewed();
      preserveIdentities(identities, invoices);
    }
    const result = { documentId: source.id, invoices: invoices.map((invoice) => attachReviewFindings(
      { ...invoice, ...screeningFields }, dependencies.trustedIdentity, capabilities.get(invoice.id))), pageCount: pages.length, complete: true as const, issues: [] };
    assertBudget();
    return result;
  } finally {
    clearTimeout(timer);
    dependencies.signal?.removeEventListener("abort", onExternalAbort);
  }
}

export { ExtractionError } from "./errors";

/** Current parser/merge replay only. Raw successful adapter responses are replayed
 * through the same schema repairs, source enrichment, identity and role guards. */
export function replayNativeSourceV3Financial(receipts: { stage: string; value: unknown }[], catalog: NativePartyCatalog,
  documentId: string, identity: AssessmentIdentity): { invoices: ExtractedInvoice[]; selected: number[] } | null {
  try {
    if (!receipts.length || receipts[0]!.stage !== "financial" || receipts.length > 3) return null;
    const source = { id: documentId, hash: catalog.sourceHash } as PdfSource;
    const pages: PdfPage[] = [{ page: catalog.page, text: catalog.nativeText, image: null, nativeLayout: catalog.nativeLayout }];
    const parse = (value: unknown) => parseCompleteResponse(structuredClone(value), source, pages, "deepseek-v4.1-flash");
    let index = 0, invoices: ExtractedInvoice[]; const selected: number[] = [];
    try { invoices = parse(receipts[index++]!.value); }
    catch (error) {
      if (!(error instanceof ExtractionError) || !(error instanceof UnassignedPageError) && error.code !== "invalid_response"
        || receipts[index]?.stage !== "financial-recovery") return null;
      invoices = parse(receipts[index++]!.value);
      if (error instanceof UnassignedPageError) preserveIdentities(error.identities, invoices);
    }
    selected.push(index - 1);
    if (invoices.some(invoice => nativeOutgoingRoleCandidate(invoice, identity))) return null;
    if (index === receipts.length) return { invoices, selected };
    const before = invoices, needsRetry = invoices.filter(invoice => reviewReasons(invoice, identity).length);
    if (!needsRetry.length || index + 1 !== receipts.length) return null;
    const party = needsRetry.filter(invoice => reviewFindings(invoice, identity).some(f => ["billing_role", "party_role", "sales_role", "buyer_payment_role", "document_role"].includes(f.code)));
    const billingOnly = party.length > 0 && needsRetry.every(invoice => reviewFindings(invoice, identity).every(f => f.code === "billing_role"));
    const roleOnly = needsRetry.every(invoice => sourceRoleConflicts(invoice, identity).length > 0 && invoice.sourceContext
      && invoice.pages.every(page => invoice.sourceContext!.exclusivePages.includes(page) && invoice.sourceContext!.nativePages.some(p => p.page === page && p.text.trim())));
    if (billingOnly) return null;
    const receipt = receipts[index]!;
    if (receipt.stage === "role" && roleOnly) {
      const reviews = parseRoleResponses(receipt.value, needsRetry);
      const merged = reviews ? before.map(invoice => { const review = reviews.find(r => r.invoiceId === invoice.id); return review ? mergeProvenRole(invoice, review, identity) : invoice; }) : before;
      if (merged.some((invoice, i) => invoice !== before[i])) selected.push(index);
      return { invoices: merged, selected };
    }
    if (receipt.stage !== "financial-recovery" || roleOnly) return null;
    const revised = parse(receipt.value); preserveIdentities(priorIdentities(before), revised);
    selected.push(index);
    return { invoices: party.length ? preservePartyConflicts(before, revised, identity) : revised, selected };
  } catch { return null; }
}
