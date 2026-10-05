import { sanitizeCaptureEvent, sanitizeCaptureSummary, type CaptureEvent, type CaptureSummary } from "./extraction/provider-attempt-capture";
import { sanitizeProviderDiagnostic, type ProviderCallDiagnostic } from "./extraction/provider-diagnostics";
// Server only: never import this module from a client component.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac, randomBytes, randomUUID } from "node:crypto";

const context = new AsyncLocalStorage<LogContext>();
const ephemeralKey = randomBytes(32);
type LogContext = { requestId: string; jobId?: string; parentJobId?: string; actorRef?: string; tenantRef?: string; connectionRef?: string; documentRef?: string; taskRef?: string };
const events = ["http.request", "authorization.denied", "gmail.connect", "gmail.callback", "gmail.disconnect", "gmail.sync", "gmail.batch", "gmail.message", "gmail.attachment", "gmail.cron", "gmail.revoke", "pdf.upload", "pdf.import", "pdf.extract", "pdf.retry", "ai.judgment", "ai.provider", "ai.provider.capture.event", "ai.provider.capture", "ledger.mutation", "ledger.conflict", "ledger.projection", "ledger.match", "document.original", "inventory.export"] as const;
export type LogEvent = typeof events[number];
const outcomes = ["started", "success", "failed", "partial", "review", "duplicate", "skipped", "denied", "conflict", "continued"] as const;
const stages = ["request", "authorization", "oauth_state", "token_exchange", "profile", "connection", "initial_sync", "listing", "message", "attachment", "storage", "extraction", "embedded", "javascript", "ocr", "classification", "structure", "verification", "matching", "mutation", "projection", "export"] as const;
const actions = ["approve-line", "reject-line", "approve-document", "reject-document", "correct-line", "set-stock", "create-product", "update-product", "save-snapshot", "close-snapshot", "reopen-snapshot"] as const;
const reasons = ["unauthenticated", "forbidden", "not_found", "invalid_input", "too_large", "ocr_unavailable", "encrypted", "corrupt", "empty", "sparse_text", "deadline", "typesafe_unavailable", "upstream", "revision_conflict", "lease_busy", "reconnect_required", "history_expired", "unknown"] as const;
const counters = ["bytes", "files", "pages", "lines", "reviewLines", "confirmedLines", "processedMessages", "totalMessages", "discoveredDocuments", "importedDocuments", "duplicateDocuments", "failures", "attempted", "completed", "failed", "continued", "deferred", "processed", "matched", "created", "confirmed", "remaining", "counted", "uncounted", "zeroCounts"] as const;
const routes = ["auth", "auth.guard", "ledger.read", "ledger.write", "ledger.match", "pdf.upload", "pdf.retry", "document.original", "inventory.export", "gmail.list", "gmail.connect", "gmail.callback", "gmail.disconnect", "gmail.sync", "gmail.cron", "mercurial.api"] as const;
export type LogFields = {
  outcome: typeof outcomes[number]; stage?: typeof stages[number]; action?: typeof actions[number]; reason?: typeof reasons[number];
  route?: typeof routes[number];
  providerCall?: ProviderCallDiagnostic;
  providerCaptureEvent?: CaptureEvent;
  providerCapture?: CaptureSummary;
  durationMs?: number; status?: number; attempt?: number; error?: unknown;
  counts?: Partial<Record<typeof counters[number], number>>;
};

/** Opaque, deployment-stable reference. No user, mailbox, object key or content hash is logged verbatim. */
export function logRef(value: string): string {
  return createHmac("sha256", process.env.NEON_AUTH_COOKIE_SECRET || ephemeralKey).update(value).digest("hex").slice(0, 24);
}
export function setLogContext(values: Partial<Omit<LogContext, "requestId">>): void {
  const current = context.getStore();
  if (current) Object.assign(current, values);
}
export function requestId(): string | undefined { return context.getStore()?.requestId; }
export function withRequestLogContext<T>(work: () => Promise<T>): Promise<T> {
  return context.run({ requestId: randomUUID(), jobId: randomUUID() }, work);
}
export function bindLogContext<T>(work: () => Promise<T>): () => Promise<T> {
  const scope = { ...context.getStore(), requestId: requestId() ?? randomUUID() };
  return () => context.run({ ...scope }, work);
}

const errorNames = new Set(["Error", "TypeError", "SyntaxError", "RangeError", "AbortError", "TimeoutError", "GmailApiError", "LedgerConflictError", "EstablishmentAccessError", "PdfExtractionError", "PrismaClientKnownRequestError", "PrismaClientInitializationError", "PrismaClientUnknownRequestError", "APIError", "APIConnectionError", "APIConnectionTimeoutError"]);
const errorCodes = new Set(["ENOENT", "EACCES", "ENOSPC", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "ABORT_ERR", "OCR_UNAVAILABLE", "PDF_ENCRYPTED", "PDF_CORRUPT", "PDF_EMPTY", "PDF_LIMIT", "TYPESAFE_MISSING", "TYPESAFE_UNAVAILABLE", "MODULE_NOT_FOUND", "ERR_MODULE_NOT_FOUND", "42703"]);
/** Preserve causal diagnostics, never messages/stderr/stack/provider bodies: all can contain private text. */
export function errorDiagnostic(error: unknown, depth = 0): Record<string, unknown> {
  if (depth >= 4 || !error || typeof error !== "object") return { type: "UnknownError" };
  const e = error as { name?: unknown; message?: unknown; code?: unknown; status?: unknown; cause?: unknown; $metadata?: { httpStatusCode?: unknown } };
  const diagnostic: Record<string, unknown> = { type: typeof e.name === "string" && errorNames.has(e.name) ? e.name : "Error" };
  if (typeof e.code === "string" && (errorCodes.has(e.code) || /^P\d{4}$/.test(e.code))) diagnostic.code = e.code;
  const status = e.status ?? e.$metadata?.httpStatusCode;
  if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599) diagnostic.status = status;
  if (typeof e.message === "string") diagnostic.fingerprint = logRef(e.message);
  if (e.cause && e.cause !== error) diagnostic.cause = errorDiagnostic(e.cause, depth + 1);
  return diagnostic;
}

/** Runtime allowlist is intentional: passing an Error, DTO or unknown field cannot leak its contents. */
export function logEvent(event: LogEvent, fields: LogFields): boolean {
  try {
    if (!(events as readonly string[]).includes(event)) return false;
    const outcome = (outcomes as readonly string[]).includes(fields.outcome) ? fields.outcome : "failed";
    const record: Record<string, unknown> = { schema: "operator-log-v1", timestamp: new Date().toISOString(), level: fields.error || outcome === "failed" ? "error" : ["denied", "conflict", "partial", "review"].includes(outcome) ? "warn" : "info", event, outcome };
    const scope = context.getStore();
    for (const key of ["requestId", "jobId", "parentJobId"] as const) {
      if (scope?.[key] && /^[a-f0-9-]{36}$/.test(scope[key])) record[key] = scope[key];
    }
    for (const key of ["actorRef", "tenantRef", "connectionRef", "documentRef", "taskRef"] as const) {
      if (scope?.[key] && /^[a-f0-9]{24}$/.test(scope[key])) record[key] = scope[key];
    }
    for (const [key, allowed] of [["stage", stages], ["action", actions], ["reason", reasons], ["route", routes]] as const) {
      const value = fields[key];
      if (value && (allowed as readonly string[]).includes(value)) record[key] = value;
    }
    for (const key of ["durationMs", "status", "attempt"] as const) {
      const value = fields[key];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) record[key] = Math.round(value);
    }
    if (fields.counts) {
      record.counts = Object.fromEntries(counters.flatMap((key) => {
        const value = fields.counts?.[key];
        return typeof value === "number" && Number.isFinite(value) && value >= 0 ? [[key, Math.floor(value)]] : [];
      }));
    }
    if (event === "ai.provider" && fields.providerCall) {
      const providerCall = sanitizeProviderDiagnostic(fields.providerCall);
      if (providerCall) record.providerCall = providerCall;
    }
    let captureLimit: number | undefined;
    if (event === "ai.provider.capture.event" || event === "ai.provider.capture") {
      const capture = event === "ai.provider.capture.event" ? sanitizeCaptureEvent(fields.providerCaptureEvent) : sanitizeCaptureSummary(fields.providerCapture);
      if (!capture) return false;
      // Capture scope is explicit and immutable, independent of nested observe restoration.
      record.tenantRef = capture.scope.tenantRef;
      record.documentRef = capture.scope.documentRef;
      record.taskRef = capture.scope.taskRef;
      record[event === "ai.provider.capture.event" ? "providerCaptureEvent" : "providerCapture"] = capture;
      captureLimit = event === "ai.provider.capture.event" ? 2048 : 4096;
    }
    if (fields.error) record.error = errorDiagnostic(fields.error);
    const line = JSON.stringify(record);
    if (captureLimit && Buffer.byteLength(line, "utf8") > captureLimit) return false;
    if (record.level === "error") console.error(line);
    else if (record.level === "warn") console.warn(line);
    else console.info(line);
    return true;
  } catch { return false; /* Observability must never turn an accepted write into a failed request. */ }
}

/** A job keeps its request correlation through nested work and Next after() callbacks. */
export function observe<T>(event: LogEvent, fields: Omit<LogFields, "outcome">, work: () => Promise<T>, summarize?: (result: T) => LogFields): Promise<T> {
  const parent = context.getStore();
  return context.run({ ...parent, requestId: parent?.requestId ?? randomUUID(), parentJobId: parent?.jobId, jobId: randomUUID() }, async () => {
    const started = performance.now();
    logEvent(event, { ...fields, outcome: "started" });
    try {
      const result = await work();
      logEvent(event, { ...fields, outcome: "success", ...summarize?.(result), durationMs: performance.now() - started });
      return result;
    } catch (error) {
      logEvent(event, { ...fields, outcome: "failed", durationMs: performance.now() - started, error });
      throw error;
    }
  });
}

export function withRouteLog<Args extends unknown[]>(route: NonNullable<LogFields["route"]>, handler: (...args: Args) => Promise<Response>): (...args: Args) => Promise<Response> {
  return (...args) => withRequestLogContext(async () => {
    const started = performance.now();
    logEvent("http.request", { outcome: "started", stage: "request", route });
    let response: Response;
    try { response = await handler(...args); }
    catch (error) {
      logEvent("http.request", { outcome: "failed", stage: "request", route, error, durationMs: performance.now() - started });
      response = Response.json({ error: "Opération indisponible. Réessayez ou communiquez cette référence à l’assistance.", requestId: requestId() }, { status: 503 });
    }
    if (route === "auth" && [401, 403].includes(response.status)) logEvent("authorization.denied", { outcome: "denied", route, stage: "authorization", reason: "forbidden", status: response.status });
    logEvent("http.request", { outcome: response.status >= 500 ? "failed" : response.status >= 400 ? "denied" : "success", stage: "request", route, status: response.status, durationMs: performance.now() - started });
    const headers = new Headers(response.headers);
    headers.set("X-Request-Id", requestId()!);
    headers.set("Cache-Control", "no-store");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  });
}
