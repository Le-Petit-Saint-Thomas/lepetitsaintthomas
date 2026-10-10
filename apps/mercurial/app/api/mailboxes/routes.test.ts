import { beforeEach, describe, expect, test, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const listMercurialGmailConnections = vi.hoisted(() => vi.fn());
const synchronizeAllMailboxesMercurial = vi.hoisted(() => vi.fn());
const synchronizeMailboxMercurial = vi.hoisted(() => vi.fn());
const disconnectGmailConnection = vi.hoisted(() => vi.fn());
const listCodexMailboxes = vi.hoisted(() => vi.fn());
const disconnectCodexMailbox = vi.hoisted(() => vi.fn());
vi.mock('@/lib/codex/public', () => ({ listCodexMailboxes }));
vi.mock('@/lib/codex/bindings', () => ({ disconnectCodexMailbox }));

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("@/lib/imports/gmail", () => ({
  listMercurialGmailConnections,
  synchronizeAllMailboxesMercurial,
  synchronizeMailboxMercurial,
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
import { GET as cron, maxDuration as cronMaxDuration } from "../cron/mailboxes/route";
import { POST as manualSync } from "./[id]/sync/route";
import { DELETE as disconnect } from "./[id]/route";

beforeEach(() => {
  listCodexMailboxes.mockReset().mockResolvedValue([]);
  disconnectCodexMailbox.mockReset().mockResolvedValue(true);
  getSession.mockReset();
  listMercurialGmailConnections.mockReset().mockResolvedValue([]);
  disconnectGmailConnection.mockReset().mockResolvedValue(true);
  synchronizeAllMailboxesMercurial.mockReset().mockResolvedValue({
    attempted: 1,
    completed: 1,
    failed: 0,
    continued: 0,
    deferred: 0,
  });
  synchronizeMailboxMercurial.mockReset().mockResolvedValue({
    connectionId: "connection-1",
    state: "done",
    processedMessages: 1,
    totalMessages: 1,
    discoveredDocuments: 1,
    importedDocuments: 1,
    duplicateDocuments: 0,
    failures: 0,
    historyExpired: false,
  });
  process.env.GMAIL_CRON_SECRET = "synthetic-cron-secret";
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
    expect(synchronizeMailboxMercurial).not.toHaveBeenCalled();
  });
  test('disconnects a server managed source locally using authenticated tenant ownership',async()=>{
    getSession.mockResolvedValue({user:{id:'user-1'}});listCodexMailboxes.mockResolvedValue([{id:'scheduled',transport:'codex-subscription'}]);
    const response=await disconnect(new Request('http://localhost:3000/api/mailboxes/scheduled',{method:'DELETE'}),{params:Promise.resolve({id:'scheduled'})});
    expect(response.status).toBe(200);expect(disconnectCodexMailbox).toHaveBeenCalledWith({userId:'user-1',establishmentId:'tenant'},'scheduled');expect(disconnectGmailConnection).not.toHaveBeenCalled();
  });
  test("automatic cron leaves response time beyond its 480-second batch", () => {
    expect(cronMaxDuration).toBeGreaterThan(510);
    expect(cronMaxDuration).toBeLessThanOrEqual(600);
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

  test("le cron exige son secret dédié et ne dépend pas d'une session navigateur", async () => {
    const unauthorized = await cron(
      new Request("http://localhost:3000/api/cron/mailboxes"),
    );
    expect(unauthorized.status).toBe(401);
    const authorized = await cron(
      new Request("http://localhost:3000/api/cron/mailboxes", {
        headers: { Authorization: "Bearer synthetic-cron-secret" },
      }),
    );
    expect(authorized.status).toBe(200);
    expect(synchronizeAllMailboxesMercurial).toHaveBeenCalledTimes(1);
  });

  test("accepte CRON_SECRET Vercel quand GMAIL_CRON_SECRET est absent", async () => {
    delete process.env.GMAIL_CRON_SECRET;
    process.env.CRON_SECRET = "vercel-platform-cron";
    const authorized = await cron(
      new Request("http://localhost:3000/api/cron/mailboxes", {
        headers: { Authorization: "Bearer vercel-platform-cron" },
      }),
    );
    expect(authorized.status).toBe(200);
  });

  test("le cron expose les échecs et les reprises dans son corps", async () => {
    process.env.GMAIL_CRON_SECRET = "synthetic-cron-secret";
    synchronizeAllMailboxesMercurial.mockResolvedValue({
      attempted: 2,
      completed: 1,
      failed: 1,
      continued: 0,
      deferred: 0,
    });
    const degraded = await cron(
      new Request("http://localhost:3000/api/cron/mailboxes", {
        headers: { Authorization: "Bearer synthetic-cron-secret" },
      }),
    );
    expect(degraded.status).toBe(200);
    expect(await degraded.json()).toMatchObject({
      ok: false,
      attempted: 2,
      completed: 1,
      failed: 1,
      continued: 0,
      deferred: 0,
    });

    synchronizeAllMailboxesMercurial.mockResolvedValue({
      attempted: 1,
      completed: 0,
      failed: 0,
      continued: 1,
      deferred: 0,
      progressed: 25,
    });
    const pending = await cron(
      new Request("http://localhost:3000/api/cron/mailboxes", {
        headers: { Authorization: "Bearer synthetic-cron-secret" },
      }),
    );
    expect(pending.status).toBe(200);
    expect(await pending.json()).toMatchObject({ ok: true, continued: 1, progressed: 25 });
  });

  test("une erreur de collecte dégrade le corps et le log sans révéler de secrets", async () => {
    const records: Array<Record<string, unknown>> = [];
    const spies = (["info", "warn", "error"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation((line) => {
        records.push(JSON.parse(line));
      }),
    );
    try {
      synchronizeAllMailboxesMercurial.mockRejectedValueOnce(
        new Error("PRIVATE_PROVIDER_PAYLOAD"),
      );
      const response = await cron(
        new Request("http://localhost:3000/api/cron/mailboxes", {
          headers: { Authorization: "Bearer synthetic-cron-secret" },
        }),
      );
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({
        error: "Synchronisation Gmail indisponible.",
      });
      expect(records).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            event: "gmail.cron",
            outcome: "failed",
            requestId: response.headers.get("X-Request-Id"),
          }),
        ]),
      );
      expect(JSON.stringify(records)).not.toContain("PRIVATE_PROVIDER_PAYLOAD");
      expect(JSON.stringify(records)).not.toContain("synthetic-cron-secret");
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }
  });

  test("l'action manuelle reste authentifiée et appelle le même service", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    const response = await manualSync(
      new Request("http://localhost:3000/api/mailboxes/connection-1/sync", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "connection-1" }) },
    );
    expect(response.status).toBe(200);
    expect(synchronizeMailboxMercurial).toHaveBeenCalledWith(
      "connection-1",
      "user-1",
      { resumeSuspended: true },
    );
  });
});
