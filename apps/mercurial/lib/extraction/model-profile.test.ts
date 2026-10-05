import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveModelProfile, persistedProviderModel } from "./model-profile";
import { syntheticInvoice } from "../test-fixtures/mercurial";
afterEach(() => vi.unstubAllEnvs());
describe("server-owned model profile", () => {
  it("defaults_to_flash_and_rejects_unknown_profile", () => {
    vi.stubEnv("OPENCODE_GO_MODEL", undefined);
    expect(resolveModelProfile()).toMatchObject({ model: "deepseek-v4.1-flash", protocol: "chat-completions", endpoint: "https://opencode.ai/zen/go/v1/chat/completions", effort: "max" });
    expect(resolveModelProfile("gpt-6-luna")).toMatchObject({ model: "gpt-6-luna", protocol: "responses", endpoint: "https://opencode.ai/zen/go/v1/responses", effort: "max" });
    for (const model of ["", "kimi", "gpt-6-luna ", null, {}]) expect(() => resolveModelProfile(model as never)).toThrow();
    for (const model of ["", "unknown"]) { vi.stubEnv("OPENCODE_GO_MODEL", model); expect(() => resolveModelProfile()).toThrow(); }
  });
  it("explicit_profile_wins_and_historical_provenance_ignores_environment", () => {
    vi.stubEnv("OPENCODE_GO_MODEL", "gpt-6-luna");
    expect(resolveModelProfile().model).toBe("gpt-6-luna");
    expect(resolveModelProfile("deepseek-v4.1-flash").model).toBe("deepseek-v4.1-flash");
    const invoice = syntheticInvoice();
    expect(persistedProviderModel(invoice)).toBe("deepseek-v4.1-flash");
    for (const model of ["gpt-6-luna", "deepseek-v4.1-flash", null, "unknown"]) {
      Object.assign(invoice, { sourceContext: { exclusivePages: [1], nativePages: [], providerModel: model } });
      expect(persistedProviderModel(invoice)).toBe(model === "gpt-6-luna" || model === "deepseek-v4.1-flash" ? model : null);
    }
  });
});

// Catches direct mode reading a Go-only model setting or accepting unsupported routing.
describe("direct provider configuration", () => {
  it("defaults direct to canonical Flash independently of Go model configuration", () => {
    vi.stubEnv("INVOICE_AI_PROVIDER", "deepseek");
    for (const setting of [undefined, "gpt-6-luna", "", "unknown"]) {
      vi.stubEnv("OPENCODE_GO_MODEL", setting);
      expect(resolveModelProfile()).toMatchObject({ provider: "deepseek", model: "deepseek-v4.1-flash",
        wireModel: "deepseek-flash", endpoint: "https://api.deepseek.com/chat/completions", protocol: "chat-completions", effort: "max" });
    }
    expect(() => resolveModelProfile("gpt-6-luna")).toThrow(expect.objectContaining({ code: "invalid_response" }));
  });
  it.each(["", "unknown", "deepseek "])("rejects invalid provider %j before any request", provider => {
    vi.stubEnv("INVOICE_AI_PROVIDER", provider);
    expect(() => resolveModelProfile()).toThrow(expect.objectContaining({ code: "invalid_response" }));
  });
});

// Catches silent effort defaults, permissive parsing and unsupported Go High routing.
describe("server-owned reasoning effort", () => {
  it.each([undefined, "max", "high"] as const)("freezes direct effort %j", effort => {
    vi.stubEnv("INVOICE_AI_PROVIDER", "deepseek");
    vi.stubEnv("INVOICE_AI_REASONING_EFFORT", effort);
    const profile = resolveModelProfile();
    expect(profile.effort).toBe(effort ?? "max");
    expect(Object.isFrozen(profile)).toBe(true);
    vi.stubEnv("INVOICE_AI_REASONING_EFFORT", "invalid");
    expect(profile.effort).toBe(effort ?? "max");
    expect(resolveModelProfile(undefined, "deepseek", "high").effort).toBe("high");
    expect(resolveModelProfile(undefined, "deepseek", "max").effort).toBe("max");
  });
  it.each(["", "HIGH", "high ", "medium", null, {}])("rejects invalid effort %j", effort => {
    vi.stubEnv("INVOICE_AI_PROVIDER", "deepseek");
    expect(() => resolveModelProfile(undefined, undefined, effort as never)).toThrow(expect.objectContaining({ code: "invalid_response" }));
    if (typeof effort === "string") {
      vi.stubEnv("INVOICE_AI_REASONING_EFFORT", effort);
      expect(() => resolveModelProfile()).toThrow(expect.objectContaining({ code: "invalid_response" }));
    }
  });
  it.each(["deepseek-v4.1-flash", "gpt-6-luna"] as const)("keeps Go %s at Max and rejects High", model => {
    vi.stubEnv("INVOICE_AI_REASONING_EFFORT", undefined);
    expect(resolveModelProfile(model, "opencode-go").effort).toBe("max");
    expect(resolveModelProfile(model, "opencode-go", "max").effort).toBe("max");
    vi.stubEnv("INVOICE_AI_REASONING_EFFORT", "high");
    expect(() => resolveModelProfile(model, "opencode-go")).toThrow(expect.objectContaining({ code: "invalid_response" }));
    expect(() => resolveModelProfile(model, "opencode-go", "high")).toThrow(expect.objectContaining({ code: "invalid_response" }));
  });
});
