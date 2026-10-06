import { afterEach, beforeEach, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ consume: vi.fn(), exchange: vi.fn(), profile: vi.fn(), save: vi.fn(), sync: vi.fn(), callbacks: [] as Array<() => Promise<unknown>> }));
vi.mock("@/lib/gmail/oauth", () => ({ consumeGmailOAuthState: mocks.consume, exchangeGmailAuthorizationCode: mocks.exchange }));
vi.mock("@/lib/gmail/api", () => ({ createGmailApi: () => ({ getProfile: mocks.profile }) }));
vi.mock("@/lib/gmail/connections", () => ({ saveGmailConnection: mocks.save }));
vi.mock("@/lib/imports/gmail",()=>({synchronizeMailboxMercurial:mocks.sync}));
vi.mock("next/server", () => ({ after: (work: () => Promise<unknown>) => mocks.callbacks.push(work), NextResponse: { redirect: (url: URL) => Response.redirect(url) } }));
import { GET } from "./route";
import { observe } from "@/lib/server-log";
let records: Record<string, any>[];
beforeEach(() => {
  records = []; mocks.callbacks.length = 0;
  mocks.consume.mockResolvedValue({ userId: "private-user", redirectPath: "/?view=parametres" });
  mocks.exchange.mockResolvedValue({ access_token: "PRIVATE_OAUTH_TOKEN" });
  mocks.profile.mockResolvedValue({ emailAddress: "private@example.test" });
  mocks.save.mockResolvedValue({ id: "private-connection" });
  mocks.sync.mockImplementation(() => observe("gmail.sync", {}, async () => ({ state: "done" })));
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((line) => records.push(JSON.parse(line)));
});
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); vi.unstubAllEnvs(); });

test.each(["connected", "error"])("returns Gmail consent %s to the configured public origin behind a proxy", async (result) => {
  vi.stubEnv("MERCURIAL_URL", "https://mercurial.example.test");
  if (result === "error") mocks.exchange.mockRejectedValueOnce(new Error("Consentement annulé."));
  const response = await GET(new Request("https://0.0.0.0:3000/api/mailboxes/google/callback?code=PRIVATE_CODE&state=PRIVATE_STATE", {
    headers: { "x-forwarded-host": "untrusted.example" },
  }));
  expect(response.headers.get("location")).toBe(`https://mercurial.example.test/?view=parametres&mailbox=${result}`);
});

test("OAuth logs stages without credentials and the returned after promise preserves request correlation", async () => {
  const response = await GET(new Request("https://example.test/api/mailboxes/google/callback?code=PRIVATE_CODE&state=PRIVATE_STATE"));
  expect(response.status).toBe(302);
  expect(mocks.sync).not.toHaveBeenCalled();
  const pending = mocks.callbacks[0]();
  expect(pending).toBeInstanceOf(Promise);
  await pending;
  expect(mocks.sync).toHaveBeenCalledWith("private-connection", "private-user", {resumeSuspended:true});
  expect(records.filter((r) => r.event === "gmail.callback" && r.outcome === "success").map((r) => r.stage)).toEqual(expect.arrayContaining(["oauth_state", "token_exchange", "profile", "connection"]));
  const sync = records.find((r) => r.event === "gmail.sync")!;
  expect(sync.requestId).toBe(response.headers.get("X-Request-Id"));
  expect(JSON.stringify(records)).not.toMatch(/PRIVATE_|private-user|private@example|private-connection/);
});

test("provider cause stays diagnostic while callback returns only an error marker", async () => {
  mocks.exchange.mockRejectedValueOnce(Object.assign(new Error("PRIVATE_PROVIDER_PAYLOAD"), { status: 401 }));
  const response = await GET(new Request("https://example.test/api/mailboxes/google/callback?code=PRIVATE_CODE&state=PRIVATE_STATE"));
  expect(response.headers.get("location")).toContain("mailbox=error");
  expect(mocks.callbacks).toHaveLength(0);
  expect(records).toEqual(expect.arrayContaining([expect.objectContaining({ event: "gmail.callback", outcome: "failed", stage: "token_exchange", error: expect.objectContaining({ status: 401 }) })]));
  expect(JSON.stringify(records)).not.toContain("PRIVATE_");
});
