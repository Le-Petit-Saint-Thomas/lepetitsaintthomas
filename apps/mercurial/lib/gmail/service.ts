import { logEvent, logRef, observe, setLogContext, type LogFields } from "../server-log";
import { randomUUID } from "node:crypto";
import { database } from "@lpst/mercurial-database";
import { importPdf } from "../importer/service";
import { contentHash } from "../store";
import type { ImportRun } from "../types";
import {
  GMAIL_READONLY_SCOPE,
  GMAIL_REVOKE_ENDPOINT,
  GMAIL_TOKEN_ENDPOINT,
  GmailRuntimeConfig,
  gmailConfig,
  hasOnlyGmailReadonlyScope,
  daysForHistoryMonths,
  gmailHistoryQuery,
  gmailInitialSyncDays,
  isAllowedMailboxEmail,
  normalizeMailboxEmail,
} from "./config";
import {
  collectPdfParts,
  createGmailApi,
  decodeGmailData,
  GmailApi,
  GmailApiError,
  GmailHistoryRecord,
  headerValue,
} from "./api";
import { decryptMailboxToken, encryptMailboxToken } from "./crypto";
import type { GmailOAuthTokens } from "./oauth";
import type { GmailConnectionStatus, GmailSyncState, PublicGmailConnection } from "./public";

export type { GmailConnectionStatus, GmailSyncState, PublicGmailConnection } from "./public";

const LEASE_MS = 10 * 60 * 1000;
const ACCESS_TOKEN_SKEW_MS = 60 * 1000;
const MAX_MESSAGES_PER_BATCH = 500;
const MAX_ATTACHMENT_BYTES = 30 * 1024 * 1024;
const MAX_LIST_PAGES = 50;
const MIN_BATCH_BUDGET_MS = 5_000;
const MAX_REQUEST_BUDGET_MS = 240_000;

function boundedInteger(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isInteger(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

/** Wall-clock budget for one bounded batch: listing plus document processing. */
const SYNC_BUDGET_MS = boundedInteger(process.env.GMAIL_SYNC_BUDGET_MS, 45_000, MIN_BATCH_BUDGET_MS, 600_000);
/** Whole-request budget. Continued batches keep running until this deadline. */
const REQUEST_BUDGET_MS = boundedInteger(process.env.GMAIL_REQUEST_BUDGET_MS, MAX_REQUEST_BUDGET_MS, SYNC_BUDGET_MS, MAX_REQUEST_BUDGET_MS);
const MAX_BATCHES_PER_REQUEST = boundedInteger(process.env.GMAIL_MAX_BATCHES_PER_REQUEST, 8, 1, 40);

type Fetcher = typeof fetch;

export interface GmailSyncSummary {
  connectionId: string;
  state: "done" | "skipped" | "failed" | "continued";
  processedMessages: number;
  totalMessages: number;
  discoveredDocuments: number;
  importedDocuments: number;
  duplicateDocuments: number;
  failures: number;
  historyExpired: boolean;
  hasMore?: boolean;
  retryableFailure?: boolean;
  deferred?: boolean;
  error?: string;
}

interface SyncOptions {
  fetcher?: Fetcher;
  now?: Date;
  maxMessages?: number;
  /** Wall-clock budget for listing and processing this batch. */
  budgetMs?: number;
  progressBase?: SyncProgress;
}

interface SyncProgress {
  processedMessages: number;
  totalMessages: number;
  discoveredDocuments: number;
  importedDocuments: number;
  duplicateDocuments: number;
  failures: number;
}

/** Options for a whole request that keeps continuing while a mailbox has more history. */
export interface GmailSyncOptions extends SyncOptions {
  /** Wall-clock budget shared by every continued batch of one request. */
  requestBudgetMs?: number;
  /** Hard cap on continued batches, so one request can never loop forever. */
  maxBatches?: number;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
}

interface MessageResult {
  discoveredDocuments: number;
  importedDocuments: number;
  duplicateDocuments: number;
  failures: number;
  retryable: boolean;
}

interface LeaseConnection {
  id: string;
  userId: string;
  emailAddress: string;
  googleAccountId: string;
  encryptedAccessToken: string | null;
  encryptedRefreshToken: string | null;
  accessTokenExpiresAt: Date | null;
  scope: string;
  historyId: string | null;
  initialSyncPageToken?: string | null;
  initialSyncComplete?: boolean | null;
  catchUpHistoryId?: string | null;
  historyPageToken?: string | null;
  historyMonths?: number | null;
  historyAfter?: Date | null;
  historyBefore?: Date | null;
  syncProcessedMessages?: number | null;
  syncTotalMessages?: number | null;
  syncDiscoveredDocuments?: number | null;
  syncImportedDocuments?: number | null;
  syncDuplicateDocuments?: number | null;
  syncFailureCount?: number | null;
  lastError?: string | null;
}

function publicConnection(connection: {
  id: string;
  emailAddress: string;
  status: string;
  syncState: string;
  syncProcessedMessages: number;
  syncTotalMessages: number;
  syncDiscoveredDocuments: number;
  syncImportedDocuments: number;
  syncDuplicateDocuments: number;
  syncFailureCount: number;
  lastSuccessfulSyncAt: Date | null;
  lastAttemptedSyncAt: Date | null;
  lastError: string | null;
  disconnectedAt: Date | null;
}): PublicGmailConnection {
  return {
    id: connection.id,
    emailAddress: connection.emailAddress,
    status: connection.status as GmailConnectionStatus,
    syncState: connection.syncState as GmailSyncState,
    progress: { processedMessages: connection.syncProcessedMessages, totalMessages: connection.syncTotalMessages },
    discoveredDocuments: connection.syncDiscoveredDocuments,
    importedDocuments: connection.syncImportedDocuments,
    duplicateDocuments: connection.syncDuplicateDocuments,
    failureCount: connection.syncFailureCount,
    lastSuccessfulSyncAt: connection.lastSuccessfulSyncAt?.toISOString(),
    lastAttemptedSyncAt: connection.lastAttemptedSyncAt?.toISOString(),
    lastError: connection.lastError ?? undefined,
    disconnectedAt: connection.disconnectedAt?.toISOString(),
  };
}

export async function listGmailConnections(userId: string): Promise<PublicGmailConnection[]> {
  const connections = await database.gmailConnection.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      emailAddress: true,
      status: true,
      syncState: true,
      syncProcessedMessages: true,
      syncTotalMessages: true,
      syncDiscoveredDocuments: true,
      syncImportedDocuments: true,
      syncDuplicateDocuments: true,
      syncFailureCount: true,
      lastSuccessfulSyncAt: true,
      lastAttemptedSyncAt: true,
      lastError: true,
      disconnectedAt: true,
    },
  });
  return connections.map(publicConnection);
}

async function getOwnedConnection(userId: string, connectionId: string): Promise<LeaseConnection | null> {
  return database.gmailConnection.findFirst({
    where: { id: connectionId, userId },
    select: {
      id: true,
      userId: true,
      emailAddress: true,
      googleAccountId: true,
      encryptedAccessToken: true,
      encryptedRefreshToken: true,
      accessTokenExpiresAt: true,
      scope: true,
      historyId: true,
      initialSyncPageToken: true,
      initialSyncComplete: true,
      catchUpHistoryId: true,
      historyPageToken: true,
      historyMonths: true,
      historyAfter: true,
      historyBefore: true,
      syncProcessedMessages: true,
      syncTotalMessages: true,
      syncDiscoveredDocuments: true,
      syncImportedDocuments: true,
      syncDuplicateDocuments: true,
      syncFailureCount: true,
      lastError: true,
    },
  });
}

async function exchangeRefreshToken(refreshToken: string, config: GmailRuntimeConfig, fetcher: Fetcher): Promise<TokenResponse> {
  const response = await fetcher(GMAIL_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) {
    const error = new Error("Google demande une nouvelle autorisation Gmail.");
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return (await response.json()) as TokenResponse;
}

async function refreshAccessToken(connection: LeaseConnection, fetcher: Fetcher): Promise<string> {
  if (!connection.encryptedRefreshToken) throw new Error("Reconnectez ce compte Gmail pour reprendre la synchronisation.");
  const refreshToken = decryptMailboxToken(connection.encryptedRefreshToken);
  const tokens = await exchangeRefreshToken(refreshToken, gmailConfig(), fetcher);
  if (!tokens.access_token) throw new Error("Google n'a pas renvoyé de jeton Gmail exploitable.");
  if (tokens.scope && !hasOnlyGmailReadonlyScope(tokens.scope)) throw new Error("Google a renvoyé une portée Gmail plus large que la lecture seule.");

  await database.gmailConnection.update({
    where: { id: connection.id },
    data: {
      encryptedAccessToken: encryptMailboxToken(tokens.access_token),
      accessTokenExpiresAt: new Date(Date.now() + Math.max(60, tokens.expires_in ?? 3600) * 1000),
      ...(tokens.refresh_token ? { encryptedRefreshToken: encryptMailboxToken(tokens.refresh_token) } : {}),
    },
  });
  return tokens.access_token;
}

async function validAccessToken(connection: LeaseConnection, fetcher: Fetcher): Promise<string> {
  if (connection.encryptedAccessToken && connection.accessTokenExpiresAt && connection.accessTokenExpiresAt.getTime() > Date.now() + ACCESS_TOKEN_SKEW_MS) {
    try {
      return decryptMailboxToken(connection.encryptedAccessToken);
    } catch {
      // Fall through to the refresh token. A corrupt access token must never be
      // returned or exposed as a connection error.
    }
  }
  return refreshAccessToken(connection, fetcher);
}

async function apiWithRefresh<T>(
  connection: LeaseConnection,
  api: GmailApi,
  fetcher: Fetcher,
  accessToken: { value: string },
  action: (token: string) => Promise<T>,
): Promise<T> {
  try {
    return await action(accessToken.value);
  } catch (error) {
    if (!(error instanceof GmailApiError) || error.status !== 401) throw error;
    accessToken.value = await refreshAccessToken(connection, fetcher);
    return action(accessToken.value);
  }
}

function safeSyncError(error: unknown): string {
  if (error instanceof GmailApiError) {
    if (error.status === 401) return "L'autorisation Gmail a expiré : reconnectez la boîte.";
    if (error.status === 403) return "Gmail a refusé l'accès en lecture seule : vérifiez le consentement.";
    if (error.status === 404 || error.status === 410) return "Le curseur Gmail a expiré : une resynchronisation bornée sera tentée.";
    if (error.status === 429) return "Gmail limite temporairement les requêtes : réessayez plus tard.";
    return "Gmail est temporairement indisponible : réessayez plus tard.";
  }
  if (error instanceof Error && error.message.includes("Reconnectez")) return "Reconnectez ce compte Gmail pour reprendre la synchronisation.";
  return "La synchronisation Gmail a rencontré une erreur récupérable.";
}

function isReauthorizationError(error: unknown): boolean {
  return error instanceof Error && (error.message.includes("nouvelle autorisation") || error.message.includes("Reconnectez") || error.message.includes("Jeton Gmail"));
}

function isBatchAbort(error: unknown, signal: AbortSignal): boolean {
  if (!signal.aborted) return false;
  if (error === signal.reason) return true;
  const name = typeof error === "object" && error !== null && "name" in error ? (error as { name?: unknown }).name : undefined;
  return name === "AbortError" || name === "TimeoutError";
}

interface RawMessagePage {
  ids: string[];
  nextPageToken?: string;
}

interface CollectedMessagePage {
  ids: string[];
  /**
   * Token the next batch must resume from. `undefined` means the collection is
   * exhausted; when `capped` is set the frontier did not move on purpose and the
   * same page is replayed, so no id is ever skipped.
   */
  resumeToken?: string;
  /** True when the batch size stopped the listing inside a page. */
  capped: boolean;
}

/** An id this connection already recorded never has to be listed again. */
async function knownMessageIds(connectionId: string, messageIds: string[]): Promise<Set<string>> {
  if (messageIds.length === 0) return new Set();
  const rows = await database.gmailMessage.findMany({
    where: { connectionId, gmailMessageId: { in: messageIds } },
    select: { gmailMessageId: true },
  });
  return new Set(rows.map((row) => row.gmailMessageId));
}

/**
 * Durably queue every listed id *before* its page token is persisted. A queued id
 * survives a restart, so advancing the cursor can never skip an unprocessed
 * message: whatever a batch does not finish is still pending for the next one.
 */
async function enqueueMessages(connectionId: string, messageIds: string[], historyId: string | undefined): Promise<void> {
  if (messageIds.length === 0) return;
  await database.gmailMessage.createMany({
    data: messageIds.map((gmailMessageId) => ({
      id: randomUUID(),
      connectionId,
      gmailMessageId,
      historyId: historyId ?? null,
      status: "queued",
      attemptCount: 0,
    })),
    skipDuplicates: true,
  });
}

function historyRecordIds(records: GmailHistoryRecord[]): string[] {
  const ids: string[] = [];
  for (const record of records) {
    const messages = [
      ...(record.messages ?? []),
      ...(record.messagesAdded ?? []).map((entry) => entry.message).filter((message): message is { id: string } => Boolean(message?.id)),
    ];
    for (const message of messages) if (message.id) ids.push(message.id);
  }
  return ids;
}

/**
 * Collect at most `maxMessages` ids this connection has never recorded. The
 * returned token only moves past ids that are already durable, so hitting the
 * batch size inside a page replays that page instead of skipping its tail.
 */
async function collectMessagePage(
  connectionId: string,
  fetchPage: (pageToken: string | undefined) => Promise<RawMessagePage>,
  startToken: string | undefined,
  maxMessages: number,
): Promise<CollectedMessagePage> {
  const ids: string[] = [];
  const seen = new Set<string>();
  let current = startToken;
  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const result = await fetchPage(current);
    const candidates = result.ids.filter((id) => Boolean(id) && !seen.has(id));
    for (const id of candidates) seen.add(id);
    const known = await knownMessageIds(connectionId, candidates);
    for (const id of candidates) {
      if (known.has(id)) continue;
      if (ids.length >= maxMessages) return { ids, resumeToken: current, capped: true };
      ids.push(id);
    }
    const next = result.nextPageToken;
    if (!next || next === current) return { ids, capped: false };
    if (ids.length >= maxMessages) return { ids, resumeToken: next, capped: false };
    current = next;
  }
  return { ids, resumeToken: current, capped: false };
}

/**
 * Messages that still need work. `needs_retry` rows stay pending so a later run
 * re-examines their attachments, but they never keep a pass open on their own:
 * a document-level exception is not more history to collect.
 */
const SETTLED_EXCEPTION_STATUS = "needs_retry";

/**
 * A batch always keeps this many slots free for fresh listing: the pending
 * arrear — settled document exceptions and message-level failures alike — is
 * replayed within the rest of the batch, so no failing backlog can fill it and
 * starve new mail. Rows left out stay queued for later batches.
 */
function listingReserve(maxMessages: number): number {
  return maxMessages > 1 ? Math.max(1, Math.floor(maxMessages / 5)) : 0;
}

async function pendingMessageIds(connectionId: string, maxMessages: number, filter: { exclude?: string[] } = {}): Promise<string[]> {
  const pending = await database.gmailMessage.findMany({
    where: {
      connectionId,
      status: { not: "processed", ...(filter.exclude?.length ? { notIn: filter.exclude } : {}) },
    },
    orderBy: [{ updatedAt: "asc" }, { createdAt: "asc" }],
    take: maxMessages,
    select: { gmailMessageId: true },
  });
  return pending.map((message) => message.gmailMessageId);
}

function decodePartData(value: string | undefined): Buffer | undefined {
  if (!value) return undefined;
  try {
    return decodeGmailData(value);
  } catch {
    return undefined;
  }
}

function isPdfBytes(value: Buffer): boolean {
  return value.subarray(0, 5).toString("ascii") === "%PDF-";
}

function emptyMessageResult(): MessageResult {
  return { discoveredDocuments: 0, importedDocuments: 0, duplicateDocuments: 0, failures: 0, retryable: false };
}

async function processGmailMessage(
  connection: LeaseConnection,
  messageId: string,
  historyId: string | undefined,
  api: GmailApi,
  fetcher: Fetcher,
  accessToken: { value: string },
  signal: AbortSignal,
): Promise<MessageResult> {
  const existing = await database.gmailMessage.findUnique({
    where: { connectionId_gmailMessageId: { connectionId: connection.id, gmailMessageId: messageId } },
    select: { status: true },
  });
  // Idempotent retry: a message that already finished is never downloaded or
  // imported twice, however often a page or a history window lists it again.
  if (existing?.status === "processed") return emptyMessageResult();

  const record = await database.gmailMessage.upsert({
    where: { connectionId_gmailMessageId: { connectionId: connection.id, gmailMessageId: messageId } },
    update: { status: "processing", historyId, attemptCount: { increment: 1 }, lastError: null },
    create: { id: randomUUID(), connectionId: connection.id, gmailMessageId: messageId, historyId, status: "processing", attemptCount: 1 },
  });

  try {
    const message = await apiWithRefresh(connection, api, fetcher, accessToken, (token) => api.getMessage(token, messageId));
    const parts = collectPdfParts(message.payload);
    let discoveredDocuments = 0;
    let importedDocuments = 0;
    let duplicateDocuments = 0;
    let failures = 0;
    const sourceSubject = headerValue(message.payload, "subject");
    const sourceFrom = headerValue(message.payload, "from");

    for (const part of parts) {
      const previous = await database.gmailAttachment.findUnique({
        where: { connectionId_messageId_partPath: { connectionId: connection.id, messageId: record.id, partPath: part.partPath } },
      });
      if (previous?.status === "processed" || previous?.status === "skipped") continue;

      const attachment = await database.gmailAttachment.upsert({
        where: { connectionId_messageId_partPath: { connectionId: connection.id, messageId: record.id, partPath: part.partPath } },
        update: { status: "processing", filename: part.filename, gmailAttachmentId: part.attachmentId ?? null, error: null },
        create: { id: randomUUID(), connectionId: connection.id, messageId: record.id, partPath: part.partPath, filename: part.filename, gmailAttachmentId: part.attachmentId, status: "processing" },
      });

      let content = decodePartData(part.data);
      if (!content && part.attachmentId) {
        const remote = await apiWithRefresh(connection, api, fetcher, accessToken, (token) => api.getAttachment(token, messageId, part.attachmentId as string));
        content = decodePartData(remote.data);
      }
      if (!content || content.length === 0 || content.length > MAX_ATTACHMENT_BYTES || !isPdfBytes(content)) {
        await database.gmailAttachment.update({ where: { id: attachment.id }, data: { status: "skipped", error: "Pièce jointe PDF absente ou invalide." } });
        continue;
      }

      discoveredDocuments += 1;
      const hash = contentHash(content);
      try {
        const result = await abortable(importPdf({
          content,
          filename: part.filename,
          source: "mailbox",
          userId: connection.userId,
          sourceMessageId: messageId,
          sourceMailboxPath: `gmail:${connection.id}`,
          sourcePartPath: part.partPath,
          sourceSubject,
          sourceFrom,
          useExternalAi: true,
          signal,
          // An extraction failure must stay retryable: re-importing the same
          // bytes replays the failed document instead of short-circuiting on
          // the content hash and declaring the attachment processed forever.
          retryFailedDocument: true,
        }), signal);
        const retrySuperseded = result.status === "duplicate" && Boolean(result.retryableFailure);
        const stillFailing = Boolean(result.error) || retrySuperseded;
        if (result.status === "duplicate" && !retrySuperseded) duplicateDocuments += 1;
        else if (stillFailing) failures += 1;
        else importedDocuments += 1;
        await database.gmailAttachment.update({
          where: { id: attachment.id },
          data: {
            status: stillFailing ? "failed" : "processed",
            contentHash: hash,
            error: result.error ?? (retrySuperseded ? "Le document reste en échec après une relance concurrente." : null),
            importedAt: stillFailing ? null : new Date(),
          },
        });
      } catch (error) {
        if (isBatchAbort(error, signal)) throw error;
        failures += 1;
        logEvent("gmail.attachment", { outcome: "failed", stage: "attachment", error });
        await database.gmailAttachment.update({ where: { id: attachment.id }, data: { status: "failed", contentHash: hash, error: "Pièce jointe impossible à importer." } });
      }
    }

    await database.gmailMessage.update({
      where: { id: record.id },
      data: {
        status: failures ? "needs_retry" : "processed",
        processedAt: failures ? null : new Date(),
        lastError: failures ? "Une ou plusieurs pièces jointes sont à vérifier." : null,
      },
    });
    return { discoveredDocuments, importedDocuments, duplicateDocuments, failures, retryable: failures > 0 };
  } catch (error) {
    if (isBatchAbort(error, signal)) throw error;
    logEvent("gmail.message", { outcome: "failed", stage: "message", error });
    await database.gmailMessage.update({ where: { id: record.id }, data: { status: "failed", lastError: safeSyncError(error) } }).catch((persistError) => { logEvent("gmail.message", { outcome: "failed", stage: "storage", error: persistError }); });
    return { discoveredDocuments: 0, importedDocuments: 0, duplicateDocuments: 0, failures: 1, retryable: true };
  }
}

async function acquireLease(connectionId: string, userId: string | undefined, now: Date): Promise<{ leaseId: string; connection: LeaseConnection } | null> {
  const leaseId = randomUUID();
  const result = await database.gmailConnection.updateMany({
    where: {
      id: connectionId,
      ...(userId ? { userId } : {}),
      status: "connected",
      OR: [{ syncLeaseUntil: null }, { syncLeaseUntil: { lt: now } }],
    },
    data: {
      syncLeaseId: leaseId,
      syncLeaseUntil: new Date(now.getTime() + LEASE_MS),
      syncState: "running",
      lastAttemptedSyncAt: now,
      lastError: null,
    },
  });
  if (result.count !== 1) return null;
  const connection = await getOwnedConnection(userId ?? (await database.gmailConnection.findUnique({ where: { id: connectionId }, select: { userId: true } }))?.userId ?? "", connectionId);
  if (!connection) {
    await database.gmailConnection.updateMany({ where: { id: connectionId, syncLeaseId: leaseId }, data: { syncLeaseId: null, syncLeaseUntil: null, syncState: "idle" } });
    return null;
  }
  return { leaseId, connection };
}

async function persistSyncProgress(leaseId: string, connectionId: string, values: { processedMessages: number; totalMessages: number; discoveredDocuments: number; importedDocuments: number; duplicateDocuments: number; failureCount: number }): Promise<void> {
  await database.gmailConnection.updateMany({
    where: { id: connectionId, syncLeaseId: leaseId },
    data: {
      syncProcessedMessages: values.processedMessages,
      syncTotalMessages: values.totalMessages,
      syncDiscoveredDocuments: values.discoveredDocuments,
      syncImportedDocuments: values.importedDocuments,
      syncDuplicateDocuments: values.duplicateDocuments,
      syncFailureCount: values.failureCount,
    },
  });
}

async function markSyncFailure(connectionId: string, leaseId: string, error: unknown, reauth = false): Promise<void> {
  await database.gmailConnection.updateMany({
    where: { id: connectionId, syncLeaseId: leaseId },
    data: { syncState: "error", status: reauth ? "reauth_required" : "connected", lastError: safeSyncError(error), syncLeaseId: null, syncLeaseUntil: null },
  });
}

function syncLogSummary(summary: GmailSyncSummary): LogFields {
  return {
    outcome: summary.state === "failed" ? "failed" : summary.failures ? "partial" : summary.state === "done" ? "success" : summary.state === "skipped" ? "skipped" : "continued",
    reason: summary.historyExpired ? "history_expired" : summary.deferred ? "deadline" : summary.state === "skipped" ? "lease_busy" : undefined,
    counts: { processedMessages: summary.processedMessages, totalMessages: summary.totalMessages, discoveredDocuments: summary.discoveredDocuments, importedDocuments: summary.importedDocuments, duplicateDocuments: summary.duplicateDocuments, failures: summary.failures },
  };
}

export async function synchronizeMailbox(connectionId: string, userId?: string, options: SyncOptions = {}): Promise<GmailSyncSummary> {
  return observe("gmail.batch", {}, () => {
    setLogContext({ connectionRef: logRef(connectionId) });
    return synchronizeMailboxImpl(connectionId, userId, options);
  }, syncLogSummary);
}

async function synchronizeMailboxImpl(connectionId: string, userId?: string, options: SyncOptions = {}): Promise<GmailSyncSummary> {
  const now = options.now ?? new Date();
  const maxMessages = Math.min(MAX_MESSAGES_PER_BATCH, Math.max(1, options.maxMessages ?? MAX_MESSAGES_PER_BATCH));
  const budgetMs = Math.max(1, options.budgetMs ?? SYNC_BUDGET_MS);
  const signal = AbortSignal.timeout(budgetMs);
  const sourceFetcher = options.fetcher ?? fetch;
  const fetcher: Fetcher = (input, init) => sourceFetcher(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal });
  const lease = await acquireLease(connectionId, userId, now);
  if (!lease) return { connectionId, state: "skipped", processedMessages: 0, totalMessages: 0, discoveredDocuments: 0, importedDocuments: 0, duplicateDocuments: 0, failures: 0, historyExpired: false, error: "Une synchronisation est déjà en cours ou la boîte est déconnectée." };

  const { connection, leaseId } = lease;
  const api = createGmailApi(fetcher);
  const accessToken = { value: "" };
  // One deadline covers listing and processing alike, so a slow document or a
  // slow page can never push a batch past its budget.
  const deadline = Date.now() + budgetMs;
  let processedMessages = 0;
  let totalMessages = 0;
  let discoveredDocuments = 0;
  let importedDocuments = 0;
  let duplicateDocuments = 0;
  let failures = 0;
  let historyExpired = false;
  let retryableFailures = 0;
  const progressBase = options.progressBase ?? { processedMessages: 0, totalMessages: 0, discoveredDocuments: 0, importedDocuments: 0, duplicateDocuments: 0, failures: 0 };
  let stage: LogFields["stage"] = "token_exchange";

  try {
    accessToken.value = await validAccessToken(connection, fetcher);
    stage = "profile";
    const profile = await apiWithRefresh(connection, api, fetcher, accessToken, (token) => api.getProfile(token));
    if (normalizeMailboxEmail(profile.emailAddress) !== normalizeMailboxEmail(connection.emailAddress)) throw new Error("L'identité de la boîte Gmail a changé : reconnectez ce compte.");

    stage = "listing";
    let usedHistory = Boolean(connection.historyId);
    /**
     * The boundary a pass must never advance past: the mailbox state observed
     * before its first page was read. A pass keeps its original boundary across
     * runs, so arrivals during a multi-run import are re-listed by the next pass
     * instead of being skipped forever. A history expiry starts a fresh pass on a
     * new boundary because Gmail no longer serves the old one.
     */
    let passBoundary = connection.catchUpHistoryId ?? null;
    let resumeToken = usedHistory ? connection.historyPageToken ?? undefined : connection.initialSyncPageToken ?? undefined;

    const days = connection.historyAfter ? gmailInitialSyncDays() : daysForHistoryMonths(connection.historyMonths ?? 12);
    const initialQuery = gmailHistoryQuery({ days, after: connection.historyAfter ?? undefined, before: connection.historyBefore ?? undefined });
    const fetchInitialPage = (pageToken: string | undefined): Promise<RawMessagePage> =>
      apiWithRefresh(connection, api, fetcher, accessToken, (token) => api.listMessages(token, initialQuery, pageToken)).then((page) => ({ ids: page.items.map((message) => message.id), nextPageToken: page.nextPageToken }));
    const fetchHistoryPage = (pageToken: string | undefined): Promise<RawMessagePage> =>
      apiWithRefresh(connection, api, fetcher, accessToken, (token) => api.listHistory(token, connection.historyId as string, pageToken)).then((page) => ({ ids: historyRecordIds(page.items), nextPageToken: page.nextPageToken }));

    const drainLimit = Math.max(0, maxMessages - listingReserve(maxMessages));
    const pending = await pendingMessageIds(connection.id, drainLimit);
    const capacity = Date.now() < deadline ? Math.max(maxMessages === 1 ? 1 : 0, maxMessages - pending.length) : 0;
    const unlistedInitialPass = !usedHistory && capacity === 0;
    if (capacity > 0) {
      if (usedHistory && !connection.historyPageToken && (!passBoundary || passBoundary === connection.historyId)) passBoundary = profile.historyId ?? passBoundary;
      else if (!usedHistory && !passBoundary) passBoundary = profile.historyId ?? null;
    }
    let collected: CollectedMessagePage = { ids: [], resumeToken: capacity > 0 ? undefined : resumeToken, capped: false };

    if (capacity > 0 && usedHistory && connection.historyId) {
      try {
        collected = await collectMessagePage(connection.id, fetchHistoryPage, resumeToken, capacity);
      } catch (error) {
        if (!(error instanceof GmailApiError) || (error.status !== 404 && error.status !== 410)) throw error;
        historyExpired = true;
        usedHistory = false;
        passBoundary = profile.historyId ?? null;
        resumeToken = undefined;
        await database.gmailConnection.updateMany({
          where: { id: connection.id, syncLeaseId: leaseId },
          data: { historyId: null, initialSyncComplete: false, initialSyncPageToken: null, historyPageToken: null, catchUpHistoryId: passBoundary },
        });
        connection.historyId = null;
        connection.historyPageToken = null;
        connection.initialSyncPageToken = null;
        connection.catchUpHistoryId = passBoundary;
        collected = await collectMessagePage(connection.id, fetchInitialPage, resumeToken, capacity);
      }
    } else if (capacity > 0) {
      collected = await collectMessagePage(connection.id, fetchInitialPage, resumeToken, capacity);
    }

    await enqueueMessages(connection.id, collected.ids, profile.historyId);
    const pendingSet = new Set(pending);
    const messageIds = [...pending, ...collected.ids.filter((id) => !pendingSet.has(id))];
    const outstandingMessages = Math.max(0, progressBase.totalMessages - progressBase.processedMessages);
    totalMessages = collected.ids.length + Math.max(0, pending.length - outstandingMessages);
    // An empty batch reports nothing: the previous run's counters and error stay
    // visible instead of being wiped by a no-op continuation.
    const carried = messageIds.length === 0;

    // The cursor moves only after the collected ids themselves are durable.
    await database.gmailConnection.updateMany({
      where: { id: connection.id, syncLeaseId: leaseId },
      data: {
        historyId: usedHistory ? connection.historyId : null,
        initialSyncPageToken: usedHistory ? connection.initialSyncPageToken ?? null : collected.resumeToken ?? null,
        historyPageToken: usedHistory ? collected.resumeToken ?? null : null,
        catchUpHistoryId: passBoundary,
        initialSyncComplete: usedHistory,
        ...(carried
          ? {}
          : {
              syncProcessedMessages: progressBase.processedMessages,
              syncTotalMessages: progressBase.totalMessages + totalMessages,
              syncDiscoveredDocuments: progressBase.discoveredDocuments,
              syncImportedDocuments: progressBase.importedDocuments,
              syncDuplicateDocuments: progressBase.duplicateDocuments,
              syncFailureCount: progressBase.failures,
            }),
      },
    });

    stage = "message";
    for (const messageId of messageIds.slice(0, maxMessages)) {
      if (Date.now() >= deadline) break;
      const result = await observe("gmail.message", { stage: "message" }, () => processGmailMessage(connection, messageId, profile.historyId, api, fetcher, accessToken, signal), (result) => ({ outcome: result.failures ? "partial" : "success", counts: result }));
      processedMessages += 1;
      discoveredDocuments += result.discoveredDocuments;
      importedDocuments += result.importedDocuments;
      duplicateDocuments += result.duplicateDocuments;
      failures += result.failures;
      if (result.retryable) retryableFailures += 1;
      await persistSyncProgress(leaseId, connection.id, {
        processedMessages: progressBase.processedMessages + processedMessages,
        totalMessages: progressBase.totalMessages + totalMessages,
        discoveredDocuments: progressBase.discoveredDocuments + discoveredDocuments,
        importedDocuments: progressBase.importedDocuments + importedDocuments,
        duplicateDocuments: progressBase.duplicateDocuments + duplicateDocuments,
        failureCount: progressBase.failures + failures,
      });
    }

    const remainingPending = (await pendingMessageIds(connection.id, 1, { exclude: [SETTLED_EXCEPTION_STATUS] })).length > 0;
    const hasMore = Boolean(collected.resumeToken) || collected.capped || remainingPending || processedMessages < messageIds.length || unlistedInitialPass;
    // A finished pass hands the cursor back at its *own* starting boundary, never
    // at a later live one: everything that arrived while it ran is re-listed by
    // the next pass instead of being silently skipped.
    const completedBoundary = passBoundary ?? (capacity > 0 ? profile.historyId : connection.historyId) ?? null;
    const reportedFailures = carried ? connection.syncFailureCount ?? progressBase.failures : progressBase.failures + failures;
    const aggregateProcessed = progressBase.processedMessages + processedMessages;
    const aggregateTotal = progressBase.totalMessages + totalMessages;

    await database.gmailConnection.updateMany({
      where: { id: connection.id, syncLeaseId: leaseId },
      data: {
        historyId: hasMore ? (usedHistory ? connection.historyId : null) : completedBoundary,
        initialSyncPageToken: usedHistory ? connection.initialSyncPageToken ?? null : hasMore ? collected.resumeToken ?? null : null,
        historyPageToken: usedHistory ? (hasMore ? collected.resumeToken ?? null : null) : null,
        initialSyncComplete: usedHistory ? true : !hasMore,
        catchUpHistoryId: completedBoundary,
        syncState: hasMore && retryableFailures ? "error" : "idle",
        status: "connected",
        syncLeaseId: null,
        syncLeaseUntil: null,
        ...(carried
          ? {}
          : {
              syncProcessedMessages: aggregateProcessed,
              syncTotalMessages: hasMore ? Math.max(aggregateTotal, aggregateProcessed + 1) : aggregateTotal,
              syncDiscoveredDocuments: progressBase.discoveredDocuments + discoveredDocuments,
              syncImportedDocuments: progressBase.importedDocuments + importedDocuments,
              syncDuplicateDocuments: progressBase.duplicateDocuments + duplicateDocuments,
              syncFailureCount: reportedFailures,
            }),
        lastSuccessfulSyncAt: !hasMore ? now : undefined,
        lastCompleteCollectionAt: !hasMore ? now : undefined,
        lastError: reportedFailures
          ? `${reportedFailures} élément(s) nécessitent une nouvelle tentative ou une vérification.`
          : hasMore
            ? "Import historique en cours : la suite reprendra automatiquement."
            : carried
              ? connection.lastError ?? null
              : null,
      },
    });
    return {
      connectionId,
      state: hasMore ? "continued" : "done",
      processedMessages,
      totalMessages,
      discoveredDocuments,
      importedDocuments,
      duplicateDocuments,
      failures,
      historyExpired,
      hasMore,
      retryableFailure: retryableFailures > 0,
    };
  } catch (error) {
    if (isBatchAbort(error, signal)) {
      await persistSyncProgress(leaseId, connection.id, {
        processedMessages: progressBase.processedMessages + processedMessages,
        totalMessages: progressBase.totalMessages + totalMessages,
        discoveredDocuments: progressBase.discoveredDocuments + discoveredDocuments,
        importedDocuments: progressBase.importedDocuments + importedDocuments,
        duplicateDocuments: progressBase.duplicateDocuments + duplicateDocuments,
        failureCount: progressBase.failures + failures,
      });
      await database.gmailConnection.updateMany({
        where: { id: connection.id, syncLeaseId: leaseId },
        data: { syncState: "idle", syncLeaseId: null, syncLeaseUntil: null },
      });
      return { connectionId, state: "continued", processedMessages, totalMessages, discoveredDocuments, importedDocuments, duplicateDocuments, failures, historyExpired, hasMore: true, deferred: true };
    }
    await persistSyncProgress(leaseId, connection.id, {
      processedMessages: progressBase.processedMessages + processedMessages,
      totalMessages: progressBase.totalMessages + totalMessages,
      discoveredDocuments: progressBase.discoveredDocuments + discoveredDocuments,
      importedDocuments: progressBase.importedDocuments + importedDocuments,
      duplicateDocuments: progressBase.duplicateDocuments + duplicateDocuments,
      failureCount: progressBase.failures + failures + 1,
    });
    const reauth = isReauthorizationError(error) || (error instanceof GmailApiError && error.status === 401);
    logEvent("gmail.batch", { outcome: "failed", stage, reason: reauth ? "reconnect_required" : "upstream", error });
    await markSyncFailure(connection.id, leaseId, error, reauth);
    return { connectionId, state: "failed", processedMessages, totalMessages, discoveredDocuments, importedDocuments, duplicateDocuments, failures: failures + 1, historyExpired, error: safeSyncError(error) };
  }
}

function mergeSyncSummaries(previous: GmailSyncSummary, next: GmailSyncSummary): GmailSyncSummary {
  return {
    ...next,
    processedMessages: previous.processedMessages + next.processedMessages,
    totalMessages: previous.totalMessages + next.totalMessages,
    discoveredDocuments: previous.discoveredDocuments + next.discoveredDocuments,
    importedDocuments: previous.importedDocuments + next.importedDocuments,
    duplicateDocuments: previous.duplicateDocuments + next.duplicateDocuments,
    failures: previous.failures + next.failures,
    historyExpired: previous.historyExpired || next.historyExpired,
    retryableFailure: previous.retryableFailure || next.retryableFailure,
    deferred: previous.deferred || next.deferred,
  };
}

/**
 * Run bounded batches until the mailbox has nothing left to do, the request
 * deadline is reached, or the batch cap is hit. Each batch is individually
 * resumable, so a request killed by the platform is picked up by the next one.
 */
export async function synchronizeMailboxUntilIdle(connectionId: string, userId?: string, options: GmailSyncOptions = {}): Promise<GmailSyncSummary> {
  return observe("gmail.sync", {}, () => {
    setLogContext({ connectionRef: logRef(connectionId) });
    return synchronizeMailboxUntilIdleImpl(connectionId, userId, options);
  }, syncLogSummary);
}

async function synchronizeMailboxUntilIdleImpl(connectionId: string, userId?: string, options: GmailSyncOptions = {}): Promise<GmailSyncSummary> {
  const requestBudgetMs = Math.min(MAX_REQUEST_BUDGET_MS, Math.max(1, options.requestBudgetMs ?? REQUEST_BUDGET_MS));
  const maxBatches = Math.max(1, options.maxBatches ?? MAX_BATCHES_PER_REQUEST);
  const deadline = Date.now() + requestBudgetMs;
  const batchBudgetMs = Math.min(options.budgetMs ?? SYNC_BUDGET_MS, requestBudgetMs);
  let summary = await synchronizeMailbox(connectionId, userId, { ...options, budgetMs: batchBudgetMs });
  for (let batch = 1; batch < maxBatches && summary.state === "continued" && !summary.deferred; batch += 1) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_BATCH_BUDGET_MS) break;
    const next = await synchronizeMailbox(connectionId, userId, {
      ...options,
      budgetMs: Math.min(batchBudgetMs, remaining),
      progressBase: {
        processedMessages: summary.processedMessages,
        totalMessages: summary.totalMessages,
        discoveredDocuments: summary.discoveredDocuments,
        importedDocuments: summary.importedDocuments,
        duplicateDocuments: summary.duplicateDocuments,
        failures: summary.failures,
      },
    });
    if (next.state === "skipped") break;
    summary = mergeSyncSummaries(summary, next);
  }
  return summary;
}

export async function synchronizeAllGmailMailboxes(options: GmailSyncOptions = {}): Promise<{ attempted: number; completed: number; failed: number; continued: number; deferred: number }> {
  const connections = await database.gmailConnection.findMany({ where: { status: "connected" }, select: { id: true } });
  const requestBudgetMs = Math.min(MAX_REQUEST_BUDGET_MS, Math.max(1, options.requestBudgetMs ?? REQUEST_BUDGET_MS));
  const deadline = Date.now() + requestBudgetMs;
  let attempted = 0;
  let completed = 0;
  let failed = 0;
  let continued = 0;
  let deferred = 0;
  for (const [index, connection] of connections.entries()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const mailboxBudgetMs = Math.max(1, Math.floor(remaining / (connections.length - index)));
    attempted += 1;
    const result = await synchronizeMailboxUntilIdle(connection.id, undefined, { ...options, requestBudgetMs: mailboxBudgetMs });
    if (result.state === "failed" || result.failures > 0) failed += 1;
    else if (result.state === "done") completed += 1;
    else if (result.state === "continued") continued += 1;
    else if (result.state === "skipped") deferred += 1;
  }
  return { attempted, completed, failed, continued, deferred: deferred + connections.length - attempted };
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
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

export async function saveGmailConnection(userId: string, profile: { emailAddress?: string; historyId?: string }, tokens: GmailOAuthTokens): Promise<PublicGmailConnection> {
  const config = gmailConfig();
  const emailAddress = normalizeMailboxEmail(profile.emailAddress ?? "");
  if (!emailAddress || !isAllowedMailboxEmail(emailAddress, config.allowedDomain)) throw new Error("Cette boîte Gmail n'appartient pas au domaine autorisé.");
  if (!hasOnlyGmailReadonlyScope(tokens.scope)) throw new Error("Le consentement Gmail doit rester limité à la lecture des messages.");

  const existing = await database.gmailConnection.findUnique({
    where: { userId_googleAccountId: { userId, googleAccountId: emailAddress } },
    select: { encryptedRefreshToken: true },
  });
  const encryptedRefreshToken = tokens.refresh_token
    ? encryptMailboxToken(tokens.refresh_token)
    : existing?.encryptedRefreshToken;
  if (!encryptedRefreshToken) throw new Error("Google n'a pas fourni de jeton de reconnexion Gmail.");

  const accessTokenExpiresAt = new Date(Date.now() + Math.max(60, tokens.expires_in ?? 3600) * 1000);
  const connection = await database.gmailConnection.upsert({
    where: { userId_googleAccountId: { userId, googleAccountId: emailAddress } },
    update: {
      emailAddress,
      encryptedAccessToken: encryptMailboxToken(tokens.access_token),
      encryptedRefreshToken,
      accessTokenExpiresAt,
      scope: GMAIL_READONLY_SCOPE,
      historyId: null,
      initialSyncComplete: false,
      initialSyncPageToken: null,
      historyPageToken: null,
      catchUpHistoryId: profile.historyId ?? null,
      status: "connected",
      syncState: "idle",
      syncLeaseId: null,
      syncLeaseUntil: null,
      lastError: null,
      disconnectedAt: null,
    },
    create: {
      id: randomUUID(),
      userId,
      googleAccountId: emailAddress,
      emailAddress,
      encryptedAccessToken: encryptMailboxToken(tokens.access_token),
      encryptedRefreshToken,
      accessTokenExpiresAt,
      scope: GMAIL_READONLY_SCOPE,
      historyId: null,
      initialSyncComplete: false,
      catchUpHistoryId: profile.historyId ?? null,
      status: "connected",
      syncState: "idle",
    },
  });
  return publicConnection(connection);
}

export async function disconnectGmailConnection(userId: string, connectionId: string, fetcher: Fetcher = fetch): Promise<boolean> {
  const connection = await database.gmailConnection.findFirst({ where: { id: connectionId, userId }, select: { id: true, encryptedAccessToken: true, encryptedRefreshToken: true } });
  if (!connection) return false;
  const encryptedToken = connection.encryptedRefreshToken ?? connection.encryptedAccessToken;
  if (encryptedToken) {
    try {
      const token = decryptMailboxToken(encryptedToken);
      const response = await fetcher(GMAIL_REVOKE_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }) });
      logEvent("gmail.revoke", { outcome: response.ok ? "success" : "failed", stage: "connection", status: response.status });
    } catch (error) {
      logEvent("gmail.revoke", { outcome: "failed", stage: "connection", error });
      // Disconnect still clears local credentials and prevents future runs when
      // Google's revocation endpoint is unavailable.
    }
  }
  await database.gmailConnection.update({
    where: { id: connection.id },
    data: {
      status: "disconnected",
      syncState: "idle",
      syncLeaseId: null,
      syncLeaseUntil: null,
      encryptedAccessToken: null,
      encryptedRefreshToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
      disconnectedAt: new Date(),
      lastError: null,
    },
  });
  return true;
}

export async function startInitialGmailImport(connectionId: string, userId?: string, options: GmailSyncOptions = {}): Promise<GmailSyncSummary> {
  return synchronizeMailboxUntilIdle(connectionId, userId, options);
}

export function importRunFromGmailSummary(summary: GmailSyncSummary): ImportRun {
  return {
    id: `gmail-${summary.connectionId}-${Date.now()}`,
    source: "mailbox",
    startedAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    processedMessages: summary.processedMessages,
    discoveredDocuments: summary.discoveredDocuments,
    importedDocuments: summary.importedDocuments,
    duplicateDocuments: summary.duplicateDocuments,
    failures: summary.failures ? ["Échec de synchronisation Gmail enregistré localement."] : [],
  };
}
