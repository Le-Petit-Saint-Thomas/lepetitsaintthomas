// Shared by extraction and the durable worker lease. Caller budgets may shorten these bounds.
export const FINANCIAL_TIMEOUT_MS = 480_000;
export const EXTRACTION_TIMEOUT_MS = 900_000;
export function extractionTimeoutMs(): number { return EXTRACTION_TIMEOUT_MS; }
export function inferenceTimeoutMs(): number { return FINANCIAL_TIMEOUT_MS; }
