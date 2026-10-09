import { createHash, randomUUID } from "node:crypto";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createDatabase } from "../../../../libs/mercurial/database/client";
import { printed, syntheticInvoice, syntheticLine, syntheticNativeCustomerIdentity, syntheticNativeCustomerText, withSyntheticCustomerVisualObservation } from "../test-fixtures/mercurial";
import { ExtractionError } from "../extraction/errors";
import * as buyerIdentity from "../extraction/identity";
import * as data from "../mercurial/data";
import { extractedInvoiceSchema, extractionResultSchema, type AssessmentIdentity, type NativePartyCatalog, type NativePartySelectionMercurial, type NativePartyObservationMercurial, type AssessedInvoice, type ExtractedInvoice, type PdfSource } from "../contracts";
import { nativePartyPdf } from "../testing/native-party-pdf";
import { syntheticDecisionsResponse } from "../testing/synthetic-decisions";
import { readPdf } from "../extraction/pdf";
import * as pdfReader from "../extraction/pdf";
import { nativeCustomerInvoice } from "../extraction/native-customer-invoice";
import { buildNativePartyCatalog } from "../extraction/native-party-catalog";
import { nativePartyAtoms } from "../extraction/native-party-atoms";
import { inferNativePartyAtomSelection } from "../extraction/native-party-atom-provider";
import { extractInvoices } from "../extraction";
import { nativePartyCorroboration } from "../extraction/native-party-billing";
import { assessInvoice } from "../pricing/assessment";
import { createInventory, getMercuriale, getMercurialeHistory } from "../inventory";
import {
  enqueuePdf,
  drainImports,
  processNextImport,
  listDocuments,
  listImportIssues,
  readOriginal,
  retryDocument,
  reassessDocument,
  type ImportDependencies,
} from "./index";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
const db = process.env.MERCURIAL_TEST_DATABASE_URL
  ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL)
  : undefined;
const suite = db ? describe : describe.skip;
suite("durable PDF imports (real PostgreSQL)", () => {
  let context: { userId: string; establishmentId: string };
  let deps: ImportDependencies;
  let bytes: Map<string, Uint8Array>;
  const input = (suffix = "") => ({
    context,
    bytes: Buffer.from(`%PDF-1.7\nsynthetic${suffix}`),
    filename: "synthetic.pdf",
    origin: { kind: "upload" as const, externalId: null, connectionId: null },
  });
  const extract = async (source: PdfSource) => ({
    documentId: source.id,
    invoices: [syntheticInvoice({ documentId: source.id })],
    pageCount: 1,
    complete: true,
    issues: [],
  });
  const assess = (
    invoice: ReturnType<typeof syntheticInvoice>,
  ): AssessedInvoice => ({
    id: invoice.id,
    documentId: invoice.documentId,
    status: "accepted",
    reasons: [],
    supplierKey: "synthetic",
    supplierName: "Synthetic",
    invoiceNumber: "SYN-1",
    invoiceDate: "2026-09-01",
    currency: "EUR",
    reconciliation: "matched",
    extracted: invoice,
    lines: invoice.lines.map((l) => ({
      id: l.id,
      position: l.position,
      description: l.description.value,
      supplierReference: null,
      variantKey: "coffee",
      unit: "kg",
      baseQuantity: "8",
      netAmount: "195.36",
      unitPrice: "24.42",
      status: "ready",
      reasons: [],
      printed: l,
    })),
  });
  beforeEach(async () => {
    const id = randomUUID();
    context = { userId: id, establishmentId: id };
    await db!.user.create({
      data: { id, name: "Test", email: `${id}@example.test` },
    });
    await db!.establishment.create({ data: { id, name: "Test" } });
    await db!.establishmentMember.create({
      data: { id, userId: id, establishmentId: id },
    });
    bytes = new Map();
    deps = {
      db,
      store: async (data, hash) => {
        bytes.set(hash, data);
        return `r2:${hash}`;
      },
      read: async (locator) => bytes.get(locator.slice(3))!,
      extract,
      assess,
    };
  });
  afterAll(async () => db!.$disconnect());
  afterEach(() => vi.unstubAllEnvs());

  function elapsedAfterClaim(milliseconds: number, afterClaimCommit?: () => Promise<void>) {
    let observedNow = Date.now();
    let clock = vi.spyOn(Date, "now").mockReturnValue(observedNow);
    const originalTransaction = data.withMercurialTransaction;
    let claimed = false;
    const transaction = vi.spyOn(data, "withMercurialTransaction").mockImplementation(async (...args) => {
      // Prisma and PostgreSQL must see real time for every transaction. Only
      // worker code between the completed claim and persistence sees the delay.
      clock.mockRestore();
      const result = await originalTransaction(...args);
      if (!claimed) {
        claimed = true;
        await afterClaimCommit?.();
        observedNow += milliseconds;
        clock = vi.spyOn(Date, "now").mockReturnValue(observedNow);
      }
      return result;
    });
    return {
      advance(milliseconds: number) {
        observedNow += milliseconds;
        clock.mockReturnValue(observedNow);
      },
      restore() { clock.mockRestore(); transaction.mockRestore(); },
    };
  }

  async function queueIsolationFixture() {
    const foreignId = randomUUID();
    await db!.user.create({ data: { id: foreignId, name: "Other", email: `${foreignId}@example.test` } });
    await db!.establishment.create({ data: { id: foreignId, name: "Other" } });
    await db!.establishmentMember.create({ data: { id: foreignId, userId: foreignId, establishmentId: foreignId } });
    const foreignContext = { userId: foreignId, establishmentId: foreignId };
    const older = await enqueuePdf(input("older"), deps);
    const exhausted = await enqueuePdf(input("exhausted"), deps);
    const reclaimable = await enqueuePdf(input("reclaimable"), deps);
    const target = await enqueuePdf(input("target"), deps);
    const foreign = await enqueuePdf({ ...input("foreign-target"), context: foreignContext }, deps);
    const foreignExpired = await enqueuePdf({ ...input("foreign-expired"), context: foreignContext }, deps);
    await db!.$executeRaw`UPDATE import_task SET "nextAttemptAt"=NOW()-INTERVAL '1 day' WHERE id=${older.taskId}`;
    for (const receipt of [exhausted, reclaimable, foreignExpired]) {
      await db!.$executeRaw`UPDATE import_task SET status='processing', attempts=${receipt === reclaimable ? 1 : 3}, "leaseToken"='expired', "leaseUntil"=NOW()-INTERVAL '1 second', "nextAttemptAt"=NOW()-INTERVAL '1 hour' WHERE id=${receipt.taskId}`;
      await db!.mercurialDocument.update({ where: { id: receipt.documentId }, data: { status: "processing", issues: ["synthetic_prior_issue"] } });
    }
    const tenantIds = [context.establishmentId, foreignId];
    // Preserve whole rows, including revision, attempts, leases, timestamps and issues.
    const snapshot = async (except: readonly string[] = []) => ({
      tasks: await db!.mercurialImportTask.findMany({ where: { establishmentId: { in: tenantIds }, documentId: { notIn: [...except] } }, orderBy: { id: "asc" } }),
      documents: await db!.mercurialDocument.findMany({ where: { establishmentId: { in: tenantIds }, id: { notIn: [...except] } }, orderBy: { id: "asc" } }),
    });
    return { older, exhausted, reclaimable, target, foreign, foreignExpired, snapshot };
  }

  it("targeted_worker_never_touches_other_queued_or_expired_documents", async () => {
    const fixture = await queueIsolationFixture();
    const before = await fixture.snapshot([fixture.target.documentId]);
    const reader = vi.fn(deps.read!);
    const extractor = vi.fn(async (source: PdfSource) => { await source.readBytes(); return extract(source); });
    expect(await processNextImport(context, { ...deps, read: reader, extract: extractor, documentIds: [fixture.target.documentId] }))
      .toMatchObject({ documentId: fixture.target.documentId, status: "completed" });
    expect(extractor).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: fixture.target.documentId }), expect.any(Object));
    const targetDocument = await db!.mercurialDocument.findUniqueOrThrow({ where: { id: fixture.target.documentId } });
    expect(reader).toHaveBeenCalledExactlyOnceWith(targetDocument.storageLocator, expect.any(AbortSignal));
    expect(await fixture.snapshot([fixture.target.documentId])).toEqual(before);
    const beforeMaintenance = await fixture.snapshot([fixture.exhausted.documentId]);
    expect(await processNextImport(context, { ...deps, documentIds: [fixture.exhausted.documentId], extract: extractor })).toBeNull();
    expect(extractor).toHaveBeenCalledOnce();
    expect(await fixture.snapshot([fixture.exhausted.documentId])).toEqual(beforeMaintenance);
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: fixture.exhausted.taskId } })).toMatchObject({ status: "failed", attempts: 3, lastErrorCode: "timeout", leaseToken: null, leaseUntil: null });
    expect(await db!.mercurialDocument.findUniqueOrThrow({ where: { id: fixture.exhausted.documentId } })).toMatchObject({ status: "failed", issues: ["timeout"] });
  });

  it("targeted_workers_claim_once_under_concurrency", async () => {
    const fixture = await queueIsolationFixture();
    const before = await fixture.snapshot([fixture.target.documentId]);
    let entered!: () => void, release!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const extractor = vi.fn(async (source: PdfSource) => { entered(); await gate; return extract(source); });
    const first = processNextImport(context, { ...deps, documentIds: [fixture.target.documentId, fixture.target.documentId], extract: extractor });
    try {
      await started;
      const secondExtractor = vi.fn(extract);
      const second = await processNextImport(context, { ...deps, documentIds: [fixture.target.documentId], extract: secondExtractor });
      expect(secondExtractor).not.toHaveBeenCalled();
      expect(second).toBeNull();
      expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: fixture.target.taskId } })).toMatchObject({ status: "processing", attempts: 1, revision: 1 });
    } finally { release(); await first; }
    expect(extractor).toHaveBeenCalledOnce();
    expect(await fixture.snapshot([fixture.target.documentId])).toEqual(before);

    const disjoint = [fixture.older, fixture.reclaimable];
    const claims = await Promise.all(disjoint.map(receipt => processNextImport(context, { ...deps, documentIds: [receipt.documentId], extract: async source => {
      expect(source.id).toBe(receipt.documentId);
      return extract(source);
    } })));
    expect(claims.map(receipt => receipt?.documentId)).toEqual(disjoint.map(receipt => receipt.documentId));
    expect((await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: fixture.older.taskId } })).attempts).toBe(1);
    expect((await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: fixture.reclaimable.taskId } })).attempts).toBe(2);
  });

  it("targeted_empty_foreign_and_invalid_ids_never_expand_scope", async () => {
    const fixture = await queueIsolationFixture();
    const before = await fixture.snapshot();
    const extractor = vi.fn(extract);
    for (const documentIds of [[], [fixture.foreign.documentId], ["nonexistent"], ["x'); UPDATE import_task SET status='failed'; --"]]) {
      expect(await processNextImport(context, { ...deps, extract: extractor, documentIds })).toBeNull();
      expect(await drainImports(context, { ...deps, extract: extractor, documentIds })).toEqual({ processed: 0, pending: 0, suspended: false });
      for (const run of [processNextImport, drainImports]) await expect(run({ ...context, userId: "not-a-member" }, { ...deps, extract: extractor, documentIds })).rejects.toMatchObject({ status: 403 });
    }
    for (const documentIds of [[""], [" "], ["x".repeat(201)], Array.from({ length: 101 }, () => fixture.target.documentId), [null], "bad", [7]]) {
      for (const run of [processNextImport, drainImports]) await expect(run(context, { ...deps, extract: extractor, documentIds: documentIds as readonly string[] })).rejects.toThrow();
    }
    expect(extractor).not.toHaveBeenCalled();
    expect(await fixture.snapshot()).toEqual(before);
    // Pending count uses only the same selected set, even when no time remains.
    expect(await drainImports(context, { ...deps, documentIds: [fixture.target.documentId, fixture.target.documentId], budgetMs: 0 }))
      .toEqual({ processed: 0, pending: 1, suspended: false });
  });

  it("targeted_drain_preserves_tenant_suspension", async () => {
    const fixture = await queueIsolationFixture();
    await db!.mercurialImportTask.update({ where: { id: fixture.older.taskId }, data: { status: "suspended", lastErrorCode: "suspended" } });
    const before = await fixture.snapshot();
    const extractor = vi.fn(extract);
    expect(await drainImports(context, { ...deps, extract: extractor, documentIds: [fixture.target.documentId] }))
      .toEqual({ processed: 0, pending: 1, suspended: true });
    expect(await drainImports(context, { ...deps, extract: extractor, documentIds: [] }))
      .toEqual({ processed: 0, pending: 0, suspended: true });
    expect(extractor).not.toHaveBeenCalled();
    expect(await fixture.snapshot()).toEqual(before);
  });

  it("unfiltered_worker_preserves_normal_drain", async () => {
    const fixture = await queueIsolationFixture();
    const foreignBefore = await fixture.snapshot([fixture.older.documentId, fixture.exhausted.documentId, fixture.reclaimable.documentId, fixture.target.documentId]);
    const ids: string[] = [];
    expect(await drainImports(context, { ...deps, extract: async source => { ids.push(source.id); return extract(source); } }))
      .toEqual({ processed: 3, pending: 0, suspended: false });
    expect(ids).toEqual([fixture.older.documentId, fixture.reclaimable.documentId, fixture.target.documentId]);
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: fixture.exhausted.taskId } })).toMatchObject({ status: "failed", attempts: 3 });
    expect(await fixture.snapshot([fixture.older.documentId, fixture.exhausted.documentId, fixture.reclaimable.documentId, fixture.target.documentId])).toEqual(foreignBefore);
  });

  it.each([
    { complete: false, model: "deepseek-v4.1-flash" as const, provider: "opencode-go" as const }, { complete: true, model: "deepseek-v4.1-flash" as const, provider: "opencode-go" as const },
    { complete: false, model: "deepseek-v4.1-flash" as const, provider: "deepseek" as const }, { complete: true, model: "deepseek-v4.1-flash" as const, provider: "deepseek" as const },
    { complete: false, model: "gpt-6-luna" as const, provider: "opencode-go" as const }, { complete: true, model: "gpt-6-luna" as const, provider: "opencode-go" as const },
    { complete: false, model: "gpt-6-luna" as const, provider: "openai" as const }, { complete: true, model: "gpt-6-luna" as const, provider: "openai" as const },
  ])("persists the real native adapter receipt through extraction and PostgreSQL ($provider $model complete=$complete)", async ({ complete, model, provider }) => {
    const atomSeller = "FOURNISSEUR SYNTHETIQUE DES CHAMPS";
    const atomIdentity: AssessmentIdentity = { buyerNames: ["Restaurant Exemple"], buyerTaxIds: [], buyerPostalIdentities: [{
      version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant Exemple"],
      addressLines: ["9 rue des Jardins", "75001 Paris"], countryNames: ["France"],
      legalIds: [{ kind: "siren", value: "987654321" }],
    }] };
    function atomChoice(catalog: NativePartyCatalog): NativePartySelectionMercurial {
      const atoms = nativePartyAtoms(catalog)!;
      const billing = catalog.regions.find(region => region.rows.some(row => row.text.startsWith("Facture a")))!;
      const header = catalog.baselineRows.find(row => /Designation/.test(row.text))!;
      const body = catalog.baselineRows.filter(row => /Farine exemple|Pommes exemple/.test(row.text));
      const totals = catalog.baselineRows.filter(row => /Total HT/.test(row.text));
      const role = (atom: typeof atoms[number]): NativePartySelectionMercurial["assignments"][number]["role"] => {
        if (atom.parentRegionId === billing.id) return "billing";
        if (atom.baselineId === header.id || body.some(row => row.id === atom.baselineId)) return "merchandise";
        if (totals.some(row => row.id === atom.baselineId)) return "totals";
        if (/^(?:Facture |Date facture|Commande|Reference client|Bon de livraison)/.test(atom.text)) return "invoice_metadata";
        if (atom.text === atomSeller || /^(?:12 rue|75002)/.test(atom.text)) return "issuer_header";
        if (/^(?:SARL|TVA :|SIRET|SIREN|R.C.S.|APE :)/.test(atom.text)) return "legal_issuer";
        if (/^(?:Telephone|Fax|Contact|E-mail)/.test(atom.text) || catalog.baselineRows.find(row => row.id === atom.baselineId)?.text.startsWith("E-mail :")) return "contact";
        if (/^(?:Banque|IBAN|BIC|Paiement|Penalites)/.test(atom.text)) return "payment";
        return "administrative";
      };
      const assignments = atoms.map(atom => ({ atomId: atom.atomId, role: role(atom) }));
      const ids = (type: string) => assignments.filter(item => item.role === type).map(item => item.atomId);
      return { version: 2, assignments, billingRegionId: billing.id, issuerNameAddressAtomIds: ids("issuer_header"),
        issuerLegalAtomIds: ids("legal_issuer"), invoiceAnchorAtomIds: atoms.filter(atom => role(atom) === "invoice_metadata" && /^(?:Facture |Date facture)/.test(atom.text)).map(atom => atom.atomId),
        table: { headerBaselineId: header.id, bodyBaselineIds: body.map(row => row.id), totalsBaselineIds: totals.map(row => row.id) },
        judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
          imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
    }

    const pdf = nativePartyPdf({ replacements: { "6,125": "10", "12,25": "20", "15,75": "23,50" } });
    const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
    const catalog = buildNativePartyCatalog((await readPdf(pdf))[0]!, hash(pdf))!;
    const header = catalog.baselineRows.find(row => row.text.startsWith("Designation"))!;
    const body = catalog.baselineRows.filter(row => /Farine exemple|Pommes exemple/.test(row.text));
    expect(header.text).toBe("Designation | Quantite | Unite | Prix HT | Montant HT | TVA");
    expect(body.map(row => row.text)).toEqual(["Farine exemple | 2 | kg | 10 | 20 | A", "Pommes exemple | 1 | kg | 3,5 | 3,50 | B"]);
    const invoice = syntheticInvoice({ seller: { name: printed(atomSeller), taxId: printed("FR00123456789"), address: null },
      buyer: { name: printed("Restaurant Exemple"), taxId: null, address: null },
      lines: body.map((row, index) => syntheticLine({ id: `atom-line-${index}`, position: index + 1,
        description: printed(index ? "Pommes exemple" : "Farine exemple", row.text), supplierReference: null,
        quantity: printed(index ? "1" : "2", `${header.text}\n${row.text}`), quantityUnit: printed("kg", `${header.text}\n${row.text}`),
        discounts: [], unitPrice: printed(index ? "3.5" : "10", row.text), unitPriceColumn: printed("Prix HT", header.text), priceBasis: null,
        netAmount: printed(index ? "3.5" : "20", `${header.text}\n${row.text}`), rawText: row.text, nonContentMeasurements: [] })),
      nonBilledAmounts: [],
      totals: { net: printed("23.5"), tax: null, gross: null } });

    const choice = atomChoice(catalog);
    if (!complete) {
      choice.issues = ["Synthetic unresolved source context"];
      choice.conflicts = ["Synthetic conflicting source role"];
    }
    const wireModel = provider === "deepseek" ? "deepseek-flash" : model;
    const envelope = (value: unknown) => JSON.stringify(model === "gpt-6-luna"
      ? { object: "response", id: "resp-synthetic", model, status: "completed", output: [{ type: "reasoning" }, { type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(value) }] }] }
      : { model: wireModel, choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }] });
    const raw = envelope({ complete, selection: choice });
    const receipt = await enqueuePdf({ ...input(), bytes: pdf }, deps);
    let observed: NativePartyObservationMercurial | undefined;
    let request = ""; let imageHash = ""; let nativeCalls = 0; let financialCalls = 0;
    let extracted: unknown;
    const providerFetch: typeof globalThis.fetch = async (url, init) => {
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe(wireModel);
      expect(String(url)).toBe(provider === "deepseek" ? "https://api.deepseek.com/chat/completions" : provider === "openai" ? "https://api.openai.com/v1/responses" : `https://opencode.ai/zen/go/v1/${model === "gpt-6-luna" ? "responses" : "chat/completions"}`);
      expect(new Headers(init?.headers).get("authorization")).toBe(provider === "deepseek" ? "Bearer synthetic-direct" : provider === "openai" ? "Bearer synthetic_openai_key_12345678901234567890" : "Bearer synthetic-key");
      if (provider === "openai") expect(body.store).toBe(false);
      if ((body.max_tokens ?? body.max_output_tokens) === 48000) {
        financialCalls++;
        return new Response(envelope({ complete: true, processedPages: [1], invoices: [{ ...invoice, documentId: receipt.documentId }] }));
      }
      nativeCalls++; request = String(init?.body);
      const parts = model === "gpt-6-luna" ? body.input[1].content : body.messages[1].content;
      const image = model === "gpt-6-luna" ? parts.find((part: { type: string }) => part.type === "input_image").image_url
        : parts.find((part: { type: string }) => part.type === "image_url").image_url.url;
      imageHash = hash(Buffer.from(image.split(",")[1], "base64"));
      return new Response(raw);
    };
    vi.stubEnv("OPENCODE_GO_API_KEY", "synthetic-key");
    vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-direct");
    vi.stubEnv("OPENAI_API_KEY", "synthetic_openai_key_12345678901234567890");
    vi.stubEnv("OPENAI_API_REGION", "global");
    vi.stubEnv("MERCURIAL_SCREENING_PROVIDER", provider === "openai" ? "openai-decisions" : undefined);
    let screeningCalls = 0;
    // Explicit worker choice survives an opposing server environment.
    vi.stubEnv("INVOICE_AI_PROVIDER", provider === "deepseek" ? "opencode-go" : "deepseek");
    await processNextImport(context, { ...deps, provider, model, providerFetch, assess: assessInvoice, identity: atomIdentity,
      screeningFetch: async (url, init) => {
        screeningCalls++;
        expect(String(url)).toBe("https://api.openai.com/v1/decisions");
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer synthetic_openai_key_12345678901234567890");
        return new Response(JSON.stringify(syntheticDecisionsResponse()), { headers: { "content-type": "application/json" } });
      },
      extract: async (source, options) => {
        expect(options?.provider).toBe(provider); expect(options?.model).toBe(model); expect(options?.providerFetch).toBe(providerFetch);
        const result = await extractInvoices(source, options);
        const parsed = extractionResultSchema.parse(JSON.parse(JSON.stringify(result)));
        extracted = parsed.invoices[0];
        observed = parsed.invoices[0]!.nativePartyObservation as NativePartyObservationMercurial;
        return parsed;
      },
    });
    expect(nativeCalls).toBe(1); expect(financialCalls).toBe(1);
    // Read with an independent connection, after the import transaction has committed.
    const fresh = createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL!);
    const stored = await fresh.mercurialInvoice.findFirstOrThrow({ where: { establishmentId: context.establishmentId, documentId: receipt.documentId } })
      .finally(() => fresh.$disconnect());
    const loaded = extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(stored.extracted)));
    expect(screeningCalls).toBe(provider === "openai" ? 1 : 0);
    if (provider === "openai") {
      expect(loaded.invoiceScreening).toMatchObject({ provider: "openai-decisions", model: "gpt-6-luna", region: "global", documentId: receipt.documentId, sourceHash: hash(pdf), images: [{ page: 1 }] });
      expect(loaded.invoiceScreening).toEqual((extracted as ExtractedInvoice).invoiceScreening);
      expect(JSON.stringify(await listDocuments(context, { db }))).not.toContain("invoiceScreening");
    }
    expect(loaded.nativePartyObservation).toMatchObject({ version: 2, complete, provenance: "native-anchored-model-role",
      sourceHash: hash(pdf), catalogHash: catalog.catalogHash, imageHash, requestHash: hash(request), responseHash: hash(raw),
      model, documentId: receipt.documentId, invoiceId: invoice.id, page: 1, selection: choice });
    expect(loaded.nativePartyObservation).toEqual(observed);
    expect(loaded).toEqual(extracted);
    expect(loaded.sourceContext!.providerModel).toBe(model);
    vi.stubEnv("OPENCODE_GO_MODEL", model === "gpt-6-luna" ? "deepseek-v4.1-flash" : "gpt-6-luna");
    expect(loaded.nativePartyReviewRequested).toBe(true);
    expect(loaded.nativePartySource).toEqual(catalog);
    expect(nativePartyCorroboration(loaded, atomIdentity).supported).toBe(complete);
    expect(assessInvoice(loaded, atomIdentity).lines[0]!.unitPrice).toBe(complete ? "10.00000000" : null);
    expect(stored.status === "accepted").toBe(complete);
    const publicJson = JSON.stringify(await listDocuments(context, deps));
    expect(publicJson).not.toMatch(/nativeParty|catalogHash|requestHash|responseHash|Synthetic unresolved|Synthetic conflicting|synthetic-secret|FOURNISSEUR/);
    const prices = await getMercuriale(context, "2026-09-30", db);
    expect(prices.some(row => row.unitPrice !== null)).toBe(complete);
    const issues = await listImportIssues(context, deps);
    const inventory = await createInventory(context, "2026-09-30", db);
    expect(JSON.stringify({ documents: JSON.parse(publicJson), issues, prices, inventory })).not.toMatch(/providerModel|gpt-6-luna|deepseek-v4|nativeParty|catalogHash|requestHash|responseHash/);
  });

  it("gives extraction and assessment the same server-configured buyer identity", async () => {
    const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: ["FR-SYNTHETIC"] };
    const extractor = vi.fn(extract);
    const assessor = vi.fn(assess);
    const receipt = await enqueuePdf(input(), deps);
    await processNextImport(context, { ...deps, identity, extract: extractor, assess: assessor });
    expect(extractor).toHaveBeenCalledWith(
      expect.objectContaining({ id: receipt.documentId }),
      expect.objectContaining({ trustedIdentity: identity, signal: expect.any(AbortSignal), timeBudgetMs: expect.any(Number) }),
    );
    expect(assessor).toHaveBeenCalledWith(expect.any(Object), identity, undefined);
  });

  it.each([
    ["Le Petit Saint Thomas", "accepted"],
    ["SARL Le Petit Saint Thomas", "accepted"],
    ["Alice Exemple", "indeterminate"],
    ["SARL Exemple", "indeterminate"],
    ["LE PETIT ST THOMAS RESTAURANT E ALICE EXEMPLE", "accepted"],
    ["Le Petit St Thomas", "accepted"],
    ["SARL Le Petit St Thomas", "accepted"],
  ])(
    "uses the configured restaurant buyer matching policy for %s",
    async (name, status) => {
      vi.stubEnv("MERCURIAL_BUYER_NAMES", "");
      vi.stubEnv("MERCURIAL_BUYER_TAX_IDS", "");
      await db!.establishment.update({
        where: { id: context.establishmentId },
        data: { name },
      });
      const receipt = await enqueuePdf(input(), deps);
      await processNextImport(context, {
        ...deps,
        assess: undefined,
        extract: async (source) => ({
          ...(await extract(source)),
          invoices: [
            syntheticInvoice({
              documentId: source.id,
              buyer: { name: printed(name, `Facturé à : ${name}`), taxId: null, address: null },
            }),
          ],
        }),
      });
      const invoice = await db!.mercurialInvoice.findFirstOrThrow({
        where: {
          establishmentId: context.establishmentId,
          documentId: receipt.documentId,
        },
      });
      expect(invoice.status).toBe(status);
      if (status !== "accepted")
        expect(invoice.reasons).toContain("buyer_identity_unestablished");
    },
  );
  it("atomically deduplicates concurrent PDFs and records each origin", async () => {
    const receipts = await Promise.all(
      [1, 2].map((n) =>
        enqueuePdf(
          {
            ...input(),
            origin: {
              kind: "archive",
              externalId: `a-${n}`,
              connectionId: null,
            },
          },
          deps,
        ),
      ),
    );
    expect(new Set(receipts.map((r) => r.documentId)).size).toBe(1);
    expect(
      await db!.mercurialImportTask.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(1);
    expect(
      await db!.mercurialDocumentOrigin.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(2);
  });
  it("only one concurrent worker extracts and commits a document", async () => {
    await enqueuePdf(input(), deps);
    let calls = 0;
    deps.extract = async (source) => {
      calls++;
      await new Promise((r) => setTimeout(r, 70));
      return extract(source);
    };
    const outcomes = await Promise.all([
      processNextImport(context, deps),
      processNextImport(context, deps),
    ]);
    expect(calls).toBe(1);
    expect(outcomes.filter(Boolean)).toHaveLength(1);
    expect(
      await db!.mercurialInvoiceLine.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(1);
    expect((await listDocuments(context, deps))[0].task?.status).toBe(
      "completed",
    );
  });
  it("does not commit a stale worker after lease expiry and replacement", async () => {
    const receipt = await enqueuePdf(input(), deps);
    let release!: () => void;
    let entered!: () => void;
    const pending = new Promise<void>((r) => (entered = r));
    const blocked = new Promise<void>((r) => (release = r));
    const old = processNextImport(context, {
      ...deps,
      extract: async (source) => {
        entered();
        await blocked;
        return extract(source);
      },
    });
    await pending;
    await db!
      .$executeRaw`UPDATE import_task SET "leaseUntil" = NOW() - INTERVAL '1 second' WHERE id=${receipt.taskId}`;
    await processNextImport(context, deps);
    release();
    await old;
    expect(
      await db!.mercurialInvoice.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(1);
    expect((await listDocuments(context, deps))[0].task?.attempts).toBe(2);
  });
  it("keeps original and fails closed for partial extraction", async () => {
    const r = await enqueuePdf(input(), deps);
    await processNextImport(context, {
      ...deps,
      extract: async (source) => ({
        ...(await extract(source)),
        complete: false,
      }),
    });
    expect(
      await db!.mercurialInvoice.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(0);
    expect((await listDocuments(context, deps))[0]).toMatchObject({
      status: "failed",
      task: { lastErrorCode: "incomplete" },
    });
    expect((await readOriginal(context, r.documentId, deps)).bytes).toEqual(
      input().bytes,
    );
    await expect(
      retryDocument(context, r.documentId, deps),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("manually retries a failed response only after complete native original qualification, preserving attempts", async () => {
    const receipt = await enqueuePdf(input(), deps);
    await processNextImport(context, { ...deps, extract: async () => { throw new ExtractionError("invalid_response", "Synthetic response failure"); } });
    const reader = vi.spyOn(pdfReader, "readPdf").mockResolvedValueOnce([{ page: 1, text: syntheticNativeCustomerText, image: null }]);
    try {
      await expect(retryDocument(context, receipt.documentId, { ...deps, identity: syntheticNativeCustomerIdentity })).resolves.toMatchObject({ ...receipt, status: "queued" });
      expect((await listDocuments(context, deps))[0]).toMatchObject({ status: "queued", task: { attempts: 1, lastErrorCode: "invalid_response" } });
      expect((await readOriginal(context, receipt.documentId, deps)).bytes).toEqual(input().bytes);
    } finally { reader.mockRestore(); }
  });
  it.each(["source_hash", "revision", "attempt_cap", "persisted_invoice"])("keeps a native repair fenced by %s", async condition => {
    const receipt = await enqueuePdf(input(), deps);
    if (condition === "persisted_invoice") await processNextImport(context, deps);
    else await processNextImport(context, { ...deps, extract: async () => { throw new ExtractionError("invalid_response", "Synthetic response failure"); } });
    if (condition === "attempt_cap") await db!.$executeRaw`UPDATE import_task SET attempts=3 WHERE id=${receipt.taskId}`;
    if (condition === "persisted_invoice") await db!.$executeRaw`UPDATE import_task SET status='failed',"lastErrorCode"='invalid_response' WHERE id=${receipt.taskId}`;
    const reader = vi.spyOn(pdfReader, "readPdf").mockResolvedValue([{ page: 1, text: syntheticNativeCustomerText, image: null }]);
    try {
      await expect(retryDocument(context, receipt.documentId, { ...deps, identity: syntheticNativeCustomerIdentity, read: async locator => {
        if (condition === "revision") await db!.$executeRaw`UPDATE import_task SET revision=revision+1 WHERE id=${receipt.taskId}`;
        return condition === "source_hash" ? Buffer.from("%PDF-another-original") : bytes.get(locator.slice(3))!;
      } })).rejects.toMatchObject({ status: 409 });
      expect((await listDocuments(context, deps))[0]?.task?.status).toBe("failed");
    } finally { reader.mockRestore(); }
  });
  const savedVisualIdentity: AssessmentIdentity = { ...syntheticNativeCustomerIdentity,
    buyerPostalIdentities: [{ version: "synthetic", sourceUrl: "https://example.com/identity",
      buyerNames: ["Restaurant témoin"], addressLines: ["14 rue Fictive", "44000 Exemple"],
      countryNames: ["France"], legalIds: [{ kind: "fr_vat", value: "FR00111111111" }] }],
  };
  async function savedVisualHold(change: (invoice: ExtractedInvoice) => void = () => undefined) {
    const receipt = await enqueuePdf(input(), deps);
    const invoice = withSyntheticCustomerVisualObservation(nativeCustomerInvoice({ page: 1, text: syntheticNativeCustomerText, image: null }, receipt.documentId, syntheticNativeCustomerIdentity)!);
    change(invoice);
    await processNextImport(context, { ...deps, identity: savedVisualIdentity,
      extract: async () => ({ documentId: receipt.documentId, invoices: [invoice], pageCount: 1, complete: true, issues: [] }),
      assess: value => { const result = assessInvoice(value, savedVisualIdentity); return {
        ...result, status: "indeterminate", reasons: ["buyer_billing_role_unestablished"],
        lines: result.lines.map(line => ({ ...line, status: "incomplete", unitPrice: null })),
      }; },
    });
    return receipt;
  }
  it("reassesses saved held evidence into prices without extraction or changing observations and attempts", async () => {
    const receipt = await savedVisualHold();
    const before = await db!.mercurialInvoice.findFirstOrThrow({ where: { documentId: receipt.documentId } });
    const extract = vi.fn();
    const results = await Promise.all([1, 2].map(() => reassessDocument(context, receipt.documentId, { ...deps, extract, identity: savedVisualIdentity })));
    expect(results.reduce((sum, result) => sum + result.readyPrices, 0)).toBe(2);
    expect(extract).not.toHaveBeenCalled();
    const after = await db!.mercurialInvoice.findFirstOrThrow({ where: { id: before.id } });
    expect(after).toMatchObject({ status: "accepted", extracted: before.extracted, identityKey: before.identityKey });
    expect((await listDocuments(context, deps))[0]?.task).toMatchObject({ status: "completed", attempts: 1 });
    expect((await getMercuriale(context, "2026-09-01", db)).map(row => row.unitPrice).sort()).toEqual(["1.1", "3"]);
  });
  it.each(["native_obligation", "missing_visual", "opaque_issue"])("retains saved %s during reassessment", async condition => {
    const receipt = await savedVisualHold(invoice => {
      if (condition === "native_obligation") invoice.nativePartyReviewRequested = true;
      if (condition === "missing_visual") delete invoice.visualPartyObservation;
      if (condition === "opaque_issue") invoice.issues.push("Unclassified source uncertainty");
    });
    const before = await db!.mercurialInvoice.findFirstOrThrow({ where: { documentId: receipt.documentId } });
    expect((await reassessDocument(context, receipt.documentId, { ...deps, identity: savedVisualIdentity })).readyPrices).toBe(0);
    expect((await getMercuriale(context, "2026-09-01", db)).every(row => row.unitPrice === null)).toBe(true);
    expect((await db!.mercurialInvoice.findFirstOrThrow({ where: { id: before.id } })).extracted).toEqual(before.extracted);
  });
  it("refuses reassessment of an active task and foreign membership", async () => {
    const receipt = await enqueuePdf(input(), deps);
    await expect(reassessDocument(context, receipt.documentId, deps)).rejects.toMatchObject({ status: 409 });
    await expect(reassessDocument({ ...context, establishmentId: randomUUID() }, receipt.documentId, deps)).rejects.toMatchObject({ status: 403 });
  });
  it("persists products and charges with shared printed positions without losing evidence", async () => {
    const receipt = await enqueuePdf(input(), deps);
    const invoice = syntheticInvoice({
      documentId: receipt.documentId,
      charges: [syntheticLine({
        id: "synthetic-delivery",
        kind: "fee",
        description: printed("Livraison"),
        supplierReference: null,
        quantity: null,
        quantityUnit: null,
        unitPrice: null,
        unitPriceColumn: null,
        priceBasis: null,
        discounts: [],
        netAmount: printed("5"),
        rawText: "Livraison 5",
      })],
      totals: { net: printed("200.36"), tax: null, gross: null },
    });
    expect(await processNextImport(context, {
      ...deps,
      identity: { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] },
      assess: undefined,
      extract: async (source) => ({ ...(await extract(source)), invoices: [invoice] }),
    })).toMatchObject({ status: "completed" });
    const stored = await db!.mercurialInvoice.findFirstOrThrow({
      where: { establishmentId: context.establishmentId, documentId: receipt.documentId },
    });
    const lines = await db!.mercurialInvoiceLine.findMany({
      where: { establishmentId: context.establishmentId, invoiceId: stored.id },
      orderBy: { position: "asc" },
    });
    expect(stored.extracted).toEqual({ ...invoice, reviewFindings: expect.any(Array) });
    expect(lines.map((line) => line.printed)).toEqual([invoice.lines[0], invoice.charges[0]]);
    expect(lines.map((line) => line.position)).toEqual([1, 2]);
    expect(lines.map((line) => line.status)).toEqual(["ready", "excluded"]);
    expect(await getMercuriale(context, "2026-09-30", db)).toMatchObject([
      { description: "Café synthétique", unitPrice: "24.42" },
    ]);
    expect((await listDocuments(context, deps))[0].task).toMatchObject({
      status: "completed", attempts: 1, lastErrorCode: null,
    });
  });
  it.each([
    { name: "sparse out-of-order positions", positions: [9, 2, 5], prices: ["9", "2", "5"], net: "16", storedIds: ["row-2", "row-3", "row-1"], latestId: "row-1", latestPrice: "9", incomplete: false },
    { name: "equal product positions", positions: [8, 2, 8], prices: ["2", "1", "3"], net: "6", storedIds: ["row-2", "row-1", "row-3"], latestId: "row-3", latestPrice: "3", incomplete: false },
    { name: "an incomplete final product at an equal position", positions: [8, 2, 8], prices: ["2", "1", "3"], net: "6", storedIds: ["row-2", "row-1", "row-3"], latestId: "row-3", latestPrice: null, incomplete: true },
  ])("preserves latest-price precedence with $name", async ({ positions, prices, net, storedIds, latestId, latestPrice, incomplete }) => {
    const receipt = await enqueuePdf(input(), deps);
    const invoice = syntheticInvoice({
      documentId: receipt.documentId,
      lines: positions.map((position, index) => syntheticLine({
        id: `row-${index + 1}`,
        position,
        quantity: incomplete && index === 2 ? null : printed("1", "1 kg"),
        quantityUnit: printed("kg"),
        discounts: [],
        unitPrice: printed(prices[index]),
        unitPriceColumn: printed("PU HT net"),
        netAmount: printed(prices[index]),
        rawText: `COF-01 Café synthétique 1 kg ${prices[index]} net`,
      })),
      totals: { net: printed(net), tax: null, gross: null },
    });
    expect(await processNextImport(context, {
      ...deps,
      identity: { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] },
      assess: undefined,
      extract: async (source) => ({ ...(await extract(source)), invoices: [invoice] }),
    })).toMatchObject({ status: "completed" });
    const stored = await db!.mercurialInvoice.findFirstOrThrow({
      where: { establishmentId: context.establishmentId, documentId: receipt.documentId },
    });
    const lines = await db!.mercurialInvoiceLine.findMany({
      where: { establishmentId: context.establishmentId, invoiceId: stored.id },
      orderBy: { position: "asc" },
    });
    expect(stored.extracted).toEqual({ ...invoice, reviewFindings: expect.any(Array) });
    expect(lines.map((line) => line.printed)).toEqual(storedIds.map((id) => invoice.lines.find((line) => line.id === id)));
    expect(new Set(lines.map((line) => line.position)).size).toBe(3);
    const latest = await getMercuriale(context, "2026-09-30", db);
    expect(latest).toHaveLength(1);
    expect(latest[0]).toMatchObject({
      lineId: lines[2].id,
      unitPrice: latestPrice,
      status: incomplete ? "incomplete" : "ready",
    });
    expect(lines[2].printed).toMatchObject({ id: latestId });
    expect(await getMercurialeHistory(context, latest[0].variantKey, "2026-09-30", db)).toHaveLength(3);
  });
  it("rolls back invoice writes when a later line cannot be stored", async () => {
    await enqueuePdf(input(), deps);
    await processNextImport(context, {
      ...deps,
      assess: (invoice) => {
        const result = assess(invoice);
        // PostgreSQL text rejects NUL; the first row must roll back with this write.
        result.lines.push({ ...result.lines[0], id: "another", position: 2, description: "invalid\u0000text" });
        return result;
      },
    });
    expect(
      await db!.mercurialInvoice.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(0);
    expect(await db!.mercurialInvoiceLine.count({
      where: { establishmentId: context.establishmentId },
    })).toBe(0);
    expect((await listDocuments(context, deps))[0].task?.status).toBe("failed");
  });
  it("bounds transient retries and suspends quota errors without leaking payloads", async () => {
    const r = await enqueuePdf(input(), deps);
    const fail = {
      ...deps,
      extract: async () => {
        throw new ExtractionError("network", "SECRET");
      },
    };
    for (let i = 0; i < 3; i++) {
      await processNextImport(context, fail);
      await db!
        .$executeRaw`UPDATE import_task SET "nextAttemptAt"=NOW() WHERE id=${r.taskId}`;
    }
    expect((await listDocuments(context, deps))[0].task).toMatchObject({
      status: "failed",
      attempts: 3,
      lastErrorCode: "network",
    });
    expect(await processNextImport(context, fail)).toBeNull();
    await enqueuePdf(input("two"), deps);
    await processNextImport(context, {
      ...deps,
      extract: async () => {
        throw new ExtractionError("suspended", "SECRET");
      },
    });
    expect(JSON.stringify(await listDocuments(context, deps))).not.toContain(
      "SECRET",
    );
    expect(
      (await listDocuments(context, deps)).some(
        (d) => d.status === "suspended",
      ),
    ).toBe(true);
  });
  it("preserves the untouched queue after a provider suspension until explicit retry", async () => {
    await enqueuePdf(input("first"), deps);
    await enqueuePdf(input("second"), deps);
    const denied = {
      ...deps,
      extract: async () => { throw new ExtractionError("suspended", "PRIVATE_DENIAL"); },
    };
    expect(await drainImports(context, denied)).toMatchObject({ processed: 1, pending: 1, suspended: true });
    const suspended = await db!.mercurialImportTask.findFirstOrThrow({
      where: { establishmentId: context.establishmentId, status: "suspended" },
    });
    expect(await db!.mercurialImportTask.count({
      where: { establishmentId: context.establishmentId, status: "queued", attempts: 0 },
    })).toBe(1);
    expect(await drainImports(context, deps)).toMatchObject({ processed: 0, pending: 1, suspended: true });
    expect(await db!.mercurialInvoice.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
    await retryDocument(context, suspended.documentId, deps);
    expect(await drainImports(context, deps)).toMatchObject({ processed: 2, pending: 0, suspended: false });
    expect(await db!.mercurialImportTask.count({
      where: { establishmentId: context.establishmentId, status: "completed" },
    })).toBe(2);
  });
  it("does not let another establishment's suspension stop this queue", async () => {
    const foreignId = randomUUID();
    await db!.user.create({ data: { id: foreignId, name: "Other", email: `${foreignId}@example.test` } });
    await db!.establishment.create({ data: { id: foreignId, name: "Other" } });
    await db!.establishmentMember.create({ data: { id: foreignId, userId: foreignId, establishmentId: foreignId } });
    const foreignContext = { userId: foreignId, establishmentId: foreignId };
    await enqueuePdf({ ...input("foreign"), context: foreignContext }, deps);
    await processNextImport(foreignContext, { ...deps, extract: async () => { throw new ExtractionError("suspended", "PRIVATE_DENIAL"); } });
    await enqueuePdf(input("own"), deps);
    expect(await drainImports(context, deps)).toMatchObject({ processed: 1, pending: 0, suspended: false });
    expect(await db!.mercurialImportTask.count({ where: { establishmentId: context.establishmentId, status: "completed" } })).toBe(1);
    expect(await db!.mercurialImportTask.count({ where: { establishmentId: foreignId, status: "suspended" } })).toBe(1);
  });
  it("marks identical invoice identities duplicate and conflicting versions indeterminate", async () => {
    for (const suffix of ["a", "b", "c"]) {
      await enqueuePdf(input(suffix), deps);
      await processNextImport(
        context,
        suffix === "c"
          ? {
              ...deps,
              extract: async (source) => {
                const result = await extract(source);
                result.invoices[0].lines[0].netAmount!.value = "200";
                return result;
              },
            }
          : deps,
      );
    }
    const invoices = await db!.mercurialInvoice.findMany({
      where: { establishmentId: context.establishmentId },
    });
    expect(invoices.filter((i) => i.status === "accepted")).toHaveLength(1);
    expect(invoices.some((i) => i.status === "duplicate")).toBe(true);
    expect(invoices.some((i) => i.status === "conflict")).toBe(true);
  });
  it("expires an abandoned final attempt to a visible failure", async () => {
    const r = await enqueuePdf(input(), deps);
    await db!
      .$executeRaw`UPDATE import_task SET status='processing',attempts=3,"leaseToken"='dead',"leaseUntil"=NOW()-INTERVAL '1 second' WHERE id=${r.taskId}`;
    expect(await processNextImport(context, deps)).toBeNull();
    expect((await listDocuments(context, deps))[0]).toMatchObject({
      status: "failed",
      task: { lastErrorCode: "timeout" },
    });
  });
  it("aborts a started extraction at its deadline and does not commit a late result", async () => {
    await enqueuePdf(input(), deps);
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    let finish!: () => void;
    const gate = new Promise<void>((r) => (finish = r));
    let extractionSignal: AbortSignal | undefined;
    let extractionBudget: number | undefined;
    // Isolate the real extraction timer from claim latency; setup exhaustion
    // is covered separately below. Prisma transactions retain real clocks.
    const clock = elapsedAfterClaim(0);
    const work = processNextImport(context, {
      ...deps,
      timeLimitMs: 245_000,
      extract: async (source, options) => {
        extractionSignal = options?.signal;
        extractionBudget = options?.timeBudgetMs;
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        entered();
        await gate;
        return extract(source);
      },
    }).finally(() => clock.restore());
    await started;
    // The timer is created after extraction starts. Restore Prisma's real
    // timers before the expiry invokes the failure transaction.
    vi.advanceTimersByTime(245_000);
    vi.useRealTimers();
    const result = await work;
    expect(result?.status).toBe("queued");
    expect(extractionSignal?.aborted).toBe(true);
    expect(extractionBudget).toBe(240_000);
    finish();
    await new Promise((r) => setTimeout(r, 10));
    expect(
      await db!.mercurialInvoice.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(0);
    expect((await listDocuments(context, deps))[0].task?.lastErrorCode).toBe(
      "timeout",
    );
  });
  it.each([244_000, undefined, 300_000])("keeps a full extraction window after bounded claim/setup with budget %s", async timeLimitMs => {
    const receipt = await enqueuePdf(input("claim-budget"), deps);
    const clock = elapsedAfterClaim(1_500);
    const identity = vi.spyOn(buyerIdentity, "configuredAssessmentIdentity").mockImplementationOnce(() => {
      clock.advance(500);
      return { buyerNames: ["Synthetic restaurant"], buyerTaxIds: [] };
    });
    const extractor = vi.fn(extract);
    let extractorReads = 0;
    try {
      const result = await processNextImport(context, {
        ...deps,
        timeLimitMs,
        get extract() { extractorReads++; clock.advance(700); return extractor; },
      });
      expect(result?.status).toBe("completed");
      expect(extractor).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ id: receipt.documentId }),
        expect.objectContaining({ timeBudgetMs: 240_000 }),
      );
      expect(extractorReads).toBe(1);
      expect((await listDocuments(context, deps))[0]?.task).toMatchObject({ status: "completed", attempts: 1 });
    } finally { identity.mockRestore(); clock.restore(); }
  });

  it("records an injected extractor getter failure through the business failure path after one read", async () => {
    const receipt = await enqueuePdf(input("extractor-getter-failure"), deps);
    let extractorReads = 0;
    const result = await processNextImport(context, {
      ...deps,
      get extract(): ImportDependencies["extract"] { extractorReads++; throw new Error("synthetic extractor setup failure"); },
    });
    expect(result).toEqual({ ...receipt, status: "failed" });
    expect(extractorReads).toBe(1);
    const task = await db!.mercurialImportTask.findUniqueOrThrow({
      where: { establishmentId_id: { establishmentId: context.establishmentId, id: receipt.taskId } },
    });
    expect(task).toMatchObject({ status: "failed", attempts: 1, lastErrorCode: "internal_error", leaseToken: null, leaseUntil: null });
    expect((await listDocuments(context, deps))[0]?.status).toBe("failed");
    expect(await db!.mercurialInvoice.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
  });

  it.each([
    { elapsed: 245_000, priorAttempts: 0 },
    { elapsed: 246_000, priorAttempts: 2 },
  ])("returns an unstarted claim to the queue after a $elapsed ms commit", async ({ elapsed, priorAttempts }) => {
    const receipt = await enqueuePdf(input("expired-claim"), deps);
    if (priorAttempts) await db!.mercurialImportTask.update({
      where: { establishmentId_id: { establishmentId: context.establishmentId, id: receipt.taskId } },
      data: { attempts: priorAttempts },
    });
    const clock = elapsedAfterClaim(elapsed);
    const extractor = vi.fn(extract);
    try {
      const result = await processNextImport(context, { ...deps, timeLimitMs: 245_000, extract: extractor });
      expect(result).toBeNull();
      expect(extractor).not.toHaveBeenCalled();
      const task = await db!.mercurialImportTask.findUniqueOrThrow({
        where: { establishmentId_id: { establishmentId: context.establishmentId, id: receipt.taskId } },
      });
      expect(task).toMatchObject({ status: "queued", attempts: priorAttempts, lastErrorCode: null, leaseToken: null, leaseUntil: null });
      expect((await listDocuments(context, deps))[0]?.status).toBe("queued");
      expect(await db!.mercurialInvoice.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
    } finally { clock.restore(); }
  });

  it("preserves every queued task and document under the diagnosed 50-second drain", async () => {
    for (let index = 0; index < 4; index++) await enqueuePdf(input(`short-drain-${index}`), deps);
    const tasksBefore = await db!.mercurialImportTask.findMany({ where: { establishmentId: context.establishmentId }, orderBy: { id: "asc" } });
    const documentsBefore = await db!.mercurialDocument.findMany({ where: { establishmentId: context.establishmentId }, orderBy: { id: "asc" } });
    const extractor = vi.fn(extract);
    expect(await drainImports(context, { ...deps, budgetMs: 50_000, extract: extractor })).toEqual({ processed: 0, pending: 4, suspended: false });
    expect(extractor).not.toHaveBeenCalled();
    expect(await db!.mercurialImportTask.findMany({ where: { establishmentId: context.establishmentId }, orderBy: { id: "asc" } })).toEqual(tasksBefore);
    expect(await db!.mercurialDocument.findMany({ where: { establishmentId: context.establishmentId }, orderBy: { id: "asc" } })).toEqual(documentsBefore);
  });

  it.each([0, -1, 1, 240_000, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])("leaves direct-worker state untouched with %s ms", async timeLimitMs => {
    const receipt = await enqueuePdf(input("invalid-budget"), deps);
    const taskBefore = await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } });
    const documentBefore = await db!.mercurialDocument.findUniqueOrThrow({ where: { id: receipt.documentId } });
    const extractor = vi.fn(extract);
    expect(await processNextImport(context, { ...deps, timeLimitMs, extract: extractor })).toBeNull();
    expect(extractor).not.toHaveBeenCalled();
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } })).toEqual(taskBefore);
    expect(await db!.mercurialDocument.findUniqueOrThrow({ where: { id: receipt.documentId } })).toEqual(documentBefore);
    await expect(processNextImport({ ...context, userId: "not-a-member" }, { ...deps, timeLimitMs })).rejects.toMatchObject({ status: 403 });
  });

  it.each([0, 2])("rolls back all claim mutations when SQL latency exhausts admission after %i prior attempts", async priorAttempts => {
    const receipt = await enqueuePdf(input("late-claim"), deps);
    if (priorAttempts) await db!.mercurialImportTask.update({ where: { id: receipt.taskId }, data: { attempts: priorAttempts } });
    const taskBefore = await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } });
    const documentBefore = await db!.mercurialDocument.findUniqueOrThrow({ where: { id: receipt.documentId } });
    const originalTransaction = data.withMercurialTransaction;
    const initialNow = Date.now();
    const transaction = vi.spyOn(data, "withMercurialTransaction").mockImplementationOnce((ctx, operation, database) => originalTransaction(ctx, async tx => {
      let clock: ReturnType<typeof vi.spyOn> | undefined;
      const wrapped = { ...tx, mercurialDocument: { ...tx.mercurialDocument, update: async (args: Parameters<typeof tx.mercurialDocument.update>[0]) => {
        const result = await tx.mercurialDocument.update(args);
        clock = vi.spyOn(Date, "now").mockReturnValue(initialNow + 245_000);
        return result;
      } } };
      try { return await operation(wrapped as never); }
      finally { clock?.mockRestore(); }
    }, database));
    const extractor = vi.fn(extract);
    try {
      expect(await processNextImport(context, { ...deps, extract: extractor })).toBeNull();
      expect(extractor).not.toHaveBeenCalled();
      expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } })).toEqual(taskBefore);
      expect(await db!.mercurialDocument.findUniqueOrThrow({ where: { id: receipt.documentId } })).toEqual(documentBefore);
    } finally { transaction.mockRestore(); }
  });

  it.each(["stolen_token", "expired_lease", "changed_attempts"] as const)("does not refund an unstarted attempt across a %s fence", async changedFence => {
    const receipt = await enqueuePdf(input(`refund-fence-${changedFence}`), deps);
    let taskAfterTakeover: unknown;
    const clock = elapsedAfterClaim(4_001, async () => {
      taskAfterTakeover = await db!.mercurialImportTask.update({
        where: { establishmentId_id: { establishmentId: context.establishmentId, id: receipt.taskId } },
        data: changedFence === "stolen_token" ? { leaseToken: "synthetic-takeover" }
          : changedFence === "expired_lease" ? { leaseUntil: new Date(Date.now() - 1000) }
          : { attempts: 2 },
      });
    });
    const extractor = vi.fn(extract);
    try {
      expect(await processNextImport(context, { ...deps, extract: extractor })).toEqual({ ...receipt, status: "processing" });
      expect(extractor).not.toHaveBeenCalled();
      expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } })).toEqual(taskAfterTakeover);
      expect((await listDocuments(context, deps))[0]?.status).toBe("processing");
    } finally { clock.restore(); }
  });

  it("lets a slow MAX extraction finish through the default drain and worker budgets", async () => {
    const receipt = await enqueuePdf(input("slow-max"), deps);
    let entered!: () => void;
    let release!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const work = drainImports(context, { ...deps, maxTasks: 1, extract: async (source) => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      entered();
      await gate;
      return extract(source);
    } });
    try {
      await started;
      // Advance only the worker timer, then restore real timers before any
      // completion/failure transaction starts. PostgreSQL keeps its own clock.
      vi.advanceTimersByTime(210_000);
      vi.useRealTimers();
      release();
      const result = await work;
      expect(result).toMatchObject({ processed: 1, pending: 0, suspended: false });
      expect((await listDocuments(context, deps)).find(document => document.id === receipt.documentId)?.status).toBe("completed");
    } finally { release(); vi.useRealTimers(); }
  });

  it("rejects cross tenant reads and redacts internal originals and extraction", async () => {
    const r = await enqueuePdf(input(), deps);
    await processNextImport(context, deps);
    expect(JSON.stringify(await listDocuments(context, deps))).not.toMatch(
      /storageLocator|contentHash|rawText|r2:/,
    );
    const foreign = { ...context, establishmentId: randomUUID() };
    await expect(
      readOriginal(foreign, r.documentId, deps),
    ).rejects.toMatchObject({ status: 403 });
  });
});
