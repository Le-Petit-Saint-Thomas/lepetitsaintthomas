import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { extractInvoices } from "./index";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import type { CodexInferenceRequest } from "../codex/contracts";
const externalFetch = vi.fn<typeof fetch>(async () => { throw Error("Unexpected API call"); });
beforeEach(() => { externalFetch.mockClear(); vi.stubGlobal("fetch", externalFetch); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const source = { id: "doc", hash: "a".repeat(64), origin: { kind: "upload" as const, externalId: null, connectionId: null }, readBytes: async () => new TextEncoder().encode("%PDF synthetic") };
const wire = () => ({ complete: true, processedPages: [1], invoices: [syntheticInvoice({ documentId: "doc", kind: "non_invoice", lines: [], charges: [], nonBilledAmounts: [], issues: ["classification_only_non_invoice"], evidence: [{ page: 1, text: "Attestation administrative complète" }] })] });
it("defaults to Codex without interpreting retired screening configuration", async () => {
  vi.stubEnv("MERCURIAL_SCREENING_PROVIDER", "invalid"); vi.stubEnv("MERCURIAL_CLEF_KEY", "partial-invalid");
  const stages: string[] = [];
  const result = await extractInvoices(source, { readPdf: async () => [{ page: 1, text: "Attestation administrative complète", image: null }], codexInfer: async (request: CodexInferenceRequest) => { stages.push(request.stage); return wire(); } } as never);
  expect(stages).toEqual(["financial"]);
  expect(result.complete).toBe(true);
  expect(result.invoices[0]?.sourceContext?.providerModel).toBe("gpt-6.1-sol");
  expect(result.invoices[0]).not.toHaveProperty("invoiceScreening");
  expect(result.invoices[0]).not.toHaveProperty("clefScreening");
  expect(externalFetch).not.toHaveBeenCalled();
});
it("rejects responses that do not cover the original pages", async () => {
  const bad = wire(); bad.processedPages = [2];
  await expect(extractInvoices(source, { readPdf: async () => [{ page: 1, text: "source", image: null }], codexInfer: async () => bad } as never)).rejects.toMatchObject({ code: "incomplete" });
  expect(externalFetch).not.toHaveBeenCalled();
});
it("recovery keeps the entry-frozen subscription profile when the environment changes", async () => {
  const stages: string[] = [];
  const result = await extractInvoices(source, { readPdf: async () => [{ page: 1, text: "Attestation administrative complète", image: null }], codexInfer: async (request: CodexInferenceRequest) => {
    stages.push(request.stage);
    vi.stubEnv("INVOICE_AI_PROVIDER", "openai");
    vi.stubEnv("INVOICE_AI_REASONING_EFFORT", "low");
    const reply = wire();
    if (stages.length === 1) delete reply.invoices[0]!.nonBilledAmounts;
    return reply;
  } } as never);
  expect(stages).toEqual(["financial", "financial-recovery"]);
  expect(result.invoices[0]?.sourceContext?.providerModel).toBe("gpt-6.1-sol");
});
