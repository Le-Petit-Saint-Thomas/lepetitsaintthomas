// Server-only transport evidence. Never add this shape to provider schemas or observations.
import { ExtractionError } from "./errors";
import type { ModelProfile } from "./model-profile";

import { currentProviderAttemptCapture, withoutProviderAttemptCapture, sanitizeProviderDiagnostic, outcomes,
  type ProviderCallDiagnostic, type ProviderDiagnosticObserver, type ProviderUsage, type ProviderAttemptCapture } from "./provider-attempt-capture";
export { sanitizeProviderDiagnostic, type ProviderCallDiagnostic, type ProviderDiagnosticObserver, type ProviderUsage } from "./provider-attempt-capture";
/** start means a client dispatch attempt, never proof of provider receipt or billing.
 * Timings use the existing transport deadline; no retries or transport work occur here. */
export function providerDiagnostics(stage: ProviderCallDiagnostic["stage"], profile: ModelProfile, observer?: ProviderDiagnosticObserver) {
  let started: number | undefined;
  let allocatedBudgetMs = 0;
  const httpStatus = null;
  let responseBytes: number | null = null;
  const usage: ProviderUsage | null = null;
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
      withoutProviderAttemptCapture(() => {
        const delivery = observer(Object.freeze({ ...event, usage: event.usage ? Object.freeze({ ...event.usage }) : null }));
        void Promise.resolve(delivery).catch(() => undefined);
      });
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
    body(bytes: number) { responseBytes = bytes; },
    // Called only after the bridge verifies an actual completed turn and exit zero.
    cliCompleted() { finish = "completed"; },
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
