import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

type Row = Record<string, unknown>;

function matches(row: Row, where: Row): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key === "OR") return (value as Row[]).some((candidate) => matches(row, candidate));
    if (key === "AND") return (value as Row[]).every((candidate) => matches(row, candidate));
    if (value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date)) {
      const filter = value as Row;
      let ok = true;
      if ("not" in filter) ok = ok && row[key] !== filter.not;
      if ("notIn" in filter) ok = ok && !(filter.notIn as unknown[]).includes(row[key]);
      if ("in" in filter) ok = ok && (filter.in as unknown[]).includes(row[key]);
      if ("lt" in filter) ok = ok && Number(row[key]) < Number(filter.lt);
      if ("gt" in filter) ok = ok && Number(row[key]) > Number(filter.gt);
      return ok;
    }
    return row[key] === value;
  });
}

/**
 * Minimal in-memory stand-in for the Prisma models the sync touches. It applies
 * writes the way the real adapter would, so a regression test can follow a page
 * token, a durable queue and a cursor across several `synchronizeMailbox` runs.
 */
function memoryDatabase() {
  let sequence = 1000;
  const connection: Row = {
    id: "connection-1",
    userId: "user-1",
    emailAddress: "worker@lepetitsaintthomas.com",
    googleAccountId: "worker@lepetitsaintthomas.com",
    encryptedAccessToken: "",
    encryptedRefreshToken: null,
    accessTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
    scope: "https://www.googleapis.com/auth/gmail.readonly",
    historyId: "41" as string | null,
    initialSyncPageToken: null,
    initialSyncComplete: false,
    catchUpHistoryId: null,
    historyPageToken: null,
    historyMonths: 12,
    historyAfter: null,
    historyBefore: null,
    status: "connected",
    syncState: "idle",
    syncLeaseId: null,
    syncLeaseUntil: null,
    syncProcessedMessages: 0,
    syncTotalMessages: 0,
    syncDiscoveredDocuments: 0,
    syncImportedDocuments: 0,
    syncDuplicateDocuments: 0,
    syncFailureCount: 0,
    lastSuccessfulSyncAt: null,
    lastAttemptedSyncAt: null,
    lastError: null,
  };
  const connections = [connection];
  const messages: Row[] = [];
  const attachments: Row[] = [];
  const connectionUpdates: Row[] = [];

  const nextId = (prefix: string): string => `${prefix}-${(sequence += 1)}`;
  const orderedMessages = (where: Row, take?: number): Row[] => {
    const found = messages.filter((row) => matches(row, where)).sort((left, right) => Number(left.updatedAt ?? left.createdAt) - Number(right.updatedAt ?? right.createdAt) || Number(left.createdAt) - Number(right.createdAt));
    return take === undefined ? found : found.slice(0, take);
  };

  const database = {
    gmailConnection: {
      findMany: vi.fn(async (): Promise<Row[]> => connections.filter((row) => row.status === "connected").map((row) => ({ id: row.id }))),
      findFirst: vi.fn(async (args: Row): Promise<Row | null> => {
        const row = connections.find((candidate) => matches(candidate, args.where as Row));
        return row ? { ...row } : null;
      }),
      findUnique: vi.fn(async (args: Row): Promise<Row | null> => {
        const where = args.where as Row;
        const composite = where.userId_googleAccountId as Row | undefined;
        const row = composite
          ? connections.find((candidate) => candidate.userId === composite.userId && candidate.googleAccountId === composite.googleAccountId)
          : connections.find((candidate) => matches(candidate, where));
        return row ? { ...row } : null;
      }),
      updateMany: vi.fn(async (args: Row) => {
        const where = args.where as Row;
        const data = args.data as Row;
        const rows = connections.filter((candidate) => matches(candidate, where));
        for (const row of rows) {
          for (const [key, value] of Object.entries(data)) {
            row[key] = typeof value === "object" && value && "increment" in (value as Row) ? Number(row[key] ?? 0) + Number((value as Row).increment) : value;
          }
        }
        connectionUpdates.push({ ...data });
        return { count: rows.length };
      }),
      update: vi.fn(async (args: Row) => {
        const row = connections.find((candidate) => matches(candidate, args.where as Row)) ?? connection;
        Object.assign(row, args.data as Row);
        return { ...row };
      }),
      upsert: vi.fn(async (args: Row) => {
        const where = args.where as Row;
        const composite = where.userId_googleAccountId as Row | undefined;
        const row = composite
          ? connections.find((candidate) => candidate.userId === composite.userId && candidate.googleAccountId === composite.googleAccountId)
          : connections.find((candidate) => matches(candidate, where));
        if (row) {
          Object.assign(row, args.update as Row);
          return { ...row };
        }
        const created = { ...(args.create as Row) };
        connections.push(created);
        return { ...created };
      }),
    },
    gmailMessage: {
      findUnique: vi.fn(async (args: Row): Promise<Row | null> => {
        const where = args.where as Row;
        const key = where.connectionId_gmailMessageId as Row;
        return messages.find((row) => row.connectionId === key.connectionId && row.gmailMessageId === key.gmailMessageId) ?? null;
      }),
      findMany: vi.fn(async (args: Row): Promise<Row[]> => {
        const where = args.where as Row;
        const selected = args.select as Row | undefined;
        const rows = orderedMessages(where, args.take as number | undefined);
        return selected?.gmailMessageId ? rows.map((row) => ({ gmailMessageId: row.gmailMessageId })) : rows;
      }),
      createMany: vi.fn(async (args: Row) => {
        let count = 0;
        for (const row of args.data as Row[]) {
          if (messages.some((existing) => existing.connectionId === row.connectionId && existing.gmailMessageId === row.gmailMessageId)) continue;
          const timestamp = sequence += 1;
          messages.push({ ...row, createdAt: timestamp, updatedAt: timestamp });
          count += 1;
        }
        return { count };
      }),
      upsert: vi.fn(async (args: Row) => {
        const where = args.where as Row;
        const key = where.connectionId_gmailMessageId as Row;
        const existing = messages.find((row) => row.connectionId === key.connectionId && row.gmailMessageId === key.gmailMessageId);
        if (!existing) {
          const timestamp = sequence += 1;
          const created = { ...(args.create as Row), createdAt: timestamp, updatedAt: timestamp };
          messages.push(created);
          return created;
        }
        Object.assign(existing, args.update as Row, { updatedAt: sequence += 1 });
        return existing;
      }),
      update: vi.fn(async (args: Row) => {
        const row = messages.find((candidate) => candidate.id === (args.where as Row).id);
        if (row) Object.assign(row, args.data as Row, { updatedAt: sequence += 1 });
        return row ?? {};
      }),
    },
    gmailAttachment: {
      findUnique: vi.fn(async (args: Row): Promise<Row | null> => {
        const key = (args.where as Row).connectionId_messageId_partPath as Row;
        return attachments.find((row) => row.connectionId === key.connectionId && row.messageId === key.messageId && row.partPath === key.partPath) ?? null;
      }),
      upsert: vi.fn(async (args: Row) => {
        const key = (args.where as Row).connectionId_messageId_partPath as Row;
        const existing = attachments.find((row) => row.connectionId === key.connectionId && row.messageId === key.messageId && row.partPath === key.partPath);
        if (!existing) {
          const created = { ...(args.create as Row), createdAt: (sequence += 1) };
          attachments.push(created);
          return created;
        }
        Object.assign(existing, args.update as Row);
        return existing;
      }),
      update: vi.fn(async (args: Row) => {
        const row = attachments.find((candidate) => candidate.id === (args.where as Row).id);
        if (row) Object.assign(row, args.data as Row);
        return row ?? {};
      }),
    },
  };

  const addConnection = (overrides: Row): Row => {
    const created = { ...connection, syncLeaseId: null, syncLeaseUntil: null, ...overrides };
    connections.push(created);
    return created;
  };

  return { connection, connections, addConnection, messages, attachments, connectionUpdates, database };
}

type MemoryDatabase = ReturnType<typeof memoryDatabase>;

const importPdf = vi.hoisted(() => vi.fn());
let memory: MemoryDatabase;

vi.mock("@lpst/mercurial-database", () => ({
  get database() {
    return memory.database;
  },
}));
vi.mock("../importer/service", () => ({ importPdf }));

import { decryptMailboxToken, encryptMailboxToken } from "./crypto";
import { disconnectGmailConnection, saveGmailConnection, synchronizeAllGmailMailboxes, synchronizeMailbox, synchronizeMailboxUntilIdle } from "./service";

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
}

interface Page {
  ids: string[];
  nextPageToken?: string;
}

/**
 * Synthetic Gmail API. Pages are keyed by the page token the service asks for
 * (`""` is the first page), so a test can drive pagination, caps and arrivals.
 */
class GmailFixture {
  readonly urls: string[] = [];
  profileHistoryId = "42";
  messagePages = new Map<string, Page>();
  historyPages = new Map<string, Page>();
  historyRequests: string[] = [];
  historyError: number | undefined;
  messageError: number | undefined;
  attachments = false;
  /** Resolved before a message body is served, so a test can inject a clock jump. */
  onMessage: (() => void) | undefined;

  fetcher = (async (input: RequestInfo | URL): Promise<Response> => {
    const url = new URL(String(input));
    this.urls.push(url.toString());
    if (url.pathname.endsWith("/profile")) return jsonResponse({ emailAddress: "worker@lepetitsaintthomas.com", historyId: this.profileHistoryId });
    if (url.pathname.endsWith("/messages")) {
      const page = this.messagePages.get(url.searchParams.get("pageToken") ?? "") ?? { ids: [] };
      return jsonResponse({ messages: page.ids.map((id) => ({ id })), nextPageToken: page.nextPageToken });
    }
    if (url.pathname.endsWith("/history")) {
      this.historyRequests.push(`${url.searchParams.get("startHistoryId") ?? ""}|${url.searchParams.get("pageToken") ?? ""}`);
      if (this.historyError) return jsonResponse({ error: "history expired" }, this.historyError);
      const page = this.historyPages.get(url.searchParams.get("pageToken") ?? "") ?? { ids: [] };
      return jsonResponse({ history: page.ids.map((id) => ({ id: "record", messagesAdded: [{ message: { id } }] })), nextPageToken: page.nextPageToken, historyId: this.profileHistoryId });
    }
    const messageId = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
    this.onMessage?.();
    if (this.messageError) return jsonResponse({ error: "message unavailable" }, this.messageError);
    const parts = this.attachments
      ? [
          { partId: "0.1", mimeType: "application/pdf", filename: "invoice-one.pdf", body: { data: "JVBERi0=" } },
          { partId: "0.2", mimeType: "application/pdf", filename: "invoice-two.pdf", body: { data: "JVBERi0=" } },
        ]
      : [];
    return jsonResponse({
      id: messageId,
      historyId: this.profileHistoryId,
      payload: {
        mimeType: this.attachments ? "multipart/mixed" : "application/pdf",
        filename: this.attachments ? undefined : "invoice.pdf",
        headers: [{ name: "Subject", value: "Synthetic invoice" }, { name: "From", value: "supplier@example.test" }],
        ...(this.attachments ? { parts } : { body: { data: "JVBERi0=" } }),
      },
    });
  }) as typeof fetch;

  processedMessageIds(): string[] {
    return this.urls
      .map((value) => new URL(value))
      .filter((url) => url.pathname.includes("/messages/"))
      .map((url) => decodeURIComponent(url.pathname.split("/").at(-1) ?? ""));
  }
}

let fixture: GmailFixture;
let realDateNow: () => number;
let clockOffset = 0;

function resetTest(historyId: string | null = "41"): void {
  clockOffset = 0;
  memory = memoryDatabase();
  memory.connection.historyId = historyId;
  process.env.GMAIL_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 11).toString("base64");
  memory.connection.encryptedAccessToken = encryptMailboxToken("synthetic-access");
  fixture = new GmailFixture();
  importPdf.mockReset().mockResolvedValue({ status: "imported", document: { id: "document-1" } });
}

beforeEach(() => {
  realDateNow = Date.now;
  vi.spyOn(Date, "now").mockImplementation(() => realDateNow() + clockOffset);
  resetTest();
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.GMAIL_TOKEN_ENCRYPTION_KEY;
});

function statuses(): Record<string, string> {
  return Object.fromEntries(memory.messages.map((row) => [row.gmailMessageId as string, row.status as string]));
}

function finalConnectionUpdate(): Row {
  return memory.connectionUpdates.at(-1) ?? {};
}

describe("synchronisation Gmail idempotente", () => {
  test("avance le curseur, transmet le PDF au même importeur et conserve la provenance", async () => {
    fixture.historyPages.set("", { ids: ["message-1"] });
    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, now: new Date("2026-09-20T03:00:00.000Z") });
    expect(result).toMatchObject({ state: "done", processedMessages: 1, importedDocuments: 1, failures: 0 });
    expect(importPdf).toHaveBeenCalledWith(expect.objectContaining({ source: "mailbox", userId: "user-1", sourceMessageId: "message-1", sourceMailboxPath: "gmail:connection-1", sourcePartPath: "0", useExternalAi: true }));
    expect(finalConnectionUpdate()).toMatchObject({ historyId: "42", syncState: "idle", initialSyncComplete: true });
    expect(fixture.urls.some((url) => url.includes("/history?") && url.includes("startHistoryId=41"))).toBe(true);
  });

  test("récupère un curseur Gmail expiré avec une resynchronisation bornée", async () => {
    fixture.historyError = 404;
    fixture.messagePages.set("", { ids: ["message-1"] });
    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 10 });
    expect(result).toMatchObject({ state: "done", historyExpired: true, processedMessages: 1 });
    expect(fixture.urls.some((url) => url.includes("/messages?") && url.includes("newer_than%3A"))).toBe(true);
    // The expired cursor is dropped, and the fresh pass keeps its own boundary
    // so messages that arrive while the rescan runs are re-listed later.
    expect(memory.connection.historyId).toBe("42");
    expect(memory.connection.catchUpHistoryId).toBe("42");
    expect(memory.connection.initialSyncComplete).toBe(true);
  });

  test("n'exécute pas deux synchronisations concurrentes sur la même boîte", async () => {
    memory.connection.syncLeaseUntil = new Date(Date.now() + 60_000);
    memory.connection.syncLeaseId = "held-elsewhere";
    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(result.state).toBe("skipped");
    expect(importPdf).not.toHaveBeenCalled();
  });

  test("réessaie sans recréer un document déjà traité", async () => {
    fixture.attachments = true;
    fixture.historyPages.set("", { ids: ["message-1"] });
    memory.messages.push({ id: "row-1", connectionId: "connection-1", gmailMessageId: "message-1", status: "processed", attemptCount: 1, createdAt: 1 });
    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(result.state).toBe("done");
    expect(importPdf).not.toHaveBeenCalled();
    expect(fixture.processedMessageIds()).toEqual([]);
  });

  test("isole une panne de pièce jointe et garde la progression/cursor", async () => {
    fixture.attachments = true;
    fixture.historyPages.set("", { ids: ["message-1"] });
    importPdf.mockResolvedValueOnce({ status: "imported", document: { id: "document-1" } }).mockRejectedValueOnce(new Error("synthetic importer failure"));
    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, now: new Date("2026-09-20T03:00:00.000Z") });
    expect(result).toMatchObject({ state: "done", processedMessages: 1, importedDocuments: 1, failures: 1 });
    expect(finalConnectionUpdate()).toMatchObject({ historyId: "42", syncFailureCount: 1, syncState: "idle", lastSuccessfulSyncAt: new Date("2026-09-20T03:00:00.000Z") });
    expect(statuses()["message-1"]).toBe("needs_retry");
  });

  test("corrèle les étapes et compteurs d'un échec sans exposer le message ou la cause privée", async () => {
    const records: Record<string, any>[] = [];
    for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((line) => records.push(JSON.parse(line)));
    fixture.historyPages.set("", { ids: ["message-1"] });
    importPdf.mockRejectedValueOnce(new Error("PRIVATE_INVOICE_PAYLOAD", { cause: Object.assign(new Error("PRIVATE_TOKEN"), { status: 429 }) }));
    const result = await synchronizeMailboxUntilIdle("connection-1", "user-1", { fetcher: fixture.fetcher, maxBatches: 1 });
    expect(result.failures).toBe(1);
    const sync = records.find((record) => record.event === "gmail.sync" && record.outcome === "partial")!;
    const batch = records.find((record) => record.event === "gmail.batch" && record.outcome === "partial")!;
    expect(batch.parentJobId).toBe(sync.jobId);
    expect(sync).toMatchObject({ schema: "operator-log-v1", counts: { processedMessages: 1, failures: 1 } });
    expect(sync.durationMs).toBeGreaterThanOrEqual(0);
    expect(new Set(records.map((record) => record.requestId)).size).toBe(1);
    expect(records).toContainEqual(expect.objectContaining({ event: "gmail.attachment", outcome: "failed", error: expect.objectContaining({ cause: expect.objectContaining({ status: 429 }) }) }));
    expect(JSON.stringify(records)).not.toMatch(/PRIVATE_|worker@|connection-1|message-1|user-1/);
  });

  test("signale un refus de révocation sans conserver les jetons ni journaliser le corps Google", async () => {
    const records: Record<string, any>[] = [];
    vi.spyOn(console, "error").mockImplementation((line) => records.push(JSON.parse(line)));
    await expect(disconnectGmailConnection("user-1", "connection-1", (async () => new Response("PRIVATE_PROVIDER_BODY", { status: 503 })) as typeof fetch)).resolves.toBe(true);
    expect(records).toContainEqual(expect.objectContaining({ event: "gmail.revoke", outcome: "failed", status: 503 }));
    expect(memory.connection.encryptedAccessToken).toBeNull();
    expect(JSON.stringify(records)).not.toMatch(/PRIVATE_|synthetic-access/);
  });

  test("persiste les jetons chiffrés et conserve les factures lors d'une déconnexion", async () => {
    process.env.GOOGLE_CLIENT_ID = "synthetic-client";
    process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
    memory.database.gmailConnection.findUnique.mockResolvedValue(null);
    memory.database.gmailConnection.upsert.mockResolvedValue({ ...memory.connection, status: "connected", syncState: "idle" });
    const connected = await saveGmailConnection("user-1", { emailAddress: memory.connection.emailAddress as string }, {
      access_token: "synthetic-access-new",
      refresh_token: "synthetic-refresh-new",
      expires_in: 3600,
      scope: "https://www.googleapis.com/auth/gmail.readonly",
    });
    const createCall = memory.database.gmailConnection.upsert.mock.calls[0]?.[0] as Row;
    expect(connected.emailAddress).toBe(memory.connection.emailAddress);
    expect(createCall.create as Row).toMatchObject({ historyId: null, initialSyncComplete: false });

    const revoked: Request[] = [];
    memory.database.gmailConnection.findFirst.mockResolvedValue({ id: "connection-1", encryptedAccessToken: memory.connection.encryptedAccessToken, encryptedRefreshToken: null });
    await expect(disconnectGmailConnection("user-1", "connection-1", (async (_input, init) => {
      revoked.push(new Request("https://oauth2.googleapis.com/revoke", init));
      return new Response(null, { status: 200 });
    }) as typeof fetch)).resolves.toBe(true);
    expect(revoked).toHaveLength(1);
    expect(memory.database.gmailConnection.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "disconnected", encryptedAccessToken: null, encryptedRefreshToken: null }) }));
  });

  test("reprend l'historique par lots sans avancer le curseur trop tôt", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1"], nextPageToken: "page-2" });
    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1, now: new Date("2026-09-20T03:00:00.000Z") });
    expect(result.state).toBe("continued");
    expect(result.hasMore).toBe(true);
    expect(finalConnectionUpdate()).toMatchObject({ historyId: null, initialSyncPageToken: "page-2", initialSyncComplete: false });
  });

  test.each([" Personal@Gmail.com ", "outside@example.test"])("lie la boîte Google %s à son propriétaire sans appliquer le domaine de connexion", async (emailAddress) => {
    process.env.GOOGLE_CLIENT_ID = "synthetic-client";
    process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
    process.env.AUTH_ALLOWED_DOMAIN = "lepetitsaintthomas.com";
    const tokens = { access_token: "synthetic-access", refresh_token: "synthetic-refresh", scope: "https://www.googleapis.com/auth/gmail.readonly" };
    const connected = await saveGmailConnection("user-1", { emailAddress }, tokens);
    const normalized = emailAddress.trim().toLowerCase();
    expect(connected.emailAddress).toBe(normalized);
    expect(memory.database.gmailConnection.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_googleAccountId: { userId: "user-1", googleAccountId: normalized } },
      create: expect.objectContaining({ userId: "user-1", emailAddress: normalized, scope: tokens.scope }),
    }));
    const createCall = memory.database.gmailConnection.upsert.mock.calls[0]?.[0] as Row;
    expect(decryptMailboxToken((createCall.create as Row).encryptedAccessToken as string)).toBe(tokens.access_token);
    expect(decryptMailboxToken((createCall.create as Row).encryptedRefreshToken as string)).toBe(tokens.refresh_token);
  });

  test("refuse un profil Gmail sans adresse ou une portée plus large, quel que soit le domaine", async () => {
    process.env.GOOGLE_CLIENT_ID = "synthetic-client";
    process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
    const tokens = { access_token: "synthetic-access", refresh_token: "synthetic-refresh", scope: "https://www.googleapis.com/auth/gmail.readonly" };
    await expect(saveGmailConnection("user-1", { emailAddress: " " }, tokens)).rejects.toThrow("adresse");
    await expect(saveGmailConnection("user-1", { emailAddress: "outside@example.test" }, { ...tokens, scope: "https://www.googleapis.com/auth/gmail.modify" })).rejects.toThrow("lecture");
    expect(memory.database.gmailConnection.upsert).not.toHaveBeenCalled();
  });
});

describe("frontières d'import Gmail", () => {
  test("un budget de temps épuisé ne saute aucun identifiant non traité", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1", "message-2"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-3"] });
    let firstImport = true;
    importPdf.mockImplementation(async () => {
      if (firstImport) {
        firstImport = false;
        clockOffset = 60_000;
      }
      return { status: "imported", document: { id: "document-1" } };
    });

    const interrupted = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 2 });
    expect(interrupted).toMatchObject({ state: "continued", processedMessages: 1, hasMore: true });
    // The page token moved on, but only because message-2 is durably queued.
    expect(finalConnectionUpdate()).toMatchObject({ initialSyncPageToken: "page-2" });
    expect(statuses()).toEqual({ "message-1": "processed", "message-2": "queued" });

    clockOffset = 0;
    const resumed = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 2 });
    expect(resumed.state).toBe("done");
    expect(statuses()).toEqual({ "message-1": "processed", "message-2": "processed", "message-3": "processed" });
    expect(importPdf.mock.calls.map((call) => (call[0] as { sourceMessageId: string }).sourceMessageId)).toEqual(["message-1", "message-2", "message-3"]);
  });

  test("la borne de taille ne saute pas la fin d'une page partiellement lue", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1", "message-2"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-3"] });

    const capped = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(capped).toMatchObject({ state: "continued", hasMore: true, processedMessages: 1 });
    // The frontier stays on the same page instead of jumping to page-2, so the
    // ids this batch did not even collect are re-listed by the next one.
    expect(finalConnectionUpdate()).toMatchObject({ initialSyncPageToken: null, initialSyncComplete: false });
    expect(statuses()).toEqual({ "message-1": "processed" });

    const second = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(second).toMatchObject({ state: "continued", processedMessages: 1 });
    expect(finalConnectionUpdate()).toMatchObject({ initialSyncPageToken: "page-2" });

    const third = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(third.state).toBe("done");
    expect(statuses()).toEqual({ "message-1": "processed", "message-2": "processed", "message-3": "processed" });
  });

  test("la borne de taille ne saute pas 500 identifiants sur une page de 100", async () => {
    resetTest(null);
    const page = Array.from({ length: 100 }, (_, index) => `message-${index + 1}`);
    fixture.messagePages.set("", { ids: page, nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-101"] });

    // maxMessages below the page size stands in for the 500-message production cap.
    const first = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 3 });
    expect(first).toMatchObject({ state: "continued", processedMessages: 3, hasMore: true });
    expect(finalConnectionUpdate()).toMatchObject({ initialSyncPageToken: null });
    expect(Object.keys(statuses())).toEqual(["message-1", "message-2", "message-3"]);

    let rounds = 0;
    while (memory.connection.initialSyncComplete !== true && rounds < 100) {
      rounds += 1;
      await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 3 });
    }
    expect(rounds).toBeGreaterThan(30);
    expect(Object.keys(statuses())).toHaveLength(101);
    expect(Object.values(statuses()).every((status) => status === "processed")).toBe(true);
  });

  test("le plafond de lot ne saute pas la queue d'une première page d'historique", async () => {
    fixture.profileHistoryId = "41";
    fixture.historyPages.set("", { ids: ["message-1", "message-2", "message-3"] });
    const capped = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(capped).toMatchObject({ state: "continued", hasMore: true, processedMessages: 1 });

    await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    const last = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(last.state).toBe("done");
    expect(importPdf.mock.calls.map((call) => (call[0] as { sourceMessageId: string }).sourceMessageId)).toEqual(["message-1", "message-2", "message-3"]);
  });

  test("les arrivées pendant l'import initial sont rattrapées par la synchronisation suivante", async () => {
    resetTest(null);
    memory.connection.catchUpHistoryId = "40";
    fixture.profileHistoryId = "42";
    fixture.messagePages.set("", { ids: ["message-1"] });

    const initial = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(initial.state).toBe("done");
    // Never the later live profile id, otherwise anything that arrived while the
    // initial import ran would be skipped forever.
    expect(finalConnectionUpdate()).toMatchObject({ historyId: "40", initialSyncComplete: true });

    fixture.profileHistoryId = "43";
    fixture.historyPages.set("", { ids: ["message-arrival"] });
    const catchUp = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(catchUp.state).toBe("done");
    expect(fixture.historyRequests).toContain("40|");
    expect(importPdf.mock.calls.map((call) => (call[0] as { sourceMessageId: string }).sourceMessageId)).toEqual(["message-1", "message-arrival"]);
    expect(finalConnectionUpdate()).toMatchObject({ historyId: "43" });
  });

  test("un message en échec est réessayé sans réimporter ses pièces déjà traitées", async () => {
    fixture.attachments = true;
    fixture.historyPages.set("", { ids: ["message-1"] });
    importPdf.mockResolvedValueOnce({ status: "imported", document: { id: "document-1" } }).mockRejectedValueOnce(new Error("synthetic importer failure"));
    const failed = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(failed.failures).toBe(1);
    expect(statuses()["message-1"]).toBe("needs_retry");
    expect(importPdf).toHaveBeenCalledTimes(2);

    importPdf.mockReset().mockResolvedValue({ status: "imported", document: { id: "document-1" } });
    const retried = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(retried).toMatchObject({ state: "done", failures: 0 });
    expect(statuses()["message-1"]).toBe("processed");
    // Only the failed attachment is retried; the completed one is never re-imported.
    expect(importPdf).toHaveBeenCalledTimes(1);
    expect(importPdf.mock.calls[0]?.[0]).toMatchObject({ sourcePartPath: "0.2" });

    const replay = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(replay.state).toBe("done");
    expect(fixture.processedMessageIds()).toEqual(["message-1", "message-1"]);
    expect(importPdf).toHaveBeenCalledTimes(1);
  });

  test("un arriéré durable est traité avant les pages suivantes", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-2"] });
    memory.messages.push({ id: "row-backlog", connectionId: "connection-1", gmailMessageId: "message-0", status: "queued", attemptCount: 0, createdAt: 0 });

    await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 2 });
    expect(importPdf.mock.calls.map((call) => (call[0] as { sourceMessageId: string }).sourceMessageId)).toEqual(["message-0", "message-1"]);
  });

  test("un arriéré plein met en file la page initiale avant d'avancer", async () => {
    resetTest(null);
    memory.connection.initialSyncPageToken = "page-2";
    memory.messages.push({ id: "row-backlog", connectionId: "connection-1", gmailMessageId: "message-1", status: "queued", attemptCount: 0, createdAt: 0 });
    fixture.messagePages.set("page-2", { ids: ["message-2"] });

    const backlog = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(backlog).toMatchObject({ state: "continued", processedMessages: 1, hasMore: true });
    expect(memory.connection.initialSyncPageToken).toBeNull();
    expect(statuses()["message-2"]).toBe("queued");
    expect(fixture.processedMessageIds()).toEqual(["message-1"]);

    const resumed = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(resumed.state).toBe("done");
    expect(fixture.processedMessageIds()).toEqual(["message-1", "message-2"]);
  });

  test("un arriéré plein met en file la page d'historique avant d'avancer", async () => {
    memory.connection.historyPageToken = "page-2";
    memory.messages.push({ id: "row-backlog", connectionId: "connection-1", gmailMessageId: "message-1", status: "queued", attemptCount: 0, createdAt: 0 });
    fixture.historyPages.set("page-2", { ids: ["message-2"] });

    const backlog = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(backlog).toMatchObject({ state: "continued", processedMessages: 1, hasMore: true });
    expect(memory.connection.historyPageToken).toBeNull();
    expect(statuses()["message-2"]).toBe("queued");

    const resumed = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(resumed.state).toBe("done");
    expect(fixture.historyRequests).toContain("41|page-2");
    expect(fixture.processedMessageIds()).toEqual(["message-1", "message-2"]);
  });

  test("la vidange d'un arriéré conserve la frontière active d'historique", async () => {
    memory.connection.historyId = "40";
    memory.connection.catchUpHistoryId = "42";
    memory.connection.historyPageToken = null;
    fixture.profileHistoryId = "43";
    memory.messages.push({ id: "row-backlog", connectionId: "connection-1", gmailMessageId: "message-1", status: "queued", attemptCount: 0, createdAt: 0 });

    const drained = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(drained.state).toBe("done");
    expect(memory.connection.historyId).toBe("42");
    expect(memory.connection.catchUpHistoryId).toBe("42");

    fixture.historyPages.set("", { ids: ["message-arrival"] });
    const catchUp = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(catchUp.state).toBe("done");
    expect(fixture.historyRequests).toContain("42|");
    expect(fixture.processedMessageIds()).toEqual(["message-1", "message-arrival"]);
  });

  test("la vidange d'un arriéré plein garde les arrivées listées", async () => {
    memory.connection.historyId = "40";
    memory.connection.catchUpHistoryId = "40";
    memory.connection.historyPageToken = null;
    fixture.profileHistoryId = "42";
    fixture.historyPages.set("", { ids: ["message-arrival"] });
    memory.messages.push({ id: "row-backlog", connectionId: "connection-1", gmailMessageId: "message-1", status: "needs_retry", attemptCount: 1, createdAt: 0 });

    const drained = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(drained.state).toBe("continued");
    expect(memory.connection.historyId).toBe("40");
    expect(memory.connection.catchUpHistoryId).toBe("42");
    expect(statuses()["message-arrival"]).toBe("queued");

    fixture.profileHistoryId = "43";
    const catchUp = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1 });
    expect(catchUp.state).toBe("done");
    expect(fixture.historyRequests).toContain("40|");
    expect(fixture.processedMessageIds()).toEqual(["message-1", "message-arrival"]);
  });

  test("une échéance atteinte avant le listage conserve la frontière précédente", async () => {
    memory.connection.historyId = "40";
    memory.connection.catchUpHistoryId = "40";
    memory.connection.historyPageToken = null;
    fixture.profileHistoryId = "42";
    const pendingQuery = memory.database.gmailMessage.findMany.getMockImplementation();
    memory.database.gmailMessage.findMany.mockImplementation(async (args: Row) => {
      clockOffset += 60_000;
      return pendingQuery ? await pendingQuery(args) : [];
    });

    try {
      const skipped = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, budgetMs: 5_000 });
      expect(skipped.state).toBe("done");
      expect(memory.connection.historyId).toBe("40");
      expect(memory.connection.catchUpHistoryId).toBe("40");
    } finally {
      memory.database.gmailMessage.findMany.mockImplementation(pendingQuery!);
      clockOffset = 0;
    }

    fixture.profileHistoryId = "43";
    fixture.historyPages.set("", { ids: ["message-arrival"] });
    const catchUp = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(fixture.historyRequests).toContain("40|");
    expect(fixture.processedMessageIds()).toEqual(["message-arrival"]);
  });

  test("une échéance avant le listage initial ne saute pas le rattrapage", async () => {
    resetTest(null);
    memory.connection.catchUpHistoryId = "40";
    fixture.profileHistoryId = "42";
    fixture.messagePages.set("", { ids: ["message-1"] });
    const pendingQuery = memory.database.gmailMessage.findMany.getMockImplementation();
    memory.database.gmailMessage.findMany.mockImplementation(async (args: Row) => {
      clockOffset += 60_000;
      return pendingQuery ? await pendingQuery(args) : [];
    });

    try {
      const skipped = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, budgetMs: 5_000 });
      expect(skipped).toMatchObject({ state: "continued", hasMore: true, processedMessages: 0 });
      expect(memory.connection.historyId).toBeNull();
      expect(memory.connection.initialSyncComplete).toBe(false);
      expect(memory.connection.catchUpHistoryId).toBe("40");
      expect(fixture.processedMessageIds()).toEqual([]);
    } finally {
      memory.database.gmailMessage.findMany.mockImplementation(pendingQuery!);
      clockOffset = 0;
    }

    const backfill = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(backfill.state).toBe("done");
    expect(fixture.urls.some((url) => url.includes("/messages?"))).toBe(true);
    expect(memory.connection.historyId).toBe("40");
    expect(memory.connection.initialSyncComplete).toBe(true);
    expect(fixture.processedMessageIds()).toEqual(["message-1"]);
  });

  test("une requête continue par lots bornés jusqu'à la fin de l'historique", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-2"] });
    const summary = await synchronizeMailboxUntilIdle("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1, maxBatches: 5, requestBudgetMs: 60_000, budgetMs: 5_000 });
    expect(summary).toMatchObject({ state: "done", hasMore: false, processedMessages: 2, importedDocuments: 2 });
    expect(statuses()).toEqual({ "message-1": "processed", "message-2": "processed" });
  });

  test("une continuation ne recompte pas son arriéré dans le total", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1", "message-2"] });
    let firstMessage = true;
    fixture.onMessage = () => {
      if (!firstMessage) return;
      firstMessage = false;
      clockOffset += 6_000;
    };

    const summary = await synchronizeMailboxUntilIdle("connection-1", "user-1", {
      fetcher: fixture.fetcher,
      maxMessages: 2,
      maxBatches: 5,
      requestBudgetMs: 60_000,
      budgetMs: 5_000,
    });

    expect(summary).toMatchObject({ state: "done", processedMessages: 2, totalMessages: 2 });
    expect(memory.connection).toMatchObject({ syncProcessedMessages: 2, syncTotalMessages: 2 });
  });

  test("un échec documentaire laisse continuer la collecte dans la même requête", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-2"] });
    importPdf
      .mockResolvedValueOnce({ status: "imported", document: { id: "document-1" }, error: "extraction impossible" })
      .mockResolvedValueOnce({ status: "imported", document: { id: "document-2" } });

    const result = await synchronizeMailboxUntilIdle("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1, maxBatches: 5 });
    expect(result).toMatchObject({ state: "done", retryableFailure: true });
    expect(statuses()).toEqual({ "message-1": "processed", "message-2": "processed" });
    expect(importPdf).toHaveBeenCalledTimes(3);
    expect(importPdf).toHaveBeenCalledWith(expect.objectContaining({ retryFailedDocument: true }));
  });

  test("une requête ne dépasse jamais son nombre de lots bornés", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-2"], nextPageToken: "page-3" });
    fixture.messagePages.set("page-3", { ids: ["message-3"] });
    const summary = await synchronizeMailboxUntilIdle("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 1, maxBatches: 2, requestBudgetMs: 60_000, budgetMs: 5_000 });
    expect(summary).toMatchObject({ state: "continued", hasMore: true, processedMessages: 2 });
    expect(statuses()).toEqual({ "message-1": "processed", "message-2": "processed" });
    expect(memory.connection.initialSyncPageToken).toBe("page-3");
  });

  test("plafonne le budget sous la durée de vie des routes", async () => {
    resetTest(null);
    for (let index = 1; index <= 10; index += 1) {
      fixture.messagePages.set(index === 1 ? "" : `page-${index}`, {
        ids: [`message-${index}`],
        nextPageToken: index < 10 ? `page-${index + 1}` : undefined,
      });
    }
    fixture.onMessage = () => {
      clockOffset += 60_000;
    };

    const summary = await synchronizeMailboxUntilIdle("connection-1", "user-1", {
      fetcher: fixture.fetcher,
      maxMessages: 1,
      maxBatches: 10,
      requestBudgetMs: 600_000,
    });
    expect(summary).toMatchObject({ state: "continued", processedMessages: 4, hasMore: true });
    expect(memory.connection.initialSyncPageToken).toBe("page-5");
  });

  test("une requête interrompt un import lent à son échéance sans élargir le budget appelant", async () => {
    fixture.historyPages.set("", { ids: ["message-1"] });
    importPdf.mockImplementation(() => new Promise(() => undefined));
    const startedAt = performance.now();
    const summary = await synchronizeMailboxUntilIdle("connection-1", "user-1", {
      fetcher: fixture.fetcher,
      requestBudgetMs: 20,
      budgetMs: 60_000,
    });
    expect(performance.now() - startedAt).toBeLessThan(500);
    expect(summary).toMatchObject({ state: "continued", failures: 0, hasMore: true, deferred: true });
    expect(memory.connection).toMatchObject({ syncState: "idle", syncFailureCount: 0, syncLeaseId: null, syncLeaseUntil: null });
    expect(importPdf.mock.calls[0]?.[0]).toMatchObject({ signal: expect.any(AbortSignal) });
  });

  test("une échéance déjà atteinte avant l'import ne laisse pas de rejet non capturé", async () => {
    fixture.historyPages.set("", { ids: ["message-1"] });
    fixture.attachments = true;
    importPdf.mockRejectedValue(new Error("synthetic importer failure"));
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);
    try {
      const immediate = memory.database.gmailAttachment.findUnique.getMockImplementation();
      memory.database.gmailAttachment.findUnique.mockImplementation(async (args: Row) => {
        deadline.abort(new DOMException("Batch deadline reached", "TimeoutError"));
        return immediate ? await immediate(args) : null;
      });

      const summary = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, budgetMs: 60_000 });
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(summary).toMatchObject({ state: "continued", failures: 0, deferred: true });
      expect(importPdf).toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  test("une échéance pendant la lecture Gmail est reportée, pas comptée comme un échec", async () => {
    const hangingFetcher = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) return;
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      })) as typeof fetch;

    const summary = await synchronizeMailbox("connection-1", "user-1", { fetcher: hangingFetcher, budgetMs: 20 });
    expect(summary).toMatchObject({ state: "continued", failures: 0, hasMore: true, deferred: true });
    expect(memory.connection).toMatchObject({ syncState: "idle", syncFailureCount: 0, syncLeaseId: null, syncLeaseUntil: null });
  });

  test("ne démarre pas de lot de continuation sans budget utilisable", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-2"] });
    importPdf.mockImplementation(async () => {
      clockOffset += 36_000;
      return { status: "imported", document: { id: "document-1" } };
    });

    const summary = await synchronizeMailboxUntilIdle("connection-1", "user-1", {
      fetcher: fixture.fetcher,
      maxMessages: 1,
      maxBatches: 5,
      requestBudgetMs: 40_000,
      budgetMs: 40_000,
    });
    expect(summary).toMatchObject({ state: "continued", processedMessages: 1, hasMore: true });
    expect(fixture.processedMessageIds()).toEqual(["message-1"]);
  });

  test("une erreur Gmail réessayable respecte la limite des lots", async () => {
    fixture.historyPages.set("", { ids: ["message-1"] });
    fixture.messageError = 429;

    const first = await synchronizeMailboxUntilIdle("connection-1", "user-1", { fetcher: fixture.fetcher, maxBatches: 2 });
    expect(first).toMatchObject({ state: "continued", processedMessages: 2, failures: 2, retryableFailure: true });
    expect(fixture.processedMessageIds()).toEqual(["message-1", "message-1"]);
    expect(statuses()["message-1"]).toBe("failed");

    const second = await synchronizeMailboxUntilIdle("connection-1", "user-1", { fetcher: fixture.fetcher, maxBatches: 2 });
    expect(second).toMatchObject({ state: "continued", processedMessages: 2, failures: 2, retryableFailure: true });
    expect(fixture.processedMessageIds()).toEqual(["message-1", "message-1", "message-1", "message-1"]);
  });

  test("le cron compte les erreurs documentaires comme des échecs", async () => {
    fixture.historyPages.set("", { ids: ["message-1"] });
    importPdf.mockResolvedValue({ status: "imported", document: { id: "document-1" }, error: "extraction impossible" });
    const result = await synchronizeAllGmailMailboxes({ fetcher: fixture.fetcher });
    expect(result).toMatchObject({ attempted: 1, completed: 0, failed: 1, continued: 0 });
  });

  test("le cron partage son budget entre les boîtes et compte les reprises", async () => {
    resetTest(null);
    fixture.messagePages.set("", { ids: ["message-1"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-2"] });
    const result = await synchronizeAllGmailMailboxes({ fetcher: fixture.fetcher, maxMessages: 1, maxBatches: 1, requestBudgetMs: 60_000, budgetMs: 5_000 });
    expect(result).toMatchObject({ attempted: 1, completed: 0, failed: 0, continued: 1, deferred: 0 });
  });

  test("le cron réserve une part du budget aux boîtes suivantes", async () => {
    resetTest(null);
    memory.addConnection({ id: "connection-2", userId: "user-2", googleAccountId: "worker-2@lepetitsaintthomas.com" });
    fixture.messagePages.set("", { ids: ["message-1"], nextPageToken: "page-2" });
    fixture.messagePages.set("page-2", { ids: ["message-2"], nextPageToken: "page-3" });
    fixture.messagePages.set("page-3", { ids: ["message-3"], nextPageToken: "page-4" });
    fixture.messagePages.set("page-4", { ids: ["message-4"] });
    fixture.onMessage = () => {
      clockOffset += 3_000;
    };

    const result = await synchronizeAllGmailMailboxes({ fetcher: fixture.fetcher, maxMessages: 1, maxBatches: 10, requestBudgetMs: 10_000, budgetMs: 60_000 });
    expect(result).toMatchObject({ attempted: 2, deferred: 0 });
    expect(importPdf.mock.calls.some((call) => (call[0] as { sourceMailboxPath: string }).sourceMailboxPath === "gmail:connection-2")).toBe(true);
  });

  test("le cron distingue les boîtes reportées des tentatives", async () => {
    resetTest(null);
    memory.addConnection({ id: "connection-2", userId: "user-2", googleAccountId: "worker-2@lepetitsaintthomas.com" });
    fixture.messagePages.set("", { ids: ["message-1"] });
    fixture.onMessage = () => {
      clockOffset += 12_000;
    };

    const result = await synchronizeAllGmailMailboxes({ fetcher: fixture.fetcher, requestBudgetMs: 10_000 });
    expect(result).toMatchObject({ attempted: 1, completed: 1, deferred: 1 });
    expect(importPdf.mock.calls.some((call) => (call[0] as { sourceMailboxPath: string }).sourceMailboxPath === "gmail:connection-2")).toBe(false);
  });

  test("le cron compte comme reportée une boîte déjà synchronisée", async () => {
    memory.connection.syncLeaseId = "active-sync";
    memory.connection.syncLeaseUntil = new Date(Date.now() + 60_000);

    const result = await synchronizeAllGmailMailboxes({ fetcher: fixture.fetcher });

    expect(result).toEqual({ attempted: 1, completed: 0, failed: 0, continued: 0, deferred: 1 });
  });

  test("garde réessayable une pièce jointe dont l'extraction échoue", async () => {
    fixture.historyPages.set("", { ids: ["message-1"] });
    importPdf.mockResolvedValue({ status: "imported", document: { id: "document-1" }, error: "Extraction de texte impossible." });
    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });

    expect(result).toMatchObject({ state: "done", importedDocuments: 0, failures: 1 });
    expect(memory.database.gmailAttachment.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "failed", error: "Extraction de texte impossible.", importedAt: null }),
    }));
    expect(memory.database.gmailMessage.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "needs_retry", processedAt: null }),
    }));
  });

  test("réessaie une pièce jointe en échec au lieu de la sauter", async () => {
    fixture.historyPages.set("", { ids: ["message-1"] });
    importPdf.mockResolvedValueOnce({ status: "imported", document: { id: "document-1" }, error: "Extraction de texte impossible." });
    const failed = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });
    expect(failed).toMatchObject({ state: "done", failures: 1 });
    expect(memory.attachments[0]).toMatchObject({ status: "failed" });

    importPdf.mockReset().mockResolvedValue({ status: "imported", document: { id: "document-1" } });
    const retried = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });

    expect(retried).toMatchObject({ state: "done", failures: 0, importedDocuments: 1 });
    expect(importPdf).toHaveBeenCalledWith(expect.objectContaining({ retryFailedDocument: true }));
    expect(memory.database.gmailAttachment.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "processed", importedAt: expect.any(Date) }),
    }));
  });

  test("garde réessayable une pièce jointe dont la relance supplantée reste en échec", async () => {
    fixture.historyPages.set("", { ids: ["message-1"] });
    importPdf.mockResolvedValue({ status: "duplicate", document: { id: "document-1", status: "failed" }, retryableFailure: true });
    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher });

    expect(result).toMatchObject({ state: "done", failures: 1, duplicateDocuments: 0 });
    expect(memory.database.gmailAttachment.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "failed", importedAt: null }),
    }));
    expect(statuses()["message-1"]).toBe("needs_retry");
  });

  test("réserve une part du lot au listage quand un arriéré de reprises le remplit", async () => {
    memory.connection.historyId = "41";
    memory.connection.catchUpHistoryId = "41";
    fixture.profileHistoryId = "42";
    memory.messages.push(
      { id: "row-retry-1", connectionId: "connection-1", gmailMessageId: "message-retry-1", status: "needs_retry", attemptCount: 1, createdAt: 0 },
      { id: "row-retry-2", connectionId: "connection-1", gmailMessageId: "message-retry-2", status: "needs_retry", attemptCount: 1, createdAt: 1 },
    );
    fixture.historyPages.set("", { ids: ["message-arrival"] });
    importPdf.mockResolvedValue({ status: "imported", document: { id: "document-1" }, error: "Extraction de texte impossible." });

    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 2 });

    expect(result).toMatchObject({ retryableFailure: true, failures: 2 });
    expect(fixture.historyRequests.length).toBeGreaterThan(0);
    expect(fixture.processedMessageIds()).toContain("message-arrival");
    expect(statuses()).toMatchObject({ "message-retry-1": "needs_retry", "message-retry-2": "needs_retry", "message-arrival": "needs_retry" });
  });

  test("réserve une part du lot au listage quand un arriéré d'échecs de messages le remplit", async () => {
    memory.connection.historyId = "41";
    memory.connection.catchUpHistoryId = "41";
    fixture.profileHistoryId = "42";
    memory.messages.push(
      { id: "row-failed-1", connectionId: "connection-1", gmailMessageId: "message-failed-1", status: "failed", attemptCount: 2, createdAt: 0 },
      { id: "row-failed-2", connectionId: "connection-1", gmailMessageId: "message-failed-2", status: "failed", attemptCount: 2, createdAt: 1 },
    );
    fixture.historyPages.set("", { ids: ["message-arrival"] });
    fixture.messageError = 429;

    const result = await synchronizeMailbox("connection-1", "user-1", { fetcher: fixture.fetcher, maxMessages: 2 });

    expect(result).toMatchObject({ retryableFailure: true, failures: 2 });
    expect(fixture.historyRequests.length).toBeGreaterThan(0);
    expect(fixture.processedMessageIds()).toEqual(["message-failed-1", "message-arrival"]);
    expect(statuses()).toMatchObject({ "message-failed-1": "failed", "message-failed-2": "failed", "message-arrival": "failed" });
  });

  test("répartit les reprises persistantes entre échecs et pièces jointes tout en listant les arrivées", async () => {
    memory.connection.historyId = "41";
    memory.connection.catchUpHistoryId = "41";
    fixture.profileHistoryId = "42";
    memory.messages.push(
      { id: "row-failed-1", connectionId: "connection-1", gmailMessageId: "message-failed-1", status: "failed", attemptCount: 2, createdAt: 0, updatedAt: 0 },
      { id: "row-failed-2", connectionId: "connection-1", gmailMessageId: "message-failed-2", status: "failed", attemptCount: 2, createdAt: 1, updatedAt: 1 },
      { id: "row-retry-1", connectionId: "connection-1", gmailMessageId: "message-retry-1", status: "needs_retry", attemptCount: 1, createdAt: 2, updatedAt: 2 },
      { id: "row-retry-2", connectionId: "connection-1", gmailMessageId: "message-retry-2", status: "needs_retry", attemptCount: 1, createdAt: 3, updatedAt: 3 },
    );
    fixture.historyPages.set("", { ids: ["message-arrival"] });
    importPdf.mockResolvedValue({ status: "imported", document: { id: "document-1" }, error: "Extraction de texte impossible." });
    const attempts: string[] = [];
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname.includes("/messages/")) {
        const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
        attempts.push(id);
        if (id.startsWith("message-failed")) return jsonResponse({ error: "message unavailable" }, 429);
      }
      return fixture.fetcher(input, init);
    }) as typeof fetch;

    for (let batch = 0; batch < 4; batch += 1) {
      const start = attempts.length;
      await synchronizeMailbox("connection-1", "user-1", { fetcher, maxMessages: 2 });
      expect(attempts.length - start).toBeLessThanOrEqual(2);
    }

    expect(attempts).toContain("message-arrival");
    expect(attempts).toEqual(expect.arrayContaining(["message-failed-1", "message-failed-2", "message-retry-1", "message-retry-2"]));
    expect(statuses()).toMatchObject({
      "message-failed-1": "failed", "message-failed-2": "failed",
      "message-retry-1": "needs_retry", "message-retry-2": "needs_retry", "message-arrival": "needs_retry",
    });
    expect(fixture.historyRequests.length).toBeGreaterThan(0);
  });

  test("poursuit les pages d'historique malgré deux types d'échecs persistants", async () => {
    memory.connection.catchUpHistoryId = "41";
    memory.messages.push(
      { id: "row-failed", connectionId: "connection-1", gmailMessageId: "message-failed", status: "failed", attemptCount: 2, createdAt: 0, updatedAt: 0 },
      { id: "row-retry", connectionId: "connection-1", gmailMessageId: "message-retry", status: "needs_retry", attemptCount: 1, createdAt: 1, updatedAt: 1 },
    );
    fixture.historyPages.set("", { ids: ["message-new-1"], nextPageToken: "page-2" });
    fixture.historyPages.set("page-2", { ids: ["message-new-2"], nextPageToken: "page-3" });
    fixture.historyPages.set("page-3", { ids: ["message-new-3"] });
    importPdf.mockResolvedValue({ status: "imported", document: { id: "document-1" }, error: "Extraction impossible." });
    const attempts: string[] = [];
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname.includes("/messages/")) {
        const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
        attempts.push(id);
        if (id === "message-failed") return jsonResponse({ error: "message unavailable" }, 429);
      }
      return fixture.fetcher(input, init);
    }) as typeof fetch;

    const summary = await synchronizeMailboxUntilIdle("connection-1", "user-1", {
      fetcher, maxMessages: 2, maxBatches: 3, requestBudgetMs: 60_000, budgetMs: 5_000,
    });

    expect(summary).toMatchObject({ retryableFailure: true, processedMessages: 6, failures: 6 });
    expect(fixture.historyRequests).toEqual(expect.arrayContaining(["41|", "41|page-2", "41|page-3"]));
    expect(attempts).toEqual(expect.arrayContaining(["message-failed", "message-retry", "message-new-1", "message-new-2", "message-new-3"]));
    expect(statuses()).toMatchObject({
      "message-failed": "failed", "message-retry": "needs_retry",
      "message-new-1": "needs_retry", "message-new-2": "needs_retry", "message-new-3": "needs_retry",
    });
  });

  test("avec un seul message par lot, collecte et relance progressent ensemble", async () => {
    memory.connection.catchUpHistoryId = "41";
    memory.messages.push(
      { id: "row-failed", connectionId: "connection-1", gmailMessageId: "message-failed", status: "failed", attemptCount: 2, createdAt: 0, updatedAt: 0 },
      { id: "row-retry", connectionId: "connection-1", gmailMessageId: "message-retry", status: "needs_retry", attemptCount: 1, createdAt: 1, updatedAt: 1 },
    );
    fixture.historyPages.set("", { ids: ["message-new-1"], nextPageToken: "page-2" });
    fixture.historyPages.set("page-2", { ids: ["message-new-2"], nextPageToken: "page-3" });
    fixture.historyPages.set("page-3", { ids: ["message-new-3"] });
    importPdf.mockResolvedValue({ status: "imported", document: { id: "document-1" }, error: "Extraction impossible." });
    const attempts: string[] = [];
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname.includes("/messages/")) {
        const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
        attempts.push(id);
        if (id === "message-failed") return jsonResponse({ error: "message unavailable" }, 429);
      }
      return fixture.fetcher(input, init);
    }) as typeof fetch;

    for (let batch = 0; batch < 7; batch += 1) {
      const summary = await synchronizeMailbox("connection-1", "user-1", { fetcher, maxMessages: 1 });
      expect(summary.processedMessages).toBeLessThanOrEqual(1);
    }

    expect(fixture.historyRequests).toEqual(expect.arrayContaining(["41|", "41|page-2", "41|page-3"]));
    expect(attempts).toEqual(expect.arrayContaining(["message-failed", "message-retry", "message-new-1", "message-new-2", "message-new-3"]));
    expect(statuses()).toMatchObject({
      "message-failed": "failed", "message-retry": "needs_retry",
      "message-new-1": "needs_retry", "message-new-2": "needs_retry", "message-new-3": "needs_retry",
    });
  });
});
