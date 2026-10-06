import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../../../libs/mercurial/database/client";
import { accessContextForUser } from "../mercurial/data";
import { encryptMailboxToken } from "../gmail/crypto";
import { GMAIL_READONLY_SCOPE } from "../gmail/config";
import type { GmailApi } from "../gmail/api";
import { saveGmailConnection } from "../gmail/service";
import { collectGmailPage, listMercurialGmailConnections } from "./gmail";

const db = process.env.MERCURIAL_TEST_DATABASE_URL
  ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL)
  : undefined;
const suite = db ? describe : describe.skip;
vi.mock("@lpst/mercurial-database", () => ({ get database() { return db; } }));
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
vi.mock("../importer/service", () => ({ importPdf: vi.fn() }));

async function account(withMembership = true) {
  const userId = randomUUID();
  const establishmentId = randomUUID();
  await db!.user.create({ data: { id: userId, name: "Synthetic owner", email: `${userId}@lepetitsaintthomas.com` } });
  if (withMembership) {
    await db!.establishment.create({ data: { id: establishmentId, name: "Synthetic establishment" } });
    await db!.establishmentMember.create({ data: { id: randomUUID(), userId, establishmentId, role: "owner" } });
  }
  return { userId, establishmentId };
}

async function legacyConnection(userId: string, establishmentId: string | null = null) {
  const id = randomUUID();
  return db!.gmailConnection.create({ data: {
    id, userId, establishmentId, googleAccountId: id, emailAddress: `${id}@example.test`,
    scope: GMAIL_READONLY_SCOPE, status: "connected",
    encryptedAccessToken: encryptMailboxToken("synthetic-access"),
    encryptedRefreshToken: encryptMailboxToken("synthetic-refresh"),
    accessTokenExpiresAt: new Date(Date.now() + 3_600_000),
    historyId: "v1-history", initialSyncComplete: true, syncImportedDocuments: 7,
  } });
}

suite("Gmail consent binding to the authenticated Mercurial establishment", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "synthetic-client");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "synthetic-secret");
    vi.stubEnv("AUTH_ALLOWED_DOMAIN", "lepetitsaintthomas.com");
    vi.stubEnv("GMAIL_TOKEN_ENCRYPTION_KEY", "01".repeat(32));
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => db!.$disconnect());

  it.each(["new consent", "legacy connection"])(
    "reuses %s for visible Mercurial collection without changing its credentials or V1 data", async (source) => {
      const owner = await account();
      const id = source === "new consent"
        ? (await saveGmailConnection(owner.userId, { emailAddress: `${owner.userId}@gmail.com` }, {
          access_token: "synthetic-access", refresh_token: "synthetic-refresh", expires_in: 3600,
          scope: GMAIL_READONLY_SCOPE,
        })).id
        : (await legacyConnection(owner.userId)).id;
      const before = await db!.gmailConnection.findUniqueOrThrow({ where: { id } });
      const ledger = await db!.establishmentLedger.create({ data: {
        id: randomUUID(), establishmentId: owner.establishmentId,
        payload: { sentinel: "v1-business-data-preserved" }, revision: 9,
      } });
      const oldMessage = await db!.gmailMessage.create({ data: {
        id: randomUUID(), connectionId: id, gmailMessageId: "v1-message", status: "processed",
      } });
      const context = await accessContextForUser(owner.userId, db!);
      expect(context).toEqual(owner);
      expect(await listMercurialGmailConnections(context, { db })).toEqual([
        expect.objectContaining({ id, status: "connected", progress: { totalMessages: 0, processedMessages: 0 } }),
      ]);

      const api: GmailApi = {
        getProfile: vi.fn(async () => ({ emailAddress: before.emailAddress, historyId: "v2-boundary" })),
        listMessages: vi.fn(async () => ({ items: [{ id: "v1-message" }] })),
        listHistory: vi.fn(async () => ({ items: [] })),
        getMessage: vi.fn(async (_token: string, messageId: string) => ({ id: messageId })),
        getAttachment: vi.fn(async () => ({})),
      };
      // No token stub: the real credential path decrypts and reuses saved consent.
      expect(await collectGmailPage(context, id, { db, api })).toEqual({ state: "continued", queued: 1 });
      expect(api.getProfile).toHaveBeenCalledWith("synthetic-access");
      expect(api.listMessages).toHaveBeenCalledWith("synthetic-access", expect.any(String), undefined);
      expect(api.listHistory).not.toHaveBeenCalled();
      expect(await db!.mercurialGmailCheckpoint.findFirstOrThrow({ where: { connectionId: id } }))
        .toMatchObject({ establishmentId: owner.establishmentId, initialComplete: true, historyId: "v2-boundary" });
      expect(await db!.mercurialGmailMessage.findFirstOrThrow({ where: { establishmentId: owner.establishmentId } }))
        .toMatchObject({ gmailMessageId: "v1-message", status: "queued" });
      expect(await listMercurialGmailConnections(context, { db })).toEqual([
        expect.objectContaining({ id, progress: { totalMessages: 1, processedMessages: 0 } }),
      ]);
      const { updatedAt: _beforeUpdate, ...preserved } = before;
      expect(await db!.gmailConnection.findUniqueOrThrow({ where: { id } }))
        .toMatchObject({ ...preserved, establishmentId: owner.establishmentId });
      expect(await db!.establishmentLedger.findUnique({ where: { id: ledger.id } })).toEqual(ledger);
      expect(await db!.gmailMessage.findUnique({ where: { id: oldMessage.id } })).toEqual(oldMessage);
      expect(await db!.mercurialInvoiceLine.count({ where: { establishmentId: owner.establishmentId } })).toBe(0);
    },
  );

  it("binds once during concurrent first access and leaves repeated access idempotent", async () => {
    const { userId } = await account(false);
    const connection = await legacyConnection(userId);
    const contexts = await Promise.all([1, 2, 3].map(() => accessContextForUser(userId, db!)));
    expect(contexts).toEqual([contexts[0], contexts[0], contexts[0]]);
    expect(await db!.establishmentMember.count({ where: { userId } })).toBe(1);
    const bound = await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } });
    expect(bound.establishmentId).toBe(contexts[0].establishmentId);
    await accessContextForUser(userId, db!);
    expect(await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } })).toEqual(bound);
  });

  it("adopts only the caller's null binding and never moves another owner or an existing tenant", async () => {
    const owner = await account();
    const other = await account();
    const eligible = await legacyConnection(owner.userId);
    const boundElsewhere = await legacyConnection(owner.userId, other.establishmentId);
    const unboundOtherOwner = await legacyConnection(other.userId);
    const sameTenantOtherOwner = await legacyConnection(other.userId, owner.establishmentId);
    const context = await accessContextForUser(owner.userId, db!);
    expect((await db!.gmailConnection.findUniqueOrThrow({ where: { id: eligible.id } })).establishmentId)
      .toBe(owner.establishmentId);
    for (const connection of [boundElsewhere, unboundOtherOwner, sameTenantOtherOwner]) {
      expect(await db!.gmailConnection.findUniqueOrThrow({ where: { id: connection.id } })).toEqual(connection);
    }
    expect((await listMercurialGmailConnections(context, { db })).map((connection) => connection.id)).toEqual([eligible.id]);
    await expect(collectGmailPage(context, boundElsewhere.id, { db })).rejects.toMatchObject({ status: 404 });
    await expect(collectGmailPage(context, sameTenantOtherOwner.id, { db })).rejects.toMatchObject({ status: 404 });
    await expect(listMercurialGmailConnections({ userId: owner.userId, establishmentId: other.establishmentId }, { db }))
      .rejects.toMatchObject({ status: 403 });
    await expect(accessContextForUser(randomUUID(), db!)).rejects.toMatchObject({ status: 403 });
  });
});
