import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { extractedInvoiceSchema, type AssessmentIdentity, type ExtractedInvoice, type ExtractionModel, type NativePartyCatalog, type NativePartySelectionMercurial } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { nativePartyPdf } from "../testing/native-party-pdf";
import { readPdf, renderPdfPage } from "./pdf";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { nativePartyAtoms } from "./native-party-atoms";
import { nativePartyCorroboration } from "./native-party-billing";
import { inferNativePartySelection } from "./native-party-provider";
import { extractInvoices, type ExtractionDependencies } from "./index";
import type { ProviderCallDiagnostic } from "./provider-diagnostics";
import { assessInvoice } from "../pricing/assessment";
import { openaiFinancialFormat } from "./openai-financial-schema";
import { renderOpenAiFinancialSystem } from "./openai-financial-instructions";
const digest = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");
afterEach(() => vi.unstubAllEnvs());
const atomSeller = "FOURNISSEUR SYNTHETIQUE DES CHAMPS";
const atomIdentity: AssessmentIdentity = { buyerNames: ["Restaurant Exemple"], buyerTaxIds: [], buyerPostalIdentities: [{
  version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant Exemple"],
  addressLines: ["9 rue des Jardins", "75001 Paris"], countryNames: ["France"],
  legalIds: [{ kind: "siren", value: "987654321" }],
}] };
function atomChoice(catalog: NativePartyCatalog, seller = atomSeller): NativePartySelectionMercurial {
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
    if (atom.text === seller || /^(?:12 rue|75002)/.test(atom.text)) return "issuer_header";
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

async function atomFinancialFixture(unsupportedGeometry = false, seller = atomSeller) {
  const input = nativePartyPdf({ ...(unsupportedGeometry ? { additions: [{ text: "Uninspectable source context", x: -20, y: 400 }] } : {}), replacements: { [atomSeller]: seller, "6,125": "10", "12,25": "20", "15,75": "23,50" } });
  const page = (await readPdf(input))[0]!;
  const catalog = buildNativePartyCatalog(page, digest(input))!;
  const header = catalog.baselineRows.find(row => row.text.startsWith("Designation"))!;
  const body = catalog.baselineRows.filter(row => /Farine exemple|Pommes exemple/.test(row.text));
  expect(header.text).toBe("Designation | Quantite | Unite | Prix HT | Montant HT | TVA");
  expect(body.map(row => row.text)).toEqual(["Farine exemple | 2 | kg | 10 | 20 | A", "Pommes exemple | 1 | kg | 3,5 | 3,50 | B"]);
  const invoice = syntheticInvoice({ seller: { name: printed(seller), taxId: printed("FR00123456789"), address: null },
    buyer: { name: printed("Restaurant Exemple"), taxId: null, address: null },
    lines: body.map((row, index) => syntheticLine({ id: `atom-line-${index}`, position: index + 1,
      description: printed(index ? "Pommes exemple" : "Farine exemple", row.text), supplierReference: null,
      quantity: printed(index ? "1" : "2", `${header.text}\n${row.text}`), quantityUnit: printed("kg", `${header.text}\n${row.text}`),
      discounts: [], unitPrice: printed(index ? "3.5" : "10", row.text), unitPriceColumn: printed("Prix HT", header.text), priceBasis: null,
      netAmount: printed(index ? "3.5" : "20", `${header.text}\n${row.text}`), rawText: row.text, nonContentMeasurements: [] })),
    nonBilledAmounts: [],
    totals: { net: printed("23.5"), tax: null, gross: null } });
  return { invoice, document: { id: "document-synthetic", origin: { kind: "upload" as const, externalId: null, connectionId: null }, hash: digest(input), readBytes: async () => input }, catalog };
}

function envelope(model: string, value: unknown) {
  const text = JSON.stringify(value);
  return JSON.stringify(model === "gpt-6-luna" ? { object: "response", id: "resp-synthetic", model, status: "completed", output: [{ type: "reasoning" }, { type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text }] }] }
    : { model, choices: [{ finish_reason: "stop", message: { content: text } }] });
}
describe("actual-reader profile pipeline", () => {
  it.each(["billing", "roles", "financial", "visual", "correction"] as const)("keeps each provider/profile stable through %s using one provider-only fetch", async mode => {
    const records: Array<{ invoice: ExtractedInvoice; stages: number[]; bodies: Record<string, any>[] }> = [];
    for (const [provider, model, wireModel, effort, region] of [["opencode-go", "deepseek-v4.1-flash", "deepseek-v4.1-flash", "max", undefined], ["opencode-go", "gpt-6-luna", "gpt-6-luna", "max", undefined], ["deepseek", "deepseek-v4.1-flash", "deepseek-flash", "max", undefined], ["deepseek", "deepseek-v4.1-flash", "deepseek-flash", "high", undefined],
      ["openai", "gpt-6-luna", "gpt-6-luna", "max", "global"], ["openai", "gpt-6-luna", "gpt-6-luna", "max", "eu"]] as const) {
      vi.stubEnv("INVOICE_AI_PROVIDER", provider);
      vi.stubEnv("INVOICE_AI_REASONING_EFFORT", effort);
      vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-direct-key");
      vi.stubEnv("OPENCODE_GO_API_KEY", "synthetic-key");
      vi.stubEnv("OPENAI_API_KEY", "synthetic-openai-key");
      vi.stubEnv("OPENAI_API_REGION", region);
      const { invoice: final, document, catalog } = await atomFinancialFixture(mode === "visual");
      const diagnostics: ProviderCallDiagnostic[] = [];
      const replacementDiagnostics: ProviderCallDiagnostic[] = [];
      const options: ExtractionDependencies = { model, trustedIdentity: atomIdentity, onProviderDiagnostic: event => {
        diagnostics.push(structuredClone(event));
        // A hostile consumer cannot alter the frozen diagnostic or assessment.
        Object.assign(event, { effort: "invalid", outcome: "invalid" });
      } };
      const originalRead = document.readBytes;
      document.readBytes = async () => {
        // The selection must be captured before even the first async source read.
        options.onProviderDiagnostic = event => { replacementDiagnostics.push(event); };
        vi.stubEnv("INVOICE_AI_REASONING_EFFORT", "invalid-after-entry");
        vi.stubEnv("OPENAI_API_REGION", region === "eu" ? "global" : "eu");
        return originalRead();
      };
      const initial = structuredClone(final);
      if (mode === "financial") initial.lines[0]!.netAmount = null;
      if (mode === "roles") initial.seller.name = printed(atomSeller, `Facture a : ${atomSeller}`);
      let financial = 0; const stages: number[] = []; const bodies: Record<string, any>[] = [];
      const providerFetch: typeof globalThis.fetch = async (url, init) => {
        const body = JSON.parse(String(init?.body)); bodies.push(body);
        expect(body.reasoning_effort ?? body.reasoning?.effort).toBe(effort);
        expect(body.model).toBe(wireModel); expect(String(url)).toBe(provider === "deepseek" ? "https://api.deepseek.com/chat/completions"
          : provider === "openai" ? `https://${region === "eu" ? "eu.api" : "api"}.openai.com/v1/responses`
          : `https://opencode.ai/zen/go/v1/${model === "gpt-6-luna" ? "responses" : "chat/completions"}`);
        const headers = new Headers(init?.headers);
        expect(headers.get("authorization")).toBe(provider === "deepseek" ? "Bearer synthetic-direct-key" : provider === "openai" ? "Bearer synthetic-openai-key" : "Bearer synthetic-key");
        expect(headers.has("x-opencode-session")).toBe(provider === "opencode-go");
        if (provider === "openai") expect(body.store).toBe(false);
        const tokens = body.max_tokens ?? body.max_output_tokens; stages.push(tokens);
        // Changing configuration after first dispatch cannot split stages.
        vi.stubEnv("OPENCODE_GO_MODEL", model === "gpt-6-luna" ? "deepseek-v4.1-flash" : "gpt-6-luna");
        await Promise.resolve();
        vi.stubEnv("INVOICE_AI_PROVIDER", provider === "deepseek" ? "opencode-go" : "deepseek");
        if (tokens === 48000) {
          financial++;
          return new Response(envelope(wireModel, mode === "correction" && financial === 1 ? {} : { complete: true, processedPages: [1], invoices: [financial === 1 ? initial : final] }));
        }
        if (tokens === 8000) return new Response(envelope(wireModel, { documentId: document.id, complete: true, reviews: [{ invoiceId: final.id, pages: [1], decision: "unresolved", issuer: null, billedRecipient: null, issuerSupport: [], recipientSupport: [], paymentContext: { role: "unresolved", evidence: [] }, contradictions: [], unresolvedReasons: ["Synthetic unresolved roles"] }] }));
        if (mode === "visual") return new Response(envelope(wireModel, { complete: false, inspectedPages: [1], issues: [], invoices: [{ invoiceId: final.id, documentId: document.id, pages: [1], invoiceNumber: "SYN-2026-001", frameEvidence: [], panels: [], selectedBillingPanelIds: [], selectedIssuerPanelIds: [], issues: [] }] }));
        return new Response(envelope(wireModel, { complete: true, selection: atomChoice(catalog) }));
      };
      options.providerFetch = providerFetch;
      const result = await extractInvoices(document, options);
      expect(replacementDiagnostics).toEqual([]);
      const dispatched = diagnostics.filter(event => event.phase === "start");
      expect(dispatched.map(event => event.stage)).toEqual(mode === "financial" || mode === "correction"
        ? ["financial", "financial-recovery", "native-party-atom"] : mode === "roles"
          ? ["financial", "role", "native-party-atom"] : ["financial", mode === "visual" ? "visual-party" : "native-party-atom"]);
      expect(diagnostics.filter(event => event.phase === "settle")).toHaveLength(dispatched.length);
      expect(diagnostics.every(event => event.provider === provider && event.model === model && event.effort === effort)).toBe(true);
      expect(JSON.stringify(result)).not.toMatch(/allocatedBudgetMs|responseBytes|onProviderDiagnostic|providerCall/);
      const invoice = extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(result.invoices[0])));
      expect(invoice.sourceContext?.providerModel).toBe(model);
      expect(invoice.sourceContext?.nativePages[0]?.text).toBe(catalog.nativeText);
      expect(stages).toEqual(mode === "financial" ? [48000,48000,24000] : mode === "roles" ? [48000,8000,24000] : mode === "correction" ? [48000,48000,24000] : [48000,24000]);
      if (mode === "visual") expect(invoice.visualPartyObservation).toMatchObject({ model, complete: false });
      else expect(invoice.nativePartyObservation).toMatchObject({ model, sourceHash: document.hash, catalogHash: catalog.catalogHash, invoiceId: final.id });
      expect(assessInvoice(invoice, atomIdentity).status).toBe(["roles", "visual"].includes(mode) ? "indeterminate" : "accepted");
      // Assessment must remain bound to the saved model after configuration changes.
      const opposite = model === "gpt-6-luna" ? "deepseek-v4.1-flash" : "gpt-6-luna";
      const changedObservation = structuredClone(invoice);
      if (changedObservation.nativePartyObservation) changedObservation.nativePartyObservation.model = opposite;
      if (changedObservation.visualPartyObservation) changedObservation.visualPartyObservation.model = opposite;
      expect(assessInvoice(changedObservation, atomIdentity).lines.every(line => line.unitPrice === null)).toBe(true);
      if (mode === "billing") {
        const historical = structuredClone(invoice); delete historical.sourceContext!.providerModel;
        expect(assessInvoice(historical, atomIdentity).status === "accepted").toBe(model === "deepseek-v4.1-flash");
        for (const invalid of [null, "unknown"]) {
          const malformed = structuredClone(invoice); Object.assign(malformed.sourceContext!, { providerModel: invalid });
          expect(() => assessInvoice(malformed, atomIdentity)).toThrow();
          expect(nativePartyCorroboration(malformed, atomIdentity).supported).toBe(false);
        }
        const child = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
          import assessmentModule from './lib/pricing/assessment.ts';
          const { assessInvoice } = assessmentModule;
          const saved = JSON.parse(process.env.SYNTHETIC_EXTRACTION);
          const assessed = assessInvoice(saved.invoice, saved.identity);
          process.stdout.write(JSON.stringify({ status: assessed.status, prices: assessed.lines.map(line => line.unitPrice), model: assessed.extracted.sourceContext.providerModel }));
        `], { cwd: process.cwd(), encoding: "utf8", env: { NODE_ENV: "test", NODE_OPTIONS: process.env.NODE_OPTIONS, PATH: process.env.PATH, OPENCODE_GO_MODEL: opposite, SYNTHETIC_EXTRACTION: JSON.stringify({ invoice, identity: atomIdentity }) } });
        expect(child.status, child.stderr).toBe(0);
        expect(JSON.parse(child.stdout)).toEqual({ status: "accepted", prices: ["10.00000000", "3.50000000"], model });
      }
      records.push({ invoice, stages, bodies });
    }
    expect(records[0]!.invoice.sourceContext!.nativePages).toEqual(records[1]!.invoice.sourceContext!.nativePages);
    expect(records[2]!.invoice.sourceContext).toEqual(records[0]!.invoice.sourceContext);
    expect(records[2]!.invoice.lines).toEqual(records[0]!.invoice.lines);
    records[2]!.bodies.forEach((direct, index) => expect({ ...direct, model: "deepseek-v4.1-flash" }).toEqual(records[0]!.bodies[index]));
    expect(records[3]!.invoice.sourceContext).toEqual(records[2]!.invoice.sourceContext);
    expect(records[3]!.invoice.lines).toEqual(records[2]!.invoice.lines);
    records[3]!.bodies.forEach((high, index) => expect({ ...high, reasoning_effort: "max" }).toEqual(records[2]!.bodies[index]));
    expect(records[0]!.invoice.lines).toEqual(records[1]!.invoice.lines);
    for (const index of [4, 5]) {
      expect(records[index]!.invoice.lines).toEqual(records[1]!.invoice.lines);
      expect(records[index]!.invoice.sourceContext).toEqual(records[1]!.invoice.sourceContext);
      records[index]!.bodies.forEach((direct, stage) => {
        const legacy = records[1]!.bodies[stage]!;
        if (direct.max_output_tokens === 48_000) {
          expect(direct.text.format).toEqual(openaiFinancialFormat);
          expect(direct.input[0].content[0].text).toBe(renderOpenAiFinancialSystem(legacy.input[0].content[0].text, openaiFinancialFormat.schema));
          const expectedUser = structuredClone(legacy.input[1]);
          if (mode === "correction" && stage === 1) expectedUser.content[0].text = expectedUser.content[0].text.replace(
            "Extraction JSON does not match the contract: complete: invalid_type; processedPages: invalid_type; invoices: invalid_type",
            "OpenAI financial response is invalid: complete, processedPages, invoices");
          expect({ ...direct, store: undefined, text: legacy.text, input: [legacy.input[0], direct.input[1]] })
            .toEqual({ ...legacy, store: undefined, input: [legacy.input[0], expectedUser] });
        } else if (mode === "visual" && direct.max_output_tokens === 24_000) {
          const system = direct.input[0].content[0].text as string;
          expect(system.startsWith(legacy.input[0].content[0].text + "\nPreserve the actual physical printed line boundaries and literal spelling")).toBe(true);
          expect(system).toContain("postcode and town printed on the same physical line stay together in one panel line");
          expect({ ...direct, store: undefined, input: [legacy.input[0], direct.input[1]] }).toEqual({ ...legacy, store: undefined });
        } else expect({ ...direct, store: undefined }).toEqual({ ...legacy, store: undefined });
      });
    }
    expect(records[0]!.invoice.nativePartyObservation?.imageHash ?? records[0]!.invoice.visualPartyObservation?.images).toEqual(records[1]!.invoice.nativePartyObservation?.imageHash ?? records[1]!.invoice.visualPartyObservation?.images);
    records[0]!.bodies.forEach((flash, index) => {
      const luna = records[1]!.bodies[index]!;
      expect(luna.input[0].content[0].text).toBe(flash.messages[0].content);
      expect(luna.input[1].content).toEqual(flash.messages[1].content.map((part: any) => part.type === "text" ? { type: "input_text", text: part.text } : { type: "input_image", image_url: part.image_url.url }));
      expect(JSON.stringify(luna)).not.toContain("providerModel");
    });
  }, 30_000); // Actual-reader profiles plus fresh-process assessment exceed the default 5s under suite load.
  it("pairs direct native V1 with actual reader geometry and image", async () => {
    const { document, catalog } = await atomFinancialFixture();
    const bytes = await document.readBytes();
    const page = { ...(await readPdf(bytes))[0]!, image: await renderPdfPage(bytes, 1) };
    const buyer = catalog.regions.find(region => region.rows.some(row => row.text.startsWith("Facture a")))!.id;
    const legal = catalog.regions.find(region => region.rows.some(row => row.text.startsWith("SARL")))!.id;
    const frame = catalog.regions.find(region => region.rows.some(row => row.text === "Facture SYN-2026-001"))!.id;
    const selection = { assignments: catalog.regions.map(region => ({ regionId: region.id, role: region.id === buyer ? "billing" : region.id === legal ? "legal_issuer" : region.id === frame ? "invoice_metadata" : "administrative" })),
      billingRegionId: buyer, issuerLegalRegionIds: [legal], invoiceAnchorRegionIds: [frame], judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted", imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
    const observations = [];
    for (const [provider, model, wireModel, effort] of [["opencode-go", "deepseek-v4.1-flash", "deepseek-v4.1-flash", "max"], ["opencode-go", "gpt-6-luna", "gpt-6-luna", "max"], ["deepseek", "deepseek-v4.1-flash", "deepseek-flash", "max"], ["deepseek", "deepseek-v4.1-flash", "deepseek-flash", "high"], ["openai", "gpt-6-luna", "gpt-6-luna", "max"]] as const) {
      vi.stubEnv("INVOICE_AI_PROVIDER", provider);
      vi.stubEnv("INVOICE_AI_REASONING_EFFORT", effort);
      vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-direct-key");
      vi.stubEnv("OPENAI_API_REGION", "global");
      let calls = 0;
      observations.push(await inferNativePartySelection(page, catalog, { model, apiRegion: provider === "openai" ? "eu" : undefined, documentId: document.id, invoiceId: "invoice-synthetic", apiKey: "synthetic-key", fetch: async (url, init) => { calls++;
        expect(String(url)).toBe(provider === "deepseek" ? "https://api.deepseek.com/chat/completions" : provider === "openai" ? "https://eu.api.openai.com/v1/responses" : `https://opencode.ai/zen/go/v1/${model === "gpt-6-luna" ? "responses" : "chat/completions"}`);
        expect(JSON.parse(String(init?.body))).toMatchObject(model === "gpt-6-luna" ? { model: wireModel, reasoning: { effort } } : { model: wireModel, reasoning_effort: effort });
        expect(new Headers(init?.headers).has("x-opencode-session")).toBe(provider === "opencode-go");
        return new Response(envelope(wireModel, { complete: true, selection })); } }));
      expect(calls).toBe(1);
    }
    expect(observations[0]).toMatchObject({ model: "deepseek-v4.1-flash", sourceHash: document.hash, catalogHash: catalog.catalogHash });
    expect(observations[2]).toMatchObject({ model: "deepseek-v4.1-flash", imageHash: observations[0]!.imageHash, selection: observations[0]!.selection });
    expect(observations[1]).toMatchObject({ model: "gpt-6-luna", imageHash: observations[0]!.imageHash, selection: observations[0]!.selection });
  });
  it.each([
    { provider: "opencode-go", model: "deepseek-v4.1-flash", effort: "max" },
    { provider: "opencode-go", model: "gpt-6-luna", effort: "max" },
    { provider: "deepseek", model: "deepseek-v4.1-flash", effort: "high" },
    { provider: "openai", model: "gpt-6-luna", effort: "max" },
  ] as const)("never corrects or falls back after $provider $model $effort mismatch or refusal", async ({ provider, model, effort }) => {
    vi.stubEnv("INVOICE_AI_PROVIDER", provider);
    vi.stubEnv("INVOICE_AI_REASONING_EFFORT", effort);
    vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-key");
    vi.stubEnv("OPENCODE_GO_API_KEY", "synthetic-key");
    vi.stubEnv("OPENAI_API_KEY", "synthetic-openai-key");
    vi.stubEnv("OPENAI_API_REGION", "global");
    const { document } = await atomFinancialFixture();
    for (const refusal of [false, true]) {
      let calls = 0;
      await expect(extractInvoices(document, { model, trustedIdentity: atomIdentity, providerFetch: async () => { calls++; return refusal ? new Response("private", { status: 403 }) : new Response(envelope(model === "gpt-6-luna" ? "deepseek-v4.1-flash" : "gpt-6-luna", {})); } })).rejects.toMatchObject({ code: refusal ? "suspended" : "invalid_response" });
      expect(calls).toBe(1);
    }
  });
});

describe("compound refusal stops canonical extraction", () => {
  it.each(["duplicate assistant", "incomplete wrapper", "incomplete message"] as const)("suspends initial %s refusal after exactly one fetch", async kind => {
    vi.stubEnv("OPENCODE_GO_API_KEY", "synthetic-key");
    const { document } = await atomFinancialFixture();
    const refusal = { type: "message", role: "assistant", status: kind === "incomplete message" ? "incomplete" : "completed", content: [{ type: "refusal", refusal: "SYNTHETIC_REFUSAL" }] };
    let calls = 0;
    const providerFetch: typeof globalThis.fetch = async () => {
      calls++;
      return new Response(JSON.stringify({ object: "response", id: "resp-synthetic", model: "gpt-6-luna", status: calls === 1 && kind === "incomplete wrapper" ? "incomplete" : "completed",
        output: calls === 1 && kind === "duplicate assistant" ? [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "{}" }] }, refusal] : [refusal] }));
    };
    await expect(extractInvoices(document, { model: "gpt-6-luna", providerFetch, trustedIdentity: atomIdentity })).rejects.toMatchObject({ code: "suspended", retry: "suspended" });
    expect(calls).toBe(1);
  });
});
