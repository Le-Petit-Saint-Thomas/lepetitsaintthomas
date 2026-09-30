import { extractionModelSchema, type ExtractedInvoice, type ExtractionModel } from "../contracts";
import { ExtractionError } from "./errors";
export type ModelProfile = Readonly<{ model: ExtractionModel; protocol: "chat-completions" | "responses"; endpoint: string; effort: "max" }>;
const profiles: Readonly<Record<ExtractionModel, ModelProfile>> = Object.freeze({
  "deepseek-v4.1-flash": Object.freeze({ model: "deepseek-v4.1-flash", protocol: "chat-completions", endpoint: "https://opencode.ai/zen/go/v1/chat/completions", effort: "max" }),
  "gpt-6-luna": Object.freeze({ model: "gpt-6-luna", protocol: "responses", endpoint: "https://opencode.ai/zen/go/v1/responses", effort: "max" }),
});
export function resolveModelProfile(model?: ExtractionModel): ModelProfile {
  const parsed = extractionModelSchema.safeParse(model === undefined ? process.env.OPENCODE_GO_MODEL ?? "deepseek-v4.1-flash" : model);
  if (!parsed.success) throw new ExtractionError("invalid_response", "Unsupported extraction model profile");
  return profiles[parsed.data];
}
export function persistedProviderModel(invoice: ExtractedInvoice): ExtractionModel | null {
  if (!invoice.sourceContext || !("providerModel" in invoice.sourceContext)) return "deepseek-v4.1-flash";
  const parsed = extractionModelSchema.safeParse(invoice.sourceContext.providerModel);
  return parsed.success ? parsed.data : null;
}
