import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), requests: [] as string[] }));
vi.mock("@lpst/mercurial-auth/server", () => ({
  getSession: mocks.session,
  managedAuthHandler: async (request: Request) => {
      mocks.requests.push(request.url);
      if (request.method === "GET") return Response.json({ upstream: true });
      if (new URL(request.url).pathname.endsWith("/sign-out")) {
        const headers = new Headers();
        headers.append("Set-Cookie", "__Secure-neon-auth.session_token=; Secure; HttpOnly; Path=/; Max-Age=0");
        headers.append("Set-Cookie", "__Secure-neon-auth.local.session_data=; Secure; HttpOnly; Path=/; Max-Age=0");
        return Response.json({ success: true }, { headers });
      }
      return Response.json({ accepted: (await request.json()).provider });
  },
}));

import { GET, POST } from "./[...path]/route";

function request(path: string, body?: unknown) {
  const input = new NextRequest(`https://mercurial.example.test/api/auth/${path}`, body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return { input, context: { params: Promise.resolve({ path: path.split("/") }) } };
}

let logs: string[];
beforeEach(() => {
  logs = [];
  mocks.requests.length = 0;
  mocks.session.mockResolvedValue(null);
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((line) => logs.push(String(line)));
});
afterEach(() => { vi.restoreAllMocks(); });

describe("proxy Neon Auth limité au parcours Google", () => {
  test("la santé locale ne dépend pas de Neon et retourne 200", async () => {
    const { input, context } = request("ok");
    const result = await GET(input, context);
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ ok: true });
    expect(mocks.requests).toEqual([]);
  });

  test.each(["sign-in/email", "sign-up/email", "sign-in/anonymous", "sign-in/email-otp", "link-social", "unlink-account", "delete-user", "update-user", "change-password"])("refuse %s sans transmettre de credentials", async (path) => {
    const { input, context } = request(path, { email: "PRIVATE_EMAIL", password: "PRIVATE_PASSWORD" });
    const result = await POST(input, context);
    expect(result.status).toBe(403);
    expect(result.headers.get("X-Request-Id")).toBeTruthy();
    expect(mocks.requests).toEqual([]);
    expect(logs.join("\n")).not.toContain("PRIVATE_");
  });

  test("ne transmet que le fournisseur Google", async () => {
    const allowed = request("sign-in/social", { provider: "google", callbackURL: "/" });
    expect(await (await POST(allowed.input, allowed.context)).json()).toEqual({ accepted: "google" });
    const refused = request("sign-in/social", { provider: "github", callbackURL: "/" });
    expect((await POST(refused.input, refused.context)).status).toBe(403);
    expect(mocks.requests).toHaveLength(1);
  });

  test.each(["https://outside.example.test/", "//outside.example.test/", "/\\outside.example.test/"])("refuse un callback Google externe: %s", async (callbackURL) => {
    const { input, context } = request("sign-in/social", { provider: "google", callbackURL });
    expect((await POST(input, context)).status).toBe(403);
    expect(mocks.requests).toEqual([]);
  });

  test("le client reçoit l’identité locale autorisée et jamais l’identité distante brute", async () => {
    mocks.session.mockResolvedValueOnce({ user: { id: "local-user" }, session: { userId: "local-user" } });
    const { input, context } = request("get-session");
    const result = await GET(input, context);
    expect(await result.json()).toEqual({ user: { id: "local-user" }, session: { userId: "local-user" } });
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.requests).toEqual([]);
  });

  test("une session non autorisée reste anonyme pour le client", async () => {
    const { input, context } = request("get-session");
    expect(await (await GET(input, context)).json()).toBeNull();
    expect(mocks.requests).toEqual([]);
  });

  test("la déconnexion conserve toutes les suppressions de cookies du SDK", async () => {
    const { input, context } = request("sign-out", {});
    const result = await POST(input, context);
    expect(result.status).toBe(200);
    expect(result.headers.getSetCookie()).toEqual(expect.arrayContaining([
      expect.stringContaining("__Secure-neon-auth.session_token=;"),
      expect.stringContaining("__Secure-neon-auth.local.session_data=;"),
    ]));
  });
});
