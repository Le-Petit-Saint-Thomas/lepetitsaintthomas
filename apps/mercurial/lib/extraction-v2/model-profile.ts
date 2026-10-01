import { extractionModelSchema, type ExtractedInvoice, type ExtractionModel } from "../contracts";
import { ExtractionError } from "./errors";
export type InvoiceAiProvider = "opencode-go" | "deepseek";
export type InvoiceAiReasoningEffort = "high" | "max";
export type ModelProfile = Readonly<{ provider: InvoiceAiProvider; model: ExtractionModel; wireModel: string; protocol: "chat-completions" | "responses"; endpoint: string; effort: InvoiceAiReasoningEffort }>;
const goProfiles: Readonly<Record<ExtractionModel, ModelProfile>> = Object.freeze({
  "deepseek-v4.1-flash": Object.freeze({ provider: "opencode-go", model: "deepseek-v4.1-flash", wireModel: "deepseek-v4.1-flash", protocol: "chat-completions", endpoint: "https://opencode.ai/zen/go/v1/chat/completions", effort: "max" }),
  "gpt-6-luna": Object.freeze({ provider: "opencode-go", model: "gpt-6-luna", wireModel: "gpt-6-luna", protocol: "responses", endpoint: "https://opencode.ai/zen/go/v1/responses", effort: "max" }),
});
const directProfile: ModelProfile = Object.freeze({ provider: "deepseek", model: "deepseek-v4.1-flash", wireModel: "deepseek-flash", protocol: "chat-completions", endpoint: "https://api.deepseek.com/chat/completions", effort: "max" });
export function resolveModelProfile(model?: ExtractionModel, provider?: InvoiceAiProvider, reasoningEffort?: InvoiceAiReasoningEffort): ModelProfile {
  const selected = provider === undefined ? process.env.INVOICE_AI_PROVIDER ?? "opencode-go" : provider;
  if (selected !== "opencode-go" && selected !== "deepseek") throw new ExtractionError("invalid_response", "Unsupported invoice AI provider");
  const effort = reasoningEffort === undefined ? process.env.INVOICE_AI_REASONING_EFFORT ?? "max" : reasoningEffort;
  if (effort !== "max" && effort !== "high" || selected !== "deepseek" && effort !== "max")
    throw new ExtractionError("invalid_response", "Unsupported invoice AI reasoning effort");
  const configuredModel = selected === "deepseek" ? "deepseek-v4.1-flash" : process.env.OPENCODE_GO_MODEL ?? "deepseek-v4.1-flash";
  const parsed = extractionModelSchema.safeParse(model === undefined ? configuredModel : model);
  if (!parsed.success || selected === "deepseek" && parsed.data !== "deepseek-v4.1-flash")
    throw new ExtractionError("invalid_response", "Unsupported extraction model profile");
  return selected === "deepseek" ? Object.freeze({ ...directProfile, effort }) : goProfiles[parsed.data];
}
export function providerName(profile: ModelProfile): string { return profile.provider === "deepseek" ? "DeepSeek" : "OpenCode Go"; }
export function providerApiKey(profile: ModelProfile, injected?: string): string {
  const key = injected ?? (profile.provider === "deepseek" ? process.env.DEEPSEEK_API_KEY : process.env.OPENCODE_GO_API_KEY);
  if (!key?.trim()) throw new ExtractionError("suspended", `${providerName(profile)} key is not configured`);
  return key;
}
export function providerHeaders(profile: ModelProfile, apiKey: string, sourceHash: string): Record<string, string> {
  return { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "user-agent": "mercurial-invoice-app/2.0-development",
    ...(profile.provider === "opencode-go" ? { "x-opencode-session": `mercurial-${sourceHash}` } : {}) };
}
export function persistedProviderModel(invoice: ExtractedInvoice): ExtractionModel | null {
  if (!invoice.sourceContext || !("providerModel" in invoice.sourceContext)) return "deepseek-v4.1-flash";
  const parsed = extractionModelSchema.safeParse(invoice.sourceContext.providerModel);
  return parsed.success ? parsed.data : null;
}
