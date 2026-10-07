import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../../../libs/mercurial/database/client";
import type { AccessContext, ExtractedInvoice, PdfSource } from "../contracts";
import { ExtractionError } from "../extraction/errors";
import { createInventory, exportInventory, getExportSnapshot, getMercuriale, patchInventory } from "../inventory";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { fixture as nativeV3Fixture, financial, sourceAnswer, envelope, identity as nativeV3Identity } from "../extraction/native-source-v3.fixture";
import { drainImports, enqueuePdf, listDocuments, processNextImport, reassessDocument, reextractDocument, retryDocument, type ImportDependencies } from "./index";

vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
const db = process.env.MERCURIAL_TEST_DATABASE_URL ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL) : undefined;
const suite = db ? describe : describe.skip;

suite("explicit operator re-extraction (real PostgreSQL)", () => {
  let context: AccessContext;
  let deps: ImportDependencies;
  let stored: Map<string, Uint8Array>;
  const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
  const fresh = async (source: PdfSource) => {
    await source.readBytes();
    return { documentId: source.id, invoices: [syntheticInvoice({ documentId: source.id })], pageCount: 1, complete: true, issues: [] };
  };
  beforeEach(async () => {
    const id = randomUUID();
    context = { userId: id, establishmentId: id };
    await db!.user.create({ data: { id, name: "Synthetic owner", email: `${id}@example.test` } });
    await db!.establishment.create({ data: { id, name: "Synthetic establishment" } });
    await db!.establishmentMember.create({ data: { id, userId: id, establishmentId: id, role: "owner" } });
    stored = new Map();
    deps = { db, identity, extract: fresh, store: async (bytes, hash) => { stored.set(hash, bytes); return `synthetic-private:${hash}`; }, read: async locator => stored.get(locator.split(":")[1]!)! };
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
  afterAll(async () => db!.$disconnect());

  async function imported(suffix = "held", overrides: Partial<ExtractedInvoice> = { issues: ["PRIVATE_OLD_OBSERVATION"] }) {
    const receipt = await enqueuePdf({ context, bytes: Buffer.from(`%PDF-1.7\nsynthetic-${suffix}`), filename: "synthetic.pdf", origin: { kind: "upload", externalId: null, connectionId: null } }, deps);
    await processNextImport(context, { ...deps, documentIds: [receipt.documentId], extract: async source => ({ ...(await fresh(source)), invoices: [syntheticInvoice({ documentId: source.id, ...overrides })] }) });
    return receipt;
  }
  const invoiceFor = (documentId: string) => db!.mercurialInvoice.findFirstOrThrow({ where: { establishmentId: context.establishmentId, documentId } });
  const taskFor = (documentId: string) => db!.mercurialImportTask.findFirstOrThrow({ where: { establishmentId: context.establishmentId, documentId } });
  const documentFor = (id: string) => db!.mercurialDocument.findUniqueOrThrow({ where: { establishmentId_id: { establishmentId: context.establishmentId, id } } });
  const auditFor = async (id: string) => (await documentFor(id)).issues as unknown as Array<Record<string, unknown>>;

  it("obtains fresh source observations through normal assessment and preserves the original plus private audit", async () => {
    const receipt = await imported();
    const original = await documentFor(receipt.documentId), oldInvoice = await invoiceFor(receipt.documentId), oldTask = await taskFor(receipt.documentId);
    expect(oldInvoice).toMatchObject({ status: "accepted", reconciliation: "incomplete" });
    await expect(retryDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409, code: "not_retryable" });
    expect(await reextractDocument(context, receipt.documentId, deps)).toEqual({ ...receipt, status: "queued" });
    const extractor = vi.fn(fresh), reader = vi.fn(deps.read!);
    expect(await drainImports(context, { ...deps, read: reader, extract: extractor, documentIds: [receipt.documentId], maxTasks: 1 })).toEqual({ processed: 1, pending: 0, suspended: false });
    expect(extractor).toHaveBeenCalledOnce();
    expect(reader).toHaveBeenCalledWith(original.storageLocator, expect.any(AbortSignal));
    const current = await invoiceFor(receipt.documentId);
    expect(current).toMatchObject({ status: "accepted", identityKey: oldInvoice.identityKey });
    expect(current.id).not.toBe(oldInvoice.id);
    expect(await db!.mercurialInvoice.count({ where: { establishmentId: context.establishmentId, documentId: receipt.documentId } })).toBe(1);
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "completed", attempts: oldTask.attempts + 1, leaseToken: null, leaseUntil: null });
    expect(await documentFor(receipt.documentId)).toMatchObject({ contentHash: original.contentHash, storageLocator: original.storageLocator, byteSize: original.byteSize });
    const audit = (await auditFor(receipt.documentId)).find(value => value.kind === "operator_reextraction")!;
    expect(audit).toMatchObject({ version: 1, establishmentId: context.establishmentId, documentId: receipt.documentId, contentHash: original.contentHash, pending: false, actorUserId: context.userId });
    expect((audit.invoices as Array<{ extracted: unknown }>)[0]!.extracted).toEqual(oldInvoice.extracted);
    expect(JSON.stringify(await listDocuments(context, deps))).not.toMatch(/PRIVATE_OLD_OBSERVATION|operator_reextraction|synthetic-private/);
    expect((await getMercuriale(context, "2026-09-01", db))[0]).toMatchObject({ unitPrice: "24.42", status: "ready" });
  });

  it("retains old observations and the pending audit after a failed fresh extraction", async () => {
    const receipt = await imported();
    const before = await invoiceFor(receipt.documentId);
    await reextractDocument(context, receipt.documentId, deps);
    expect((await processNextImport(context, { ...deps, documentIds: [receipt.documentId], extract: async () => { throw new ExtractionError("invalid_response", "PRIVATE_NEW_RESPONSE_FAILURE"); } }))?.status).toBe("failed");
    expect(await invoiceFor(receipt.documentId)).toEqual(before);
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "failed", attempts: 2, lastErrorCode: "invalid_response" });
    expect((await auditFor(receipt.documentId)).find(value => value.kind === "operator_reextraction")).toMatchObject({ pending: true });
    await expect(retryDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409 });
    await expect(reextractDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409 });
  });

  it("re-extracts an indeterminate invoice while saved reassessment does not obtain fresh observations", async () => {
    const receipt = await imported("indeterminate", { buyer: { name: null, taxId: null, address: null } });
    expect((await invoiceFor(receipt.documentId)).status).toBe("indeterminate");
    const extractor = vi.fn(fresh), reader = vi.fn(deps.read!);
    expect(await reassessDocument(context, receipt.documentId, { ...deps, read: reader, extract: extractor })).toEqual({ documentId: receipt.documentId, readyPrices: 0 });
    expect(reader).not.toHaveBeenCalled();
    expect(extractor).not.toHaveBeenCalled();
    await reextractDocument(context, receipt.documentId, deps);
    await processNextImport(context, { ...deps, documentIds: [receipt.documentId], read: reader, extract: extractor });
    expect(extractor).toHaveBeenCalledOnce();
    expect((await invoiceFor(receipt.documentId)).status).toBe("accepted");
  });

  it.each(["success", "suspended"] as const)("uses the real extractor and mocked provider transport for fresh %s recovery", async outcome => {
    const privateStorage = await mkdtemp(path.join(os.tmpdir(), "synthetic-reextract-"));
    vi.stubEnv("MERCURIAL_RECEIPT_STORAGE", privateStorage);
    vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-direct-key");
    vi.stubEnv("MERCURIAL_CLEF_URL", undefined); vi.stubEnv("MERCURIAL_CLEF_KEY", undefined);
    try {
      const { bytes } = await nativeV3Fixture();
      const receipt = await enqueuePdf({ context, bytes, filename: "synthetic.pdf", origin: { kind: "upload", externalId: null, connectionId: null } }, deps);
      await processNextImport(context, { ...deps, identity: nativeV3Identity, documentIds: [receipt.documentId], extract: async source => ({ documentId: source.id, complete: true, pageCount: 1, issues: [], invoices: [{ ...financial(source.id), issues: ["PRIVATE_OLD_OBSERVATION"] }] }) });
      const oldInvoice = await invoiceFor(receipt.documentId);
      await reextractDocument(context, receipt.documentId, deps);
      const requests: Request[] = [];
      const result = await processNextImport(context, { ...deps, identity: nativeV3Identity, extract: undefined, nativeSourceVersion: "native-source-v3",
        documentIds: [receipt.documentId], provider: "deepseek", model: "deepseek-v4.1-flash", reasoningEffort: "high",
        providerFetch: async (url, init) => {
          const request = new Request(url, init); requests.push(request.clone());
          if (outcome === "suspended") return new Response("synthetic provider denial", { status: 403 });
          const body = await request.json(), input = body.messages[1].content.find((part: any) => part.type === "text" && part.text.startsWith('{"version":3'));
          return new Response(envelope(input ? sourceAnswer(JSON.parse(input.text).registry) : { complete: true, processedPages: [1], invoices: [financial(receipt.documentId)] }));
        },
      });
      expect(requests.every(request => request.url === "https://api.deepseek.com/chat/completions")).toBe(true);
      expect(result?.status).toBe(outcome === "success" ? "completed" : "suspended");
      // V3 always performs the financial recheck before its source response.
      expect(requests.length).toBe(outcome === "success" ? 3 : 1);
      if (outcome === "success") {
        const current = await invoiceFor(receipt.documentId);
        expect(current).toMatchObject({ status: "accepted", reasons: [], reconciliation: "matched" });
        expect(current.id).not.toBe(oldInvoice.id);
        expect(await db!.mercurialInvoiceLine.count({ where: { invoiceId: current.id, status: "ready" } })).toBe(1);
      } else {
        expect(await invoiceFor(receipt.documentId)).toEqual(oldInvoice);
        expect((await drainImports(context, { ...deps, documentIds: [receipt.documentId] })).suspended).toBe(true);
      }
      const audit = (await auditFor(receipt.documentId)).find(value => value.kind === "operator_reextraction")!;
      expect(audit.pending).toBe(outcome !== "success");
      expect((audit.invoices as Array<{ extracted: unknown }>)[0]!.extracted).toEqual(oldInvoice.extracted);
    } finally { await rm(privateStorage, { recursive: true, force: true }); }
  });

  it("rejects changed original bytes without publishing new observations", async () => {
    const receipt = await imported();
    const before = await invoiceFor(receipt.documentId);
    await reextractDocument(context, receipt.documentId, deps);
    const extracted = vi.fn(async (source: PdfSource) => fresh(source));
    expect((await processNextImport(context, { ...deps, documentIds: [receipt.documentId], extract: extracted, read: async () => Buffer.from("%PDF-1.7\nchanged-private-original") }))?.status).toBe("failed");
    expect((await taskFor(receipt.documentId)).lastErrorCode).toBe("corrupt_pdf");
    expect(await invoiceFor(receipt.documentId)).toEqual(before);
    expect((await auditFor(receipt.documentId)).find(value => value.kind === "operator_reextraction")).toMatchObject({ pending: true });
  });

  it.each(["lease", "revision", "snapshot", "document_state", "history_reference"] as const)("does not replace observations after a concurrent %s change", async condition => {
    const receipt = await imported("changed-snapshot", { lines: [syntheticLine({ quantity: null })] });
    const before = await invoiceFor(receipt.documentId);
    await reextractDocument(context, receipt.documentId, deps);
    let enter!: () => void, release!: () => void;
    const started = new Promise<void>(resolve => { enter = resolve; }), waiting = new Promise<void>(resolve => { release = resolve; });
    const work = processNextImport(context, { ...deps, documentIds: [receipt.documentId], extract: async source => { const result = await fresh(source); enter(); await waiting; return result; } });
    await started;
    if (condition === "lease") await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { leaseToken: "another-worker", revision: { increment: 1 } } });
    if (condition === "revision") await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { revision: { increment: 1 } } });
    if (condition === "snapshot") await db!.mercurialInvoice.update({ where: { id: before.id }, data: { reasons: ["concurrent-change"] } });
    if (condition === "document_state") await db!.mercurialDocument.update({ where: { id: receipt.documentId }, data: { status: "failed" } });
    if (condition === "history_reference") await createInventory(context, "2026-09-01", db);
    const retained = await invoiceFor(receipt.documentId);
    release();
    expect((await work)?.status).toBe(["lease", "revision"].includes(condition) ? "processing" : "failed");
    expect(await invoiceFor(receipt.documentId)).toEqual(retained);
    expect((await auditFor(receipt.documentId)).find(value => value.kind === "operator_reextraction")).toMatchObject({ pending: true });
  });

  it("keeps the audit when expired final-attempt maintenance fails a recovery", async () => {
    const receipt = await imported();
    const before = await invoiceFor(receipt.documentId);
    await reextractDocument(context, receipt.documentId, deps);
    await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { status: "processing", attempts: 3, leaseToken: "expired-worker", leaseUntil: new Date(Date.now() - 1_000) } });
    await db!.mercurialDocument.update({ where: { id: receipt.documentId }, data: { status: "processing" } });
    expect(await processNextImport(context, { ...deps, documentIds: [receipt.documentId] })).toBeNull();
    expect(await taskFor(receipt.documentId)).toMatchObject({ status: "failed", attempts: 3, lastErrorCode: "timeout" });
    expect(await invoiceFor(receipt.documentId)).toEqual(before);
    expect((await auditFor(receipt.documentId)).find(value => value.kind === "operator_reextraction")).toMatchObject({ pending: true });
  });

  it("bounds repeated audit history without resetting completed attempts", async () => {
    const receipt = await imported();
    const held = { ...deps, documentIds: [receipt.documentId], extract: async (source: PdfSource) => ({ ...(await fresh(source)), invoices: [syntheticInvoice({ documentId: source.id, issues: ["PRIVATE_STILL_INCOMPLETE"] })] }) };
    for (let expectedAttempts = 2; expectedAttempts <= 3; expectedAttempts++) {
      await reextractDocument(context, receipt.documentId, deps);
      await processNextImport(context, held);
      expect(await taskFor(receipt.documentId)).toMatchObject({ status: "completed", attempts: expectedAttempts });
    }
    const before = await documentFor(receipt.documentId);
    expect((await auditFor(receipt.documentId)).filter(value => value.kind === "operator_reextraction")).toHaveLength(2);
    // Even a separate explicit historical attempt reset must not grow the audit.
    await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { attempts: 0 } });
    await expect(reextractDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409 });
    expect(await documentFor(receipt.documentId)).toEqual(before);
  });

  it("ordinary explicit timeout retry keeps the pending audit and avoids self-duplicate publication", async () => {
    const receipt = await imported();
    await reextractDocument(context, receipt.documentId, deps);
    await processNextImport(context, { ...deps, documentIds: [receipt.documentId], extract: async () => { throw new ExtractionError("timeout", "Synthetic timeout"); } });
    await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { status: "failed" } });
    await retryDocument(context, receipt.documentId, deps);
    expect((await auditFor(receipt.documentId)).find(value => value.kind === "operator_reextraction")).toMatchObject({ pending: true });
    expect((await processNextImport(context, { ...deps, documentIds: [receipt.documentId] }))?.status).toBe("completed");
    expect((await invoiceFor(receipt.documentId)).status).toBe("accepted");
  });

  it("requires explicit owner authority and rejects a foreign tenant's document", async () => {
    const receipt = await imported();
    const before = await documentFor(receipt.documentId);
    await db!.establishmentMember.update({ where: { id: context.userId }, data: { role: "member" } });
    await expect(reextractDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 403 });
    expect(await documentFor(receipt.documentId)).toEqual(before);
    await db!.establishmentMember.update({ where: { id: context.userId }, data: { role: "owner" } });
    await expect(reextractDocument({ ...context, establishmentId: randomUUID() }, receipt.documentId, deps)).rejects.toMatchObject({ status: 403 });
    await expect(reextractDocument(context, "foreign-document", deps)).rejects.toMatchObject({ status: 409 });
  });

  it("allows only one concurrent recovery request and fences saved reassessment", async () => {
    const receipt = await imported();
    const results = await Promise.allSettled([reextractDocument(context, receipt.documentId, deps), reextractDocument(context, receipt.documentId, deps)]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(result => result.status === "rejected")).toHaveLength(1);
    expect((await auditFor(receipt.documentId)).filter(value => value.kind === "operator_reextraction")).toHaveLength(1);
    await expect(reassessDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409 });
  });

  it.each(["ready_price", "active_lease", "exhausted_attempts", "provider_suspension"] as const)("rejects recovery across %s without mutating retained observations", async condition => {
    const receipt = await imported();
    if (condition === "ready_price") {
      const invoice = await invoiceFor(receipt.documentId);
      await db!.mercurialInvoiceLine.updateMany({ where: { invoiceId: invoice.id }, data: { status: "ready", unitPrice: "24.42" } });
    } else if (condition === "active_lease") await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { leaseToken: "synthetic-active", leaseUntil: new Date(Date.now() + 280_000) } });
    else if (condition === "exhausted_attempts") await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { attempts: 3 } });
    else {
      const denied = await enqueuePdf({ context, bytes: Buffer.from("%PDF-1.7\nsynthetic-denied"), filename: "synthetic.pdf", origin: { kind: "upload", externalId: null, connectionId: null } }, deps);
      await processNextImport(context, { ...deps, documentIds: [denied.documentId], extract: async () => { throw new ExtractionError("suspended", "Synthetic denial"); } });
    }
    const before = await invoiceFor(receipt.documentId), taskBefore = await taskFor(receipt.documentId), documentBefore = await documentFor(receipt.documentId);
    await expect(reextractDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409 });
    expect(await invoiceFor(receipt.documentId)).toEqual(before);
    expect(await taskFor(receipt.documentId)).toEqual(taskBefore);
    expect(await documentFor(receipt.documentId)).toEqual(documentBefore);
  });

  it.each(["duplicate", "conflict"] as const)("retains normal %s rules against another document", async expected => {
    const receipt = await imported("held-identity", { issues: ["PRIVATE_OLD_OBSERVATION"], number: printed("SYN-HELD") });
    await imported("already-published", expected === "duplicate" ? {} : { totals: { net: printed("200"), tax: printed("40"), gross: printed("240") }, lines: [syntheticLine({ netAmount: printed("200") })] });
    await reextractDocument(context, receipt.documentId, deps);
    await processNextImport(context, { ...deps, documentIds: [receipt.documentId] });
    expect((await invoiceFor(receipt.documentId)).status).toBe(expected);
    expect(await db!.mercurialInvoiceLine.count({ where: { establishmentId: context.establishmentId, invoiceId: (await invoiceFor(receipt.documentId)).id, status: "ready" } })).toBe(0);
  });

  it("rolls back replacement if fresh persistence fails after removing the old nonusable rows", async () => {
    const receipt = await imported();
    const before = await invoiceFor(receipt.documentId);
    const linesBefore = await db!.mercurialInvoiceLine.findMany({ where: { invoiceId: before.id } });
    await reextractDocument(context, receipt.documentId, deps);
    const original = db!.$transaction.bind(db!);
    const transaction = vi.spyOn(db!, "$transaction").mockImplementation(async (operation: any, options: any) => original(async tx => {
      const wrapped = { ...tx, mercurialInvoiceLine: { ...tx.mercurialInvoiceLine, create: () => { throw new Error("Synthetic persistence failure"); } } };
      return operation(wrapped);
    }, options));
    try { expect((await processNextImport(context, { ...deps, documentIds: [receipt.documentId] }))?.status).toBe("failed"); }
    finally { transaction.mockRestore(); }
    expect(await invoiceFor(receipt.documentId)).toEqual(before);
    expect(await db!.mercurialInvoiceLine.findMany({ where: { invoiceId: before.id } })).toEqual(linesBefore);
    expect((await auditFor(receipt.documentId)).find(value => value.kind === "operator_reextraction")).toMatchObject({ pending: true });
  });

  it("keeps the latest incomplete hold visible before, during and after a failed recovery", async () => {
    await imported("old-ready", { number: printed("SYN-OLD"), date: printed("2026-08-01") });
    const receipt = await imported("latest-incomplete", { lines: [syntheticLine({ quantity: null })] });
    const assertHold = async () => expect((await getMercuriale(context, "2026-09-01", db))[0]).toMatchObject({ documentId: receipt.documentId, status: "incomplete", unitPrice: null });
    await assertHold();
    await reextractDocument(context, receipt.documentId, deps);
    await assertHold();
    let enter!: () => void, release!: () => void;
    const started = new Promise<void>(resolve => { enter = resolve; }), waiting = new Promise<void>(resolve => { release = resolve; });
    const work = processNextImport(context, { ...deps, documentIds: [receipt.documentId], extract: async () => { enter(); await waiting; throw new ExtractionError("suspended", "Synthetic denial"); } });
    await started;
    await assertHold();
    release();
    expect((await work)?.status).toBe("suspended");
    await assertHold();
    expect((await drainImports(context, { ...deps, documentIds: [] })).suspended).toBe(true);
  });

  it.each(["failed", "queued"])("keeps the incomplete hold after recovery becomes %s", async expected => {
    await imported("old-ready", { number: printed("SYN-OLD"), date: printed("2026-08-01") });
    const receipt = await imported("latest-incomplete", { lines: [syntheticLine({ quantity: null })] });
    await reextractDocument(context, receipt.documentId, deps);
    await processNextImport(context, { ...deps, documentIds: [receipt.documentId], extract: async () => { throw new ExtractionError(expected === "failed" ? "invalid_response" : "timeout", "Synthetic recovery failure"); } });
    expect((await taskFor(receipt.documentId)).status).toBe(expected);
    expect((await getMercuriale(context, "2026-09-01", db))[0]).toMatchObject({ documentId: receipt.documentId, status: "incomplete", unitPrice: null });
  });

  it.each(["version", "hash", "tenant", "line", "eligibility", "pending"])("does not expose recovery holds with invalid %s binding", async invalid => {
    const receipt = await imported("latest-incomplete", { lines: [syntheticLine({ quantity: null })] });
    await reextractDocument(context, receipt.documentId, deps);
    const issues = await auditFor(receipt.documentId), audit = issues.find(value => value.kind === "operator_reextraction")!;
    if (invalid === "version") audit.version = "1";
    if (invalid === "hash") audit.contentHash = "a".repeat(64);
    if (invalid === "tenant") audit.establishmentId = randomUUID();
    if (invalid === "line") (audit.lines as Array<Record<string, unknown>>)[0]!.id = randomUUID();
    if (invalid === "eligibility") (audit.invoices as Array<Record<string, unknown>>)[0]!.status = "indeterminate";
    if (invalid === "pending") audit.pending = false;
    await db!.mercurialDocument.update({ where: { id: receipt.documentId }, data: { issues: issues as any } });
    expect(await getMercuriale(context, "2026-09-01", db)).toEqual([]);
  });

  it("refuses replacement of incomplete rows already referenced by an inventory snapshot", async () => {
    const receipt = await imported("referenced-incomplete", { lines: [syntheticLine({ quantity: null })] });
    await createInventory(context, "2026-09-01", db);
    const before = await invoiceFor(receipt.documentId);
    await expect(reextractDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409 });
    expect(await invoiceFor(receipt.documentId)).toEqual(before);
  });

  it("preserves references in immutable exports after the counted inventory line was removed", async () => {
    const receipt = await imported("exported-incomplete", { lines: [syntheticLine({ quantity: null })] });
    const inventory = await createInventory(context, "2026-09-01", db);
    const counted = await patchInventory(context, { inventoryId: inventory.id, expectedRevision: inventory.revision, operation: "update", lineId: inventory.lines[0]!.id, changes: { quantity: "0" } }, db);
    const snapshot = await exportInventory(context, inventory.id, counted.revision, db);
    await patchInventory(context, { inventoryId: inventory.id, expectedRevision: counted.revision, operation: "remove", lineId: counted.lines[0]!.id }, db);
    expect(await db!.mercurialInventoryLine.count({ where: { establishmentId: context.establishmentId, sourceLineId: snapshot.lines[0]!.sourceLineId } })).toBe(0);
    const before = await invoiceFor(receipt.documentId);
    await expect(reextractDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409 });
    expect(await invoiceFor(receipt.documentId)).toEqual(before);
    expect(await getExportSnapshot(context, snapshot.id, db)).toEqual(snapshot);
  });

  it("does not treat another tenant's export JSON as authority over the selected source", async () => {
    const receipt = await imported("foreign-export-reference", { lines: [syntheticLine({ quantity: null })] });
    const invoice = await invoiceFor(receipt.documentId), line = await db!.mercurialInvoiceLine.findFirstOrThrow({ where: { invoiceId: invoice.id } });
    const foreign = randomUUID(), inventoryId = randomUUID(), snapshotId = randomUUID();
    await db!.establishment.create({ data: { id: foreign, name: "Foreign synthetic establishment" } });
    await db!.mercurialInventory.create({ data: { id: inventoryId, establishmentId: foreign, date: new Date("2026-09-01") } });
    await db!.mercurialExportSnapshot.create({ data: { id: snapshotId, establishmentId: foreign, inventoryId, revision: 0, date: new Date("2026-09-01"), total: "0",
      lines: [{ id: randomUUID(), sourceLineId: line.id, variantKey: line.variantKey, supplierName: invoice.supplierName, supplierReference: line.supplierReference,
        description: line.description, unit: line.unit, unitPrice: null, quantity: "0", position: 1, value: "0" }],
    } });
    const retainedForeign = await db!.mercurialExportSnapshot.findUniqueOrThrow({ where: { id: snapshotId } });
    await reextractDocument(context, receipt.documentId, deps);
    expect((await processNextImport(context, { ...deps, documentIds: [receipt.documentId] }))?.status).toBe("completed");
    expect((await invoiceFor(receipt.documentId)).status).toBe("accepted");
    expect(await db!.mercurialExportSnapshot.findUniqueOrThrow({ where: { id: snapshotId } })).toEqual(retainedForeign);
  });
});
