import { extractionModelSchema, type ExtractedInvoice, type ExtractionModel } from "../contracts";
import { ExtractionError } from "./errors";

export type InvoiceAiProvider = "codex-subscription";
export type InvoiceAiReasoningEffort = "max";
export type ModelProfile = Readonly<{ provider: InvoiceAiProvider; model: "gpt-6.1-sol"; wireModel: "gpt-6.1-sol"; protocol: "codex-cli"; effort: InvoiceAiReasoningEffort }>;
const profile: ModelProfile = Object.freeze({ provider: "codex-subscription", model: "gpt-6.1-sol", wireModel: "gpt-6.1-sol", protocol: "codex-cli", effort: "max" });

/** Every inference stage uses the installed subscription runner. */
export function resolveModelProfile(model?: ExtractionModel, provider?: InvoiceAiProvider, reasoningEffort?: InvoiceAiReasoningEffort): ModelProfile {
  if (provider !== undefined && provider !== profile.provider || model !== undefined && model !== profile.model || reasoningEffort !== undefined && reasoningEffort !== profile.effort)
    throw new ExtractionError("invalid_response", "Unsupported Codex inference profile");
  return profile;
}

/** Historical observations keep their recorded model binding. */
export function persistedProviderModel(invoice: ExtractedInvoice): ExtractionModel | null {
  if (!invoice.sourceContext || !("providerModel" in invoice.sourceContext)) return "deepseek-v4.1-flash";
  const parsed = extractionModelSchema.safeParse(invoice.sourceContext.providerModel);
  return parsed.success ? parsed.data : null;
}
