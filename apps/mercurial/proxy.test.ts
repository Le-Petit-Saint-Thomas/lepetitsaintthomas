import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), middleware: vi.fn() }));
vi.mock("@lpst/mercurial-auth/server", async () => ({
  getSession: mocks.session, managedAuthMiddleware: mocks.middleware,
  withAuthDeadline: (await import("../../libs/mercurial/auth/deadline")).withAuthDeadline,
}));
import { proxy } from "./proxy";

let records: Record<string, any>[];
beforeEach(() => {
  records = [];
  mocks.session.mockResolvedValue(null);
  mocks.middleware.mockResolvedValue(NextResponse.next());
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((line) => records.push(JSON.parse(line)));
});
afterEach(() => { vi.restoreAllMocks(); vi.resetAllMocks(); });

test("proxy denials have a support reference before the API route executes", async () => {
  const response = await proxy(new NextRequest("https://example.test/api/ledger?token=PRIVATE_QUERY"));
  expect(response.status).toBe(401);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body = await response.json();
  expect(body.requestId).toBe(response.headers.get("X-Request-Id"));
  expect(records).toContainEqual(expect.objectContaining({ event: "authorization.denied", route: "auth.guard", requestId: body.requestId, outcome: "denied", status: 401, durationMs: expect.any(Number) }));
  expect(JSON.stringify(records)).not.toContain("PRIVATE_QUERY");
});

test("page redirects preserve their callback without placing it in logs", async () => {
  const response = await proxy(new NextRequest("https://example.test/?view=PRIVATE_VIEW"));
  expect(response.status).toBe(307);
  expect(new URL(response.headers.get("location")!).searchParams.get("callbackURL")).toBe("/?view=PRIVATE_VIEW");
  expect(response.headers.get("X-Request-Id")).toBeTruthy();
  expect(JSON.stringify(records)).not.toContain("PRIVATE_VIEW");
});

test("authorized requests reach the route without an overriding support reference", async () => {
  mocks.session.mockResolvedValueOnce({ user: { id: "private-user" } });
  const response = await proxy(new NextRequest("https://example.test/api/ledger"));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(response.headers.has("X-Request-Id")).toBe(false);
  expect(records).toEqual([]);
});

test("session failures retain safe causal diagnostics and still fail closed", async () => {
  mocks.session.mockImplementationOnce(async (_headers, report) => {
    report(new Error("PRIVATE_PROVIDER_PAYLOAD", { cause: Object.assign(new Error("PRIVATE_DATABASE_CREDENTIAL"), { code: "P1001" }) }));
    return null;
  });
  expect((await proxy(new NextRequest("https://example.test/api/ledger"))).status).toBe(401);
  expect(records).toContainEqual(expect.objectContaining({ event: "authorization.denied", outcome: "failed", error: expect.objectContaining({ cause: expect.objectContaining({ code: "P1001" }) }) }));
  expect(JSON.stringify(records)).not.toContain("PRIVATE_");
});

test("managed OAuth exchange returns its session cookies before local authorization", async () => {
  const exchange = NextResponse.redirect("https://example.test/?view=inventory");
  exchange.headers.append("Set-Cookie", "__Secure-neon-auth.session_token=PRIVATE_SESSION; Secure; HttpOnly; Path=/");
  mocks.middleware.mockResolvedValueOnce(exchange);
  const response = await proxy(new NextRequest("https://example.test/?view=inventory&neon_auth_session_verifier=PRIVATE_VERIFIER"));
  expect(response.headers.get("location")).toBe("https://example.test/?view=inventory");
  expect(response.headers.get("set-cookie")).toContain("__Secure-neon-auth.session_token=");
  expect(response.headers.get("X-Request-Id")).toBeTruthy();
  expect(JSON.stringify(records)).not.toContain("PRIVATE_");
});

test("authorized requests retain managed session refresh cookies", async () => {
  mocks.session.mockResolvedValueOnce({ user: { id: "local-user" } });
  const refreshed = NextResponse.next();
  refreshed.headers.append("Set-Cookie", "__Secure-neon-auth.local.session_data=PRIVATE_CACHE; Secure; HttpOnly; Path=/");
  mocks.middleware.mockResolvedValueOnce(refreshed);
  const response = await proxy(new NextRequest("https://example.test/api/ledger"));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(response.headers.get("set-cookie")).toContain("__Secure-neon-auth.local.session_data=");
  expect(response.headers.has("X-Request-Id")).toBe(false);
});

test("a failed managed verifier is removed from the login callback", async () => {
  const response = await proxy(new NextRequest("https://example.test/?neon_auth_session_verifier=PRIVATE_VERIFIER"));
  const callback = new URL(response.headers.get("location")!).searchParams.get("callbackURL");
  expect(callback).toBe("/");
  expect(JSON.stringify(records)).not.toContain("PRIVATE_VERIFIER");
});
