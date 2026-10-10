import { afterEach, expect, it, vi } from "vitest";
import { extractInvoices } from "./index";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import type { CodexInferenceRequest } from "../codex/contracts";
afterEach(() => vi.unstubAllEnvs());
const source = { id: "doc", hash: "a".repeat(64), origin: { kind: "upload" as const, externalId: null, connectionId: null }, readBytes: async () => new TextEncoder().encode("%PDF synthetic") };
const wire = () => ({ complete: true, processedPages: [1], invoices: [syntheticInvoice({ documentId: "doc", kind: "non_invoice", lines: [], charges: [], nonBilledAmounts: [], issues: ["classification_only_non_invoice"], evidence: [{ page: 1, text: "Attestation administrative complète" }] })] });
it("codex_bypasses_legacy_screening_before_config", async () => {
  vi.stubEnv("MERCURIAL_SCREENING_PROVIDER", "invalid"); vi.stubEnv("MERCURIAL_CLEF_KEY", "partial-invalid");
  const stages: string[] = [];
  const result = await extractInvoices(source, { provider: "codex-subscription", readPdf: async () => [{ page: 1, text: "Attestation administrative complète", image: null }], codexInfer: async (request: CodexInferenceRequest) => { stages.push(request.stage); return wire(); }, providerFetch: async () => { throw Error("API called"); }, screeningFetch: async () => { throw Error("screening called"); } } as never);
  expect(stages).toEqual(["financial"]);
  expect(result.complete).toBe(true);
  expect(result.invoices[0]?.sourceContext?.providerModel).toBe("gpt-6.1-sol");
  expect(result.invoices[0]).not.toHaveProperty("invoiceScreening");
});
it("wrong_page_is_rejected_and_codex_v3_selection_fails_before_source_read", async () => {
  const bad = wire(); bad.processedPages = [2];
  await expect(extractInvoices(source, { provider: "codex-subscription", readPdf: async () => [{ page: 1, text: "source", image: null }], codexInfer: async () => bad } as never)).rejects.toMatchObject({ code: "incomplete" });
  let reads = 0;
  await expect(extractInvoices({ ...source, readBytes: async () => { reads++; return source.readBytes(); } }, { provider: "codex-subscription", nativeSourceVersion: "native-source-v3" } as never)).rejects.toMatchObject({ code: "invalid_response" });
  expect(reads).toBe(0);
});
it("recovery keeps the entry-frozen subscription profile when the environment changes", async () => {
  const stages: string[] = [];
  const result = await extractInvoices(source, { provider: "codex-subscription", readPdf: async () => [{ page: 1, text: "Attestation administrative complète", image: null }], codexInfer: async (request: CodexInferenceRequest) => {
    stages.push(request.stage);
    vi.stubEnv("INVOICE_AI_PROVIDER", "openai");
    vi.stubEnv("INVOICE_AI_REASONING_EFFORT", "low");
    const reply = wire();
    if (stages.length === 1) delete reply.invoices[0]!.nonBilledAmounts;
    return reply;
  }, providerFetch: async () => { throw Error("API called"); } } as never);
  expect(stages).toEqual(["financial", "financial-recovery"]);
  expect(result.invoices[0]?.sourceContext?.providerModel).toBe("gpt-6.1-sol");
});
