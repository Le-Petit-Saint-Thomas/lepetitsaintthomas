import { afterEach, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import * as data from "../mercurial/data";
import * as pdf from "../extraction/pdf";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { processNextImport, type ImportDependencies } from "./index";
import { logRef, withRequestLogContext } from "../server-log";
vi.mock("server-only", () => ({}));
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.useRealTimers(); });
const context = { userId: "synthetic-user", establishmentId: "synthetic-tenant" };
const envelope = (content: unknown) => JSON.stringify({ model: "deepseek-flash", choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content) } }] });

async function run(options: { deps?: ImportDependencies; failure?: "fence" | "rollback" | "commit"; conflict?: boolean; loggerFailure?: boolean; commitMetadata?: object; bytes?: Uint8Array; beforeCommit?: () => Promise<void> } = {}) {
  vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-only");
  vi.stubEnv("BETTER_AUTH_SECRET", "synthetic-mapping-key");
  const lines: string[] = []; const writes: any[] = []; const sql: string[] = [];
  let committed = false; let transaction = 0; let query = 0;
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation(line => {
    if (JSON.parse(line).event === "ai.provider.capture") {
      expect(committed).toBe(true);
      if (options.loggerFailure) throw new Error("synthetic logger failure");
    }
    lines.push(String(line));
  });
  const bytes = options.bytes ?? syntheticPdf(["Document synthetique"]);
  const tx = {
    $queryRaw: async (parts: TemplateStringsArray) => { sql.push(parts.join("?")); return ++query === 1 ? [] : [{ id: "task-synthetic", documentId: "document-synthetic", attempts: 1, revision: 7 }]; },
    $executeRaw: async () => options.failure === "fence" ? 0 : 1,
    mercurialDocument: { findFirstOrThrow: async () => ({ id: "document-synthetic", contentHash: createHash("sha256").update(bytes).digest("hex"), storageLocator: "synthetic-private" }), update: async (arg: any) => { writes.push(arg); return { ...arg.data }; } },
    mercurialDocumentOrigin: { findFirst: async () => null },
    mercurialInvoice: { findMany: async () => options.conflict ? [{ extracted: syntheticInvoice({ issues: ["previous"] }) }] : [], create: async (arg: any) => { if (options.failure === "rollback") throw new Error("synthetic rollback"); writes.push(arg); } },
    mercurialInvoiceLine: { create: async (arg: any) => { writes.push(arg); } },
    mercurialImportTask: { update: async (arg: any) => { writes.push(arg); return { id: "task-synthetic", documentId: "document-synthetic", establishmentId: "synthetic-tenant", attempts: 1, revision: 11, status: arg.data.status, ...options.commitMetadata }; } },
  };
  vi.spyOn(data, "withMercurialTransaction").mockImplementation(async (_context, operation) => {
    const n = ++transaction;
    const result = await operation(tx as never);
    if (n === 2) { await options.beforeCommit?.(); if (options.failure === "commit") throw new Error("synthetic failed commit"); committed = true; }
    return result;
  });
  const requests: string[] = [];
  const receipt = await withRequestLogContext(() => processNextImport(context, {
    provider: "deepseek", reasoningEffort: "high", identity: { buyerNames: [], buyerTaxIds: [] }, read: async () => bytes,
    providerFetch: async (_url, init) => { requests.push(String(init?.body)); return new Response(envelope({ complete: true, processedPages: [1], invoices: [syntheticInvoice({ kind: "non_invoice" })] })); },
    ...options.deps,
  }));
  return { receipt, lines, records: lines.map(line => JSON.parse(line)), writes, requests, sql };
}

it("closes the real ordinary extraction only after acknowledged commit with actual claim/commit revisions", async () => {
  const output = await run();
  expect(output.receipt?.status, JSON.stringify(output.writes)).toBe("completed");
  const summary = output.records.filter(row => row.event === "ai.provider.capture");
  expect(summary).toHaveLength(1);
  expect(summary[0].providerCapture).toMatchObject({ claimRevision: 7, committedRevision: 11, attempt: 1, taskStatus: "completed", documentStatus: "completed", callCount: 1, eventCount: 2,
    scope: { tenantRef: logRef(context.establishmentId), taskRef: logRef("task-synthetic"), documentRef: logRef("document-synthetic") }, receipt: { documentAgreement: true, complete: true, pageCount: 1, invoiceCount: 1, issueCount: 0 } });
  expect(output.records.filter(row => row.event === "ai.provider.capture.event")).toHaveLength(2);
  expect(output.sql[1]).toMatch(/RETURNING id,"documentId",attempts,revision$/);
  expect(output.requests.join("")).not.toMatch(/captureId|callId|eventSequence|claimRevision/);
});

it.each(["fence", "rollback", "commit"] as const)("does not publish closure after %s failure", async failure => {
  const output = await run({ failure });
  expect(output.receipt?.status).toBe(failure === "fence" ? "processing" : "failed");
  expect(output.records.some(row => row.event === "ai.provider.capture")).toBe(false);
});
it("contains postcommit logger failure without requeueing the completed task", async () => {
  const output = await run({ loggerFailure: true });
  expect(output.receipt?.status).toBe("completed");
  expect(output.writes.filter(write => write.data.status === "failed" || write.data.status === "queued")).toEqual([]);
});
it.each([{ revision: 7 }, { attempts: 2 }, { id: "foreign-task" }, { documentId: "foreign-document" }, { establishmentId: "foreign-tenant" }])("rejects unbound actual task metadata without changing committed outcome: %j", async commitMetadata => {
  const output = await run({ commitMetadata });
  expect(output.receipt?.status).toBe("completed"); expect(output.records.some(row => row.event === "ai.provider.capture")).toBe(false);
});
it("discards capture on assessment failure", async () => {
  const output = await run({ deps: { assess: () => { throw new Error("synthetic assessment failed"); } } });
  expect(output.receipt?.status).toBe("failed"); expect(output.records.some(row => row.event === "ai.provider.capture")).toBe(false);
});
it("custom extractors remain ineligible even if they return a complete schema-valid result", async () => {
  const output = await run({ deps: { extract: async source => ({ documentId: source.id, complete: true, pageCount: 1, invoices: [syntheticInvoice({ kind: "non_invoice" })], issues: [] }) } });
  expect(output.receipt?.status).toBe("completed"); expect(output.records.some(row => row.event === "ai.provider.capture")).toBe(false);
});
it("discards schema failures from the real ordinary provider path", async () => {
  const output = await run({ deps: { providerFetch: async () => new Response(envelope({ complete: true, processedPages: [1], invoices: [{ invalid: true }] })) } });
  expect(output.receipt?.status).toBe("failed"); expect(output.records.some(row => row.event === "ai.provider.capture")).toBe(false);
});

function fourCallFixture(mode: "success" | "failed-sibling" | "timeout-sibling" = "success") {
  vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", "visual");
  const bytes = syntheticPdf(["Fournisseur synthetique", "8 avenue des Nuages", "69001 Ville Fictive", "TVA FR00000000000", "", "", "Facture SYN-2026-001", "Date facture : 01/09/2026", "", "", "Restaurant synthetique", "12 rue des Tests", "75001 Ville Exemple", "France", "", "", "Designation Quantite PU HT Montant HT", "Cafe synthetique 8 kg 30.52 195.36", "", "", "Total HT : 195.36"]);
  const invoice = syntheticInvoice({ seller: { name: printed("Fournisseur synthetique"), address: printed("8 avenue des Nuages, 69001 Ville Fictive, France"), taxId: printed("FR00000000000") }, buyer: { name: printed("Restaurant synthetique"), address: null, taxId: null } });
  const initial = { ...invoice, lines: [syntheticLine({ netAmount: null })] };
  let releaseParty: ((response: Response) => void) | undefined;
  let financial = 0; let concurrentFinancial = false; let sawConcurrent = false; let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const deps: ImportDependencies = {
    identity: { buyerNames: ["Restaurant synthetique"], buyerTaxIds: [], buyerPostalIdentities: [{ version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant synthetique"], addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"] }] },
    providerFetch: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.max_tokens === 48000) {
        financial++;
        if (financial === 1) return new Response(envelope({})); // valid envelope, schema correction required
        if (financial === 3) { concurrentFinancial = true; await waiting; if (mode === "failed-sibling") throw new Error("synthetic financial transport failure"); }
        return new Response(envelope({ complete: true, processedPages: [1], invoices: [financial === 2 ? initial : invoice] }));
      }
      sawConcurrent = concurrentFinancial; release();
      if (mode !== "success") return new Promise<Response>(resolve => { releaseParty = resolve; });
      // The adapter can settle successfully while business evidence remains incomplete.
      return new Response(envelope({ complete: false, inspectedPages: [1], issues: [], invoices: [{ invoiceId: invoice.id, documentId: invoice.documentId, pages: [1], invoiceNumber: "SYN-2026-001", frameEvidence: [], panels: [], selectedBillingPanelIds: [], selectedIssuerPanelIds: [], issues: [] }] }));
    },
  };
  return { bytes, deps, partyStarted: waiting, concurrent: () => sawConcurrent, releaseParty: () => { expect(releaseParty).toBeTypeOf("function"); releaseParty!(new Response(envelope({}))); } };
}
it("captures both financial recoveries and joins the concurrent party branch without granting business acceptance", async () => {
  const fixture = fourCallFixture(); const output = await run(fixture);
  expect(output.receipt?.status, JSON.stringify(output.writes)).toBe("completed");
  const events = output.records.filter(row => row.event === "ai.provider.capture.event").map(row => row.providerCaptureEvent);
  expect(events.filter(e => e.diagnostic.phase === "start").map(e => e.diagnostic.stage)).toEqual(["financial", "financial-recovery", "financial-recovery", "visual-party"]);
  expect(fixture.concurrent()).toBe(true);
  const summary = output.records.find(row => row.event === "ai.provider.capture")?.providerCapture;
  expect(summary).toMatchObject({ callCount: 4, eventCount: 8 });
  expect(output.writes.filter(w => w.data.extracted).every(w => w.data.status !== "accepted" || w.data.reconciliation !== "matched" || w.data.reasons.length > 0)).toBe(true);
});
it("records a completed business conflict without treating task completion as price readiness", async () => {
  const fixture = fourCallFixture(); const output = await run({ ...fixture, conflict: true });
  expect(output.receipt?.status).toBe("completed");
  expect(output.records.find(row => row.event === "ai.provider.capture")?.providerCapture.documentStatus).toBe("conflict");
});
it("invalidates unexpected scoped activity between provisional seal and commit publication", async () => {
  const { currentProviderAttemptCapture } = await import("../extraction/provider-attempt-capture");
  const { providerDiagnostics } = await import("../extraction/provider-diagnostics");
  const { resolveModelProfile } = await import("../extraction/model-profile");
  let late!: () => void;
  const output = await run({ deps: { providerFetch: async () => {
    const capture = currentProviderAttemptCapture()!;
    late = () => capture.run(() => { const d = providerDiagnostics("role", resolveModelProfile("deepseek-v4.1-flash", "deepseek", "high")); d.dispatch(Date.now()+1000, () => 1); d.settle(); });
    return new Response(envelope({ complete: true, processedPages: [1], invoices: [syntheticInvoice({ kind: "non_invoice" })] }));
  } }, beforeCommit: async () => late() });
  expect(output.receipt?.status).toBe("completed"); expect(output.records.some(row => row.event === "ai.provider.capture")).toBe(false);
});
it("permanently discards a deadline-failed ordinary attempt when its transport later resolves", async () => {
  const bytes = syntheticPdf(["Document synthetique"]);
  const pages = await pdf.readPdf(bytes);
  vi.spyOn(pdf, "readPdf").mockResolvedValue(pages);
  await import("../extraction");
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  let release!: (response: Response) => void;
  let dispatched!: () => void;
  const started = new Promise<void>(resolve => { dispatched = resolve; });
  const pending = run({ bytes, deps: { timeLimitMs: 245_000, providerFetch: () => new Promise<Response>(resolve => { release = resolve; dispatched(); }) } });
  await started;
  await vi.advanceTimersByTimeAsync(245_000);
  const output = await pending;
  expect(output.receipt?.status).toBe("queued");
  expect(release).toBeTypeOf("function");
  release(new Response(envelope({ complete: true, processedPages: [1], invoices: [syntheticInvoice({ kind: "non_invoice" })] })));
  await vi.advanceTimersByTimeAsync(10);
  expect(output.lines.some(line => JSON.parse(line).event === "ai.provider.capture")).toBe(false);
});

// OFFLINE adapter-shaped stand-ins. No real retrieval/mapping/archival adapter is activated.
// Expected identities/revisions come from independent synthetic claim+commit fixtures above.
const digest = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const ordered = (value: any, keys: string[]) => Object.fromEntries(keys.map(key => [key, value[key]]));
const diagnosticKeys = ["stage", "phase", "provider", "model", "wireModel", "protocol", "effort", "allocatedBudgetMs", "elapsedMs", "outcome", "httpStatus", "finishCategory", "responseBytes", "usage"];
const profileKeys = ["provider", "model", "wireModel", "protocol", "effort"];
const scopeKeys = ["tenantRef", "documentRef", "taskRef"];
const receiptKeys = ["documentAgreement", "complete", "pageCount", "invoiceCount", "issueCount"];
function canonicalEvent(e: any) { return { schema: e.schema, captureId: e.captureId, scope: ordered(e.scope, scopeKeys), callId: e.callId, eventSequence: e.eventSequence,
  diagnostic: { ...ordered(e.diagnostic, diagnosticKeys), usage: e.diagnostic.usage === null ? null : ordered(e.diagnostic.usage, ["inputTokens", "outputTokens", "reasoningTokens"]) } }; }
function canonicalSummary(s: any) { return { schema: s.schema, captureId: s.captureId, scope: ordered(s.scope, scopeKeys), claimRevision: s.claimRevision, committedRevision: s.committedRevision, attempt: s.attempt, taskStatus: s.taskStatus, documentStatus: s.documentStatus, profile: ordered(s.profile, profileKeys), callCount: s.callCount, eventCount: s.eventCount,
  events: s.events.map((e: any) => ordered(e, ["sequence", "callId", "phase", "eventSha256"])), receipt: ordered(s.receipt, receiptKeys) }; }
function offlineAck(lines: string[], boundaries: { authenticatedSource?: boolean; mappingVerified?: boolean; stableKey?: boolean; durableRevision?: number; resetExcluded?: boolean; fsync?: boolean; archive?: boolean } = {}) {
  const trusted = { authenticatedSource: true, mappingVerified: true, stableKey: true, durableRevision: 11, resetExcluded: true, fsync: true, archive: true, ...boundaries };
  try {
    if (!trusted.authenticatedSource || !trusted.mappingVerified || !trusted.stableKey || !trusted.resetExcluded) return null;
    const rows = lines.map(line => ({ line, row: JSON.parse(line) }));
    const summaries = rows.filter(e => e.row.event === "ai.provider.capture");
    if (summaries.length !== 1 || Buffer.byteLength(summaries[0]!.line) > 4096) return null;
    const s = summaries[0]!.row.providerCapture;
    const mapped = { tenantRef: logRef(context.establishmentId), documentRef: logRef("document-synthetic"), taskRef: logRef("task-synthetic") };
    if (s.schema !== "provider-capture-summary-v1" || s.summarySha256 !== digest(JSON.stringify(canonicalSummary(s))) || JSON.stringify(s.scope) !== JSON.stringify(mapped)
      || s.claimRevision !== 7 || s.committedRevision !== trusted.durableRevision || s.attempt !== 1 || s.taskStatus !== "completed" || s.documentStatus !== "completed"
      || JSON.stringify(s.profile) !== JSON.stringify({ provider: "deepseek", model: "deepseek-v4.1-flash", wireModel: "deepseek-flash", protocol: "chat-completions", effort: "high" })
      || !Number.isInteger(s.callCount) || s.callCount < 1 || s.callCount > 4 || s.eventCount !== 2*s.callCount || s.events.length !== s.eventCount
      || s.receipt.documentAgreement !== true || s.receipt.complete !== true || s.receipt.issueCount !== 0 || s.receipt.pageCount !== 1 || s.receipt.invoiceCount !== 1) return null;
    const found = rows.filter(e => e.row.event === "ai.provider.capture.event");
    if (found.length !== s.eventCount) return null;
    const calls = new Map<string, string>();
    const seen = new Set<number>();
    for (const { row, line } of found) {
      const e = row.providerCaptureEvent;
      if (Buffer.byteLength(line) > 2048 || e.schema !== "provider-capture-event-v1" || e.captureId !== s.captureId || JSON.stringify(e.scope) !== JSON.stringify(s.scope)
        || JSON.stringify(ordered(e.diagnostic, profileKeys)) !== JSON.stringify(s.profile) || seen.has(e.eventSequence) || e.eventSha256 !== digest(JSON.stringify(canonicalEvent(e)))) return null;
      seen.add(e.eventSequence);
      const reference = s.events[e.eventSequence - 1];
      if (!reference || reference.sequence !== e.eventSequence || reference.callId !== e.callId || reference.phase !== e.diagnostic.phase || reference.eventSha256 !== e.eventSha256) return null;
    }
    for (const [index, reference] of s.events.entries()) {
      if (reference.sequence !== index+1 || !seen.has(index+1) || !/^[a-f0-9-]{36}$/.test(reference.callId)) return null;
      const e = found.find(item => item.row.providerCaptureEvent.eventSequence === index+1)!.row.providerCaptureEvent;
      if (reference.phase === "start") { if (calls.has(reference.callId) || e.diagnostic.outcome !== "dispatched") return null; calls.set(reference.callId, "start"); }
      else { if (reference.phase !== "settle" || calls.get(reference.callId) !== "start" || e.diagnostic.outcome !== "success") return null; calls.set(reference.callId, "settle"); }
    }
    if (calls.size !== s.callCount || [...calls.values()].some(phase => phase !== "settle") || !trusted.fsync || !trusted.archive) return null;
    // Synthetic fsync/archive ACK hashes actual retrieved bytes, separate from safe-event hashes.
    return { privateMapping: { taskId: "task-synthetic", documentId: "document-synthetic", establishmentId: context.establishmentId }, retrievedBytesSha256: digest(lines.join("\n")), complete: true };
  } catch { return null; }
}
it("requires authenticated exact-set retrieval, durable mapping and fsynced archive ACK from actual four-call logs", async () => {
  const output = await run(fourCallFixture());
  const captureLines = output.lines.filter(line => JSON.parse(line).event.startsWith("ai.provider.capture"));
  expect(offlineAck(captureLines)?.complete).toBe(true);
  expect(offlineAck([...captureLines].reverse())?.complete).toBe(true);
  for (const boundary of [{ authenticatedSource: false }, { mappingVerified: false }, { stableKey: false }, { durableRevision: 12 }, { resetExcluded: false }, { fsync: false }, { archive: false }]) expect(offlineAck(captureLines, boundary)).toBeNull();
  const records = captureLines.map(line => JSON.parse(line));
  const summaryIndex = records.findIndex(row => row.event === "ai.provider.capture");
  const eventIndex = records.findIndex(row => row.event === "ai.provider.capture.event");
  const firstId = records[eventIndex].providerCaptureEvent.callId;
  const missingPair = records.filter(row => row.providerCaptureEvent?.callId !== firstId).map(row => JSON.stringify(row));
  expect(offlineAck(missingPair)).toBeNull(); // Plausible three-call survivors cannot establish closure.
  expect(offlineAck(captureLines.filter((_line, i) => i !== eventIndex))).toBeNull();
  expect(offlineAck(captureLines.filter((_line, i) => i !== summaryIndex))).toBeNull();
  expect(offlineAck([...captureLines, captureLines[eventIndex]!])).toBeNull();
  expect(offlineAck([...captureLines, captureLines[summaryIndex]!])).toBeNull();
  expect(offlineAck(captureLines.map((line, i) => i === eventIndex || i === summaryIndex ? line.slice(0,-12) : line))).toBeNull();
  for (const mutate of [
    (r: any[]) => { r[eventIndex].providerCaptureEvent.scope.taskRef = "d".repeat(24); },
    (r: any[]) => { r[eventIndex].providerCaptureEvent.captureId = "00000000-0000-4000-8000-000000000000"; },
    (r: any[]) => { r[eventIndex].providerCaptureEvent.diagnostic.elapsedMs++; },
    (r: any[]) => { r[eventIndex].providerCaptureEvent.diagnostic.effort = "max"; },
    (r: any[]) => { r[summaryIndex].providerCapture.committedRevision++; },
    (r: any[]) => { r[summaryIndex].providerCapture.profile.effort = "max"; },
    (r: any[]) => { const s = r[summaryIndex].providerCapture; s.profile.effort = "max";
      for (const row of r.filter(row => row.providerCaptureEvent)) { const e = row.providerCaptureEvent; e.diagnostic.effort = "max"; e.eventSha256 = digest(JSON.stringify(canonicalEvent(e))); s.events[e.eventSequence-1].eventSha256 = e.eventSha256; }
      s.summarySha256 = digest(JSON.stringify(canonicalSummary(s))); },
    (r: any[]) => { const s = r[summaryIndex].providerCapture; s.committedRevision = 12; s.summarySha256 = digest(JSON.stringify(canonicalSummary(s))); },
    (r: any[]) => { const settled = r.find(row => row.providerCaptureEvent?.diagnostic.phase === "settle").providerCaptureEvent; settled.diagnostic.outcome = "network";
      settled.eventSha256 = digest(JSON.stringify(canonicalEvent(settled))); r[summaryIndex].providerCapture.events[settled.eventSequence-1].eventSha256 = settled.eventSha256;
      r[summaryIndex].providerCapture.summarySha256 = digest(JSON.stringify(canonicalSummary(r[summaryIndex].providerCapture))); },
  ]) { const altered = structuredClone(records); mutate(altered); expect(offlineAck(altered.map(row => JSON.stringify(row)))).toBeNull(); }
});

it.each(["failed-sibling", "timeout-sibling"] as const)("withholds closure with a late concurrent party after %s", async mode => {
  const fixture = fourCallFixture(mode);
  // Keep real PDF evidence, but exclude subprocess startup from this sibling-lifecycle test.
  // The ordinary four-call controls above still read and render inside the worker deadline.
  const pages = await pdf.readPdf(fixture.bytes);
  const image = await pdf.renderPdfPage(fixture.bytes, 1);
  vi.spyOn(pdf, "readPdf").mockResolvedValue(pages);
  vi.spyOn(pdf, "renderPdfPage").mockResolvedValue(image);
  vi.useFakeTimers();
  const pending = run({ ...fixture, deps: { ...fixture.deps, timeLimitMs: 245_000 } });
  await Promise.race([fixture.partyStarted, pending.then(() => { throw new Error("Ordinary extraction ended before the party sibling started"); })]);
  expect(fixture.concurrent()).toBe(true);
  if (mode === "timeout-sibling") await vi.advanceTimersByTimeAsync(245_000);
  const output = await pending;
  expect(output.receipt?.status).toBe("queued");
  const events = output.records.filter(row => row.event === "ai.provider.capture.event").map(row => row.providerCaptureEvent);
  expect(events.filter(e => e.diagnostic.phase === "start").map(e => e.diagnostic.stage)).toEqual(["financial", "financial-recovery", "financial-recovery", "visual-party"]);
  expect(output.writes.filter(w => w.data.lastErrorCode).map(w => w.data.lastErrorCode)).toEqual([mode === "failed-sibling" ? "network" : "timeout"]);
  fixture.releaseParty(); await vi.advanceTimersByTimeAsync(10);
  expect(output.lines.some(line => JSON.parse(line).event === "ai.provider.capture")).toBe(false);
});
