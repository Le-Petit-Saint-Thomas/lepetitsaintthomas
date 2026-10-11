import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { createDatabase } from "../../../../../libs/mercurial/database/client";

vi.mock("../../../../../libs/mercurial/auth/node_modules/server-only/index.js", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => { throw new Error("No implicit request"); } }));
const state = vi.hoisted(() => ({ database: undefined as any }));
vi.mock("@lpst/mercurial-database", () => ({ get database() { return state.database; } }));

const url = process.env.MERCURIAL_TEST_DATABASE_URL;
const database = url ? createDatabase(url) : undefined;
const suite = database ? describe : describe.skip;
const prefix = randomUUID();
const localId = `${prefix}-user`;
const subject = `${prefix}-google`;
const email = `${prefix}@lepetitsaintthomas.com`;
let server: typeof import("../../../../../libs/mercurial/auth/server");
let headers: Headers;

async function verified(overrides: { subject?: string; email?: string; emailVerified?: boolean } = {}) {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${encode({ alg: "HS256" })}.${encode({ sub: overrides.subject ?? subject, email: overrides.email ?? email,
    email_verified: overrides.emailVerified ?? true, name: "Synthetic Google user", iss: "https://accounts.google.com", aud: "synthetic-client",
    iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300 })}`;
  const token = `${body}.${createHmac("sha256", "synthetic-test-key").update(body).digest("base64url")}`;
  return { idToken: token, nonce: `${prefix}-nonce`, google: { subject: overrides.subject ?? subject, email: (overrides.email ?? email).trim().toLocaleLowerCase("en-US") }, returnTo: "/" };
}

suite("local Better Auth with the real Prisma adapter", () => {
  beforeAll(async () => {
    state.database = database;
    vi.stubEnv("BETTER_AUTH_SECRET", "synthetic-local-secret-at-least-thirty-two-characters");
    vi.stubEnv("MERCURIAL_URL", "https://mercurial.example.test");
    vi.stubEnv("GOOGLE_CLIENT_ID", "synthetic-client");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "synthetic-client-secret");
    vi.stubEnv("AUTH_ALLOWED_DOMAIN", "lepetitsaintthomas.com");
    await database!.user.create({ data: { id: localId, email, emailVerified: true, name: "Retained user" } });
    await database!.account.create({ data: { id: `${prefix}-account`, providerId: "google", accountId: subject, userId: localId,
      accessToken: "synthetic-retained-access", refreshToken: "synthetic-retained-refresh" } });
    await database!.establishment.create({ data: { id: `${prefix}-establishment`, name: "Synthetic establishment" } });
    await database!.establishmentMember.create({ data: { id: `${prefix}-membership`, establishmentId: `${prefix}-establishment`, userId: localId, role: "owner" } });
    await database!.gmailConnection.create({ data: { id: `${prefix}-gmail`, userId: localId, googleAccountId: subject,
      establishmentId: `${prefix}-establishment`, emailAddress: email, scope: "synthetic-readonly",
      encryptedAccessToken: "synthetic-retained-gmail", encryptedRefreshToken: "synthetic-retained-gmail-refresh" } });
    server = await import("../../../../../libs/mercurial/auth/server");
  });
  afterAll(async () => { vi.unstubAllEnvs(); await database!.$disconnect(); });

  test("retains user, Google account, membership and mailbox records while issuing a proven local session", async () => {
    const before = await Promise.all([
      database!.user.findUniqueOrThrow({ where: { id: localId } }),
      database!.account.findUniqueOrThrow({ where: { id: `${prefix}-account` } }),
      database!.establishmentMember.findUniqueOrThrow({ where: { id: `${prefix}-membership` } }),
      database!.gmailConnection.findUniqueOrThrow({ where: { id: `${prefix}-gmail` } }),
    ]);
    const result = await server.withAuthDeadline(undefined, deadline => server.establishGoogleSession(verifiedInput, deadline));
    expect(result.session.user.id).toBe(localId);
    expect(result.session.session.userId).toBe(localId);
    headers = new Headers({ cookie: result.cookies.map(cookie => cookie.split(";", 1)[0]).join("; ") });
    expect(result.cookies.join(";")).toContain("__Secure-better-auth.session_token=");
    expect(result.cookies.join(";")).toContain("__Host-mercurial.google_session=");
    expect((await server.getSession(headers))?.user.id).toBe(localId);
    expect(await database!.user.findUnique({ where: { id: localId } })).toEqual(before[0]);
    expect(await database!.account.findUnique({ where: { id: `${prefix}-account` } })).toEqual(before[1]);
    expect(await database!.establishmentMember.findUnique({ where: { id: `${prefix}-membership` } })).toEqual(before[2]);
    expect(await database!.gmailConnection.findUnique({ where: { id: `${prefix}-gmail` } })).toEqual(before[3]);
    expect(await database!.account.count({ where: { userId: localId } })).toBe(1);
  });

  let verifiedInput: Awaited<ReturnType<typeof verified>>;
  beforeAll(async () => { verifiedInput = await verified(); });

  test("rejects proofless legacy and managed OTP cookies", async () => {
    const cookie = headers.get("cookie")!.split("; ").filter(value => value.startsWith("__Secure-better-auth.session_token=")).join("; ");
    expect(await server.getSession(new Headers({ cookie }))).toBeNull();
    expect(await server.getSession(new Headers({ cookie: "__Secure-neon-auth.session_token=synthetic-otp" }))).toBeNull();
  });

  test("rejects proof and session swaps", async () => {
    const result = await server.withAuthDeadline(undefined, deadline => server.establishGoogleSession(verifiedInput, deadline));
    const swapped = result.cookies.filter(cookie => cookie.startsWith("__Secure-better-auth.session_token="))
      .map(cookie => cookie.split(";", 1)[0]).concat(headers.get("cookie")!.split("; ").filter(cookie => cookie.startsWith("__Host-mercurial.google_session=")));
    expect(await server.getSession(new Headers({ cookie: swapped.join("; ") }))).toBeNull();
  });

  test("a different Google subject cannot take an existing email", async () => {
    const input = await verified({ subject: `${prefix}-different` });
    await expect(server.withAuthDeadline(undefined, deadline => server.establishGoogleSession(input, deadline))).rejects.toThrow();
    expect(await database!.account.count({ where: { userId: localId } })).toBe(1);
  });

  test.each([{ email: `${prefix}@example.test` }, { emailVerified: false }])("rejects unauthorized fresh profile %j", async overrides => {
    const input = await verified(overrides);
    await expect(server.withAuthDeadline(undefined, deadline => server.establishGoogleSession(input, deadline))).rejects.toThrow();
  });

  test("an aborted callback cannot create or publish a session", async () => {
    const before = await database!.session.count({ where: { userId: localId } });
    const controller = new AbortController(); controller.abort();
    await expect(server.withAuthDeadline(new Request("https://mercurial.example.test", { signal: controller.signal }), deadline => server.establishGoogleSession(verifiedInput, deadline))).rejects.toThrow();
    expect(await database!.session.count({ where: { userId: localId } })).toBe(before);
  });

  test("a fresh corporate login creates one empty owner workspace on concurrent first access", async () => {
    const input = await verified({ subject: `${prefix}-fresh-google`, email: `${prefix}-fresh@lepetitsaintthomas.com` });
    const result = await server.withAuthDeadline(undefined, deadline => server.establishGoogleSession(input, deadline));
    expect(result.session.user.email).toBe(input.google.email);
    const accounts = await database!.account.findMany({ where: { userId: result.session.user.id } });
    expect(accounts.map(account => [account.providerId, account.accountId])).toEqual([["google", input.google.subject]]);
    expect(await database!.establishmentMember.count({ where: { userId: result.session.user.id } })).toBe(0);
    const cookieHeaders = new Headers({ cookie: result.cookies.map(cookie => cookie.split(";", 1)[0]).join("; ") });
    const session = await server.getSession(cookieHeaders);
    expect(session?.user.id).toBe(result.session.user.id);
    const { accessContextForUser } = await import("../../../lib/mercurial/data");
    const contexts = await Promise.all(Array.from({ length: 6 }, () => accessContextForUser(session!.user.id, database!)));
    expect(new Set(contexts.map(context => context.establishmentId)).size).toBe(1);
    const context = contexts[0]!;
    expect(await database!.establishmentMember.findMany({ where: { userId: session!.user.id }, select: { establishmentId: true, role: true } }))
      .toEqual([{ establishmentId: context.establishmentId, role: "owner" }]);
    const { getMercuriale, listInventories } = await import("../../../lib/inventory");
    const { listDocumentPage } = await import("../../../lib/imports");
    const { listMercurialGmailConnections } = await import("../../../lib/imports/gmail");
    expect(await getMercuriale(context, "2026-10-06", database!)).toEqual([]);
    expect(await listInventories(context, database!)).toEqual([]);
    expect((await listDocumentPage(context, {}, { db: database! })).documents).toEqual([]);
    expect(await listMercurialGmailConnections(context, { db: database! })).toEqual([]);
  });

  test("accepts a mixed-case Google email for the retained identity", async () => {
    const input = await verified({ email: email.toUpperCase() });
    const result = await server.withAuthDeadline(undefined, deadline => server.establishGoogleSession(input, deadline));
    expect(result.session.user.id).toBe(localId);
    expect(result.session.user.email).toBe(email);
  });

  test("normalizes a mixed-case Google email when creating a corporate identity", async () => {
    const input = await verified({ subject: `${prefix}-mixed-case-google`, email: `${prefix}-mixed-case@LEPETITSAINTTHOMAS.COM` });
    const result = await server.withAuthDeadline(undefined, deadline => server.establishGoogleSession(input, deadline));
    expect(result.session.user.email).toBe(input.google.email);
    expect(await database!.account.count({ where: { userId: result.session.user.id, providerId: "google", accountId: input.google.subject } })).toBe(1);
  });

  test("the private provider accepts only the exact server-verified token and nonce", async () => {
    const { createLocalAuth } = await import("../../../../../libs/mercurial/auth/local");
    const auth = createLocalAuth(database!, { origin: "https://mercurial.example.test", secret: "synthetic-local-secret-at-least-thirty-two-characters",
      allowedDomain: "lepetitsaintthomas.com", clientId: "synthetic-client", clientSecret: "synthetic-client-secret" }, verifiedInput);
    for (const idToken of [{ token: verifiedInput.idToken, nonce: "different" }, { token: (await verified({ subject: "different" })).idToken, nonce: verifiedInput.nonce }]) {
      await expect(auth.api.signInSocial({ body: { provider: "google", idToken } })).rejects.toThrow();
    }
  });

  test("stored verification revocation and extra account methods take effect immediately", async () => {
    await database!.user.update({ where: { id: localId }, data: { emailVerified: false } });
    expect(await server.getSession(headers)).toBeNull();
    await database!.user.update({ where: { id: localId }, data: { emailVerified: true } });
    await database!.account.create({ data: { id: `${prefix}-credential`, userId: localId, providerId: "credential", accountId: localId, password: "synthetic" } });
    expect(await server.getSession(headers)).toBeNull();
    await database!.account.delete({ where: { id: `${prefix}-credential` } });
  });
});
