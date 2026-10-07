import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { fixture, identity } from "./native-source-v3.fixture";
import { buildNativeSourceV3Registry } from "./native-source-v3";
import { responseJsonSchema, responseSchema } from "./response-schema";
import { syntheticInvoice } from "../test-fixtures/mercurial";

test("financial provider schema excludes private V3 bindings", () => {
  expect(JSON.stringify(responseJsonSchema)).not.toContain("nativeSourceV3");
  expect(responseSchema.safeParse({ complete: true, processedPages: [1], invoices: [{ ...syntheticInvoice(), nativeSourceV3: { supported: true } }] }).success).toBe(false);
});
test("source-only V3 uses the same bounded native transport with full original catalog, negative flag and compact registry", async () => {
  const { page, catalog } = await fixture();
  const registry = buildNativeSourceV3Registry(catalog, identity)!;
  const api = await import("./native-party-atom-provider");
  expect(typeof api.inferNativeSourceV3).toBe("function");
  let body: any;
  const answer = { version: 3, complete: true, groups: registry.groups.map(g => ({ id: g.id, role: g.kind })),
    rows: registry.table.rows.map(r => ({ id: r.id, billedRole: "product", amountRole: "extended_net_before_tax", continuations: Array(r.continuationCount).fill("same_billed_row") })),
    banks: registry.groups.filter(g => g.bank).map(g => ({ id: g.id, role: "bank_institution_only" })), buyer: "supported", frame: "supported", issuerLink: "supported", image: "issuer_mark_only", imageIssuerLink: "supported", issues: [], conflicts: [] };
  const result = await api.inferNativeSourceV3({ ...page, image: "data:image/png;base64,cG5n" }, catalog, registry, { documentId: "doc", invoiceId: "invoice", apiKey: "synthetic", provider: "deepseek", model: "deepseek-v4.1-flash", reasoningEffort: "high", fetch: async (_url, init) => {
    body = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ model: "deepseek-flash", choices: [{ finish_reason: "stop", message: { content: JSON.stringify(answer) } }] }));
  } });
  expect(result).toEqual(answer);
  expect(JSON.stringify(body)).toContain('positiveGeometry');
  expect(JSON.stringify(body)).not.toContain('observedDigest');
  expect(JSON.stringify(body)).not.toContain('priceBasis');
  expect(body.reasoning_effort).toBe("high");
});

import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { vi } from "vitest";
import { extractInvoices } from "./index";
import { financial, sourceAnswer, envelope } from "./native-source-v3.fixture";
import { resolveNativeSourceV3Context } from "./source-proof-receipts";
import { assessInvoice } from "../pricing/assessment";

// Two native PDF parses and a cold TypeScript replay need an integration budget.
// A harness timeout must not strand cleanup while the next case stubs its env.
test.each([false, true])("actual PDF and fake HTTP (A aliases=%s) retain two amounts, independent pack and unknown-unit null through a real child", async aliases => {
  const storage = await mkdtemp(path.join(os.tmpdir(), "native-v3-pipeline-"));
  vi.stubEnv("MERCURIAL_RECEIPT_STORAGE", storage); vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-no-network");
  try {
    const { bytes, catalog } = await fixture(undefined, aliases ? fields => {
      fields.splice(fields.findIndex(f => f[0] === "brut"), 1);
      fields.find(f => f[1] === 740 && f[2] === 712)![0] = "T";
    } : undefined); let calls = 0;
    const observed = financial();
    const result = await extractInvoices({ id: observed.documentId, hash: catalog.sourceHash, origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes }, {
      provider: "deepseek", model: "deepseek-v4.1-flash", reasoningEffort: "high", trustedIdentity: identity,
      nativeSourceVersion: "native-source-v3", establishmentId: "tenant-synthetic",
      providerFetch: async (_url, init) => {
        calls++; const body = JSON.parse(String(init?.body));
        const user = body.messages[1].content;
        const input = user.find((p: any) => p.type === "text" && p.text.startsWith('{"version":3'));
        return new Response(envelope(input ? sourceAnswer(JSON.parse(input.text).registry) : { complete: true, processedPages: [1], invoices: [structuredClone(observed)] }));
      },
    });
    expect(calls).toBeLessThanOrEqual(4);
    expect(result.invoices[0]?.nativeSourceV3?.manifestRef).toBeTruthy();
    const invoice = result.invoices[0]!;
    const capability = await resolveNativeSourceV3Context(invoice, identity, { establishmentId: "tenant-synthetic", documentId: observed.documentId });
    expect(capability).not.toBeNull();
    const assessed = assessInvoice(invoice, identity, capability!);
    expect(assessed.reconciliation).toBe("matched");
    expect(assessed.status).toBe("accepted");
    expect(assessed.reasons).toEqual([]);
    expect(assessed.lines.map(l => l.reasons)).toEqual([[], ["base_quantity_unestablished"]]);
    expect(assessed.lines.map(l => l.netAmount)).toEqual(["20", "12"]);
    expect(assessed.lines.map(l => l.status)).toEqual(["ready", "incomplete"]);
    expect(assessed.lines[1]).toMatchObject({ baseQuantity: null, unit: null, unitPrice: null });
    expect(invoice.lines).toEqual(observed.lines); expect(invoice.issues).toEqual([]);
    expect(assessInvoice(invoice, identity).lines.every(l => l.unitPrice === null)).toBe(true);
    expect(assessInvoice(structuredClone(invoice), identity, capability!).lines[0]?.status).toBe("ready");
    expect(assessInvoice(invoice, identity, structuredClone(capability!)).lines.every(l => l.unitPrice === null)).toBe(true);
    const changed = structuredClone(invoice); changed.lines[0]!.netAmount!.evidence[0]!.text += " changed";
    expect(assessInvoice(changed, identity, capability!).lines.every(l => l.unitPrice === null)).toBe(true);
    expect(await resolveNativeSourceV3Context(invoice, { ...identity, buyerTaxIds: ["changed"] }, { establishmentId: "tenant-synthetic", documentId: invoice.documentId })).toBeNull();
    expect(await resolveNativeSourceV3Context(invoice, identity, { establishmentId: "another-tenant", documentId: invoice.documentId })).toBeNull();
    const savedInvoice = path.join(storage, "private-invoice.json");
    await writeFile(savedInvoice, JSON.stringify({ invoice, identity }));
    const script = `const fs = await import("node:fs/promises");
      const receipts = await import("./lib/extraction/source-proof-receipts.ts");
      const assessment = await import("./lib/pricing/assessment.ts");
      const { invoice, identity } = JSON.parse(await fs.readFile(process.argv[1], "utf8"));
      const capability = await (receipts.default ?? receipts).resolveNativeSourceV3Context(invoice, identity, { establishmentId: "tenant-synthetic", documentId: invoice.documentId });
      if (!capability) throw new Error("fresh private replay unavailable");
      const result = (assessment.default ?? assessment).assessInvoice(invoice, identity, capability);
      process.stdout.write(JSON.stringify({ reconciliation: result.reconciliation, lines: result.lines.map(l => ({ amount: l.netAmount, status: l.status, price: l.unitPrice })) }));`;
    const restarted = await promisify(execFile)(process.execPath, ["--conditions=react-server", "--import", "tsx", "--input-type=module", "-e", script, savedInvoice], { cwd: process.cwd(), env: process.env, timeout: 10_000 });
    expect(JSON.parse(restarted.stdout)).toEqual({ reconciliation: "matched", lines: [{ amount: "20", status: "ready", price: "1.66666667" }, { amount: "12", status: "incomplete", price: null }] });
    const manifestPath = path.join(storage, invoice.nativeSourceV3!.manifestRef!);
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    expect(manifest).toMatchObject({ version: 3, replay: "native-source-v3-replay-1", verifier: "native-source-v3-verifier-3" });
    const originalManifestBytes = await readFile(manifestPath);
    for (const mutate of [
      (m: any) => { m.replay = "native-source-v3-replay-unknown"; },
      (m: any) => { m.verifier = "native-source-v3-verifier-unknown"; },
      (m: any) => { m.verifier = "native-source-v3-verifier-2"; },
      (m: any) => { m.selected.reverse(); },
      (m: any) => { m.receipts[1].attempt = m.receipts[0].attempt; },
      (m: any) => { m.registry.sha256 = "0".repeat(64); },
      (m: any) => { m.image.length++; },
      (m: any) => { m.receipts[0].request.sha256 = "0".repeat(64); },
    ]) {
      const altered = structuredClone(manifest); mutate(altered);
      await writeFile(manifestPath, JSON.stringify(altered));
      expect(await resolveNativeSourceV3Context(invoice, identity, { establishmentId: "tenant-synthetic", documentId: invoice.documentId })).toBeNull();
    }
    await writeFile(manifestPath, originalManifestBytes);
    const requestPath = path.join(storage, manifest.receipts[0].request.locator);
    const originalRequestBytes = await readFile(requestPath);
    const requestWithForeignSource = JSON.parse(originalRequestBytes.toString("utf8"));
    requestWithForeignSource.messages[1].content.find((part: any) => part.type === "text" && part.text.startsWith("PAGE ")).text = "PAGE 1\nForeign document";
    const foreignRequestBytes = Buffer.from(JSON.stringify(requestWithForeignSource));
    const foreignManifest = structuredClone(manifest);
    foreignManifest.receipts[0].request.length = foreignRequestBytes.length;
    foreignManifest.receipts[0].request.sha256 = createHash("sha256").update(foreignRequestBytes).digest("hex");
    await writeFile(requestPath, foreignRequestBytes);
    await writeFile(manifestPath, JSON.stringify(foreignManifest));
    expect(await resolveNativeSourceV3Context(invoice, identity, { establishmentId: "tenant-synthetic", documentId: invoice.documentId })).toBeNull();
    await writeFile(requestPath, originalRequestBytes);
    await writeFile(manifestPath, originalManifestBytes);
    const responsePath = path.join(storage, manifest.receipts[0].response.locator);
    const originalBytes = await readFile(responsePath);
    await writeFile(responsePath, Buffer.from("tampered"));
    expect(await resolveNativeSourceV3Context(invoice, identity, { establishmentId: "tenant-synthetic", documentId: invoice.documentId })).toBeNull();
    await writeFile(responsePath, originalBytes);
    await rm(responsePath);
    expect(await resolveNativeSourceV3Context(invoice, identity, { establishmentId: "tenant-synthetic", documentId: invoice.documentId })).toBeNull();

  } finally { vi.unstubAllEnvs(); await rm(storage, { recursive: true, force: true }); }
}, 20_000);

test("V3 amount support cannot create a missing independently observed billed-pack price basis", async () => {
  const storage = await mkdtemp(path.join(os.tmpdir(), "v3-no-basis-"));
  vi.stubEnv("MERCURIAL_RECEIPT_STORAGE", storage); vi.stubEnv("DEEPSEEK_API_KEY", "synthetic");
  try {
    const { bytes, catalog } = await fixture(); const observed = financial(); observed.lines[0]!.priceBasis = null;
    const result = await extractInvoices({ id: observed.documentId, hash: catalog.sourceHash, origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes }, {
      nativeSourceVersion: "native-source-v3", establishmentId: "tenant-synthetic", provider: "deepseek", reasoningEffort: "high", trustedIdentity: identity,
      providerFetch: async (_url, init) => {
        const request = JSON.parse(String(init?.body)); const input = request.messages[1].content.find((p: any) => p.type === "text" && p.text.startsWith('{"version":3'));
        return new Response(envelope(input ? sourceAnswer(JSON.parse(input.text).registry) : { complete: true, processedPages: [1], invoices: [structuredClone(observed)] }));
      },
    });
    const invoice = result.invoices[0]!; const capability = await resolveNativeSourceV3Context(invoice, identity, { establishmentId: "tenant-synthetic", documentId: invoice.documentId });
    expect(capability).not.toBeNull();
    expect(assessInvoice(invoice, identity, capability!).lines[0]?.unitPrice).toBeNull();
  } finally { vi.unstubAllEnvs(); await rm(storage, { recursive: true, force: true }); }
});

test.each(["default-off", "unsupported", "storage-failure", "four-calls", "stale-recovery", "role"] as const)("keeps dispatch and authority boundaries for %s", async mode => {
  const storage = await mkdtemp(path.join(os.tmpdir(), "v3-boundary-"));
  vi.stubEnv("MERCURIAL_RECEIPT_STORAGE", storage); vi.stubEnv("DEEPSEEK_API_KEY", "synthetic");
  if (mode === "storage-failure") vi.stubEnv("MERCURIAL_RECEIPT_STORAGE", "/dev/null/unsupported-receipts");
  try {
    const { bytes, catalog } = await fixture(mode === "unsupported" ? ["Montant", "Montant TTC"] : undefined);
    const requests: any[] = []; let financialCalls = 0;
    const observed = financial();
    if (mode === "role") observed.seller.name!.evidence = [{ page: 1, text: "Facture a : Moulins Exemple" }];
    const result = await extractInvoices({ id: observed.documentId, hash: catalog.sourceHash, origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes }, {
      ...(mode === "default-off" ? {} : { nativeSourceVersion: "native-source-v3" as const }), establishmentId: "tenant-synthetic", provider: "deepseek", reasoningEffort: "high", trustedIdentity: identity,
      providerFetch: async (_url, init) => {
        const request = JSON.parse(String(init?.body)); requests.push(request);
        const input = request.messages[1].content.find((p: any) => p.type === "text" && p.text.startsWith('{"version":3'));
        if (input) return new Response(envelope(sourceAnswer(JSON.parse(input.text).registry)));
        if (mode === "role" && request.messages[0].content.includes('"roles_established"')) return new Response(envelope({ documentId: observed.documentId, complete: true, reviews: [{ invoiceId: observed.id, pages: [1], decision: "unresolved", issuer: null, billedRecipient: null, issuerSupport: [], recipientSupport: [], paymentContext: { role: "unresolved", evidence: [] }, contradictions: [], unresolvedReasons: ["unresolved issuer"] }] }));
        financialCalls++;
        if (mode === "four-calls" && financialCalls === 1) return new Response(envelope({ complete: true, processedPages: [1], invoices: [{ id: observed.id }] }));
        const answer = structuredClone(observed);
        if (mode === "stale-recovery" && financialCalls > 1) answer.lines[0]!.netAmount!.value = "21";
        return new Response(envelope({ complete: true, processedPages: [1], invoices: [answer] }));
      },
    });
    const invoice = result.invoices[0]!;
    expect(requests.length).toBeLessThanOrEqual(4);
    if (mode === "four-calls") { expect(requests).toHaveLength(4); expect(invoice.nativeSourceV3?.manifestRef).toBeTruthy(); }
    else { expect(invoice.nativeSourceV3?.manifestRef).toBeUndefined(); expect(assessInvoice(invoice, identity).lines.every(l => l.unitPrice === null)).toBe(true); }
    if (mode === "unsupported") {
      expect(invoice.nativePartyReviewRequested).toBe(true); expect(invoice.visualPartyReviewRequested).toBeUndefined();
      expect(requests).toHaveLength(2);
    }
    if (mode === "default-off") expect(requests.every(r => !JSON.stringify(r.messages[1].content).includes('\\"version\\":3'))).toBe(true);
    if (mode === "role") { expect(requests).toHaveLength(3); expect(invoice.seller.name!.evidence).toEqual(observed.seller.name!.evidence); }
  } finally { vi.unstubAllEnvs(); await rm(storage, { recursive: true, force: true }); }
});

import { inferWithDeepSeek } from "./provider";
import { createProviderAttemptCapture, type CaptureEvent } from "./provider-attempt-capture";
import type { ExtractionDependencies } from "./index";

test.each([0, 1, 2])("optional observer descendants (%i calls) cannot enter the business V3 receipt or diagnostic scopes", async extraCalls => {
  const storage = await mkdtemp(path.join(os.tmpdir(), "v3-observer-context-"));
  vi.stubEnv("MERCURIAL_RECEIPT_STORAGE", storage); vi.stubEnv("DEEPSEEK_API_KEY", "synthetic");
  try {
    const { bytes, catalog } = await fixture(); const observed = financial();
    let businessCalls = 0, observerCalls = 0, observerWork: Promise<void> | undefined;
    const events: CaptureEvent[] = [];
    const capture = createProviderAttemptCapture({ tenantId: "tenant-synthetic", documentId: observed.documentId, taskId: "task-synthetic", attempt: 1, claimRevision: 1,
      scope: { tenantRef: "a".repeat(24), documentRef: "b".repeat(24), taskRef: "c".repeat(24) }, eligible: true }, event => { events.push(event); return true; })!;
    const result = await capture.run(() => extractInvoices({ id: observed.documentId, hash: catalog.sourceHash, origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes }, {
      nativeSourceVersion: "native-source-v3", establishmentId: "tenant-synthetic", provider: "deepseek", reasoningEffort: "high", trustedIdentity: identity,
      onProviderDiagnostic: event => {
        if (event.phase !== "start" || observerWork || !extraCalls) return;
        observerWork = Promise.resolve().then(async () => {
          for (let i = 0; i < extraCalls; i++) await inferWithDeepSeek([{ page: 1, text: "unrelated synthetic observer source", image: null }], "observer-source", {
            provider: "deepseek", reasoningEffort: "high", apiKey: "synthetic", fetch: async () => { observerCalls++; return new Response(envelope({ observer: true })); },
          });
        });
        return observerWork;
      },
      providerFetch: async (_url, init) => {
        businessCalls++;
        const request = JSON.parse(String(init?.body));
        const input = request.messages[1].content.find((p: any) => p.type === "text" && p.text.startsWith('{"version":3'));
        // Let the start observer run; its asynchronous work finishes before the
        // first business response. All test assertions remain outside it.
        await Promise.resolve(); await observerWork;
        return new Response(envelope(input ? sourceAnswer(JSON.parse(input.text).registry) : { complete: true, processedPages: [1], invoices: [structuredClone(observed)] }));
      },
    }));
    await observerWork;
    expect(observerCalls).toBe(extraCalls); expect(businessCalls).toBe(3);
    expect(events).toHaveLength(6); expect(new Set(events.map(e => e.callId)).size).toBe(3);
    capture.seal({ documentAgreement: true, complete: true, pageCount: 1, invoiceCount: 1, issueCount: 0 });
    expect(capture.publish({ establishmentId: "tenant-synthetic", documentId: observed.documentId, id: "task-synthetic", attempts: 1, revision: 2, status: "completed", documentStatus: "completed" }))
      .toMatchObject({ callCount: 3, eventCount: 6 });
    const invoice = result.invoices[0]!;
    expect(invoice.nativeSourceV3?.manifestRef).toBeTruthy();
    const manifest = JSON.parse(await readFile(path.join(storage, invoice.nativeSourceV3!.manifestRef!), "utf8"));
    expect(manifest.receipts).toHaveLength(3);
    const capability = await resolveNativeSourceV3Context(structuredClone(invoice), identity, { establishmentId: "tenant-synthetic", documentId: invoice.documentId });
    expect(capability).not.toBeNull();
    const assessed = assessInvoice(invoice, identity, capability!);
    expect(assessed).toMatchObject({ status: "accepted", reasons: [], reconciliation: "matched" });
    expect(assessed.lines.map(l => ({ status: l.status, reasons: l.reasons, amount: l.netAmount, price: l.unitPrice }))).toEqual([
      { status: "ready", reasons: [], amount: "20", price: "1.66666667" },
      { status: "incomplete", reasons: ["base_quantity_unestablished"], amount: "12", price: null },
    ]);
    expect(invoice.lines).toEqual(observed.lines);
  } finally { vi.unstubAllEnvs(); await rm(storage, { recursive: true, force: true }); }
});

test.each([
  { mode: "await", entry: "native-source-v3", later: undefined },
  { mode: "await", entry: undefined, later: "native-source-v3" },
  { mode: "getter", entry: "native-source-v3", later: undefined },
  { mode: "getter", entry: undefined, later: "native-source-v3" },
] as const)("native source entry snapshot survives $mode mutation from $entry to $later", async ({ mode, entry, later }) => {
  const storage = await mkdtemp(path.join(os.tmpdir(), "v3-entry-snapshot-"));
  vi.stubEnv("MERCURIAL_RECEIPT_STORAGE", storage); vi.stubEnv("DEEPSEEK_API_KEY", "synthetic");
  try {
    const { bytes, catalog } = await fixture(); let nativeCalls = 0, getterReads = 0;
    const observed = financial();
    const options: ExtractionDependencies = { nativeSourceVersion: entry, establishmentId: "tenant-synthetic", provider: "deepseek", reasoningEffort: "high", trustedIdentity: identity,
      providerFetch: async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        const input = request.messages[1].content.find((p: any) => p.type === "text" && p.text.startsWith('{"version":3'));
        if (input) nativeCalls++;
        return new Response(envelope(input ? sourceAnswer(JSON.parse(input.text).registry) : { complete: true, processedPages: [1], invoices: [structuredClone(observed)] }));
      },
    };
    if (mode === "getter") Object.defineProperty(options, "nativeSourceVersion", { get: () => ++getterReads === 1 ? entry : later });
    const result = await extractInvoices({ id: observed.documentId, hash: catalog.sourceHash, origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => {
      await Promise.resolve();
      if (mode === "await") options.nativeSourceVersion = later;
      return bytes;
    } }, options);
    if (mode === "getter") expect(getterReads).toBe(1);
    expect(nativeCalls).toBe(entry ? 1 : 0);
    const invoice = result.invoices[0]!;
    if (entry) {
      expect(invoice.nativeSourceV3?.manifestRef).toBeTruthy();
      expect(invoice.visualPartyReviewRequested).toBeUndefined();
      const capability = await resolveNativeSourceV3Context(invoice, identity, { establishmentId: "tenant-synthetic", documentId: invoice.documentId });
      expect(capability).not.toBeNull(); expect(assessInvoice(invoice, identity, capability!).lines[0]?.status).toBe("ready");
    } else expect(invoice.nativeSourceV3).toBeUndefined();
  } finally { vi.unstubAllEnvs(); await rm(storage, { recursive: true, force: true }); }
});

test.each(["table-unknown", "amount-unknown", "amount-conflict", "opaque-conflict", "extra-field"] as const)("actual strict source transport preserves %s before amount authority", async mode => {
  const { page, catalog } = await fixture();
  const registry = buildNativeSourceV3Registry(catalog, identity)!;
  const answer = sourceAnswer(registry);
  if (mode === "table-unknown") answer.groups.find(g => g.role === "table")!.role = "unknown";
  if (mode === "amount-unknown") answer.rows[0]!.amountRole = "unknown" as never;
  if (mode === "amount-conflict") answer.rows[0]!.amountRole = "inclusive_of_tax" as never;
  if (mode === "opaque-conflict") answer.conflicts = ["unresolved tax relationship"] as never;
  const { inferNativeSourceV3 } = await import("./native-party-atom-provider");
  let instruction = "";
  const result = inferNativeSourceV3({ ...page, image: "data:image/png;base64,cG5n" }, catalog, registry, {
    documentId: "doc", invoiceId: "invoice", apiKey: "synthetic", provider: "deepseek", model: "deepseek-v4.1-flash", reasoningEffort: "high",
    fetch: async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      instruction = request.messages[0].content;
      return new Response(envelope(mode === "extra-field" ? { ...answer, tableSupported: true } : answer));
    },
  });
  if (mode === "extra-field") await expect(result).rejects.toMatchObject({ code: "invalid_response" });
  else {
    const { verifyNativeSourceV3 } = await import("./native-source-v3");
    expect(verifyNativeSourceV3(catalog, registry, await result, financial(), identity)).toBeNull();
  }
  expect(instruction).toContain("every proposed header role");
  expect(instruction).toContain("generic Prix must actually mean gross-rate");
  expect(instruction).toContain("distinct explicit NET must be the selected NET-rate");
  expect(instruction).toContain("generic T must actually mean code-linked tax");
  expect(instruction).toContain("return role unknown");
});
