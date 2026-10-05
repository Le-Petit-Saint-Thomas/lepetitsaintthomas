import { beforeEach, describe, expect, test, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const listMercurialGmailConnections = vi.hoisted(() => vi.fn());
const synchronizeAllMailboxesMercurial = vi.hoisted(() => vi.fn());
const synchronizeMailboxMercurial = vi.hoisted(() => vi.fn());
const matchEstablishmentLedger = vi.hoisted(() => vi.fn());
const matchConnectedMailboxLedgers = vi.hoisted(() => vi.fn());

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("@/lib/imports/gmail", () => ({
  listMercurialGmailConnections,
  synchronizeAllMailboxesMercurial,
  synchronizeMailboxMercurial,
}));
vi.mock("@/lib/auto-match", () => ({
  matchEstablishmentLedger,
  matchConnectedMailboxLedgers,
}));
vi.mock("@/lib/ai/typesafe", () => ({ matchProductWithTypeSafe: vi.fn() }));

vi.mock("@/lib/mercurial/data", async (original) => ({
  ...(await original<typeof import("@/lib/mercurial/data")>()),
  accessContextForUser: async (userId: string) => ({
    userId,
    establishmentId: "tenant",
  }),
}));

import { GET as getConnections } from "./route";
import { GET as cron } from "../cron/mailboxes/route";
import { POST as manualSync } from "./[id]/sync/route";

beforeEach(() => {
  getSession.mockReset();
  listMercurialGmailConnections.mockReset().mockResolvedValue([]);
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
  matchEstablishmentLedger.mockReset().mockResolvedValue({
    processed: 0,
    matched: 0,
    created: 0,
    confirmed: 0,
    remaining: 0,
  });
  matchConnectedMailboxLedgers
    .mockReset()
    .mockResolvedValue({ users: 0, summaries: [] });
  process.env.GMAIL_CRON_SECRET = "synthetic-cron-secret";
  process.env.GOOGLE_CLIENT_ID = "synthetic-client";
  process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
});

describe("APIs Gmail", () => {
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
    });
    const pending = await cron(
      new Request("http://localhost:3000/api/cron/mailboxes", {
        headers: { Authorization: "Bearer synthetic-cron-secret" },
      }),
    );
    expect(pending.status).toBe(200);
    expect(await pending.json()).toMatchObject({ ok: true, continued: 1 });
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
    expect(matchEstablishmentLedger).not.toHaveBeenCalled();
    expect(matchConnectedMailboxLedgers).not.toHaveBeenCalled();
  });
});
