import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../../../libs/mercurial/database/client";
import type { AccessContext, PdfSource } from "../contracts";
import { ExtractionError } from "../extraction/errors";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import * as data from "../mercurial/data";
import { drainImports, enqueuePdf, processNextImport, retryDocument } from ".";
import { synchronizeAllMailboxesMercurial, type GmailDependencies } from "./gmail";

vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
const db = process.env.MERCURIAL_TEST_DATABASE_URL ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL) : undefined;
const suite = db ? describe : describe.skip;

suite("automatic pending PDF continuation independent of Gmail (real PostgreSQL)", () => {
  let context: AccessContext;
  let deps: GmailDependencies;
  let establishmentIds: string[];
  const fresh = async (source: PdfSource) => ({ documentId: source.id, complete: true, pageCount: 1, issues: [], invoices: [syntheticInvoice({ documentId: source.id })] });
  async function tenant(userId?: string) {
    const id = randomUUID();
    if (!userId) await db!.user.create({ data: { id, name: "Synthetic member", email: `${id}@example.test` } });
    await db!.establishment.create({ data: { id, name: "Synthetic establishment" } });
    await db!.establishmentMember.create({ data: { id, userId: userId ?? id, establishmentId: id, role: "member" } });
    establishmentIds.push(id);
    return { userId: userId ?? id, establishmentId: id };
  }
  const taskFor = (documentId: string) => db!.mercurialImportTask.findFirstOrThrow({ where: { documentId, establishmentId: context.establishmentId } });
  const queued = (target = context, suffix = "queued") => enqueuePdf({ context: target, bytes: Buffer.from(`%PDF-1.7 synthetic-${suffix}`), filename: "synthetic.pdf", origin: { kind: "upload", externalId: null, connectionId: null } }, deps);
  beforeEach(async () => {
    establishmentIds = [];
    context = await tenant();
    deps = { db, identity: { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] }, store: async (_bytes, hash) => `synthetic-private:${hash}`, extract: fresh };
    // The scheduler is global; retain real selection predicates while isolating
    // this run from the independent synthetic tenants retained by other suites.
    const findTasks = db!.mercurialImportTask.findMany.bind(db!.mercurialImportTask);
    vi.spyOn(db!.mercurialImportTask, "findMany").mockImplementation(args => findTasks({ ...args, where: { AND: [args?.where ?? {}, { establishmentId: { in: establishmentIds } }] } }) as never);
    const findConnections = db!.gmailConnection.findMany.bind(db!.gmailConnection);
    vi.spyOn(db!.gmailConnection, "findMany").mockImplementation(args => findConnections({ ...args, where: { AND: [args?.where ?? {}, { establishmentId: { in: establishmentIds } }] } }) as never);
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
  afterAll(async () => db!.$disconnect());

  it.each(["upload", "retry"])("automatically continues a deferred selected %s without a connected Gmail mailbox", async action => {
    const receipt = await queued();
    if (action === "retry") {
      await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { status: "failed", attempts: 1, lastErrorCode: "timeout" } });
      await db!.mercurialDocument.update({ where: { id: receipt.documentId }, data: { status: "failed", issues: ["timeout"] } });
      await retryDocument(context, receipt.documentId, deps);
    }
    const before = await taskFor(receipt.documentId);
    // Ten seconds spent on authentication/body/storage leaves only 270 seconds
    // after the route reserve, below the full worker plus drain admission.
    expect(await drainImports(context, { ...deps, budgetMs: 270_000, documentIds: [receipt.documentId] })).toEqual({ processed: 0, pending: 1, suspended: false });
    expect(await taskFor(receipt.documentId)).toEqual(before);
    expect(await db!.gmailConnection.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
    expect(await synchronizeAllMailboxesMercurial(deps)).toEqual({ attempted: 1, completed: 1, failed: 0, continued: 0, deferred: 0, progressed: 1 });
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "completed", attempts: before.attempts + 1, leaseToken: null, leaseUntil: null });
    expect(await db!.mercurialInvoice.count({ where: { documentId: receipt.documentId, establishmentId: context.establishmentId, status: "accepted" } })).toBe(1);
  });

  it("uses the queued tenant's current membership even when that user belongs to an older workspace", async () => {
    const older = context;
    context = await tenant(older.userId);
    const foreign = await queued(older, "foreign"), receipt = await queued(context, "selected");
    await db!.$executeRaw`UPDATE import_task SET status='processing',"leaseToken"='active-other-worker',"leaseUntil"=NOW()+INTERVAL '1 hour' WHERE id=${foreign.taskId} AND "establishmentId"=${older.establishmentId}`;
    const before = await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: foreign.taskId } });
    const extract = vi.fn(fresh);
    expect(await synchronizeAllMailboxesMercurial({ ...deps, extract })).toMatchObject({ attempted: 1, completed: 1, progressed: 1 });
    expect(extract).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: receipt.documentId }), expect.objectContaining({ establishmentId: context.establishmentId, timeBudgetMs: 240_000 }));
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: foreign.taskId } })).toEqual(before);
  });

  it("bounds each discovery pass and advances to the next tenant on a later invocation", async () => {
    const first = await queued(context, "first"), secondTenant = await tenant(), second = await queued(secondTenant, "second");
    await db!.$executeRaw`UPDATE import_task SET "nextAttemptAt"=NOW()-INTERVAL '2 hours' WHERE id=${first.taskId} AND "establishmentId"=${context.establishmentId}`;
    await db!.$executeRaw`UPDATE import_task SET "nextAttemptAt"=NOW()-INTERVAL '1 hour' WHERE id=${second.taskId} AND "establishmentId"=${secondTenant.establishmentId}`;
    const options = { ...deps, maxImportEstablishments: 1 };
    expect(await synchronizeAllMailboxesMercurial(options)).toEqual({ attempted: 1, completed: 1, failed: 0, continued: 0, deferred: 1, progressed: 1 });
    expect(await taskFor(first.documentId)).toMatchObject({ status: "completed", attempts: 1 });
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: second.taskId } })).toMatchObject({ status: "queued", attempts: 0 });
    expect(await synchronizeAllMailboxesMercurial(options)).toEqual({ attempted: 1, completed: 1, failed: 0, continued: 0, deferred: 0, progressed: 1 });
    expect(await synchronizeAllMailboxesMercurial(options)).toEqual({ attempted: 0, completed: 0, failed: 0, continued: 0, deferred: 0, progressed: 0 });
  });

  it("gives another tenant a turn before draining the first tenant's entire backlog", async () => {
    await queued(context, "first-one");
    await queued(context, "first-two");
    const secondTenant = await tenant(), second = await queued(secondTenant, "second-turn");
    expect(await synchronizeAllMailboxesMercurial(deps)).toEqual({ attempted: 2, completed: 1, failed: 0, continued: 1, deferred: 0, progressed: 2 });
    expect(await db!.mercurialImportTask.count({ where: { establishmentId: context.establishmentId, status: "queued", attempts: 0 } })).toBe(1);
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: second.taskId } })).toMatchObject({ status: "completed", attempts: 1 });
  });

  it.each(["backoff", "lease"])("does not claim or count progress for %s", async blocked => {
    const receipt = await queued();
    if (blocked === "backoff") await db!.$executeRaw`UPDATE import_task SET "nextAttemptAt"=NOW()+INTERVAL '1 hour' WHERE id=${receipt.taskId} AND "establishmentId"=${context.establishmentId}`;
    else await db!.$executeRaw`UPDATE import_task SET status='processing',"leaseToken"='active',"leaseUntil"=NOW()+INTERVAL '1 hour' WHERE id=${receipt.taskId} AND "establishmentId"=${context.establishmentId}`;
    const before = await taskFor(receipt.documentId), extract = vi.fn(fresh);
    expect(await synchronizeAllMailboxesMercurial({ ...deps, extract })).toEqual({ attempted: 0, completed: 0, failed: 0, continued: 0, deferred: 0, progressed: 0 });
    expect(extract).not.toHaveBeenCalled();
    expect(await taskFor(receipt.documentId)).toEqual(before);
  });

  it("reports tenant suspension without consuming a queued PDF attempt", async () => {
    const blocked = await queued(context, "suspended"), receipt = await queued(context, "waiting");
    await db!.$executeRaw`UPDATE import_task SET status='suspended',"lastErrorCode"='suspended' WHERE id=${blocked.taskId} AND "establishmentId"=${context.establishmentId}`;
    const before = await taskFor(receipt.documentId), extract = vi.fn(fresh);
    expect(await synchronizeAllMailboxesMercurial({ ...deps, extract })).toMatchObject({ attempted: 1, completed: 0, failed: 1, continued: 0, progressed: 0 });
    expect(extract).not.toHaveBeenCalled();
    expect(await taskFor(receipt.documentId)).toEqual(before);
  });

  it("leaves an orphaned queue visible without creating a workspace or membership", async () => {
    const receipt = await queued();
    await db!.establishmentMember.deleteMany({ where: { establishmentId: context.establishmentId } });
    const extract = vi.fn(fresh);
    expect(await synchronizeAllMailboxesMercurial({ ...deps, extract })).toEqual({ attempted: 0, completed: 0, failed: 0, continued: 0, deferred: 1, progressed: 0 });
    expect(extract).not.toHaveBeenCalled();
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "queued", attempts: 0 });
    expect(await db!.establishmentMember.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
  });

  it("rechecks membership after selecting a pending tenant", async () => {
    const receipt = await queued(), findMember = db!.establishmentMember.findFirst.bind(db!.establishmentMember);
    vi.spyOn(db!.establishmentMember, "findFirst").mockImplementationOnce(args => (async () => {
      const member = await findMember(args);
      await db!.establishmentMember.deleteMany({ where: { establishmentId: context.establishmentId } });
      return member;
    })() as never);
    const extract = vi.fn(fresh);
    expect(await synchronizeAllMailboxesMercurial({ ...deps, extract })).toMatchObject({ attempted: 1, completed: 0, failed: 1, progressed: 0 });
    expect(extract).not.toHaveBeenCalled();
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "queued", attempts: 0 });
  });

  it("reports fresh provider failure safely instead of claiming completion", async () => {
    const receipt = await queued();
    const result = await synchronizeAllMailboxesMercurial({ ...deps, extract: async () => { throw new ExtractionError("suspended", "PRIVATE_PROVIDER_RESPONSE"); } });
    expect(result).toEqual({ attempted: 1, completed: 0, failed: 1, continued: 0, deferred: 0, progressed: 1 });
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE|synthetic-private|documentId|establishmentId/);
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "suspended", attempts: 1, lastErrorCode: "suspended" });
  });

  it("reports a fresh transient failure while preserving ordinary retry backoff", async () => {
    const receipt = await queued();
    const result = await synchronizeAllMailboxesMercurial({ ...deps, extract: async () => { throw new ExtractionError("network", "Synthetic transport failure"); } });
    expect(result).toEqual({ attempted: 1, completed: 0, failed: 1, continued: 0, deferred: 0, progressed: 1 });
    const task = await taskFor(receipt.documentId);
    expect(task).toMatchObject({ status: "queued", attempts: 1, lastErrorCode: "network", leaseToken: null, leaseUntil: null });
    expect(task.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("reports an acknowledged failure even when another worker repairs it before the batch returns", async () => {
    const receipt = await queued();
    await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { attempts: 2 } });
    const transaction = data.withMercurialTransaction;
    let repaired = false;
    vi.spyOn(data, "withMercurialTransaction").mockImplementation(async (...args) => {
      const result = await transaction(...args);
      const task = await taskFor(receipt.documentId);
      if (!repaired && task.status === "failed" && task.lastErrorCode === "network") {
        repaired = true;
        await retryDocument(context, receipt.documentId, deps);
        await processNextImport(context, { ...deps, documentIds: [receipt.documentId] });
      }
      return result;
    });
    const result = await synchronizeAllMailboxesMercurial({ ...deps, extract: async () => { throw new ExtractionError("network", "Synthetic transport failure"); } });
    expect(repaired).toBe(true);
    expect(result).toMatchObject({ attempted: 1, completed: 0, failed: 1, progressed: 1 });
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "completed", attempts: 1, lastErrorCode: null });
  });

  it("does not report an old queued error as fresh when setup refunds an unstarted attempt", async () => {
    const receipt = await queued();
    await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { attempts: 1, lastErrorCode: "network" } });
    const before = await taskFor(receipt.documentId), extract = vi.fn(fresh);
    let observedNow = Date.now(), clock = vi.spyOn(Date, "now").mockReturnValue(observedNow);
    const transaction = data.withMercurialTransaction;
    let delayed = false;
    vi.spyOn(data, "withMercurialTransaction").mockImplementation(async (...args) => {
      // Keep PostgreSQL/Prisma on real time; delay only after the real claim
      // commits so setup must refund the still-owned, unstarted attempt.
      clock.mockRestore();
      const result = await transaction(...args);
      if (!delayed && (result as { task?: { id?: string } })?.task?.id === receipt.taskId) {
        delayed = true;
        observedNow += 5_000;
      }
      clock = vi.spyOn(Date, "now").mockReturnValue(observedNow);
      return result;
    });
    const result = await synchronizeAllMailboxesMercurial({ ...deps, extract });
    expect(result).toEqual({ attempted: 1, completed: 0, failed: 0, continued: 1, deferred: 0, progressed: 0 });
    expect(extract).not.toHaveBeenCalled();
    const after = await taskFor(receipt.documentId);
    expect(after).toMatchObject({ status: "queued", attempts: before.attempts, lastErrorCode: before.lastErrorCode, nextAttemptAt: before.nextAttemptAt, leaseToken: null, leaseUntil: null });
    expect(after.revision).toBeGreaterThan(before.revision);
  });

  it("retains a prior permanent failure while completing other queued work", async () => {
    const broken = await queued(context, "old-limited");
    await processNextImport(context, { ...deps, documentIds: [broken.documentId], extract: async () => { throw new ExtractionError("limit", "Synthetic PDF limit"); } });
    const before = await taskFor(broken.documentId);
    expect(before).toMatchObject({ status: "failed", attempts: 1, lastErrorCode: "limit" });
    const receipt = await queued(context, "new-valid"), extract = vi.fn(fresh);
    expect(await synchronizeAllMailboxesMercurial({ ...deps, extract })).toEqual({ attempted: 1, completed: 1, failed: 0, continued: 0, deferred: 0, progressed: 1 });
    expect(extract).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: receipt.documentId }), expect.anything());
    expect(await taskFor(broken.documentId)).toEqual(before);
    expect(await db!.mercurialDocument.findUniqueOrThrow({ where: { id: broken.documentId } })).toMatchObject({ status: "failed", issues: ["limit"] });
  });

  it("still reports a new permanent failure beside a retained failed document", async () => {
    const broken = await queued(context, "old-limited");
    const reject = async () => { throw new ExtractionError("limit", "Synthetic PDF limit"); };
    await processNextImport(context, { ...deps, documentIds: [broken.documentId], extract: reject });
    const before = await taskFor(broken.documentId), receipt = await queued(context, "new-limited");
    expect(await synchronizeAllMailboxesMercurial({ ...deps, extract: reject })).toMatchObject({ attempted: 1, completed: 0, failed: 1, progressed: 1 });
    expect(await taskFor(broken.documentId)).toEqual(before);
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "failed", attempts: 1, lastErrorCode: "limit" });
  });

  it("reports a retained document explicitly retried and failed again during the batch", async () => {
    const broken = await queued(context, "old-network");
    await db!.mercurialImportTask.update({ where: { id: broken.taskId }, data: { attempts: 2 } });
    await processNextImport(context, { ...deps, documentIds: [broken.documentId], extract: async () => { throw new ExtractionError("network", "Synthetic transport failure"); } });
    const before = await taskFor(broken.documentId);
    expect(before).toMatchObject({ status: "failed", attempts: 3, lastErrorCode: "network" });
    const receipt = await queued(context, "new-valid");
    const result = await synchronizeAllMailboxesMercurial({ ...deps, extract: async source => {
      expect(source.id).toBe(receipt.documentId);
      await retryDocument(context, broken.documentId, deps);
      await processNextImport(context, { ...deps, documentIds: [broken.documentId], extract: async () => { throw new ExtractionError("limit", "Synthetic permanent failure"); } });
      return fresh(source);
    } });
    expect(result).toMatchObject({ attempted: 1, completed: 0, failed: 1, progressed: 1 });
    const after = await taskFor(broken.documentId);
    expect(after).toMatchObject({ id: before.id, status: "failed", attempts: 1, lastErrorCode: "limit" });
    expect(after.revision).toBeGreaterThan(before.revision);
    expect(await db!.mercurialImportTask.count({ where: { establishmentId: context.establishmentId, status: "failed" } })).toBe(1);
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "completed", attempts: 1 });
  });

  it("defers a batch that cannot admit a complete extraction without consuming an attempt", async () => {
    const receipt = await queued(), before = await taskFor(receipt.documentId), extract = vi.fn(fresh);
    expect(await synchronizeAllMailboxesMercurial({ ...deps, extract, budgetMs: 270_000 })).toEqual({ attempted: 0, completed: 0, failed: 0, continued: 0, deferred: 1, progressed: 0 });
    expect(extract).not.toHaveBeenCalled();
    expect(await taskFor(receipt.documentId)).toEqual(before);
  });
});
