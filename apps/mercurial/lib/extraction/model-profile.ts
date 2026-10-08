import { extractionModelSchema, type ExtractedInvoice, type ExtractionModel } from "../contracts";
import { ExtractionError } from "./errors";
export type InvoiceAiProvider = "opencode-go" | "deepseek" | "openai";
export const OPENAI_REASONING_EFFORTS = ["none", "low", "medium", "high", "xhigh", "max"] as const;
export type InvoiceAiReasoningEffort = typeof OPENAI_REASONING_EFFORTS[number];
export function supportsReasoningEffort(provider: unknown, effort: unknown): effort is InvoiceAiReasoningEffort {
  return typeof effort === "string" && (provider === "openai" ? OPENAI_REASONING_EFFORTS.includes(effort as never)
    : provider === "deepseek" ? ["low", "high", "max"].includes(effort) : provider === "opencode-go" && effort === "max");
}
export type InvoiceAiApiRegion = "global" | "eu";
export type ModelProfile = Readonly<{ provider: InvoiceAiProvider; model: ExtractionModel; wireModel: string; protocol: "chat-completions" | "responses"; endpoint: string; effort: InvoiceAiReasoningEffort; apiRegion?: InvoiceAiApiRegion }>;
const goProfiles: Readonly<Record<ExtractionModel, ModelProfile>> = Object.freeze({
  "deepseek-v4.1-flash": Object.freeze({ provider: "opencode-go", model: "deepseek-v4.1-flash", wireModel: "deepseek-v4.1-flash", protocol: "chat-completions", endpoint: "https://opencode.ai/zen/go/v1/chat/completions", effort: "max" }),
  "gpt-6-luna": Object.freeze({ provider: "opencode-go", model: "gpt-6-luna", wireModel: "gpt-6-luna", protocol: "responses", endpoint: "https://opencode.ai/zen/go/v1/responses", effort: "max" }),
});
const directProfile: ModelProfile = Object.freeze({ provider: "deepseek", model: "deepseek-v4.1-flash", wireModel: "deepseek-flash", protocol: "chat-completions", endpoint: "https://api.deepseek.com/chat/completions", effort: "max" });
export function resolveModelProfile(model?: ExtractionModel, provider?: InvoiceAiProvider, reasoningEffort?: InvoiceAiReasoningEffort, apiRegion?: InvoiceAiApiRegion): ModelProfile {
  const selected = provider === undefined ? process.env.INVOICE_AI_PROVIDER ?? "opencode-go" : provider;
  if (selected !== "opencode-go" && selected !== "deepseek" && selected !== "openai") throw new ExtractionError("invalid_response", "Unsupported invoice AI provider");
  const effort = reasoningEffort === undefined ? process.env.INVOICE_AI_REASONING_EFFORT ?? "max" : reasoningEffort;
  if (!supportsReasoningEffort(selected, effort))
    throw new ExtractionError("invalid_response", "Unsupported invoice AI reasoning effort");
  const configuredModel = selected === "deepseek" ? "deepseek-v4.1-flash" : selected === "openai" ? "gpt-6-luna" : process.env.OPENCODE_GO_MODEL ?? "deepseek-v4.1-flash";
  const parsed = extractionModelSchema.safeParse(model === undefined ? configuredModel : model);
  if (!parsed.success || selected === "deepseek" && parsed.data !== "deepseek-v4.1-flash" || selected === "openai" && parsed.data !== "gpt-6-luna")
    throw new ExtractionError("invalid_response", "Unsupported extraction model profile");
  if (selected === "openai") {
    const region = apiRegion === undefined ? process.env.OPENAI_API_REGION ?? "global" : apiRegion;
    if (region !== "global" && region !== "eu") throw new ExtractionError("invalid_response", "Unsupported OpenAI API region");
    return Object.freeze({ provider: "openai", model: parsed.data, wireModel: "gpt-6-luna", protocol: "responses",
      endpoint: region === "eu" ? "https://eu.api.openai.com/v1/responses" : "https://api.openai.com/v1/responses", effort, apiRegion: region });
  }
  return selected === "deepseek" ? Object.freeze({ ...directProfile, effort }) : goProfiles[parsed.data];
}
export function providerName(profile: ModelProfile): string { return profile.provider === "deepseek" ? "DeepSeek" : profile.provider === "openai" ? "OpenAI" : "OpenCode Go"; }
export function providerApiKey(profile: ModelProfile, injected?: string): string {
  const key = injected ?? (profile.provider === "deepseek" ? process.env.DEEPSEEK_API_KEY : profile.provider === "openai" ? process.env.OPENAI_API_KEY : process.env.OPENCODE_GO_API_KEY);
  if (!key?.trim()) throw new ExtractionError("suspended", `${providerName(profile)} key is not configured`);
  return key;
}
export function providerHeaders(profile: ModelProfile, apiKey: string, sourceHash: string): Record<string, string> {
  return { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "user-agent": "lepetitsaintthomas-mercurial",
    ...(profile.provider === "opencode-go" ? { "x-opencode-session": `mercurial-${sourceHash}` } : {}) };
}
export function persistedProviderModel(invoice: ExtractedInvoice): ExtractionModel | null {
  if (!invoice.sourceContext || !("providerModel" in invoice.sourceContext)) return "deepseek-v4.1-flash";
  const parsed = extractionModelSchema.safeParse(invoice.sourceContext.providerModel);
  return parsed.success ? parsed.data : null;
}
