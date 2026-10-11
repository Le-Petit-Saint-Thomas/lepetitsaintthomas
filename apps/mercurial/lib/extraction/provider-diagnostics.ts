// Server-only transport evidence. Never add this shape to provider schemas or observations.
import { ExtractionError } from "./errors";
import type { ModelProfile } from "./model-profile";
import { withoutNativeSourceV3Session } from "./source-proof-context";

import { currentProviderAttemptCapture, withoutProviderAttemptCapture, sanitizeProviderDiagnostic, readProviderUsage, outcomes, record,
  type ProviderCallDiagnostic, type ProviderDiagnosticObserver, type ProviderUsage, type ProviderAttemptCapture } from "./provider-attempt-capture";
export { sanitizeProviderDiagnostic, readProviderUsage, type ProviderCallDiagnostic, type ProviderDiagnosticObserver, type ProviderUsage } from "./provider-attempt-capture";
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
  let capture: ProviderAttemptCapture | undefined;
  let callId: string | null = null;
  const snapshot = (phase: ProviderCallDiagnostic["phase"]) => sanitizeProviderDiagnostic({ stage, phase, provider: profile.provider, model: profile.model, wireModel: profile.wireModel,
    protocol: profile.protocol, effort: profile.effort, allocatedBudgetMs,
    elapsedMs: phase === "start" ? 0 : Math.min(1_000_000_000, Math.max(0, Math.round(performance.now() - started!))),
    httpStatus, responseBytes, usage, finishCategory: finish, outcome: phase === "start" ? "dispatched" : outcome });
  const deliver = (event: ProviderCallDiagnostic | null) => {
    if (!event || !observer) return;
    try {
      // Detached async descendants of optional observers cannot register business calls.
      withoutProviderAttemptCapture(() => withoutNativeSourceV3Session(() => {
        const delivery = observer(Object.freeze({ ...event, usage: event.usage ? Object.freeze({ ...event.usage }) : null }));
        void Promise.resolve(delivery).catch(() => undefined);
      }));
    } catch { /* Observers must never change business processing. */ }
  };
  return {
    dispatch<T>(deadline: number, work: () => T): T {
      const startedBeforeDispatch = started !== undefined;
      started = performance.now();
      allocatedBudgetMs = Math.min(1_000_000_000, Math.max(0, Math.floor(deadline - Date.now())));
      let event: ProviderCallDiagnostic | null = null;
      try {
        const reused = startedBeforeDispatch;
        if (capture) capture.discard();
        capture = currentProviderAttemptCapture();
        if (reused) capture?.discard(); // Reuse invalidates both the original and new scope.
        event = snapshot("start");
        callId = capture?.register(event) ?? null;
      } catch { capture?.discard(); }
      // Owned recording precedes transport; external observers run after transport starts.
      try { return work(); } finally { deliver(event); }
    },
    headers(status: number) { httpStatus = status; },
    body(bytes: number) { responseBytes = bytes; },
    // Called only after the bridge verifies an actual completed turn and exit zero.
    cliCompleted() { if (profile.protocol === "codex-cli") finish = "completed"; },
    envelope(value: unknown) { usage = readProviderUsage(value, profile.protocol); finish = finishCategory(value, profile.protocol); },
    fail(error: unknown, aborted: boolean) { outcome = error instanceof ExtractionError
      ? outcomes.includes(error.code as never) ? error.code as ProviderCallDiagnostic["outcome"] : "invalid_response"
      : aborted ? "timeout" : "network"; },
    settle() {
      if (started === undefined) return;
      let event: ProviderCallDiagnostic | null = null;
      try { event = snapshot("settle"); capture?.record(callId, event); }
      catch { capture?.discard(); }
      deliver(event);
    },
  };
}
