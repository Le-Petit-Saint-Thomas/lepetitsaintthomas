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
import { createDatabase } from "../../../../packages/database/client";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/v2";
import { ExtractionError } from "../extraction-v2/errors";
import * as buyerIdentity from "../extraction-v2/identity";
import * as data from "../v2/data";
import { extractedInvoiceSchema, extractionResultSchema, type AssessmentIdentity, type NativePartyCatalog, type NativePartySelectionV2, type NativePartyObservationV2, type AssessedInvoice, type PdfSource } from "../contracts";
import { nativePartyPdf } from "../testing/native-party-pdf";
import { readPdf } from "../extraction-v2/pdf";
import { buildNativePartyCatalog } from "../extraction-v2/native-party-catalog";
import { nativePartyAtoms } from "../extraction-v2/native-party-atoms";
import { inferNativePartyAtomSelection } from "../extraction-v2/native-party-atom-provider";
import { extractInvoices } from "../extraction-v2";
import { nativePartyCorroboration } from "../extraction-v2/native-party-billing";
import { assessInvoice } from "../pricing-v2/assessment";
import { getMercuriale, getMercurialeHistory } from "../inventory-v2";
import {
  enqueuePdf,
  drainImports,
  processNextImport,
  listDocuments,
  readOriginal,
  retryDocument,
  type ImportDependencies,
} from "./index";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
const db = process.env.V2_TEST_DATABASE_URL
  ? createDatabase(process.env.V2_TEST_DATABASE_URL)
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

  function elapsedAfterClaim(milliseconds: number) {
    let observedNow = Date.now();
    let clock = vi.spyOn(Date, "now").mockReturnValue(observedNow);
    const originalTransaction = data.withV2Transaction;
    let claimed = false;
    const transaction = vi.spyOn(data, "withV2Transaction").mockImplementation(async (...args) => {
      // Prisma and PostgreSQL must see real time for every transaction. Only
      // worker code between the completed claim and persistence sees the delay.
      clock.mockRestore();
      const result = await originalTransaction(...args);
      if (!claimed) {
        claimed = true;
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

  it.each([false, true])("persists the real native adapter receipt through extraction and PostgreSQL (complete=%s)", async complete => {
    const atomSeller = "FOURNISSEUR SYNTHETIQUE DES CHAMPS";
    const atomIdentity: AssessmentIdentity = { buyerNames: ["Restaurant Exemple"], buyerTaxIds: [], buyerPostalIdentities: [{
      version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant Exemple"],
      addressLines: ["9 rue des Jardins", "75001 Paris"], countryNames: ["France"],
      legalIds: [{ kind: "siren", value: "987654321" }],
    }] };
    function atomChoice(catalog: NativePartyCatalog): NativePartySelectionV2 {
      const atoms = nativePartyAtoms(catalog)!;
      const billing = catalog.regions.find(region => region.rows.some(row => row.text.startsWith("Facture a")))!;
      const header = catalog.baselineRows.find(row => /Designation/.test(row.text))!;
      const body = catalog.baselineRows.filter(row => /Farine exemple|Pommes exemple/.test(row.text));
      const totals = catalog.baselineRows.filter(row => /Total HT/.test(row.text));
      const role = (atom: typeof atoms[number]): NativePartySelectionV2["assignments"][number]["role"] => {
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
        netAmount: printed(index ? "3.5" : "20", `${header.text}\n${row.text}`), rawText: row.text })),
      totals: { net: printed("23.5"), tax: null, gross: null } });

    const choice = atomChoice(catalog);
    if (!complete) {
      choice.issues = ["Synthetic unresolved source context"];
      choice.conflicts = ["Synthetic conflicting source role"];
    }
    const raw = JSON.stringify({ model: "deepseek-v4.1-flash", choices: [{ finish_reason: "stop",
      message: { content: JSON.stringify({ complete, selection: choice }) } }] });
    const receipt = await enqueuePdf({ ...input(), bytes: pdf }, deps);
    let observed: NativePartyObservationV2 | undefined;
    let request = ""; let imageHash = ""; let nativeCalls = 0;
    let extracted: unknown;
    await processNextImport(context, { ...deps, assess: assessInvoice, identity: atomIdentity,
      extract: async (source, options) => {
        const result = await extractInvoices(source, { ...options, trustedIdentity: atomIdentity,
          infer: async () => ({ complete: true, processedPages: [1], invoices: [{ ...invoice, documentId: source.id }] }),
          inferNativeParties: async (page, currentCatalog, locator, signal) => {
            nativeCalls++;
            expect(currentCatalog).toEqual(catalog);
            imageHash = hash(Buffer.from(page.image!.split(",")[1]!, "base64"));
            observed = await inferNativePartyAtomSelection(page, currentCatalog, { ...locator, signal, apiKey: "synthetic-secret",
              fetch: async (_url, init) => { request = String(init?.body); return new Response(raw); } });
            return observed;
          },
          inferPartyPanels: async () => { throw new Error("Unexpected visual fallback"); },
        });
        const parsed = extractionResultSchema.parse(JSON.parse(JSON.stringify(result)));
        extracted = parsed.invoices[0];
        return parsed;
      },
    });
    expect(nativeCalls).toBe(1);
    // Read with an independent connection, after the import transaction has committed.
    const fresh = createDatabase(process.env.V2_TEST_DATABASE_URL!);
    const stored = await fresh.v2Invoice.findFirstOrThrow({ where: { establishmentId: context.establishmentId, documentId: receipt.documentId } })
      .finally(() => fresh.$disconnect());
    const loaded = extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(stored.extracted)));
    expect(loaded.nativePartyObservation).toMatchObject({ version: 2, complete, provenance: "native-anchored-model-role",
      sourceHash: hash(pdf), catalogHash: catalog.catalogHash, imageHash, requestHash: hash(request), responseHash: hash(raw),
      model: "deepseek-v4.1-flash", documentId: receipt.documentId, invoiceId: invoice.id, page: 1, selection: choice });
    expect(loaded.nativePartyObservation).toEqual(observed);
    expect(loaded).toEqual(extracted);
    expect(loaded.nativePartyReviewRequested).toBe(true);
    expect(loaded.nativePartySource).toEqual(catalog);
    expect(nativePartyCorroboration(loaded, atomIdentity).supported).toBe(complete);
    expect(assessInvoice(loaded, atomIdentity).lines[0]!.unitPrice).toBe(complete ? "10.00000000" : null);
    expect(stored.status === "accepted").toBe(complete);
    const publicJson = JSON.stringify(await listDocuments(context, deps));
    expect(publicJson).not.toMatch(/nativeParty|catalogHash|requestHash|responseHash|Synthetic unresolved|Synthetic conflicting|synthetic-secret|FOURNISSEUR/);
    const prices = await getMercuriale(context, "2026-09-30", db);
    expect(prices.some(row => row.unitPrice !== null)).toBe(complete);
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
    expect(assessor).toHaveBeenCalledWith(expect.any(Object), identity);
  });

  it.each([
    ["Le Petit Saint Thomas", "accepted"],
    ["SARL Le Petit Saint Thomas", "accepted"],
    ["Alice Exemple", "indeterminate"],
    ["SARL Exemple", "indeterminate"],
    ["LE PETIT ST THOMAS RESTAURANT E ALICE EXEMPLE", "indeterminate"],
    ["Le Petit St Thomas", "indeterminate"],
  ])(
    "uses only verified restaurant buyer defaults for %s",
    async (name, status) => {
      vi.stubEnv("V2_BUYER_NAMES", "");
      vi.stubEnv("V2_BUYER_TAX_IDS", "");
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
      const invoice = await db!.v2Invoice.findFirstOrThrow({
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
      await db!.v2ImportTask.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(1);
    expect(
      await db!.v2DocumentOrigin.count({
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
      await db!.v2InvoiceLine.count({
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
      .$executeRaw`UPDATE v2_import_task SET "leaseUntil" = NOW() - INTERVAL '1 second' WHERE id=${receipt.taskId}`;
    await processNextImport(context, deps);
    release();
    await old;
    expect(
      await db!.v2Invoice.count({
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
      await db!.v2Invoice.count({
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
    const stored = await db!.v2Invoice.findFirstOrThrow({
      where: { establishmentId: context.establishmentId, documentId: receipt.documentId },
    });
    const lines = await db!.v2InvoiceLine.findMany({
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
    const stored = await db!.v2Invoice.findFirstOrThrow({
      where: { establishmentId: context.establishmentId, documentId: receipt.documentId },
    });
    const lines = await db!.v2InvoiceLine.findMany({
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
      await db!.v2Invoice.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(0);
    expect(await db!.v2InvoiceLine.count({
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
        .$executeRaw`UPDATE v2_import_task SET "nextAttemptAt"=NOW() WHERE id=${r.taskId}`;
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
    const suspended = await db!.v2ImportTask.findFirstOrThrow({
      where: { establishmentId: context.establishmentId, status: "suspended" },
    });
    expect(await db!.v2ImportTask.count({
      where: { establishmentId: context.establishmentId, status: "queued", attempts: 0 },
    })).toBe(1);
    expect(await drainImports(context, deps)).toMatchObject({ processed: 0, pending: 1, suspended: true });
    expect(await db!.v2Invoice.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
    await retryDocument(context, suspended.documentId, deps);
    expect(await drainImports(context, deps)).toMatchObject({ processed: 2, pending: 0, suspended: false });
    expect(await db!.v2ImportTask.count({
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
    expect(await db!.v2ImportTask.count({ where: { establishmentId: context.establishmentId, status: "completed" } })).toBe(1);
    expect(await db!.v2ImportTask.count({ where: { establishmentId: foreignId, status: "suspended" } })).toBe(1);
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
    const invoices = await db!.v2Invoice.findMany({
      where: { establishmentId: context.establishmentId },
    });
    expect(invoices.filter((i) => i.status === "accepted")).toHaveLength(1);
    expect(invoices.some((i) => i.status === "duplicate")).toBe(true);
    expect(invoices.some((i) => i.status === "conflict")).toBe(true);
  });
  it("expires an abandoned final attempt to a visible failure", async () => {
    const r = await enqueuePdf(input(), deps);
    await db!
      .$executeRaw`UPDATE v2_import_task SET status='processing',attempts=3,"leaseToken"='dead',"leaseUntil"=NOW()-INTERVAL '1 second' WHERE id=${r.taskId}`;
    expect(await processNextImport(context, deps)).toBeNull();
    expect((await listDocuments(context, deps))[0]).toMatchObject({
      status: "failed",
      task: { lastErrorCode: "timeout" },
    });
  });
  it("aborts a started extraction at its deadline and does not commit a late result", async () => {
    await enqueuePdf(input(), deps);
    let finish!: () => void;
    const gate = new Promise<void>((r) => (finish = r));
    let extractionSignal: AbortSignal | undefined;
    let extractionBudget: number | undefined;
    // Isolate the real extraction timer from claim latency; setup exhaustion
    // is covered separately below. Prisma transactions retain real clocks.
    const clock = elapsedAfterClaim(0);
    const result = await processNextImport(context, {
      ...deps,
      timeLimitMs: 20,
      extract: async (source, options) => {
        extractionSignal = options?.signal;
        extractionBudget = options?.timeBudgetMs;
        await gate;
        return extract(source);
      },
    }).finally(() => clock.restore());
    expect(result?.status).toBe("queued");
    expect(extractionSignal?.aborted).toBe(true);
    expect(extractionBudget).toBeGreaterThan(0);
    expect(extractionBudget).toBeLessThan(20);
    finish();
    await new Promise((r) => setTimeout(r, 10));
    expect(
      await db!.v2Invoice.count({
        where: { establishmentId: context.establishmentId },
      }),
    ).toBe(0);
    expect((await listDocuments(context, deps))[0].task?.lastErrorCode).toBe(
      "timeout",
    );
  });
  it.each([
    { timeLimitMs: 212_000, expectedBudget: 161_000 },
    { timeLimitMs: undefined, expectedBudget: 189_000 },
    { timeLimitMs: 300_000, expectedBudget: 189_000 },
  ])("deducts claim and setup time from the worker budget $timeLimitMs", async ({ timeLimitMs, expectedBudget }) => {
    const receipt = await enqueuePdf(input("claim-budget"), deps);
    const clock = elapsedAfterClaim(38_000);
    const identity = vi.spyOn(buyerIdentity, "configuredAssessmentIdentity").mockImplementationOnce(() => {
      clock.advance(5_000);
      return { buyerNames: ["Synthetic restaurant"], buyerTaxIds: [] };
    });
    const extractor = vi.fn(extract);
    try {
      const result = await processNextImport(context, {
        ...deps,
        timeLimitMs,
        get extract() { clock.advance(7_000); return extractor; },
      });
      expect(result?.status).toBe("completed");
      expect(extractor).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ id: receipt.documentId }),
        expect.objectContaining({ timeBudgetMs: expectedBudget }),
      );
      expect((await listDocuments(context, deps))[0]?.task).toMatchObject({ status: "completed", attempts: 1 });
    } finally { identity.mockRestore(); clock.restore(); }
  });

  it.each([
    { elapsed: 212_000, priorAttempts: 0, status: "queued" },
    { elapsed: 213_000, priorAttempts: 2, status: "failed" },
  ])("records timeout without starting extraction after a $elapsed ms claim", async ({ elapsed, priorAttempts, status }) => {
    const receipt = await enqueuePdf(input("expired-claim"), deps);
    if (priorAttempts) await db!.v2ImportTask.update({
      where: { establishmentId_id: { establishmentId: context.establishmentId, id: receipt.taskId } },
      data: { attempts: priorAttempts },
    });
    const clock = elapsedAfterClaim(elapsed);
    const extractor = vi.fn(extract);
    try {
      const result = await processNextImport(context, { ...deps, timeLimitMs: 212_000, extract: extractor });
      expect(result?.status).toBe(status);
      expect(extractor).not.toHaveBeenCalled();
      const task = await db!.v2ImportTask.findUniqueOrThrow({
        where: { establishmentId_id: { establishmentId: context.establishmentId, id: receipt.taskId } },
      });
      expect(task).toMatchObject({ status, attempts: priorAttempts + 1, lastErrorCode: "timeout", leaseToken: null, leaseUntil: null });
      expect((await listDocuments(context, deps))[0]?.status).toBe(status);
      expect(await db!.v2Invoice.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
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
