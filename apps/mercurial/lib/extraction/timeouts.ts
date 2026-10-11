// Shared by canonical extraction and the durable import worker. Caller budgets
// can shorten these bounds; the worker lease must also cover persistence.
export const FINANCIAL_TIMEOUT_MS = 180_000;
export const EXTRACTION_TIMEOUT_MS = 240_000;

import type { ModelProfile } from "./model-profile";
export function extractionTimeoutMs(profile: ModelProfile): number { return profile.protocol === "codex-cli" ? 900_000 : EXTRACTION_TIMEOUT_MS; }
export function inferenceTimeoutMs(profile: ModelProfile, legacyLimit: number): number { return profile.protocol === "codex-cli" ? 480_000 : legacyLimit; }
