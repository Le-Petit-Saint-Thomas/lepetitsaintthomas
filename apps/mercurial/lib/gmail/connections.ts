import { randomUUID } from "node:crypto";
import type { AccessContext } from "../contracts";
import { accessContextForUser, requireAccessContext, MercurialAccessError } from "../mercurial/data";
import { logEvent } from "../server-log";
import { GMAIL_READONLY_SCOPE, GMAIL_REVOKE_ENDPOINT, hasOnlyGmailReadonlyScope, normalizeMailboxEmail } from "./config";
import { decryptMailboxToken, encryptMailboxToken } from "./crypto";
import type { GmailOAuthTokens } from "./oauth";

/** Consent persists credentials and tenancy; collection progress belongs to checkpoints. */
export async function saveGmailConnection(userId: string, profile: { emailAddress?: string; historyId?: string }, tokens: GmailOAuthTokens): Promise<{ id: string }> {
  const emailAddress = normalizeMailboxEmail(profile.emailAddress ?? "");
  if (!emailAddress) throw new Error("Google n'a pas fourni d'adresse pour cette boîte Gmail.");
  if (!hasOnlyGmailReadonlyScope(tokens.scope)) throw new Error("Le consentement Gmail doit rester limité à la lecture des messages.");
  const db = (await import("@lpst/mercurial-database")).database;
  const context = await accessContextForUser(userId, db);
  return db.$transaction(async tx => {
    // Serialize concurrent consent callbacks before reading the refresh credential.
    await tx.$queryRaw`SELECT id FROM "user" WHERE id=${userId} FOR UPDATE`;
    await requireAccessContext(userId, context.establishmentId, tx);
    const where = { userId_googleAccountId: { userId, googleAccountId: emailAddress } };
    const existing = await tx.gmailConnection.findUnique({ where });
    if (existing && existing.establishmentId !== context.establishmentId) throw new MercurialAccessError();
    const encryptedRefreshToken = tokens.refresh_token ? encryptMailboxToken(tokens.refresh_token) : existing?.encryptedRefreshToken;
    if (!encryptedRefreshToken) throw new Error("Google n'a pas fourni de jeton de reconnexion Gmail.");
    const credentials = {
      emailAddress, encryptedAccessToken: encryptMailboxToken(tokens.access_token), encryptedRefreshToken,
      accessTokenExpiresAt: new Date(Date.now() + Math.max(60, tokens.expires_in ?? 3600) * 1000),
      scope: GMAIL_READONLY_SCOPE, status: "connected", disconnectedAt: null,
    };
    return tx.gmailConnection.upsert({ where, update: credentials,
      create: { id: randomUUID(), userId, establishmentId: context.establishmentId, googleAccountId: emailAddress, ...credentials },
      select: { id: true },
    });
  }, { maxWait: 10_000, timeout: 30_000 });
}

/** Clear credentials and fence active collectors before best-effort remote revocation. */
export async function disconnectGmailConnection(context: AccessContext, connectionId: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const db = (await import("@lpst/mercurial-database")).database;
  const connection = await db.$transaction(async tx => {
    await requireAccessContext(context.userId, context.establishmentId, tx);
    const rows = await tx.$queryRaw<Array<{ id: string; encryptedAccessToken: string | null; encryptedRefreshToken: string | null }>>
      `SELECT id,"encryptedAccessToken","encryptedRefreshToken" FROM gmail_connection WHERE id=${connectionId} AND "userId"=${context.userId} AND "establishmentId"=${context.establishmentId} FOR UPDATE`;
    const owned = rows[0];
    if (!owned) return null;
    await tx.gmailConnection.update({ where: { id: owned.id }, data: {
      status: "disconnected", encryptedAccessToken: null, encryptedRefreshToken: null,
      accessTokenExpiresAt: null, disconnectedAt: new Date(),
    } });
    await tx.$executeRaw`UPDATE v2_gmail_checkpoint SET "leaseToken"=NULL,"leaseUntil"=NULL,revision=revision+1,"updatedAt"=NOW() WHERE "connectionId"=${owned.id} AND "establishmentId"=${context.establishmentId}`;
    // A cancelled active attempt is retryable after consent repair. Old workers
    // lose their tokens and cannot enqueue or finish against these revisions.
    await tx.$executeRaw`UPDATE v2_gmail_message SET status='queued',attempts=GREATEST(attempts-1,0),"leaseToken"=NULL,"leaseUntil"=NULL,"nextAttemptAt"=NOW(),revision=revision+1,"updatedAt"=NOW() WHERE "establishmentId"=${context.establishmentId} AND status='processing' AND "checkpointId" IN (SELECT id FROM v2_gmail_checkpoint WHERE "connectionId"=${owned.id} AND "establishmentId"=${context.establishmentId})`;
    return owned;
  }, { maxWait: 10_000, timeout: 30_000 });
  if (!connection) return false;
  const encryptedToken = connection.encryptedRefreshToken ?? connection.encryptedAccessToken;
  if (encryptedToken) {
    try {
      const response = await fetcher(GMAIL_REVOKE_ENDPOINT, { method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
        headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: decryptMailboxToken(encryptedToken) }) });
      logEvent("gmail.revoke", { outcome: response.ok ? "success" : "failed", stage: "connection", status: response.status });
    } catch (error) { logEvent("gmail.revoke", { outcome: "failed", stage: "connection", error }); }
  }
  return true;
}
