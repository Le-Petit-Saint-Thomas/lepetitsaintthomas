import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../auth-api", () => ({ requireApiSession: async () => ({ session: { user: { id: "PRIVATE-ACTOR" } } }) }));
vi.mock("./data", async (original) => ({
  ...await original<typeof import("./data")>(),
  accessContextForUser: async () => ({ userId: "PRIVATE-ACTOR", establishmentId: "PRIVATE-TENANT" }),
}));

import { authenticatedMercurial, MercurialHttpError } from "./http";

const output: string[] = [];
beforeEach(() => {
  output.length = 0;
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((line: string) => { output.push(line); });
});
afterEach(() => vi.restoreAllMocks());

describe("authenticated Mercurial request diagnostics", () => {
  it.each([200, 409, 422, 500])("correlates status %i with safe operator logs and a support reference", async (status) => {
    const response = await authenticatedMercurial(new Request("https://stock.example/api/mercurial/inventories/PRIVATE-ID?secret=PRIVATE-QUERY"), async () => {
      if (status === 500) throw new Error("PRIVATE-PROVIDER-BODY");
      if (status >= 400) throw new MercurialHttpError(status, "Synthetic safe error");
      return Response.json({ ok: true });
    });
    expect(response.status).toBe(status);
    const id = response.headers.get("X-Request-Id");
    expect(id).toMatch(/^[a-f0-9-]{36}$/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const records = output.map((line) => JSON.parse(line));
    expect(records).toContainEqual(expect.objectContaining({ event: "http.request", requestId: id, status, route: "mercurial.api" }));
    expect(records.every((record) => record.requestId === id)).toBe(true);
    expect(output.join("\n")).not.toContain("PRIVATE");
    if (status >= 400) expect((await response.json()).requestId).toBe(id);
  });

  it("isolates support references between concurrent requests", async () => {
    const responses = await Promise.all([0, 1].map(async () => authenticatedMercurial(new Request("https://stock.example/api/mercurial/inventories"), async () => {
      await Promise.resolve();
      return Response.json({ ok: true });
    })));
    expect(new Set(responses.map((response) => response.headers.get("X-Request-Id"))).size).toBe(2);
  });
});
