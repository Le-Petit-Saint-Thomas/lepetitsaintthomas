import { afterEach, expect, it, vi } from "vitest";
import { extractedInvoiceSchema } from "../contracts";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { resolveModelProfile, providerApiKey, providerHeaders, persistedProviderModel } from "./model-profile";
import { buildProviderRequest, parseProviderEnvelope } from "./provider-protocol";
import * as timeouts from "./timeouts";
import { sanitizeProviderDiagnostic } from "./provider-attempt-capture";
import { inferNativeSourceV3 } from "./native-party-atom-provider";
import { fixture, identity } from "./native-source-v3.fixture";
import { buildNativeSourceV3Registry } from "./native-source-v3";

afterEach(() => vi.unstubAllEnvs());
it("codex_profile_is_fixed_without_api_credentials", () => {
  vi.stubEnv("INVOICE_AI_PROVIDER", "codex-subscription");
  vi.stubEnv("OPENCODE_GO_MODEL", "invalid");
  vi.stubEnv("OPENAI_API_REGION", "invalid");
  const profile = resolveModelProfile();
  expect(profile).toMatchObject({ provider: "codex-subscription", model: "gpt-6.1-sol", wireModel: "gpt-6.1-sol", protocol: "codex-cli", effort: "max" });
  expect(Object.isFrozen(profile)).toBe(true);
  expect(timeouts.extractionTimeoutMs(profile)).toBe(900_000);
  expect(timeouts.inferenceTimeoutMs(profile, 60_000)).toBe(480_000);
  const legacy = resolveModelProfile(undefined, "deepseek", "high");
  expect(timeouts.extractionTimeoutMs(legacy)).toBe(240_000);
  expect(timeouts.inferenceTimeoutMs(legacy, 60_000)).toBe(60_000);
  for (const model of ["gpt-6-luna", "deepseek-v4.1-flash", "", null]) expect(() => resolveModelProfile(model as never)).toThrow();
  for (const effort of ["low", "high", "", null]) expect(() => resolveModelProfile(undefined, undefined, effort as never)).toThrow();
  expect(() => resolveModelProfile("gpt-6.1-sol" as never, "opencode-go")).toThrow();
  const stored = extractedInvoiceSchema.parse({ ...syntheticInvoice(), sourceContext: { providerModel: "gpt-6.1-sol", exclusivePages: [1], nativePages: [] } });
  expect(persistedProviderModel(stored)).toBe("gpt-6.1-sol");
});
it("api_transports_reject_codex_before_dispatch", () => {
  const profile = { provider: "codex-subscription", model: "gpt-6.1-sol", wireModel: "gpt-6.1-sol", protocol: "codex-cli", effort: "max", endpoint: "" } as never;
  expect(() => buildProviderRequest(profile, "system", [], 100)).toThrow();
  expect(() => parseProviderEnvelope({ model: "gpt-6.1-sol", object: "response", id: "id", status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "{}" }] }] }, profile)).toThrow();
  expect(() => providerApiKey(profile, "injected-key")).toThrow();
  expect(() => providerHeaders(profile, "injected-key", "hash")).toThrow();
});
it("codex_does_not_grant_v3_authority", async () => {
  const { page, catalog } = await fixture();
  const registry = buildNativeSourceV3Registry(catalog, identity)!;
  await expect(inferNativeSourceV3(page, catalog, registry, { provider: "codex-subscription" as never, documentId: "doc", invoiceId: "invoice" })).rejects.toMatchObject({ code: "invalid_response" });
});
it("retains CLI diagnostics without accepting fabricated HTTP accounting", () => {
  const event = { stage: "financial", phase: "settle", provider: "codex-subscription", model: "gpt-6.1-sol", wireModel: "gpt-6.1-sol", protocol: "codex-cli", effort: "max", allocatedBudgetMs: 480_000, elapsedMs: 205_000, outcome: "success", httpStatus: null, finishCategory: "completed", responseBytes: 300, usage: null };
  expect(sanitizeProviderDiagnostic(event)).toEqual(event);
  expect(sanitizeProviderDiagnostic({ ...event, httpStatus: 200 })).toBeNull();
});
