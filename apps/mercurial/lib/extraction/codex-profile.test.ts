import { afterEach, expect, it, vi } from "vitest";
import { extractedInvoiceSchema } from "../contracts";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { resolveModelProfile, persistedProviderModel } from "./model-profile";
import { extractionTimeoutMs, inferenceTimeoutMs } from "./timeouts";
import { sanitizeProviderDiagnostic } from "./provider-attempt-capture";
afterEach(() => vi.unstubAllEnvs());
it("defaults to the fixed subscription profile regardless of retired API settings", () => {
  vi.stubEnv("INVOICE_AI_PROVIDER", "deepseek"); vi.stubEnv("INVOICE_AI_REASONING_EFFORT", "high");
  vi.stubEnv("OPENCODE_GO_MODEL", "invalid"); vi.stubEnv("OPENAI_API_REGION", "invalid");
  const profile = resolveModelProfile();
  expect(profile).toEqual({ provider: "codex-subscription", model: "gpt-6.1-sol", wireModel: "gpt-6.1-sol", protocol: "codex-cli", effort: "max" });
  expect(Object.isFrozen(profile)).toBe(true);
  expect(extractionTimeoutMs()).toBe(1_980_000); expect(inferenceTimeoutMs()).toBe(480_000);
  for (const model of ["gpt-6-luna", "deepseek-v4.1-flash", "", null]) expect(() => resolveModelProfile(model as never)).toThrow();
  for (const provider of ["opencode-go", "deepseek", "openai", "", null]) expect(() => resolveModelProfile(undefined, provider as never)).toThrow();
  for (const effort of ["low", "high", "", null]) expect(() => resolveModelProfile(undefined, undefined, effort as never)).toThrow();
  const stored = extractedInvoiceSchema.parse({ ...syntheticInvoice(), sourceContext: { providerModel: "gpt-6.1-sol", exclusivePages: [1], nativePages: [] } });
  expect(persistedProviderModel(stored)).toBe("gpt-6.1-sol");
});
it("retains CLI diagnostics without accepting fabricated HTTP accounting", () => {
  const event = { stage: "financial", phase: "settle", provider: "codex-subscription", model: "gpt-6.1-sol", wireModel: "gpt-6.1-sol", protocol: "codex-cli", effort: "max", allocatedBudgetMs: 480_000, elapsedMs: 205_000, outcome: "success", httpStatus: null, finishCategory: "completed", responseBytes: 300, usage: null };
  expect(sanitizeProviderDiagnostic(event)).toEqual(event);
  expect(sanitizeProviderDiagnostic({ ...event, httpStatus: 200 })).toBeNull();
  expect(sanitizeProviderDiagnostic({ ...event, provider: "deepseek" })).toBeNull();
});
