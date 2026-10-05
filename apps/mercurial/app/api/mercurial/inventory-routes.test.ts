import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ requireApiSession: vi.fn() }));
vi.mock("@/lib/auth-api", () => auth);
vi.mock("@lpst/mercurial-database", async () => {
  const { createDatabase } = await import(
    "../../../../../libs/mercurial/database/client"
  );
  return {
    database: process.env.MERCURIAL_TEST_DATABASE_URL
      ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL)
      : undefined,
  };
});
import { database as db } from "@lpst/mercurial-database";
import { GET as mercuriale } from "./mercuriale/route";
import { GET as history } from "./mercuriale/history/route";
import { GET as list, POST as create } from "./inventories/route";
import { GET as get, PATCH as patch } from "./inventories/[id]/route";
import { POST as exportDraft } from "./inventories/[id]/exports/route";
import { GET as download } from "./exports/[id]/route";
const suite = process.env.MERCURIAL_TEST_DATABASE_URL ? describe : describe.skip;
const userId = randomUUID(),
  establishmentId = randomUUID();
const request = (path: string, method = "GET", body?: unknown) =>
  new Request(`https://stock.example/api/mercurial/${path}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
suite(
  "inventory HTTP routes with real database and authenticated session",
  () => {
    beforeAll(async () => {
      await db.user.create({
        data: {
          id: userId,
          name: "Synthetic",
          email: `${userId}@example.test`,
        },
      });
      await db.establishment.create({
        data: { id: establishmentId, name: "Synthetic" },
      });
      await db.establishmentMember.create({
        data: { id: randomUUID(), userId, establishmentId },
      });
      auth.requireApiSession.mockResolvedValue({
        session: { user: { id: userId } },
      });
    });
    afterAll(async () => {
      await db.$disconnect();
    });
    it("creates and lists session-scoped drafts, reads mercuriale/history and rejects identity injection", async () => {
      const response = await create(
        request("inventories", "POST", { date: "2026-09-28" }),
      );
      expect(response.status).toBe(201);
      const inventory = await response.json();
      expect(
        await (
          await get(
            request(`inventories/${inventory.id}`),
            params(inventory.id),
          )
        ).json(),
      ).toEqual(inventory);
      expect(await (await list(request("inventories"))).json()).toMatchObject({
        inventories: [{ id: inventory.id }],
      });
      expect(
        await (await mercuriale(request("mercuriale?date=2026-09-28"))).json(),
      ).toEqual({ rows: [] });
      expect(
        await (
          await history(request("mercuriale/history?variantKey=coffee"))
        ).json(),
      ).toEqual({ rows: [] });
      expect(
        (
          await create(
            request("inventories", "POST", {
              date: "2026-09-28",
              establishmentId: "foreign",
            }),
          )
        ).status,
      ).toBe(400);
      expect(
        (await mercuriale(request("mercuriale?date=invalid"))).status,
      ).toBe(400);
      expect(
        (await get(request("inventories/missing"), params("missing"))).status,
      ).toBe(404);
    });
    it("returns actionable 422 lineIds and 409 revision conflicts, exports and downloads private XLSX", async () => {
      let inventory = await (
        await create(request("inventories", "POST", { date: "2000-01-01" }))
      ).json();
      const payload = {
        inventoryId: inventory.id,
        expectedRevision: 0,
        operation: "add-manual",
        line: {
          description: "Coffee",
          unit: "kg",
          unitPrice: "24.42",
          quantity: null,
        },
      };
      const response = await patch(
        request(`inventories/${inventory.id}`, "PATCH", payload),
        params(inventory.id),
      );
      expect(response.status).toBe(200);
      inventory = await response.json();
      const incomplete = await exportDraft(
        request(`inventories/${inventory.id}/exports`, "POST", { revision: 1 }),
        params(inventory.id),
      );
      expect(incomplete.status).toBe(422);
      expect(await incomplete.json()).toMatchObject({
        lineIds: [inventory.lines[0].id],
      });
      expect(
        (
          await patch(
            request(`inventories/${inventory.id}`, "PATCH", payload),
            params(inventory.id),
          )
        ).status,
      ).toBe(409);
      expect(
        (
          await patch(
            request("inventories/other", "PATCH", {
              ...payload,
              expectedRevision: 1,
            }),
            params("other"),
          )
        ).status,
      ).toBe(400);
      const update = {
        inventoryId: inventory.id,
        expectedRevision: 1,
        operation: "update",
        lineId: inventory.lines[0].id,
        changes: { quantity: "8" },
      };
      expect(
        (
          await patch(
            request(`inventories/${inventory.id}`, "PATCH", update),
            params(inventory.id),
          )
        ).status,
      ).toBe(200);
      const exported = await exportDraft(
        request(`inventories/${inventory.id}/exports`, "POST", { revision: 2 }),
        params(inventory.id),
      );
      expect(exported.status).toBe(201);
      const snapshot = await exported.json();
      expect(snapshot.total).toBe("195.36");
      const file = await download(
        request(`exports/${snapshot.id}`),
        params(snapshot.id),
      );
      expect(file.status).toBe(200);
      expect(file.headers.get("content-type")).toContain("spreadsheetml");
      expect(file.headers.get("cache-control")).toBe("private, no-store");
      expect(file.headers.get("content-disposition")).toContain("attachment;");
      expect(new Uint8Array(await file.arrayBuffer()).slice(0, 2)).toEqual(
        new Uint8Array([80, 75]),
      );
    });
    it("denies unauthenticated requests and foreign mutation origins before writing", async () => {
      const count = await db.mercurialInventory.count({ where: { establishmentId } });
      const denied = await create(
        new Request("https://stock.example/api/mercurial/inventories", {
          method: "POST",
          headers: { origin: "https://foreign.example" },
          body: JSON.stringify({ date: "2026-09-28" }),
        }),
      );
      expect(denied.status).toBe(403);
      auth.requireApiSession.mockResolvedValueOnce({
        response: Response.json({ error: "unauthorized" }, { status: 401 }),
      });
      expect((await list(request("inventories"))).status).toBe(401);
      expect(await db.mercurialInventory.count({ where: { establishmentId } })).toBe(
        count,
      );
    });
  },
);
