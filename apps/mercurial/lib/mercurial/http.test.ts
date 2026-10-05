import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), context: vi.fn(), log: vi.fn() }));
vi.mock("../auth-api", () => ({ requireApiSession: mocks.auth }));
vi.mock("../server-log", async (original) => ({ ...await original<typeof import("../server-log")>(), logEvent: mocks.log }));
vi.mock("./data", async (original) => ({
  ...await original<typeof import("./data")>(),
  accessContextForUser: mocks.context,
}));

import { z } from "zod";
import { MercurialAccessError, MercurialConflictError } from "./data";
import { authenticatedMercurial, MercurialHttpError } from "./http";

const context = { userId: "session-user", establishmentId: "session-establishment" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ session: { user: { id: context.userId } } });
  mocks.context.mockResolvedValue(context);
});

describe("Mercurial authenticated HTTP boundary", () => {
  it("denies unauthenticated access before resolving or querying business data", async () => {
    mocks.auth.mockResolvedValue({ response: Response.json({ error: "Authentification requise." }, { status: 401 }) });
    const handler = vi.fn();
    const result = await authenticatedMercurial(new Request("https://stock.example/api/mercurial/inventories"), handler);
    expect(result.status).toBe(401);
    expect(mocks.context).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("resolves tenant identity from the session regardless of client parameters", async () => {
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const result = await authenticatedMercurial(new Request("https://stock.example/api/mercurial/inventories?userId=other&establishmentId=other"), handler);
    expect(result.status).toBe(200);
    expect(mocks.context).toHaveBeenCalledExactlyOnceWith("session-user");
    expect(handler).toHaveBeenCalledExactlyOnceWith(context);
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("rejects a foreign origin before invoking a mutation", async () => {
    const handler = vi.fn();
    const result = await authenticatedMercurial(new Request("https://stock.example/api/mercurial/inventories", {
      method: "POST", headers: { origin: "https://untrusted.example" },
    }), handler);
    expect(result.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
    expect(mocks.context).not.toHaveBeenCalled();
  });

  it.each([
    [new MercurialAccessError(), 403, "access_denied"],
    [new MercurialConflictError(), 409, "revision_conflict"],
    [new MercurialHttpError(422, "Des lignes restent à compléter.", "incomplete_inventory", ["line-2"]), 422, "incomplete_inventory"],
  ])("returns actionable safe business errors", async (error, status, code) => {
    const response = await authenticatedMercurial(new Request("https://stock.example/api/mercurial/inventories"), async () => { throw error; });
    const body = await response.json();
    expect(response.status).toBe(status);
    expect(body.code).toBe(code);
    if (status === 422) expect(body.lineIds).toEqual(["line-2"]);
  });

  it("rejects invalid request data without echoing its content", async () => {
    const response = await authenticatedMercurial(new Request("https://stock.example/api/mercurial/inventories"), async () => {
      z.strictObject({ date: z.iso.date() }).parse({ date: "PRIVATE-INPUT" });
      return Response.json({});
    });
    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain("PRIVATE-INPUT");
  });

  it("does not expose internal error details", async () => {
    const response = await authenticatedMercurial(new Request("https://stock.example/api/mercurial/inventories"), async () => {
      throw new Error("provider credential or storage locator PRIVATE");
    });
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("PRIVATE");
    expect(mocks.log).toHaveBeenCalled();
  });
});
