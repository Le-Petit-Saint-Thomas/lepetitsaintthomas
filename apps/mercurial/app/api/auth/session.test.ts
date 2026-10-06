import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { GOOGLE_SESSION_PROOF_COOKIE, issueGoogleSessionProof } from "../../../../../libs/mercurial/auth/google-proof";
const mocks = vi.hoisted(() => ({ getSession: vi.fn(), signIn: vi.fn(), signOut: vi.fn(), accounts: vi.fn(), configs: [] as any[] }));
vi.mock("../../../../../libs/mercurial/auth/node_modules/server-only/index.js", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => { throw new Error("No implicit request context"); } }));
vi.mock("@lpst/mercurial-database", () => ({ database: { account: { findMany: mocks.accounts } } }));
vi.mock("../../../../../libs/mercurial/auth/local", () => ({ createLocalAuth: (_database: unknown, config: unknown, verified: unknown) => {
  mocks.configs.push({ config, verified });
  return { api: { getSession: mocks.getSession, signInSocial: mocks.signIn, signOut: mocks.signOut } };
} }));
let server: typeof import("../../../../../libs/mercurial/auth/server");
const origin = "https://mercurial.example.test";
const proofConfig = { secret: "synthetic-local-cookie-secret-at-least-thirty-two-characters", origin, issuer: `${origin}/api/auth` };
const current = () => ({ user: { id: "retained-user", name: "Retained user", email: "employe@lepetitsaintthomas.com", emailVerified: true,
  image: null, createdAt: new Date("2026-01-01"), updatedAt: new Date("2026-01-01") },
  session: { id: "fresh-session", token: "synthetic-fresh-token", userId: "retained-user", expiresAt: new Date("2035-01-01"),
    createdAt: new Date(), updatedAt: new Date(), ipAddress: null, userAgent: null } });
const verified = { idToken: "synthetic-verified-token", nonce: "synthetic-browser-nonce", google: { subject: "google-subject", email: "employe@lepetitsaintthomas.com" }, returnTo: "/" };
function provenHeaders(session = current()) {
  const proof = issueGoogleSessionProof({ userId: session.user.id, sessionId: session.session.id, sessionToken: session.session.token,
    googleSubject: verified.google.subject, email: session.user.email, expiresAt: session.session.expiresAt }, proofConfig);
  return new Headers({ cookie: `__Secure-better-auth.session_token=synthetic-signed-cookie; ${GOOGLE_SESSION_PROOF_COOKIE}=${proof}` });
}
const establish = () => server.withAuthDeadline(undefined, deadline => server.establishGoogleSession(verified, deadline));
beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", proofConfig.secret); vi.stubEnv("MERCURIAL_URL", origin);
  vi.stubEnv("GOOGLE_CLIENT_ID", "synthetic-client"); vi.stubEnv("GOOGLE_CLIENT_SECRET", "synthetic-client-secret");
  vi.stubEnv("AUTH_ALLOWED_DOMAIN", "lepetitsaintthomas.com");
  server = await import("../../../../../libs/mercurial/auth/server");
});
beforeEach(() => {
  mocks.getSession.mockResolvedValue(current());
  mocks.accounts.mockResolvedValue([{ providerId: "google", accountId: verified.google.subject }]);
  mocks.signIn.mockResolvedValue({ response: { redirect: false, token: current().session.token, user: current().user },
    headers: new Headers({ "Set-Cookie": "__Secure-better-auth.session_token=synthetic-signed-cookie; Secure; HttpOnly; Path=/; SameSite=Lax" }) });
  mocks.signOut.mockResolvedValue(Response.json({ success: true }, { headers: { "Set-Cookie": "__Secure-better-auth.session_token=; Secure; HttpOnly; Path=/; Max-Age=0" } }));
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Unexpected external auth request"); }));
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
afterAll(() => vi.unstubAllEnvs());
describe("local session broker boundaries (adapter qualified separately in PostgreSQL)", () => {
  test("anonymous, proofless legacy and Neon OTP sessions perform no database or network work", async () => {
    for (const cookie of ["", "__Secure-better-auth.session_token=legacy", "__Secure-neon-auth.session_token=otp"]) expect(await server.getSession(new Headers({ cookie }))).toBeNull();
    expect(mocks.getSession).not.toHaveBeenCalled(); expect(mocks.accounts).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });
  test("returns the retained local identity using current session and account evidence", async () => {
    expect((await server.getSession(provenHeaders()))?.user.id).toBe("retained-user");
    expect(mocks.getSession).toHaveBeenCalledWith({ headers: expect.any(Headers), query: { disableCookieCache: true, disableRefresh: true } });
    expect(fetch).not.toHaveBeenCalled();
  });
  test.each(["session", "token", "user", "email", "subject", "expiry", "unverified", "domain"])("rejects changed fresh evidence: %s", async kind => {
    const session = current();
    if (kind === "session") session.session.id = "other-session";
    if (kind === "token") session.session.token = "other-token";
    if (kind === "user") session.session.userId = "other-user";
    if (kind === "email") session.user.email = "other@lepetitsaintthomas.com";
    if (kind === "subject") mocks.accounts.mockResolvedValue([{ providerId: "google", accountId: "other-subject" }]);
    if (kind === "expiry") session.session.expiresAt = new Date(0);
    if (kind === "unverified") session.user.emailVerified = false;
    if (kind === "domain") session.user.email = "employe@example.test";
    mocks.getSession.mockResolvedValue(session); expect(await server.getSession(provenHeaders())).toBeNull();
  });
  test.each([[], [{ providerId: "credential", accountId: "password" }], [{ providerId: "google", accountId: "google-subject" }, { providerId: "credential", accountId: "password" }]].map(accounts => ({ accounts })))("requires a sole Google account %j", async ({ accounts }) => {
    mocks.accounts.mockResolvedValue(accounts); expect(await server.getSession(provenHeaders())).toBeNull();
  });
  test("duplicate primary cookies or forged proof cannot authorize", async () => {
    const duplicate = provenHeaders(); duplicate.set("cookie", `${duplicate.get("cookie")}; __Secure-better-auth.session_token=other`);
    expect(await server.getSession(duplicate)).toBeNull();
    expect(await server.getSession(new Headers({ cookie: "__Secure-better-auth.session_token=legacy; __Host-mercurial.google_session=forged" }))).toBeNull();
  });
  test("database failures are reported to the safe caller and close access", async () => {
    const failure = new Error("PRIVATE_DATABASE_DETAIL"); mocks.getSession.mockRejectedValueOnce(failure); const report = vi.fn();
    expect(await server.getSession(provenHeaders(), report)).toBeNull(); expect(report).toHaveBeenCalledWith(failure);
  });
  test("publishes the session cookie and proof only after exact identity checks", async () => {
    const result = await establish(); expect(result.session.user.id).toBe("retained-user"); expect(result.cookies).toHaveLength(2);
    expect(result.cookies[1]).toContain("__Host-mercurial.google_session=gsp1.");
    expect(mocks.signIn).toHaveBeenCalledWith({ body: { provider: "google", idToken: { token: verified.idToken, nonce: verified.nonce } }, returnHeaders: true });
    expect(mocks.getSession.mock.calls[0][0].headers.get("cookie")).toBe("__Secure-better-auth.session_token=synthetic-signed-cookie");
    expect(mocks.configs.at(-1).verified).toBe(verified);
    expect((await server.getSession(new Headers({ cookie: result.cookies.map(cookie => cookie.split(";", 1)[0]).join("; ") })))?.user.id).toBe("retained-user");
  });
  test.each(["token", "user", "subject", "email", "cookie", "redirect"])("never publishes cookies when sign-in evidence differs: %s", async kind => {
    if (kind === "token" || kind === "user") { const session = current(); if (kind === "token") session.session.token = "different"; else { session.user.id = "different"; session.session.userId = "different"; } mocks.getSession.mockResolvedValue(session); }
    if (kind === "subject") mocks.accounts.mockResolvedValue([{ providerId: "google", accountId: "different" }]);
    if (kind === "email") { const session = current(); session.user.email = "different@lepetitsaintthomas.com"; mocks.getSession.mockResolvedValue(session); }
    if (kind === "cookie" || kind === "redirect") mocks.signIn.mockResolvedValue({ response: { redirect: kind === "redirect", token: current().session.token, user: current().user }, headers: new Headers() });
    await expect(establish()).rejects.toThrow();
  });
  test("client cancellation prevents session creation", async () => {
    const controller = new AbortController(); controller.abort(new Error("PRIVATE_ABORT_REASON"));
    await expect(server.withAuthDeadline(new Request(origin, { signal: controller.signal }), deadline => server.establishGoogleSession(verified, deadline))).rejects.toMatchObject({ name: "AbortError" });
    expect(mocks.signIn).not.toHaveBeenCalled();
  });
  test("a late database result never resumes authorization after five seconds", async () => {
    vi.useFakeTimers(); let release!: (value: ReturnType<typeof current>) => void;
    mocks.getSession.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const pending = server.getSession(provenHeaders()); await vi.advanceTimersByTimeAsync(5001);
    expect(await pending).toBeNull(); release(current()); await vi.advanceTimersByTimeAsync(0); expect(mocks.accounts).not.toHaveBeenCalled();
  });
  test("sign-out ignores an unbounded body and returns local cookie deletion", async () => {
    let cancelled = false;
    const request = new Request(`${origin}/api/auth/sign-out`, { method: "POST", headers: { origin }, body: new ReadableStream({ cancel() { cancelled = true; } }), duplex: "half" } as RequestInit);
    const result = await server.localAuthHandler(request, ["sign-out"]);
    expect(await result.json()).toEqual({ success: true }); expect(result.headers.get("Set-Cookie")).toContain("__Secure-better-auth.session_token=;"); expect(cancelled).toBe(true);
  });
});
