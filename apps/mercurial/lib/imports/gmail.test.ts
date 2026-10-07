import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../../../libs/mercurial/database/client";
import { enqueuePdf, listImportIssues, MAX_PDF_BYTES } from "./index";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { ExtractionError } from "../extraction/errors";
import { GmailApiError, type GmailApi } from "../gmail/api";
import {
  collectGmailPage,
  processNextGmailMessage,
  listMercurialGmailConnections,
  synchronizeMailboxMercurial,
  synchronizeAllMailboxesMercurial,
  resumeSuspendedGmailMessages,
  type GmailDependencies,
} from "./gmail";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
const db = process.env.MERCURIAL_TEST_DATABASE_URL
  ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL)
  : undefined;
const suite = db ? describe : describe.skip;
suite("Mercurial Gmail durable collection", () => {
  let context: { userId: string; establishmentId: string };
  let connectionId: string;
  let api: GmailApi;
  let deps: GmailDependencies;
  beforeEach(async () => {
    const id = randomUUID();
    context = { userId: id, establishmentId: id };
    connectionId = id;
    await db!.user.create({
      data: { id, email: `${id}@example.test`, name: "Test" },
    });
    await db!.establishment.create({ data: { id, name: "Test" } });
    await db!.establishmentMember.create({
      data: { id, userId: id, establishmentId: id },
    });
    await db!.gmailConnection.create({
      data: {
        id,
        userId: id,
        establishmentId: id,
        googleAccountId: id,
        emailAddress: `${id}@example.test`,
        scope: "https://www.googleapis.com/auth/gmail.readonly",
      },
    });
    api = {
      getProfile: async () => ({
        emailAddress: "test@example.test",
        historyId: "100",
      }),
      listMessages: async () => ({ items: [{ id: "old" }] }),
      listHistory: async () => ({ items: [], historyId: "200" }),
      getMessage: async (id, messageId) => ({
        id: messageId,
        payload: {
          mimeType: "application/pdf",
          filename: "test.pdf",
          body: { data: Buffer.from("%PDF-1.7 synthetic").toString("base64") },
        },
      }),
      getAttachment: async () => ({}),
    };
    deps = {
      db,
      api,
      token: async () => "test-token",
      store: async () => "r2:synthetic",
    };
    const findTasks = db!.mercurialImportTask.findMany.bind(db!.mercurialImportTask);
    vi.spyOn(db!.mercurialImportTask, "findMany").mockImplementation(args => findTasks({
      ...args, where: { AND: [args?.where ?? {}, { establishmentId: context.establishmentId }] },
    }) as never);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => db!.$disconnect());
  async function synchronizeCurrentMailbox(overrides: GmailDependencies = {}) {
    // Other tests retain their independent tenants. Select only this synthetic
    // connection at the global scheduler boundary; all queue/lease work is real.
    const selected = vi.spyOn(db!.gmailConnection, "findMany").mockResolvedValueOnce([
      { id: connectionId, userId: context.userId },
    ] as never);
    try {
      return await synchronizeAllMailboxesMercurial({ ...deps, ...overrides });
    } finally {
      selected.mockRestore();
    }
  }
  it("counts only newly persisted Gmail messages as collection progress", async () => {
    expect(await collectGmailPage(context, connectionId, deps)).toEqual({
      state: "continued", queued: 1,
    });
    api.listHistory = async () => ({
      items: [{ messages: [{ id: "old" }] }], historyId: "200",
    });
    expect(await collectGmailPage(context, connectionId, deps)).toEqual({
      state: "idle", queued: 0,
    });
    expect(await db!.mercurialGmailMessage.count({
      where: { establishmentId: context.establishmentId },
    })).toBe(1);
  });
  it("reports durable catch-up progress and then quiescence across automatic batches", async () => {
    api.listMessages = async () => ({ items: [{ id: "old" }, { id: "later" }] });
    api.getMessage = async (_token, id) => ({
      id,
      payload: {
        mimeType: "application/pdf", filename: "test.pdf",
        body: { data: Buffer.from(`%PDF-1.7 synthetic ${id}`).toString("base64") },
      },
    });
    const options: GmailDependencies = {
      maxPages: 1,
      maxMessages: 1,
      extract: async (source) => ({
        documentId: source.id, pageCount: 1, complete: true, issues: [],
        invoices: [syntheticInvoice({ documentId: source.id })],
      }),
    };
    expect(await synchronizeCurrentMailbox(options)).toMatchObject({
      attempted: 1, completed: 0, failed: 0, continued: 1, deferred: 0,
      progressed: 4,
    });
    expect(await synchronizeCurrentMailbox(options)).toMatchObject({
      attempted: 1, completed: 1, failed: 0, continued: 0, deferred: 0,
      progressed: 2,
    });
    expect(await synchronizeCurrentMailbox(options)).toMatchObject({
      attempted: 1, completed: 1, failed: 0, continued: 0, deferred: 0,
      progressed: 0,
    });
  });
  it.each(["suspended", "backoff", "lease"])(
    "reports no automatic progress for a provider or task blocked by %s",
    async (blocked) => {
      const receipt = await enqueuePdf({
        context, filename: "waiting.pdf", bytes: Buffer.from("%PDF-1.7 waiting"),
        origin: { kind: "upload", externalId: null, connectionId: null },
      }, deps);
      if (blocked === "suspended") {
        await db!.$executeRaw`UPDATE import_task SET status='suspended',"lastErrorCode"='suspended' WHERE id=${receipt.taskId}`;
      } else if (blocked === "backoff") {
        await db!.$executeRaw`UPDATE import_task SET "nextAttemptAt"=NOW()+INTERVAL '1 hour' WHERE id=${receipt.taskId}`;
      } else {
        await db!.$executeRaw`UPDATE import_task SET status='processing',"leaseToken"='active',"leaseUntil"=NOW()+INTERVAL '1 hour' WHERE id=${receipt.taskId}`;
      }
      expect(await synchronizeCurrentMailbox({ maxPages: 0, maxMessages: 0 })).toMatchObject({
        attempted: 1, completed: 0, failed: 0, continued: 1, deferred: 0,
        progressed: 0,
      });
      expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } })).toMatchObject({
        attempts: 0,
      });
    },
  );
  it("automatic collection failures still drain durable PDFs before reporting failure", async () => {
    const receipt = await enqueuePdf({
      context, filename: "durable.pdf", bytes: Buffer.from("%PDF-1.7 durable"),
      origin: { kind: "upload", externalId: null, connectionId: null },
    }, deps);
    api.listMessages = async () => { throw new GmailApiError(503); };
    expect(await synchronizeCurrentMailbox({
      extract: async (source) => ({
        documentId: source.id, pageCount: 1, complete: true, issues: [],
        invoices: [syntheticInvoice({ documentId: source.id })],
      }),
    })).toMatchObject({
      attempted: 2, completed: 1, failed: 1, continued: 0, deferred: 0,
      progressed: 1,
    });
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } })).toMatchObject({
      status: "completed", attempts: 1,
    });
  });
  it("automatic collection yields with a complete extraction window still available", async () => {
    await enqueuePdf({
      context, filename: "durable.pdf", bytes: Buffer.from("%PDF-1.7 durable"),
      origin: { kind: "upload", externalId: null, connectionId: null },
    }, deps);
    let clock = Date.now();
    const now = vi.spyOn(Date, "now").mockImplementation(() => clock);
    api.listMessages = async () => {
      clock += 75_000;
      return { items: [{ id: "old" }], nextPageToken: "next" };
    };
    const extractionBudgets: Array<number | undefined> = [];
    try {
      await synchronizeCurrentMailbox({
        extract: async (source, options) => {
          extractionBudgets.push(options?.timeBudgetMs);
          return { documentId: source.id, pageCount: 1, complete: true, issues: [],
            invoices: [syntheticInvoice({ documentId: source.id })] };
        },
      });
      expect(extractionBudgets).toEqual([240_000]);
      expect(await db!.mercurialGmailCheckpoint.findFirstOrThrow({
        where: { establishmentId: context.establishmentId },
      })).toMatchObject({ pageToken: "next", initialComplete: false });
    } finally {
      now.mockRestore();
    }
  });
  it.each([401, 429])(
    "resumes suspended messages only after explicit repair (%s)",
    async (status) => {
      await collectGmailPage(context, connectionId, deps);
      const working = api.getMessage;
      api.getMessage = async () => {
        throw new GmailApiError(status);
      };
      await processNextGmailMessage(context, connectionId, deps);
      const where = { establishmentId: context.establishmentId };
      expect(
        (await db!.mercurialGmailMessage.findFirstOrThrow({ where })).status,
      ).toBe("suspended");
      api.getMessage = working;
      await synchronizeMailboxMercurial(connectionId, context.userId, {
        ...deps,
        maxPages: 0,
        maxMessages: 0,
      });
      expect(
        (await db!.mercurialGmailMessage.findFirstOrThrow({ where })).status,
      ).toBe("suspended");
      await synchronizeMailboxMercurial(connectionId, context.userId, {
        ...deps,
        maxPages: 0,
        maxMessages: 0,
        resumeSuspended: true,
      });
      expect(
        await db!.mercurialGmailMessage.findFirstOrThrow({ where }),
      ).toMatchObject({ status: "queued", attempts: 0, lastErrorCode: null });
      await processNextGmailMessage(context, connectionId, deps);
      expect(
        await db!.mercurialGmailMessage.findFirstOrThrow({ where }),
      ).toMatchObject({ status: "processed", attempts: 1 });
      expect(await db!.mercurialImportTask.count({ where })).toBe(1);
    },
  );
  it.each([
    [{}, "attachment_missing"],
    [{ size: MAX_PDF_BYTES + 1 }, "attachment_limit"],
    [{ data: Buffer.from("not a PDF").toString("base64") }, "invalid_pdf"],
  ])(
    "records a bad first attachment and still enqueues later valid PDFs (%s)",
    async (body, code) => {
      await collectGmailPage(context, connectionId, deps);
      api.getMessage = async (_t, id) => ({
        id,
        payload: {
          parts: [
            { mimeType: "application/pdf", body },
            {
              mimeType: "application/pdf",
              body: {
                data: Buffer.from("%PDF-1.7 valid sibling").toString("base64"),
              },
            },
          ],
        },
      });
      await processNextGmailMessage(context, connectionId, deps);
      expect(
        await db!.mercurialImportTask.count({
          where: { establishmentId: context.establishmentId },
        }),
      ).toBe(1);
      const message = await db!.mercurialGmailMessage.findFirstOrThrow({
        where: { establishmentId: context.establishmentId },
      });
      expect(message).toMatchObject({
        status: "failed",
        lastErrorCode: code,
        issues: [{ partPath: "0.0", code }],
      });
      const diagnostics = await listImportIssues(context, deps);
      expect(diagnostics.total).toBe(1);
      expect(diagnostics.items).toEqual([
        expect.objectContaining({ kind: "gmail", code }),
      ]);
    },
  );
  it("retains per-part failures while a later transient attachment retries", async () => {
    await collectGmailPage(context, connectionId, deps);
    let fail = true;
    api.getMessage = async (_t, id) => ({
      id,
      payload: {
        parts: [
          { mimeType: "application/pdf", body: {} },
          { mimeType: "application/pdf", body: { attachmentId: "later" } },
        ],
      },
    });
    api.getAttachment = async () => {
      if (fail) {
        fail = false;
        throw new GmailApiError(503);
      }
      return { data: Buffer.from("%PDF-1.7 later sibling").toString("base64") };
    };
    await processNextGmailMessage(context, connectionId, deps);
    expect(await listImportIssues(context, deps)).toMatchObject({
      total: 1,
      items: [{ kind: "gmail", code: "attachment_missing" }],
    });
    await db!
      .$executeRaw`UPDATE gmail_message SET "nextAttemptAt"=NOW() WHERE "establishmentId"=${context.establishmentId}`;
    await processNextGmailMessage(context, connectionId, deps);
    expect(
      await db!.mercurialImportTask.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(1);
    expect(
      (
        await db!.mercurialGmailMessage.findFirstOrThrow({
          where: { establishmentId: context.establishmentId },
        })
      ).issues,
    ).toEqual([{ partPath: "0.0", code: "attachment_missing" }]);
  });
  it("drains stored PDFs after collection fails and reports the Gmail failure", async () => {
    const receipt = await enqueuePdf(
      {
        context,
        filename: "durable.pdf",
        bytes: Buffer.from("%PDF-1.7 already stored"),
        origin: { kind: "upload", externalId: null, connectionId: null },
      },
      deps,
    );
    api.listMessages = async () => {
      throw new GmailApiError(503);
    };
    const result = await synchronizeMailboxMercurial(connectionId, context.userId, {
      ...deps,
      budgetMs: 480_000,
      extract: async (source) => ({
        documentId: source.id,
        pageCount: 1,
        complete: true,
        issues: [],
        invoices: [syntheticInvoice({ documentId: source.id })],
      }),
    });
    expect(result).toMatchObject({
      processed: 1,
      collectionError: "gmail_unavailable",
      failures: 1,
    });
    expect(
      await db!.mercurialImportTask.findUniqueOrThrow({
        where: { id: receipt.taskId },
      }),
    ).toMatchObject({ status: "completed", attempts: 1 });
  });
  it("does not resume another connection or permanent and active failures", async () => {
    await collectGmailPage(context, connectionId, deps);
    const own = await db!.mercurialGmailMessage.findFirstOrThrow({
      where: { establishmentId: context.establishmentId },
    });
    const second = randomUUID();
    await db!.gmailConnection.create({
      data: {
        id: second,
        userId: context.userId,
        establishmentId: context.establishmentId,
        googleAccountId: second,
        emailAddress: "second@example.test",
        scope: "https://www.googleapis.com/auth/gmail.readonly",
      },
    });
    await db!.mercurialGmailCheckpoint.create({
      data: {
        id: second,
        establishmentId: context.establishmentId,
        connectionId: second,
      },
    });
    await db!.mercurialGmailMessage.createMany({
      data: [
        {
          id: second,
          establishmentId: context.establishmentId,
          checkpointId: second,
          gmailMessageId: "other",
          status: "suspended",
          lastErrorCode: "gmail_quota",
        },
        {
          id: second + "-failed",
          establishmentId: context.establishmentId,
          checkpointId: own.checkpointId,
          gmailMessageId: "bad",
          status: "failed",
          lastErrorCode: "attachment_missing",
        },
        {
          id: second + "-active",
          establishmentId: context.establishmentId,
          checkpointId: own.checkpointId,
          gmailMessageId: "active",
          status: "processing",
          leaseToken: "active",
          leaseUntil: new Date(Date.now() + 60000),
        },
      ],
    });
    await db!
      .$executeRaw`UPDATE gmail_message SET status='suspended',"lastErrorCode"='gmail_authorization' WHERE id=${own.id}`;
    expect(
      await resumeSuspendedGmailMessages(context, connectionId, deps),
    ).toBe(1);
    expect(
      (await db!.mercurialGmailMessage.findUniqueOrThrow({ where: { id: second } }))
        .status,
    ).toBe("suspended");
    expect(
      (
        await db!.mercurialGmailMessage.findUniqueOrThrow({
          where: { id: second + "-failed" },
        })
      ).status,
    ).toBe("failed");
    expect(
      (
        await db!.mercurialGmailMessage.findUniqueOrThrow({
          where: { id: second + "-active" },
        })
      ).status,
    ).toBe("processing");
  });
  it("captures initial history before pagination and catches arrivals during history import", async () => {
    const calls: string[] = [];
    api.listMessages = async (_t, _q, page) => {
      calls.push(`initial:${page ?? ""}`);
      return page
        ? { items: [{ id: "old-2" }] }
        : { items: [{ id: "old-1" }], nextPageToken: "page2" };
    };
    api.listHistory = async (_t, start) => {
      calls.push(`history:${start}`);
      return {
        items: [{ messagesAdded: [{ message: { id: "new-during-initial" } }] }],
        historyId: "201",
      };
    };
    await collectGmailPage(context, connectionId, deps);
    await collectGmailPage(context, connectionId, deps);
    await collectGmailPage(context, connectionId, deps);
    expect(calls).toEqual(["initial:", "initial:page2", "history:100"]);
    expect(
      await db!.mercurialGmailMessage.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(3);
    const status = (await listMercurialGmailConnections(context, deps))[0];
    expect(status.importedDocuments).toBe(0);
    expect(status.progress.totalMessages).toBe(3);
    expect(status.lastSuccessfulSyncAt).toBeDefined();
  });
  it("persists messages before advancing a page and rolls both back on invalid identifiers", async () => {
    api.listMessages = async () => ({
      items: [{ id: "valid" }, { id: null as unknown as string }],
      nextPageToken: "next",
    });
    await expect(
      collectGmailPage(context, connectionId, deps),
    ).rejects.toThrow();
    const cp = await db!.mercurialGmailCheckpoint.findFirstOrThrow({
      where: { establishmentId: context.establishmentId },
    });
    expect(cp.pageToken).toBeNull();
    expect(
      await db!.mercurialGmailMessage.count({ where: { checkpointId: cp.id } }),
    ).toBe(0);
  });
  it("refreshes an expired access token once while preserving queued message progress", async () => {
    let first = true;
    api.getProfile = async () => {
      if (first) {
        first = false;
        throw new GmailApiError(401);
      }
      return { emailAddress: "synthetic@example.test", historyId: "100" };
    };
    await collectGmailPage(context, connectionId, deps);
    expect(
      await db!.mercurialGmailMessage.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(1);
  });
  it("only one concurrent message worker downloads and durably enqueues attachments", async () => {
    await collectGmailPage(context, connectionId, deps);
    let downloads = 0;
    api.getMessage = async (_t, id) => {
      downloads++;
      await new Promise((r) => setTimeout(r, 60));
      return {
        id,
        payload: {
          mimeType: "application/pdf",
          body: { data: Buffer.from("%PDF-1.7 data").toString("base64") },
        },
      };
    };
    await Promise.all([
      processNextGmailMessage(context, connectionId, deps),
      processNextGmailMessage(context, connectionId, deps),
    ]);
    expect(downloads).toBe(1);
    expect(
      await db!.mercurialImportTask.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(1);
    expect(
      (
        await db!.mercurialGmailMessage.findFirstOrThrow({
          where: { establishmentId: context.establishmentId },
        })
      ).status,
    ).toBe("processed");
  });
  it("resumes attachment downloads after a partial message without redownloading durable originals", async () => {
    await collectGmailPage(context, connectionId, deps);
    api.getMessage = async (_t, id) => ({
      id,
      payload: {
        parts: [
          { mimeType: "application/pdf", body: { attachmentId: "one" } },
          { mimeType: "application/pdf", body: { attachmentId: "two" } },
        ],
      },
    });
    const downloaded: string[] = [];
    let fail = true;
    api.getAttachment = async (_t, _m, id) => {
      downloaded.push(id);
      if (id === "two" && fail) {
        fail = false;
        throw new GmailApiError(503);
      }
      return { data: Buffer.from("%PDF-1.7 " + id).toString("base64") };
    };
    await processNextGmailMessage(context, connectionId, deps);
    await db!
      .$executeRaw`UPDATE gmail_message SET "nextAttemptAt"=NOW() WHERE "establishmentId"=${context.establishmentId}`;
    await processNextGmailMessage(context, connectionId, deps);
    expect(downloaded).toEqual(["one", "two", "two"]);
    expect(
      await db!.mercurialImportTask.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(2);
  });
  it("surfaces missing attachment content and never silently marks it processed", async () => {
    await collectGmailPage(context, connectionId, deps);
    api.getMessage = async (_t, id) => ({
      id,
      payload: {
        mimeType: "application/pdf",
        filename: "missing.pdf",
        body: {},
      },
    });
    await processNextGmailMessage(context, connectionId, deps);
    expect(
      await db!.mercurialGmailMessage.findFirstOrThrow({
        where: { establishmentId: context.establishmentId },
      }),
    ).toMatchObject({ status: "failed", lastErrorCode: "attachment_missing" });
    expect((await listMercurialGmailConnections(context, deps))[0].failureCount).toBe(
      1,
    );
  });
  it("fences a timed out attachment download before its late enqueue", async () => {
    await collectGmailPage(context, connectionId, deps);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const original = api.getMessage;
    api.getMessage = async (...args) => {
      await gate;
      return original(...args);
    };
    await processNextGmailMessage(context, connectionId, {
      ...deps,
      timeLimitMs: 20,
    });
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(
      await db!.mercurialDocument.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(0);
    expect(
      await db!.mercurialGmailMessage.findFirstOrThrow({
        where: { establishmentId: context.establishmentId },
      }),
    ).toMatchObject({ status: "queued", lastErrorCode: "gmail_timeout" });
  });
  it("surfaces an abandoned final message attempt instead of leaving it processing forever", async () => {
    await collectGmailPage(context, connectionId, deps);
    await db!
      .$executeRaw`UPDATE gmail_message SET status='processing',attempts=3,"leaseToken"='dead',"leaseUntil"=NOW()-INTERVAL '1 second' WHERE "establishmentId"=${context.establishmentId}`;
    expect(await processNextGmailMessage(context, connectionId, deps)).toBe(
      false,
    );
    expect((await listMercurialGmailConnections(context, deps))[0].failureCount).toBe(
      1,
    );
  });
  it("reports permanent attachment failures in the synchronization result", async () => {
    api.getMessage = async (_t, id) => ({
      id,
      payload: { mimeType: "application/pdf", body: {} },
    });
    const result = await synchronizeMailboxMercurial(connectionId, context.userId, {
      ...deps,
      maxPages: 3,
      maxMessages: 3,
    });
    expect(result.failures).toBe(1);
  });

  it("reports a fresh transient message failure without replacing its retry backoff", async () => {
    api.getMessage = async () => { throw new GmailApiError(503); };
    const result = await synchronizeMailboxMercurial(connectionId, context.userId, { ...deps, budgetMs: 480_000, maxMessages: 3 });
    expect(result).toMatchObject({ messages: 1, failures: 1 });
    const before = await db!.mercurialGmailMessage.findFirstOrThrow({ where: { establishmentId: context.establishmentId } });
    expect(before).toMatchObject({ status: "queued", attempts: 1, lastErrorCode: "gmail_unavailable", leaseToken: null, leaseUntil: null });
    expect(before.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    const later = await synchronizeMailboxMercurial(connectionId, context.userId, { ...deps, maxPages: 0, maxMessages: 3 });
    expect(later).toMatchObject({ messages: 0, failures: 0 });
    expect(await db!.mercurialGmailMessage.findUniqueOrThrow({ where: { id: before.id } })).toEqual(before);
  });

  it("reports a fresh transient PDF failure for the exact mailbox while retaining its queued attempt", async () => {
    const receipt = await enqueuePdf({ context, filename: "waiting.pdf", bytes: Buffer.from("%PDF-1.7 synthetic-waiting"), origin: { kind: "gmail", externalId: "attachment", connectionId } }, deps);
    const result = await synchronizeMailboxMercurial(connectionId, context.userId, { ...deps, budgetMs: 480_000, maxPages: 0, maxMessages: 0, extract: async () => { throw new ExtractionError("network", "Synthetic transport failure"); } });
    expect(result).toMatchObject({ processed: 1, failures: 1, suspended: false });
    const before = await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } });
    expect(before).toMatchObject({ status: "queued", attempts: 1, lastErrorCode: "network" });
    expect((await listMercurialGmailConnections(context, deps))[0].failureCount).toBe(0);
    expect(await synchronizeMailboxMercurial(connectionId, context.userId, { ...deps, maxPages: 0, maxMessages: 0 })).toMatchObject({ processed: 0, failures: 0 });
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } })).toEqual(before);
  });

  it("keeps an earlier attachment failure visible without failing a later healthy batch", async () => {
    await collectGmailPage(context, connectionId, deps);
    api.getMessage = async (_token, id) => ({ id, payload: { mimeType: "application/pdf", body: {} } });
    await processNextGmailMessage(context, connectionId, deps);
    const before = await db!.mercurialGmailMessage.findFirstOrThrow({ where: { establishmentId: context.establishmentId, gmailMessageId: "old" } });
    expect(before.status).toBe("failed");
    api.listHistory = async () => ({ items: [{ messages: [{ id: "later" }] }], historyId: "200" });
    api.getMessage = async (_token, id) => ({ id, payload: { mimeType: "text/plain", body: {} } });
    const result = await synchronizeMailboxMercurial(connectionId, context.userId, { ...deps, budgetMs: 480_000, maxMessages: 3 });
    expect(result.messages).toBe(1);
    expect(result.failures).toBe(0);
    expect(await db!.mercurialGmailMessage.findUniqueOrThrow({ where: { id: before.id } })).toEqual(before);
    expect((await listMercurialGmailConnections(context, deps))[0].failureCount).toBe(1);
  });

  it("reports a fresh attachment failure even when another failed message was retained", async () => {
    await collectGmailPage(context, connectionId, deps);
    api.getMessage = async (_token, id) => ({ id, payload: { mimeType: "application/pdf", body: {} } });
    await processNextGmailMessage(context, connectionId, deps);
    const before = await db!.mercurialGmailMessage.findFirstOrThrow({ where: { establishmentId: context.establishmentId, gmailMessageId: "old" } });
    api.listHistory = async () => ({ items: [{ messages: [{ id: "later" }] }], historyId: "200" });
    const result = await synchronizeMailboxMercurial(connectionId, context.userId, { ...deps, budgetMs: 480_000, maxMessages: 3 });
    expect(result.messages).toBe(1);
    expect(result.failures).toBe(1);
    expect(await db!.mercurialGmailMessage.findUniqueOrThrow({ where: { id: before.id } })).toEqual(before);
    expect((await listMercurialGmailConnections(context, deps))[0].failureCount).toBe(2);
  });

  it("keeps a retained mailbox suspension blocking without consuming another PDF attempt", async () => {
    const blocked = await enqueuePdf({
      context, filename: "blocked.pdf", bytes: Buffer.from("%PDF-1.7 synthetic-blocked"),
      origin: { kind: "gmail", externalId: "old-attachment", connectionId },
    }, deps);
    await db!.$executeRaw`UPDATE import_task SET status='suspended',"lastErrorCode"='suspended' WHERE id=${blocked.taskId} AND "establishmentId"=${context.establishmentId}`;
    const before = await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: blocked.taskId } });
    const extract = vi.fn();
    const result = await synchronizeMailboxMercurial(connectionId, context.userId, { ...deps, maxPages: 0, maxMessages: 0, extract });
    expect(result).toMatchObject({ failures: 1, suspended: true, processed: 0 });
    expect(extract).not.toHaveBeenCalled();
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: blocked.taskId } })).toEqual(before);
    expect((await listMercurialGmailConnections(context, deps))[0].failureCount).toBe(1);
  });
  it("rebuilds expired history from a fixed date with independent durable message state", async () => {
    await collectGmailPage(context, connectionId, deps);
    api.listHistory = async () => {
      throw new GmailApiError(404);
    };
    await collectGmailPage(context, connectionId, deps);
    const cp = await db!.mercurialGmailCheckpoint.findFirstOrThrow({
      where: { establishmentId: context.establishmentId },
    });
    expect(cp.initialComplete).toBe(false);
    expect(cp.historyAfter).not.toBeNull();
    api.listMessages = async () => ({
      items: [{ id: "old" }, { id: "recovered" }],
    });
    await collectGmailPage(context, connectionId, deps);
    expect(
      await db!.mercurialGmailMessage.count({ where: { checkpointId: cp.id } }),
    ).toBe(2);
  });
  it("stale collectors cannot advance cursors after takeover and failed attempts preserve success", async () => {
    await collectGmailPage(context, connectionId, deps);
    await collectGmailPage(context, connectionId, deps);
    const before = await db!.mercurialGmailCheckpoint.findFirstOrThrow({
      where: { establishmentId: context.establishmentId },
    });
    let release!: () => void;
    let entered!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const entry = new Promise<void>((r) => (entered = r));
    const stale = collectGmailPage(context, connectionId, {
      ...deps,
      api: {
        ...api,
        listHistory: async () => {
          entered();
          await gate;
          return {
            items: [{ messagesAdded: [{ message: { id: "stale" } }] }],
            nextPageToken: "stale-page",
          };
        },
      },
    });
    await entry;
    await db!
      .$executeRaw`UPDATE gmail_checkpoint SET "leaseUntil"=NOW()-INTERVAL '1 second' WHERE id=${before.id}`;
    await collectGmailPage(context, connectionId, deps);
    release();
    await stale;
    expect(
      await db!.mercurialGmailMessage.count({
        where: { checkpointId: before.id, gmailMessageId: "stale" },
      }),
    ).toBe(0);
    api.listHistory = async () => {
      throw new GmailApiError(503);
    };
    await expect(
      collectGmailPage(context, connectionId, deps),
    ).rejects.toThrow();
    const after = await db!.mercurialGmailCheckpoint.findFirstOrThrow({
      where: { id: before.id },
    });
    expect(after.lastSuccessfulSyncAt).not.toBeNull();
    expect(after.lastErrorCode).toBe("gmail_unavailable");
  });
});
