// Shared by extraction and the durable worker lease. Caller budgets may shorten these bounds.
export const FINANCIAL_TIMEOUT_MS = 480_000;
// The single-request runner serializes the initial financial observation,
// a guarded financial reread, the required buyer/issuer inspection and one
// eligible source-bound reinspection. Their caps must fit the attempt, with
// time left for PDF setup and persistence.
export const EXTRACTION_TIMEOUT_MS = 4 * FINANCIAL_TIMEOUT_MS + 60_000;
export function extractionTimeoutMs(): number { return EXTRACTION_TIMEOUT_MS; }
export function inferenceTimeoutMs(): number { return FINANCIAL_TIMEOUT_MS; }
