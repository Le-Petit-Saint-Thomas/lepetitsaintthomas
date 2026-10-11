import { beforeEach, describe, expect, test, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const listMercurialGmailConnections = vi.hoisted(() => vi.fn());
const disconnectGmailConnection = vi.hoisted(() => vi.fn());
const listCodexMailboxes = vi.hoisted(() => vi.fn());
const disconnectCodexMailbox = vi.hoisted(() => vi.fn());
vi.mock('@/lib/codex/public', () => ({ listCodexMailboxes }));
vi.mock('@/lib/codex/bindings', () => ({ disconnectCodexMailbox }));

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("@/lib/imports/gmail", () => ({
  listMercurialGmailConnections,
}));
vi.mock("@/lib/gmail/connections", () => ({ disconnectGmailConnection }));
vi.mock("@/lib/mercurial/data", async (original) => ({
  ...(await original<typeof import("@/lib/mercurial/data")>()),
  accessContextForUser: async (userId: string) => ({
    userId,
    establishmentId: "tenant",
  }),
}));

import { GET as getConnections } from "./route";
import { POST as manualSync } from "./[id]/sync/route";
import { DELETE as disconnect } from "./[id]/route";

beforeEach(() => {
  listCodexMailboxes.mockReset().mockResolvedValue([]);
  disconnectCodexMailbox.mockReset().mockResolvedValue(true);
  getSession.mockReset();
  listMercurialGmailConnections.mockReset().mockResolvedValue([]);
  disconnectGmailConnection.mockReset().mockResolvedValue(true);
  process.env.GOOGLE_CLIENT_ID = "synthetic-client";
  process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
});

describe("APIs Gmail", () => {
  test('lists both source transports and defers a server managed sync without an API call',async()=>{
    getSession.mockResolvedValue({user:{id:'user-1'}});
    const connection={id:'scheduled',emailAddress:'admin@lepetitsaintthomas.com',transport:'codex-subscription',scheduleManaged:true,status:'connected',progress:{processedMessages:1,totalMessages:2}};
    listCodexMailboxes.mockResolvedValue([connection]);listMercurialGmailConnections.mockResolvedValue([{id:'legacy'}]);
    const listed=await getConnections(new Request('http://localhost:3000/api/mailboxes'));
    expect(await listed.json()).toEqual({connections:[{id:'legacy'},connection]});
    const response=await manualSync(new Request('http://localhost:3000/api/mailboxes/scheduled/sync',{method:'POST'}),{params:Promise.resolve({id:'scheduled'})});
    expect(response.status).toBe(202);expect(await response.json()).toMatchObject({summary:{state:'deferred'}});
  });
  test('disconnects a server managed source locally using authenticated tenant ownership',async()=>{
    getSession.mockResolvedValue({user:{id:'user-1'}});listCodexMailboxes.mockResolvedValue([{id:'scheduled',transport:'codex-subscription'}]);
    const response=await disconnect(new Request('http://localhost:3000/api/mailboxes/scheduled',{method:'DELETE'}),{params:Promise.resolve({id:'scheduled'})});
    expect(response.status).toBe(200);expect(disconnectCodexMailbox).toHaveBeenCalledWith({userId:'user-1',establishmentId:'tenant'},'scheduled');expect(disconnectGmailConnection).not.toHaveBeenCalled();
  });
  test("disconnect uses tenant-scoped ownership and the current progress projection", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    const response = await disconnect(new Request("http://localhost:3000/api/mailboxes/connection-1", { method: "DELETE" }),
      { params: Promise.resolve({ id: "connection-1" }) });
    expect(response.status).toBe(200);
    expect(disconnectGmailConnection).toHaveBeenCalledWith({ userId: "user-1", establishmentId: "tenant" }, "connection-1");
    expect(listMercurialGmailConnections).toHaveBeenCalledWith({ userId: "user-1", establishmentId: "tenant" });
    expect(await response.json()).toEqual({ connections: [] });
  });

  test("disconnect denies an untrusted mutation origin before revocation", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    const response = await disconnect(new Request("http://localhost:3000/api/mailboxes/connection-1", {
      method: "DELETE", headers: { origin: "https://untrusted.example.test" },
    }), { params: Promise.resolve({ id: "connection-1" }) });
    expect(response.status).toBe(403);
    expect(disconnectGmailConnection).not.toHaveBeenCalled();
  });

  test("disconnect keeps an unknown or foreign mailbox private", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    disconnectGmailConnection.mockResolvedValue(false);
    const response = await disconnect(new Request("http://localhost:3000/api/mailboxes/unknown", { method: "DELETE" }),
      { params: Promise.resolve({ id: "unknown" }) });
    expect(response.status).toBe(404);
    expect(listMercurialGmailConnections).not.toHaveBeenCalled();
  });
  test("refuse l'état des boîtes sans session", async () => {
    getSession.mockResolvedValue(null);
    const response = await getConnections(
      new Request("http://localhost:3000/api/mailboxes"),
    );
    expect(response.status).toBe(401);
    expect(listMercurialGmailConnections).not.toHaveBeenCalled();
  });

  test("expose l'état des boîtes", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    const response = await getConnections(
      new Request("http://localhost:3000/api/mailboxes"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ connections: [] });
  });

  test("legacy mailbox sync is inactive and an unknown mailbox remains private", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    listMercurialGmailConnections.mockResolvedValue([{ id: "connection-1" }]);
    const response = await manualSync(new Request("http://localhost:3000/api/mailboxes/connection-1/sync", { method: "POST" }), { params: Promise.resolve({ id: "connection-1" }) });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "schedule_managed" });
    const missing = await manualSync(new Request("http://localhost:3000/api/mailboxes/unknown/sync", { method: "POST" }), { params: Promise.resolve({ id: "unknown" }) });
    expect(missing.status).toBe(404);
  });
});
