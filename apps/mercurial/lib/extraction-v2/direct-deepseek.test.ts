import { afterEach, describe, expect, it, vi } from "vitest";
import { inferWithDeepSeek } from "./provider";
import { extractInvoices } from "./index";
import { inferRolesWithDeepSeek } from "./role-provider";
const pages = [{ page: 1, text: "Facture SYNTHETIC", image: "data:image/png;base64,AA==" }];
const reply = (model: unknown, patch: object = {}) => new Response(JSON.stringify({
  model, choices: [{ finish_reason: "stop", message: { content: '{"complete":true}' } }], ...patch,
}));
afterEach(() => vi.unstubAllEnvs());
describe("direct DeepSeek transport boundary", () => {
  // Catches incorrect endpoint/model/header selection and dropped source images.
  it.each(["financial", "roles"] as const)("delivers %s with direct Max JSON and original images", async stage => {
    vi.stubEnv("INVOICE_AI_PROVIDER", "deepseek");
    vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-direct");
    vi.stubEnv("OPENCODE_GO_API_KEY", "synthetic-go");
    const requests: Request[] = [];
    const fetch: typeof globalThis.fetch = async (url, init) => { requests.push(new Request(url, init)); return reply("deepseek-flash"); };
    const result = stage === "financial" ? await inferWithDeepSeek(pages, "synthetic-hash", { fetch })
      : await inferRolesWithDeepSeek(pages, "synthetic-hash", { fetch, timeoutMs: 1000, documentId: "synthetic-document", invoices: [{ id: "synthetic-invoice", pages: [1] }] });
    expect(result).toEqual({ complete: true });
    expect(requests).toHaveLength(1);
    const request = requests[0]!;
    expect(request.url).toBe("https://api.deepseek.com/chat/completions");
    expect(request.redirect).toBe("error");
    expect(request.headers.get("authorization")).toBe("Bearer synthetic-direct");
    expect(request.headers.get("user-agent")).toBe("mercurial-invoice-app/2.0-development");
    expect(request.headers.has("x-opencode-session")).toBe(false);
    const body = await request.json();
    expect(body).toMatchObject({ model: "deepseek-flash", thinking: { type: "enabled" }, reasoning_effort: "max", response_format: { type: "json_object" }, max_tokens: stage === "financial" ? 48000 : 8000 });
    expect(body.stream).not.toBe(true);
    expect(body.messages[1].content).toContainEqual({ type: "image_url", image_url: { url: pages[0]!.image } });
  });
  // Catches credential fallback, empty explicit injection, and whitespace credentials.
  it.each(["deepseek", "opencode-go"] as const)("uses only the selected %s credential", async provider => {
    vi.stubEnv("INVOICE_AI_PROVIDER", provider);
    vi.stubEnv("DEEPSEEK_API_KEY", provider === "deepseek" ? "" : "synthetic-other");
    vi.stubEnv("OPENCODE_GO_API_KEY", provider === "opencode-go" ? "" : "synthetic-other");
    let calls = 0;
    const fetch: typeof globalThis.fetch = async () => { calls++; return reply(provider === "deepseek" ? "deepseek-flash" : "deepseek-v4.1-flash"); };
    for (const apiKey of [undefined, "", "   "]) await expect(inferWithDeepSeek(pages, "synthetic", { fetch, apiKey })).rejects.toMatchObject({ code: "suspended", message: `${provider === "deepseek" ? "DeepSeek" : "OpenCode Go"} key is not configured` });
    expect(calls).toBe(0);
    expect(await inferWithDeepSeek(pages, "synthetic", { fetch, apiKey: "synthetic-override" })).toEqual({ complete: true });
    expect(calls).toBe(1);
  });
  // Catches accepting canonical/retired identities or losing mismatch veto.
  it.each([undefined, null, "deepseek-v4.1-flash", "deepseek-v4-flash", "gpt-6-luna"])("rejects direct response identity %j", async model => {
    vi.stubEnv("INVOICE_AI_PROVIDER", "deepseek");
    let calls = 0;
    await expect(inferWithDeepSeek(pages, "synthetic", { apiKey: "synthetic-key", fetch: async () => { calls++; return reply(model); } })).rejects.toMatchObject({ code: "invalid_response", message: "Provider model does not match the selected profile" });
    expect(calls).toBe(1);
  });
  it.each([401, 402, 403, 429, 500])("reports safe provider-accurate HTTP %s without retry", async status => {
    vi.stubEnv("INVOICE_AI_PROVIDER", "deepseek"); let calls = 0;
    await expect(inferWithDeepSeek(pages, "synthetic", { apiKey: "synthetic-key", fetch: async () => { calls++; return new Response("SYNTHETIC_PRIVATE_PAYLOAD", { status }); } })).rejects.toMatchObject({ code: status === 500 ? "network" : "suspended", message: `DeepSeek HTTP ${status}` });
    expect(calls).toBe(1);
  });
  it("retains direct truncation and explicit refusal vetoes", async () => {
    vi.stubEnv("INVOICE_AI_PROVIDER", "deepseek");
    for (const [choice, code] of [[{ finish_reason: "length", message: { content: "{}" } }, "incomplete"], [{ finish_reason: "stop", message: { content: "{}", refusal: "SYNTHETIC_REFUSAL" } }, "suspended"]] as const)
      await expect(inferWithDeepSeek(pages, "synthetic", { apiKey: "synthetic", fetch: async () => reply("deepseek-flash", { choices: [choice] }) })).rejects.toMatchObject({ code });
  });
});

// Catches continuing into source/provider work after an invalid or unsupported effort.
it.each(["", "HIGH", "high ", "medium", "high"])("fails closed before source work for effort %j", async effort => {
  vi.stubEnv("INVOICE_AI_PROVIDER", effort === "high" ? "opencode-go" : "deepseek");
  vi.stubEnv("INVOICE_AI_REASONING_EFFORT", effort);
  let reads = 0; let calls = 0;
  await expect(extractInvoices({ id: "synthetic", hash: "0".repeat(64), origin: { kind: "upload", externalId: null, connectionId: null },
    readBytes: async () => { reads++; return Buffer.from("%PDF-synthetic"); } },
    { providerFetch: async () => { calls++; return reply("deepseek-flash"); } })).rejects.toMatchObject({ code: "invalid_response" });
  expect(reads).toBe(0); expect(calls).toBe(0);
});
