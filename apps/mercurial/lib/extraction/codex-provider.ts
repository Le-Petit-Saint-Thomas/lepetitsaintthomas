import path from "node:path";
import { CODEX_MAX_INPUT_BYTES, type CodexInferenceClient, type CodexInferenceRequest } from "../codex/contracts";
import { createCodexInferenceClient } from "../codex/client";
import { ExtractionError } from "./errors";
import { providerDiagnostics, type ProviderDiagnosticObserver } from "./provider-diagnostics";
import type { ModelProfile } from "./model-profile";
let configuredClient: { socketPath: string; spoolPath: string; client: CodexInferenceClient } | undefined;

/** The bridge proves completion; stage validators retain all source authority. */
export async function dispatchCodexInference(request: CodexInferenceRequest, client?: CodexInferenceClient, signal?: AbortSignal): Promise<unknown> {
  const now = Date.now();
  const deadline = Math.min(request.deadline, now + 480_000);
  const budget = deadline - now;
  if (!Number.isFinite(budget) || budget <= 0 || signal?.aborted) throw new ExtractionError("timeout", "Codex inference deadline exhausted");
  if (!Number.isSafeInteger(request.maxResultBytes) || request.maxResultBytes <= 0 || request.maxResultBytes > 350_000
    || !/^[a-f0-9]{64}$/.test(request.sourceHash) || !request.documentId || request.documentId.length > 200)
    throw new ExtractionError("invalid_response", "Codex inference binding is invalid");
  if (Buffer.byteLength(JSON.stringify(request)) > CODEX_MAX_INPUT_BYTES) throw new ExtractionError("limit", "Codex request exceeds limit");
  if (!client) {
    const socketPath = process.env.MERCURIAL_CODEX_SOCKET, spoolPath = process.env.MERCURIAL_CODEX_SPOOL;
    if (!socketPath || !spoolPath || !path.isAbsolute(socketPath) || !path.isAbsolute(spoolPath)) throw new ExtractionError("suspended", "Codex runner is not configured");
    if (!configuredClient || configuredClient.socketPath !== socketPath || configuredClient.spoolPath !== spoolPath)
      configuredClient = { socketPath, spoolPath, client: createCodexInferenceClient({ socketPath, spoolPath }) };
    client = configuredClient.client;
  }
  const controller = new AbortController(), abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, Math.max(1, budget));
  let rejectAbort!: () => void;
  const interrupted = new Promise<never>((_, reject) => { rejectAbort = () => reject(new ExtractionError("timeout", "Codex inference cancelled")); controller.signal.addEventListener("abort", rejectAbort, { once: true }); });
  try {
    if (signal?.aborted) abort();
    const value = await Promise.race([client({ ...request, deadline }, controller.signal), interrupted]);
    if (controller.signal.aborted) throw new ExtractionError("timeout", "Codex inference cancelled");
    const raw = JSON.stringify(value);
    if (raw === undefined) throw new ExtractionError("invalid_response", "Codex returned no JSON");
    if (Buffer.byteLength(raw) > request.maxResultBytes) throw new ExtractionError("limit", "Codex result exceeds limit");
    return value;
  } catch (error) {
    if (controller.signal.aborted) throw new ExtractionError("timeout", "Codex inference cancelled");
    if (error instanceof ExtractionError) throw error;
    throw new ExtractionError("network", "Codex transport failed");
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); controller.signal.removeEventListener("abort", rejectAbort); }
}

export async function inferCodex(request: CodexInferenceRequest, profile: ModelProfile, options: { codexInfer?: CodexInferenceClient; signal?: AbortSignal; onProviderDiagnostic?: ProviderDiagnosticObserver }): Promise<unknown> {
  const diagnostic = providerDiagnostics(request.stage, profile, options.onProviderDiagnostic);
  try {
    const value = await diagnostic.dispatch(request.deadline, () => dispatchCodexInference(request, options.codexInfer, options.signal));
    diagnostic.body(Buffer.byteLength(JSON.stringify(value)));
    diagnostic.cliCompleted();
    return value;
  } catch (error) { diagnostic.fail(error, options.signal?.aborted ?? false); throw error; }
  finally { diagnostic.settle(); }
}
