// Server-only transport evidence. Never add this shape to provider schemas or observations.
import { ExtractionError } from "./errors";
import type { ModelProfile } from "./model-profile";

export type ProviderUsage = { inputTokens: number; outputTokens: number; reasoningTokens: number | null };
const stages = ["financial", "financial-recovery", "role", "native-party", "native-party-atom", "visual-party"] as const;
const finishes = ["stop", "length", "content_filter", "completed", "incomplete", "refusal", "unknown"] as const;
const outcomes = ["dispatched", "success", "invalid_response", "incomplete", "suspended", "network", "timeout", "limit"] as const;
export type ProviderCallDiagnostic = Readonly<{
  stage: typeof stages[number]; phase: "start" | "settle";
  provider: ModelProfile["provider"]; model: ModelProfile["model"];
  wireModel: "deepseek-flash" | "deepseek-v4.1-flash" | "gpt-6-luna";
  protocol: ModelProfile["protocol"]; effort: ModelProfile["effort"];
  allocatedBudgetMs: number; elapsedMs: number; outcome: typeof outcomes[number];
  httpStatus: number | null; finishCategory: typeof finishes[number] | null;
  responseBytes: number | null; usage: ProviderUsage | null;
}>;
export type ProviderDiagnosticObserver = (event: ProviderCallDiagnostic) => void;
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
// A finite ceiling prevents hostile counters and time values from escaping into logs.
const bounded = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000;
function safeUsage(input: unknown, output: unknown, reasoning: unknown): ProviderUsage | null {
  if (!bounded(input) || !bounded(output) || reasoning !== null && (!bounded(reasoning) || reasoning > output)) return null;
  return { inputTokens: input, outputTokens: output, reasoningTokens: reasoning as number | null };
}
export function readProviderUsage(envelope: unknown, protocol: ModelProfile["protocol"]): ProviderUsage | null {
  if (!record(envelope) || !record(envelope.usage)) return null;
  const usage = envelope.usage;
  const chat = protocol === "chat-completions";
  const details = usage[chat ? "completion_tokens_details" : "output_tokens_details"];
  if (details != null && !record(details)) return null;
  const reasoning = record(details) && "reasoning_tokens" in details ? details.reasoning_tokens : null;
  return safeUsage(usage[chat ? "prompt_tokens" : "input_tokens"], usage[chat ? "completion_tokens" : "output_tokens"], reasoning);
}

/** Closed runtime projection: even JS callers and hostile extra fields cannot add payload text. */
export function sanitizeProviderDiagnostic(value: unknown): ProviderCallDiagnostic | null {
  if (!record(value) || !stages.includes(value.stage as never) || !["start", "settle"].includes(value.phase as string)
    || !outcomes.includes(value.outcome as never) || !bounded(value.allocatedBudgetMs) || !bounded(value.elapsedMs)
    || value.httpStatus !== null && (!Number.isInteger(value.httpStatus) || (value.httpStatus as number) < 100 || (value.httpStatus as number) > 599)
    || value.responseBytes !== null && !bounded(value.responseBytes)
    || value.finishCategory !== null && !finishes.includes(value.finishCategory as never)) return null;
  const validProfile = value.provider === "deepseek" && value.model === "deepseek-v4.1-flash" && value.wireModel === "deepseek-flash" && value.protocol === "chat-completions" && ["high", "max"].includes(value.effort as string)
    || value.provider === "opencode-go" && value.effort === "max" && (value.model === "deepseek-v4.1-flash" && value.wireModel === "deepseek-v4.1-flash" && value.protocol === "chat-completions"
      || value.model === "gpt-6-luna" && value.wireModel === "gpt-6-luna" && value.protocol === "responses");
  if (!validProfile) return null;
  const usage = value.usage === null ? null : record(value.usage) ? safeUsage(value.usage.inputTokens, value.usage.outputTokens, value.usage.reasoningTokens) : null;
  if (value.usage !== null && !usage) return null;
  return { stage: value.stage, phase: value.phase, provider: value.provider, model: value.model, wireModel: value.wireModel,
    protocol: value.protocol, effort: value.effort, allocatedBudgetMs: value.allocatedBudgetMs, elapsedMs: value.elapsedMs,
    outcome: value.outcome, httpStatus: value.httpStatus, finishCategory: value.finishCategory, responseBytes: value.responseBytes, usage } as ProviderCallDiagnostic;
}
function finishCategory(envelope: unknown, protocol: ModelProfile["protocol"]): ProviderCallDiagnostic["finishCategory"] {
  if (!record(envelope)) return "unknown";
  if (protocol === "chat-completions") {
    if (!Array.isArray(envelope.choices)) return "unknown";
    if (envelope.choices.some(choice => record(choice) && record(choice.message) && choice.message.refusal != null)) return "refusal";
    const first = envelope.choices[0];
    return record(first) && ["stop", "length", "content_filter"].includes(first.finish_reason as string) ? first.finish_reason as ProviderCallDiagnostic["finishCategory"] : "unknown";
  }
  if (Array.isArray(envelope.output) && envelope.output.some(item => record(item) && (item.type === "refusal"
    || item.type === "message" && Array.isArray(item.content) && item.content.some(part => record(part) && part.type === "refusal")))) return "refusal";
  return envelope.status === "completed" || envelope.status === "incomplete" ? envelope.status : "unknown";
}

/** start means a client dispatch attempt, never proof of provider receipt or billing.
 * Timings use the existing transport deadline; no retries or transport work occur here. */
export function providerDiagnostics(stage: ProviderCallDiagnostic["stage"], profile: ModelProfile, observer?: ProviderDiagnosticObserver) {
  let started: number | undefined;
  let allocatedBudgetMs = 0;
  let httpStatus: number | null = null;
  let responseBytes: number | null = null;
  let usage: ProviderUsage | null = null;
  let finish: ProviderCallDiagnostic["finishCategory"] = null;
  let outcome: ProviderCallDiagnostic["outcome"] = "success";
  const emit = (phase: ProviderCallDiagnostic["phase"]) => {
    try {
      const event = sanitizeProviderDiagnostic({ stage, phase, provider: profile.provider, model: profile.model, wireModel: profile.wireModel,
        protocol: profile.protocol, effort: profile.effort, allocatedBudgetMs,
        elapsedMs: phase === "start" ? 0 : Math.min(1_000_000_000, Math.max(0, Math.round(performance.now() - started!))),
        httpStatus, responseBytes, usage, finishCategory: finish, outcome: phase === "start" ? "dispatched" : outcome });
      if (event && observer) {
        const delivery = observer(Object.freeze({ ...event, usage: event.usage ? Object.freeze({ ...event.usage }) : null }));
        void Promise.resolve(delivery).catch(() => undefined);
      }
    } catch { /* Observers must never change business processing. */ }
  };
  return {
    dispatch<T>(deadline: number, work: () => T): T {
      started = performance.now();
      allocatedBudgetMs = Math.min(1_000_000_000, Math.max(0, Math.floor(deadline - Date.now())));
      // Capture at the actual dispatch boundary; observer work cannot consume the
      // allocation before the fetch attempt or prevent that attempt by throwing.
      try { return work(); } finally { emit("start"); }
    },
    headers(status: number) { httpStatus = status; },
    body(bytes: number) { responseBytes = bytes; },
    envelope(value: unknown) { usage = readProviderUsage(value, profile.protocol); finish = finishCategory(value, profile.protocol); },
    fail(error: unknown, aborted: boolean) { outcome = error instanceof ExtractionError
      ? outcomes.includes(error.code as never) ? error.code as ProviderCallDiagnostic["outcome"] : "invalid_response"
      : aborted ? "timeout" : "network"; },
    settle() { if (started !== undefined) emit("settle"); },
  };
}
