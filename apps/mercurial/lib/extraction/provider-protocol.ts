import type { ExtractionModel } from "../contracts";
import { ExtractionError, ProviderModelMismatchError } from "./errors";
import type { ModelProfile } from "./model-profile";
import type { openaiFinancialFormat } from "./openai-financial-schema";
export type ProviderPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export function buildProviderRequest(profile: ModelProfile, system: string, content: readonly ProviderPart[], maxTokens: number,
  options?: { openaiFinancialFormat?: typeof openaiFinancialFormat }): { endpoint: string; body: string } {
  if (profile.protocol === "codex-cli") throw new ExtractionError("invalid_response", "Codex is not an HTTP transport");
  if (options?.openaiFinancialFormat && (profile.provider !== "openai" || profile.protocol !== "responses"))
    throw new ExtractionError("invalid_response", "Strict financial output requires direct OpenAI Responses");
  const body = profile.protocol === "chat-completions"
    ? { model: profile.wireModel, thinking: { type: "enabled" }, reasoning_effort: profile.effort, response_format: { type: "json_object" }, max_tokens: maxTokens,
      messages: [{ role: "system", content: system }, { role: "user", content }] }
    : { model: profile.wireModel, reasoning: { effort: profile.effort }, max_output_tokens: maxTokens, text: { format: options?.openaiFinancialFormat ?? { type: "json_object" } }, stream: false,
      ...(profile.provider === "openai" ? { store: false } : {}),
      input: [{ role: "system", content: [{ type: "input_text", text: system }] }, { role: "user", content: content.map(part => part.type === "text"
        ? { type: "input_text", text: part.text } : { type: "input_image", image_url: part.image_url.url }) }] };
  return { endpoint: profile.endpoint, body: JSON.stringify(body) };
}
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
function invalid(): never { throw new ExtractionError("invalid_response", "Provider envelope is malformed"); }
function incomplete(): never { throw new ExtractionError("incomplete", "Provider completion is truncated"); }
function suspended(): never { throw new ExtractionError("suspended", "Provider completion was refused"); }
export function parseProviderEnvelope(envelope: unknown, profile: ModelProfile): { model: ExtractionModel; text: string } {
  if (profile.protocol === "codex-cli") throw new ExtractionError("invalid_response", "Codex is not an API envelope");
  if (!record(envelope) || envelope.model !== profile.wireModel) throw new ProviderModelMismatchError();
  // A provider denial stops work even when the same envelope is ambiguous or
  // incomplete. Inspect only explicit refusal fields, after model binding.
  if (profile.protocol === "chat-completions") {
    if (Array.isArray(envelope.choices) && envelope.choices.some(choice => record(choice)
      && record(choice.message) && choice.message.refusal != null)) suspended();
    if (!Array.isArray(envelope.choices) || envelope.choices.length !== 1 || !record(envelope.choices[0])) invalid();
    const choice = envelope.choices[0];
    if (choice.finish_reason === "length" || choice.finish_reason === "content_filter") incomplete();
    if (choice.finish_reason !== "stop" || !record(choice.message) || typeof choice.message.content !== "string"
      || choice.message.tool_calls != null || choice.message.function_call != null || envelope.error != null) invalid();
    return { model: profile.model, text: choice.message.content };
  }
  if (Array.isArray(envelope.output) && envelope.output.some(item => record(item)
    && (item.type === "refusal" || item.type === "message" && Array.isArray(item.content)
      && item.content.some(part => record(part) && part.type === "refusal")))) suspended();
  if (envelope.object !== "response" || typeof envelope.id !== "string" || !envelope.id.trim()) invalid();
  if (envelope.status === "incomplete" || envelope.incomplete_details != null) incomplete();
  if (envelope.status !== "completed" || envelope.error != null || !Array.isArray(envelope.output)) invalid();
  let message: Record<string, unknown> | undefined;
  for (const item of envelope.output) {
    if (!record(item)) invalid();
    if (item.type === "reasoning") continue;
    if (item.type !== "message" || item.role !== "assistant" || message) invalid();
    message = item;
  }
  if (!message) invalid();
  if (message.status === "incomplete") incomplete();
  if (!Array.isArray(message.content)) invalid();
  if (message.status !== "completed" || message.content.length !== 1 || !record(message.content[0])
    || message.content[0].type !== "output_text" || typeof message.content[0].text !== "string") invalid();
  return { model: profile.model, text: message.content[0].text };
}
