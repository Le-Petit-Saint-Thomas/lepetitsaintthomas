import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@lpst/mercurial-database";
import type { AccessContext } from "../contracts";
import {
  createGmailApi,
  decodeGmailData,
  GmailApiError,
  type GmailApi,
  type GmailMessagePart,
} from "../gmail/api";
import {
  GMAIL_TOKEN_ENDPOINT,
  gmailConfig,
  gmailHistoryQuery,
  hasOnlyGmailReadonlyScope,
} from "../gmail/config";
import { decryptMailboxToken, encryptMailboxToken } from "../gmail/crypto";
import type { PublicGmailConnection } from "../gmail/public";
import { drainPendingImports } from "./pending";
import { batchFailureSnapshot, currentBatchFailures } from "./batch-failures";
import {
  accessContextForUser,
  withMercurialTransaction,
  type MercurialTransaction,
} from "../mercurial/data";
import { MercurialHttpError } from "../mercurial/http";
import {
  drainImports,
  enqueuePdf,
  IMPORT_DRAIN_RESERVE_MS,
  IMPORT_MIN_WORKER_BUDGET_MS,
  MAX_ATTEMPTS,
  MAX_PDF_BYTES,
  type ImportDependencies,
} from "./index";
export interface GmailDependencies extends ImportDependencies {
  api?: GmailApi;
  token?: (context: AccessContext, connectionId: string) => Promise<string>;
  budgetMs?: number;
  maxPages?: number;
  maxMessages?: number;
  /** Bound ordinary pending tenant imports before automatic mailbox collection. */
  maxImportEstablishments?: number;
  /** Only explicit manual synchronization or successful OAuth repair may resume suspension. */
  resumeSuspended?: boolean;
}
const LEASE_MS = 90_000;
const boundedFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    signal: AbortSignal.any([
      ...(init?.signal ? [init.signal] : []),
      AbortSignal.timeout(25_000),
    ]),
  });
async function database(deps: ImportDependencies): Promise<PrismaClient> {
  return deps.db ?? (await import("@lpst/mercurial-database")).database;
}
async function owned(
  context: AccessContext,
  id: string,
  deps: GmailDependencies,
) {
  await withMercurialTransaction(context, async () => undefined, deps.db);
  const connection = await (
    await database(deps)
  ).gmailConnection.findFirst({
    where: {
      id,
      userId: context.userId,
      establishmentId: context.establishmentId,
      status: "connected",
    },
  });
  if (!connection)
    throw new MercurialHttpError(404, "Connexion Gmail introuvable.", "not_found");
  if (!hasOnlyGmailReadonlyScope(connection.scope))
    throw new MercurialHttpError(
      403,
      "Une autorisation Gmail en lecture seule est requise.",
      "gmail_scope",
    );
  return connection;
}
async function credential(
  context: AccessContext,
  id: string,
  deps: GmailDependencies,
  forceRefresh = false,
): Promise<string> {
  const connection = await owned(context, id, deps);
  if (deps.token) return deps.token(context, id);
  if (
    !forceRefresh &&
    connection.encryptedAccessToken &&
    connection.accessTokenExpiresAt &&
    connection.accessTokenExpiresAt.getTime() > Date.now() + 60_000
  ) {
    try {
      return decryptMailboxToken(connection.encryptedAccessToken);
    } catch {
      /* Refresh invalid cached ciphertext. */
    }
  }
  if (!connection.encryptedRefreshToken) throw new GmailApiError(401);
  const config = gmailConfig();
  const response = await boundedFetch(GMAIL_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
      refresh_token: decryptMailboxToken(connection.encryptedRefreshToken),
    }),
  });
  if (!response.ok)
    throw new GmailApiError(response.status === 400 ? 401 : response.status);
  const tokens = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    expires_in?: number;
  };
  if (
    !tokens.access_token ||
    (tokens.scope && !hasOnlyGmailReadonlyScope(tokens.scope))
  )
    throw new GmailApiError(403);
  const db = await database(deps);
  const count =
    await db.$executeRaw`UPDATE gmail_connection SET "encryptedAccessToken"=${encryptMailboxToken(tokens.access_token)},"encryptedRefreshToken"=${tokens.refresh_token ? encryptMailboxToken(tokens.refresh_token) : connection.encryptedRefreshToken},"accessTokenExpiresAt"=${new Date(Date.now() + Math.max(60, tokens.expires_in ?? 3600) * 1000)},"updatedAt"=NOW() WHERE id=${id} AND "userId"=${context.userId} AND "establishmentId"=${context.establishmentId} AND status='connected'`;
  if (count !== 1) throw new GmailApiError(401);
  return tokens.access_token;
}
async function authorizedApi(
  context: AccessContext,
  id: string,
  deps: GmailDependencies,
) {
  let current = await credential(context, id, deps);
  const original = deps.api ?? createGmailApi(boundedFetch);
  async function invoke<T>(
    operation: (token: string) => Promise<T>,
  ): Promise<T> {
    try {
      return await operation(current);
    } catch (error) {
      if (!(error instanceof GmailApiError) || error.status !== 401)
        throw error;
      current = await credential(context, id, deps, true);
      return operation(current);
    }
  }
  const api: GmailApi = {
    getProfile: () => invoke((t) => original.getProfile(t)),
    listMessages: (_t, q, p) => invoke((t) => original.listMessages(t, q, p)),
    listHistory: (_t, h, p) => invoke((t) => original.listHistory(t, h, p)),
    getMessage: (_t, m) => invoke((t) => original.getMessage(t, m)),
    getAttachment: (_t, m, a) => invoke((t) => original.getAttachment(t, m, a)),
  };
  return { api, token: current };
}
class Stale extends Error {}
class GmailDeadline extends Error {}
async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new GmailDeadline()), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function checkpointFence(
  tx: MercurialTransaction,
  context: AccessContext,
  id: string,
  token: string,
) {
  if (
    (await tx.$executeRaw`UPDATE gmail_checkpoint SET revision=revision+1,"updatedAt"=NOW() WHERE id=${id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${token} AND "leaseUntil">NOW()`) !==
    1
  )
    throw new Stale();
}
function failureCode(error: unknown) {
  return error instanceof GmailDeadline
    ? "gmail_timeout"
    : error instanceof GmailApiError
      ? error.status === 401 || error.status === 403
        ? "gmail_authorization"
        : error.status === 429
          ? "gmail_quota"
          : "gmail_unavailable"
      : error instanceof MercurialHttpError
        ? (error.code ?? "collection_failed")
        : "collection_failed";
}
/** One remote page, followed by one atomic durable queue/cursor commit. */
export async function collectGmailPage(
  context: AccessContext,
  connectionId: string,
  deps: GmailDependencies = {},
): Promise<{ state: "continued" | "idle" | "busy"; queued: number }> {
  const connection = await owned(context, connectionId, deps);
  const lease = randomUUID();
  const checkpoint = await withMercurialTransaction(
    context,
    async (tx) => {
      const cp = await tx.mercurialGmailCheckpoint.upsert({
        where: {
          establishmentId_connectionId: {
            establishmentId: context.establishmentId,
            connectionId,
          },
        },
        create: {
          id: randomUUID(),
          establishmentId: context.establishmentId,
          connectionId,
          historyAfter:
            connection.historyAfter ??
            new Date(new Date().setUTCMonth(new Date().getUTCMonth() - 12)),
        },
        update: {},
      });
      const n =
        await tx.$executeRaw`UPDATE gmail_checkpoint SET "leaseToken"=${lease},"leaseUntil"=NOW()+${LEASE_MS}*INTERVAL '1 millisecond',"lastAttemptedSyncAt"=NOW(),revision=revision+1,"updatedAt"=NOW() WHERE id=${cp.id} AND "establishmentId"=${context.establishmentId} AND ("leaseUntil" IS NULL OR "leaseUntil"<=NOW())`;
      return n === 1 ? cp : null;
    },
    deps.db,
  );
  if (!checkpoint) return { state: "busy", queued: 0 };
  try {
    return await within(
      (async () => {
        const { api, token } = await authorizedApi(context, connectionId, deps);
        let boundary = checkpoint.catchUpHistoryId;
        if (!boundary) {
          boundary = (await api.getProfile(token)).historyId ?? null;
          if (!boundary) throw new GmailApiError(503);
          await withMercurialTransaction(
            context,
            async (tx) => {
              await checkpointFence(tx, context, checkpoint.id, lease);
              await tx.mercurialGmailCheckpoint.update({
                where: {
                  establishmentId_id: {
                    establishmentId: context.establishmentId,
                    id: checkpoint.id,
                  },
                },
                data: { catchUpHistoryId: boundary },
              });
            },
            deps.db,
          );
        }
        let page: { ids: string[]; nextPageToken?: string };
        if (!checkpoint.initialComplete) {
          const result = await api.listMessages(
            token,
            gmailHistoryQuery({
              days: 365,
              after: checkpoint.historyAfter ?? undefined,
            }),
            checkpoint.pageToken ?? undefined,
          );
          page = {
            ids: result.items.map((m) => m.id),
            nextPageToken: result.nextPageToken,
          };
        } else {
          const result = await api.listHistory(
            token,
            checkpoint.historyId!,
            checkpoint.pageToken ?? undefined,
          );
          page = {
            ids: [
              ...new Set(
                result.items
                  .flatMap((h) => [
                    ...(h.messages ?? []),
                    ...(h.messagesAdded ?? []).flatMap((m) =>
                      m.message ? [m.message] : [],
                    ),
                  ])
                  .map((m) => m.id),
              ),
            ],
            nextPageToken: result.nextPageToken,
          };
        }
        const queued = await withMercurialTransaction(
          context,
          async (tx) => {
            await checkpointFence(tx, context, checkpoint.id, lease);
            const inserted = await tx.mercurialGmailMessage.createMany({
              data: page.ids.map((gmailMessageId) => ({
                id: randomUUID(),
                establishmentId: context.establishmentId,
                checkpointId: checkpoint.id,
                gmailMessageId,
              })),
              skipDuplicates: true,
            });
            await tx.mercurialGmailCheckpoint.update({
              where: {
                establishmentId_id: {
                  establishmentId: context.establishmentId,
                  id: checkpoint.id,
                },
              },
              data: {
                pageToken: page.nextPageToken ?? null,
                ...(!page.nextPageToken
                  ? {
                      initialComplete: true,
                      historyId: boundary,
                      catchUpHistoryId: null,
                      ...(checkpoint.initialComplete
                        ? { lastSuccessfulSyncAt: new Date() }
                        : {}),
                    }
                  : {}),
                leaseToken: null,
                leaseUntil: null,
                lastErrorCode: null,
              },
            });
            return inserted.count;
          },
          deps.db,
        );
        return {
          state:
            page.nextPageToken || !checkpoint.initialComplete
              ? "continued"
              : "idle",
          queued,
        };
      })(),
      75_000,
    );
  } catch (error) {
    if (error instanceof Stale) return { state: "busy", queued: 0 };
    const expired =
      checkpoint.initialComplete &&
      error instanceof GmailApiError &&
      [404, 410].includes(error.status);
    try {
      await withMercurialTransaction(
        context,
        async (tx) => {
          await checkpointFence(tx, context, checkpoint.id, lease);
          await tx.mercurialGmailCheckpoint.update({
            where: {
              establishmentId_id: {
                establishmentId: context.establishmentId,
                id: checkpoint.id,
              },
            },
            data: {
              leaseToken: null,
              leaseUntil: null,
              lastErrorCode: expired
                ? "gmail_history_expired"
                : failureCode(error),
              ...(expired
                ? {
                    initialComplete: false,
                    historyId: null,
                    catchUpHistoryId: null,
                    pageToken: null,
                  }
                : {}),
            },
          });
        },
        deps.db,
      );
    } catch (failure) {
      if (failure instanceof Stale) return { state: "busy", queued: 0 };
      throw failure;
    }
    if (expired) return { state: "continued", queued: 0 };
    throw error;
  }
}
function pdfParts(
  payload: GmailMessagePart | undefined,
): Array<{ part: GmailMessagePart; path: string }> {
  const result: Array<{ part: GmailMessagePart; path: string }> = [];
  function visit(part: GmailMessagePart, path: string) {
    if (
      part.mimeType === "application/pdf" ||
      /\.pdf$/i.test(part.filename ?? "")
    )
      result.push({ part, path });
    part.parts?.forEach((p, i) => visit(p, `${path}.${i}`));
  }
  if (payload) visit(payload, "0");
  return result;
}
export async function processNextGmailMessage(
  context: AccessContext,
  connectionId: string,
  deps: GmailDependencies & { onMessageAttempt?: (outcome: { id: string; status: string }) => void } = {},
): Promise<boolean> {
  await owned(context, connectionId, deps);
  const lease = randomUUID();
  const claim = await withMercurialTransaction(
    context,
    async (tx) => {
      const cp = await tx.mercurialGmailCheckpoint.findFirst({
        where: { establishmentId: context.establishmentId, connectionId },
      });
      if (!cp) return null;
      await tx.$executeRaw`UPDATE gmail_message SET status='failed',"lastErrorCode"='gmail_timeout',"leaseToken"=NULL,"leaseUntil"=NULL,revision=revision+1,"updatedAt"=NOW() WHERE "establishmentId"=${context.establishmentId} AND "checkpointId"=${cp.id} AND status='processing' AND "leaseUntil"<=NOW() AND attempts>=${MAX_ATTEMPTS}`;
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          gmailMessageId: string;
          attempts: number;
          issues: Array<{ partPath: string; code: string }>;
        }>
      >`UPDATE gmail_message SET status='processing',attempts=attempts+1,"leaseToken"=${lease},"leaseUntil"=NOW()+${LEASE_MS}*INTERVAL '1 millisecond',revision=revision+1,"updatedAt"=NOW() WHERE id=(SELECT id FROM gmail_message WHERE "establishmentId"=${context.establishmentId} AND "checkpointId"=${cp.id} AND ((status='queued' AND "nextAttemptAt"<=NOW()) OR (status='processing' AND "leaseUntil"<=NOW())) AND attempts<${MAX_ATTEMPTS} ORDER BY "nextAttemptAt",id FOR UPDATE SKIP LOCKED LIMIT 1) AND "establishmentId"=${context.establishmentId} RETURNING id,"gmailMessageId",attempts,issues`;
      return rows[0] ?? null;
    },
    deps.db,
  );
  if (!claim) return false;
  const partIssues = claim.issues;
  const finish = async (status: string, code: string | null) => {
    await withMercurialTransaction(
      context,
      async (tx) => {
        const n =
          await tx.$executeRaw`UPDATE gmail_message SET status=${status},"lastErrorCode"=${code},"leaseToken"=NULL,"leaseUntil"=NULL,"nextAttemptAt"=${new Date(Date.now() + 30_000 * 2 ** (claim.attempts - 1))},revision=revision+1,"updatedAt"=NOW() WHERE id=${claim.id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${lease} AND "leaseUntil">NOW()`;
        if (n !== 1) throw new Stale();
      },
      deps.db,
    );
    try { deps.onMessageAttempt?.({ id: claim.id, status }); } catch { /* Reporting cannot change durable work. */ }
  };
  try {
    await within(
      (async () => {
        const { api, token } = await authorizedApi(context, connectionId, deps);
        const message = await api.getMessage(token, claim.gmailMessageId);
        for (const { part, path } of pdfParts(message.payload)) {
          if (partIssues.some((issue) => issue.partPath === path)) continue;
          try {
            const externalId = `${connectionId}:${claim.gmailMessageId}:${path}`;
            const durable = await withMercurialTransaction(
              context,
              (tx) =>
                tx.mercurialDocumentOrigin.findFirst({
                  where: {
                    establishmentId: context.establishmentId,
                    kind: "gmail",
                    connectionId,
                    externalId,
                  },
                  select: { id: true },
                }),
              deps.db,
            );
            if (durable) continue;
            if ((part.body?.size ?? 0) > MAX_PDF_BYTES)
              throw new MercurialHttpError(
                413,
                "Pièce jointe trop volumineuse.",
                "attachment_limit",
              );
            const encoded =
              part.body?.data ??
              (part.body?.attachmentId
                ? (
                    await api.getAttachment(
                      token,
                      claim.gmailMessageId,
                      part.body.attachmentId,
                    )
                  ).data
                : undefined);
            if (!encoded)
              throw new MercurialHttpError(
                422,
                "Pièce jointe absente.",
                "attachment_missing",
              );
            if (encoded.length > Math.ceil((MAX_PDF_BYTES * 4) / 3) + 8)
              throw new MercurialHttpError(
                413,
                "Pièce jointe trop volumineuse.",
                "attachment_limit",
              );
            // Before every durable enqueue, renew only the current unexpired owner.
            await withMercurialTransaction(
              context,
              async (tx) => {
                if (
                  (await tx.$executeRaw`UPDATE gmail_message SET "leaseUntil"=NOW()+${LEASE_MS}*INTERVAL '1 millisecond',revision=revision+1 WHERE id=${claim.id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${lease} AND "leaseUntil">NOW()`) !==
                  1
                )
                  throw new Stale();
              },
              deps.db,
            );
            await enqueuePdf(
              {
                context,
                bytes: decodeGmailData(encoded),
                filename: part.filename ?? "document.pdf",
                origin: {
                  kind: "gmail",
                  connectionId,
                  externalId,
                },
              },
              {
                ...deps,
                beforeEnqueueCommit: async (tx) => {
                  if (
                    (await tx.$executeRaw`UPDATE gmail_message SET revision=revision+1 WHERE id=${claim.id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${lease} AND "leaseUntil">NOW()`) !==
                    1
                  )
                    throw new Stale();
                },
              },
            );
          } catch (error) {
            const permanentPart =
              (error instanceof MercurialHttpError &&
                [
                  "attachment_limit",
                  "attachment_missing",
                  "invalid_pdf",
                  "pdf_too_large",
                ].includes(error.code ?? "")) ||
              (error instanceof GmailApiError && error.status === 404);
            if (!permanentPart) throw error;
            const issue = {
              partPath: path,
              code:
                error instanceof GmailApiError
                  ? "attachment_missing"
                  : failureCode(error),
            };
            await withMercurialTransaction(
              context,
              async (tx) => {
                const changed =
                  await tx.$executeRaw`UPDATE gmail_message SET issues=issues || ${JSON.stringify([issue])}::jsonb,revision=revision+1,"updatedAt"=NOW() WHERE id=${claim.id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${lease} AND "leaseUntil">NOW()`;
                if (changed !== 1) throw new Stale();
              },
              deps.db,
            );
            partIssues.push(issue);
          }
        }
      })(),
      deps.timeLimitMs ?? 70_000,
    );
    await finish(
      partIssues.length ? "failed" : "processed",
      partIssues[0]?.code ?? null,
    );
  } catch (error) {
    if (error instanceof Stale) return true;
    const code = failureCode(error);
    const permanent =
      error instanceof MercurialHttpError ||
      (error instanceof GmailApiError && error.status === 404);
    const suspended = code === "gmail_authorization" || code === "gmail_quota";
    try {
      await finish(
        suspended
          ? "suspended"
          : !permanent && claim.attempts < MAX_ATTEMPTS
            ? "queued"
            : "failed",
        code,
      );
    } catch (failure) {
      if (!(failure instanceof Stale)) throw failure;
    }
  }
  return true;
}
export async function listMercurialGmailConnections(
  context: AccessContext,
  deps: GmailDependencies = {},
): Promise<PublicGmailConnection[]> {
  await withMercurialTransaction(context, async () => undefined, deps.db);
  const connections = await (
    await database(deps)
  ).gmailConnection.findMany({
    where: { userId: context.userId, establishmentId: context.establishmentId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      emailAddress: true,
      status: true,
      disconnectedAt: true,
    },
  });
  return withMercurialTransaction(
    context,
    async (tx) =>
      Promise.all(
        connections.map(async (connection) => {
          const cp = await tx.mercurialGmailCheckpoint.findFirst({
            where: {
              establishmentId: context.establishmentId,
              connectionId: connection.id,
            },
          });
          const messageCounts = await tx.$queryRaw<
            Array<{ total: bigint; processed: bigint; failed: bigint }>
          >`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status='processed') AS processed, COUNT(*) FILTER (WHERE status IN ('failed','suspended') OR jsonb_array_length(issues)>0) AS failed FROM gmail_message WHERE "establishmentId"=${context.establishmentId} AND "checkpointId"=${cp?.id ?? ""}`;
          const documentCounts = await tx.$queryRaw<
            Array<{
              origins: bigint;
              total: bigint;
              completed: bigint;
              failed: bigint;
            }>
          >`SELECT COUNT(o.id) AS origins,COUNT(DISTINCT t.id) AS total,COUNT(DISTINCT t.id) FILTER (WHERE t.status='completed') AS completed,COUNT(DISTINCT t.id) FILTER (WHERE t.status IN ('failed','suspended')) AS failed FROM document_origin o JOIN import_task t ON t."documentId"=o."documentId" AND t."establishmentId"=o."establishmentId" WHERE o."establishmentId"=${context.establishmentId} AND o."connectionId"=${connection.id}`;
          const counts = messageCounts[0],
            documents = documentCounts[0];
          const failureCount = Number(counts.failed) + Number(documents.failed);
          return {
            id: connection.id,
            emailAddress: connection.emailAddress,
            status: connection.status as PublicGmailConnection["status"],
            syncState:
              cp?.leaseUntil && cp.leaseUntil.getTime() > Date.now()
                ? "running"
                : cp?.lastErrorCode || failureCount
                  ? "error"
                  : "idle",
            progress: {
              processedMessages: Number(counts.processed),
              totalMessages: Number(counts.total),
            },
            discoveredDocuments: Number(documents.total),
            importedDocuments: Number(documents.completed),
            duplicateDocuments:
              Number(documents.origins) - Number(documents.total),
            failureCount,
            lastSuccessfulSyncAt: cp?.lastSuccessfulSyncAt?.toISOString(),
            lastAttemptedSyncAt: cp?.lastAttemptedSyncAt?.toISOString(),
            lastError: cp?.lastErrorCode ?? undefined,
            disconnectedAt: connection.disconnectedAt?.toISOString(),
          };
        }),
      ),
    deps.db,
  );
}
/** Grant a fresh bounded attempt cycle only for this explicitly resumed connection. */
export async function resumeSuspendedGmailMessages(
  context: AccessContext,
  connectionId: string,
  deps: GmailDependencies = {},
): Promise<number> {
  await owned(context, connectionId, deps);
  return withMercurialTransaction(
    context,
    async (tx) =>
      tx.$executeRaw`UPDATE gmail_message AS message SET status='queued',attempts=0,"lastErrorCode"=NULL,"nextAttemptAt"=NOW(),"leaseToken"=NULL,"leaseUntil"=NULL,revision=message.revision+1,"updatedAt"=NOW() FROM gmail_checkpoint AS checkpoint WHERE message."checkpointId"=checkpoint.id AND message."establishmentId"=${context.establishmentId} AND checkpoint."establishmentId"=${context.establishmentId} AND checkpoint."connectionId"=${connectionId} AND message.status='suspended' AND message."lastErrorCode" IN ('gmail_authorization','gmail_quota')`,
    deps.db,
  );
}
export async function synchronizeMailboxMercurial(
  connectionId: string,
  userId: string,
  deps: GmailDependencies = {},
) {
  if ((deps.provider ?? process.env.INVOICE_AI_PROVIDER) === 'codex-subscription')
    throw new MercurialHttpError(409, 'La synchronisation est gérée par le traitement quotidien.', 'schedule_managed');
  const context = await accessContextForUser(userId, deps.db);
  const budgetMs = deps.budgetMs ?? 240_000;
  const deadline = Date.now() + budgetMs;
  // Automatic batches leave a full extraction window, including claim/setup,
  // after the next bounded Gmail operation. Short UI runs can collect durable
  // work and leave extraction to the host timer.
  const importWindowMs = IMPORT_MIN_WORKER_BUDGET_MS + IMPORT_DRAIN_RESERVE_MS + 4_000;
  const collectionReserveMs = budgetMs >= importWindowMs ? importWindowMs + 75_000 : 95_000;
  const messageReserveMs = budgetMs >= importWindowMs
    ? importWindowMs + Math.max(70_000, deps.timeLimitMs ?? 70_000)
    : 95_000;
  if (deps.resumeSuspended)
    await resumeSuspendedGmailMessages(context, connectionId, deps);
  let pages = 0,
    messages = 0,
    queued = 0;
  await owned(context, connectionId, deps);
  let state: "continued" | "idle" | "busy" | "failed" = "continued";
  let collectionError: string | null = null;
  const failuresBefore = await batchFailureSnapshot(context, deps, connectionId);
  const observed = new Set<string>();
  try {
    while (pages < (deps.maxPages ?? 10) && Date.now() < deadline - collectionReserveMs) {
      const result = await collectGmailPage(context, connectionId, deps);
      pages++;
      queued += result.queued;
      state = result.state;
      if (state !== "continued") break;
    }
  } catch (error) {
    collectionError = failureCode(error);
    state = "failed";
  }
  // A listing outage does not block already collected attachments or stored PDFs.
  // Authorization/quota suspension avoids spending the message budget on known denials.
  if (!["gmail_authorization", "gmail_quota"].includes(collectionError ?? "")) {
    try {
      while (
        messages < (deps.maxMessages ?? 25) &&
        Date.now() < deadline - messageReserveMs
      ) {
        if (!(await processNextGmailMessage(context, connectionId, { ...deps,
          onMessageAttempt: outcome => { if (outcome.status !== "processed") observed.add(`message:${outcome.id}`); },
        })))
          break;
        messages++;
      }
    } catch (error) {
      collectionError ??= failureCode(error);
      state = "failed";
    }
  }
  const imports = await drainImports(context, {
    ...deps,
    budgetMs: Math.max(0, deadline - Date.now()),
    onAttempt: receipt => { if (["queued", "failed", "suspended"].includes(receipt.status)) observed.add(`task:${receipt.taskId}`); },
  });
  const pendingMessages = await withMercurialTransaction(
    context,
    async (tx) => {
      const cp = await tx.mercurialGmailCheckpoint.findFirst({
        where: { establishmentId: context.establishmentId, connectionId },
        select: { id: true },
      });
      return cp
        ? tx.mercurialGmailMessage.count({
            where: {
              establishmentId: context.establishmentId,
              checkpointId: cp.id,
              status: { in: ["queued", "processing"] },
            },
          })
        : 0;
    },
    deps.db,
  );
  return {
    state,
    pages,
    messages,
    queued,
    ...imports,
    pendingMessages,
    failures: currentBatchFailures(failuresBefore, await batchFailureSnapshot(context, deps, connectionId, observed)) + (collectionError ? 1 : 0),
    collectionError,
  };
}
export async function synchronizeAllMailboxesMercurial(deps: GmailDependencies = {}) {
  if ((deps.provider ?? process.env.INVOICE_AI_PROVIDER) === 'codex-subscription')
    return { attempted: 0, completed: 0, failed: 0, continued: 0, deferred: 1, progressed: 0 };
  const deadline = Date.now() + (deps.budgetMs ?? 480_000);
  const db = await database(deps);
  const connections = await db.gmailConnection.findMany({
    where: { status: "connected" },
    select: { id: true, userId: true },
  });
  // Durable originals take priority, including uploads from tenants with no
  // connected mailbox. Both stages consume this same bounded request window.
  const imports = await drainPendingImports({ ...deps, budgetMs: deadline - Date.now(), maxEstablishments: deps.maxImportEstablishments });
  let attempted = imports.attempted,
    completed = imports.completed,
    failed = imports.failed,
    continued = imports.continued,
    progressed = imports.progressed,
    mailboxesAttempted = 0;
  for (const connection of connections) {
    if (Date.now() > deadline - 35_000) break;
    attempted++;
    mailboxesAttempted++;
    try {
      const result = await synchronizeMailboxMercurial(
        connection.id,
        connection.userId,
        { ...deps, budgetMs: deadline - Date.now() },
      );
      progressed += result.queued + result.messages + result.processed;
      if (result.failures) failed++;
      else if (
        result.state === "idle" &&
        !result.pending &&
        !result.pendingMessages
      )
        completed++;
      else continued++;
    } catch {
      failed++;
    }
  }
  return {
    attempted,
    completed,
    failed,
    continued,
    deferred: imports.deferred + connections.length - mailboxesAttempted,
    progressed,
  };
}
