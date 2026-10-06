import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../../../libs/mercurial/database/client";
import { accessContextForUser } from "../mercurial/data";
import { decryptMailboxToken } from "../gmail/crypto";
import { GMAIL_READONLY_SCOPE } from "../gmail/config";
import type { GmailApi } from "../gmail/api";
import { saveGmailConnection, disconnectGmailConnection } from "../gmail/connections";
import { collectGmailPage, listMercurialGmailConnections } from "./gmail";

const db = process.env.MERCURIAL_TEST_DATABASE_URL
  ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL) : undefined;
const suite = db ? describe : describe.skip;
vi.mock("@lpst/mercurial-database", () => ({ get database() { return db; } }));
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
const tokens = { access_token: "synthetic-access", refresh_token: "synthetic-refresh", expires_in: 3600, scope: GMAIL_READONLY_SCOPE };

async function account() {
  const userId = randomUUID();
  await db!.user.create({ data: { id: userId, name: "Synthetic owner", email: `${userId}@lepetitsaintthomas.com` } });
  return accessContextForUser(userId, db!);
}
async function consent(userId: string, emailAddress = `${userId}@gmail.com`) {
  return saveGmailConnection(userId, { emailAddress }, tokens);
}
function api(): GmailApi {
  return { getProfile: async () => ({ emailAddress: "synthetic@gmail.com", historyId: "current-boundary" }),
    listMessages: async () => ({ items: [{ id: "message-1" }] }), listHistory: async () => ({ items: [] }),
    getMessage: async id => ({ id }), getAttachment: async () => ({}) };
}

suite("Gmail consent binding to the authenticated Mercurial establishment", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "synthetic-client"); vi.stubEnv("GOOGLE_CLIENT_SECRET", "synthetic-secret");
    vi.stubEnv("AUTH_ALLOWED_DOMAIN", "lepetitsaintthomas.com"); vi.stubEnv("GMAIL_TOKEN_ENCRYPTION_KEY", "01".repeat(32));
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => db!.$disconnect());

  it("binds fresh consent immediately before collection starts", async () => {
    const owner = await account(); const connection = await consent(owner.userId);
    const saved = await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } });
    expect(saved.establishmentId).toBe(owner.establishmentId);
    expect(decryptMailboxToken(saved.encryptedAccessToken!)).toBe(tokens.access_token);
    expect(decryptMailboxToken(saved.encryptedRefreshToken!)).toBe(tokens.refresh_token);
    expect(saved.encryptedRefreshToken).not.toBe(tokens.refresh_token);
    expect(await listMercurialGmailConnections(owner, { db })).toEqual([
      expect.objectContaining({ id: connection.id, status: "connected", progress: { totalMessages: 0, processedMessages: 0 } }),
    ]);
  });

  it.each([" Personal@Gmail.com ", "outside@example.test"])("accepts separately consented external mailbox %s", async email => {
    const owner = await account(); const connection = await consent(owner.userId, email);
    expect(await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } })).toMatchObject({
      userId: owner.userId, establishmentId: owner.establishmentId, emailAddress: email.trim().toLowerCase(), scope: GMAIL_READONLY_SCOPE,
    });
  });

  it("rejects missing addresses, broader scopes and missing refresh credentials", async () => {
    const owner = await account();
    await expect(consent(owner.userId, " ")).rejects.toThrow("adresse");
    await expect(saveGmailConnection(owner.userId, { emailAddress: "outside@example.test" }, { ...tokens, scope: "https://www.googleapis.com/auth/gmail.modify" })).rejects.toThrow("lecture");
    await expect(saveGmailConnection(owner.userId, { emailAddress: "outside@example.test" }, { ...tokens, refresh_token: undefined })).rejects.toThrow("reconnexion");
    expect(await db!.gmailConnection.count({ where: { userId: owner.userId } })).toBe(0);
  });

  it("collects with saved encrypted consent and never exposes credentials in progress", async () => {
    const owner = await account(); const connection = await consent(owner.userId);
    const before = await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } });
    expect(await collectGmailPage(owner, connection.id, { db, api: api() })).toEqual({ state: "continued", queued: 1 });
    expect(await db!.mercurialGmailCheckpoint.findFirstOrThrow({ where: { connectionId: connection.id } }))
      .toMatchObject({ establishmentId: owner.establishmentId, initialComplete: true, historyId: "current-boundary" });
    expect(await db!.mercurialGmailMessage.findFirstOrThrow({ where: { establishmentId: owner.establishmentId } }))
      .toMatchObject({ gmailMessageId: "message-1", status: "queued" });
    const progress = await listMercurialGmailConnections(owner, { db });
    expect(progress).toEqual([expect.objectContaining({ id: connection.id, progress: { totalMessages: 1, processedMessages: 0 } })]);
    expect(JSON.stringify(progress)).not.toMatch(/synthetic-access|synthetic-refresh|encrypted|googleAccountId|historyId|leaseToken/);
    expect(await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } })).toEqual(before);
  });

  it("reconnects the same owned mailbox without resetting durable progress or issues", async () => {
    const owner = await account(); const connection = await consent(owner.userId);
    await collectGmailPage(owner, connection.id, { db, api: api() });
    const cp = await db!.mercurialGmailCheckpoint.findFirstOrThrow({ where: { connectionId: connection.id } });
    const message = await db!.mercurialGmailMessage.findFirstOrThrow({ where: { checkpointId: cp.id } });
    await db!.mercurialGmailMessage.update({ where: { id: message.id }, data: { issues: [{ partPath: "0.0", code: "attachment_missing" }] } });
    const before = await db!.mercurialGmailMessage.findUniqueOrThrow({ where: { id: message.id } });
    const again = await saveGmailConnection(owner.userId, { emailAddress: `${owner.userId}@gmail.com` }, { ...tokens, access_token: "new-access", refresh_token: undefined });
    expect(again.id).toBe(connection.id);
    expect(await db!.mercurialGmailCheckpoint.findUniqueOrThrow({ where: { id: cp.id } })).toEqual(cp);
    expect(await db!.mercurialGmailMessage.findUniqueOrThrow({ where: { id: message.id } })).toEqual(before);
    const saved = await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } });
    expect(decryptMailboxToken(saved.encryptedAccessToken!)).toBe("new-access");
    expect(decryptMailboxToken(saved.encryptedRefreshToken!)).toBe(tokens.refresh_token);
  });

  it("never transfers an existing mailbox to a different establishment", async () => {
    const owner = await account(); const other = await account();
    const connection = await consent(owner.userId);
    await db!.gmailConnection.update({ where: { id: connection.id }, data: { establishmentId: other.establishmentId } });
    const before = await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } });
    await expect(consent(owner.userId)).rejects.toMatchObject({ status: 403 });
    expect(await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } })).toEqual(before);
    expect(await listMercurialGmailConnections(owner, { db })).toEqual([]);
    await expect(collectGmailPage(owner, connection.id, { db })).rejects.toMatchObject({ status: 404 });
  });

  it("disconnects only the current owner and tenant even when revocation fails", async () => {
    const owner = await account(); const other = await account(); const connection = await consent(owner.userId);
    await collectGmailPage(owner, connection.id, { db, api: api() });
    const cp = await db!.mercurialGmailCheckpoint.findFirstOrThrow({ where: { connectionId: connection.id } });
    const message = await db!.mercurialGmailMessage.findFirstOrThrow({ where: { checkpointId: cp.id } });
    const revoke = vi.fn(async () => new Response("PRIVATE_PROVIDER_BODY", { status: 503 }));
    expect(await disconnectGmailConnection(other, connection.id, revoke)).toBe(false);
    expect(revoke).not.toHaveBeenCalled();
    expect(await disconnectGmailConnection(owner, connection.id, revoke)).toBe(true);
    expect(await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } })).toMatchObject({ status: "disconnected", encryptedAccessToken: null, encryptedRefreshToken: null, accessTokenExpiresAt: null });
    expect(await db!.mercurialGmailMessage.findUniqueOrThrow({ where: { id: message.id } })).toEqual(message);
    expect(await db!.mercurialGmailCheckpoint.findUniqueOrThrow({ where: { id: cp.id } })).toMatchObject({ initialComplete: true, historyId: "current-boundary" });
    await expect(collectGmailPage(owner, connection.id, { db, api: api() })).rejects.toMatchObject({ status: 404 });
  });

  it("fences a late collection result after disconnect", async () => {
    const owner = await account(); const connection = await consent(owner.userId);
    await db!.gmailConnection.update({ where: { id: connection.id }, data: { establishmentId: owner.establishmentId } });
    let finish!: (value: { items: Array<{id:string}> }) => void;
    let started!: () => void; const ready = new Promise<void>(resolve => { started = resolve; });
    const late = { ...api(), listMessages: async () => { started(); return new Promise<{items:Array<{id:string}>}>(resolve => { finish = resolve; }); } };
    const collecting = collectGmailPage(owner, connection.id, { db, api: late });
    await ready;
    await disconnectGmailConnection(owner, connection.id, async () => new Response(null, { status: 200 }));
    finish({ items: [{ id: "late-message" }] });
    expect(await collecting).toEqual({ state: "busy", queued: 0 });
    expect(await db!.mercurialGmailMessage.count({ where: { establishmentId: owner.establishmentId } })).toBe(0);
  });
});
