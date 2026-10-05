// Shared by canonical extraction and the durable import worker. Caller budgets
// can shorten these bounds; the worker lease must also cover persistence.
export const FINANCIAL_TIMEOUT_MS = 180_000;
export const EXTRACTION_TIMEOUT_MS = 240_000;
