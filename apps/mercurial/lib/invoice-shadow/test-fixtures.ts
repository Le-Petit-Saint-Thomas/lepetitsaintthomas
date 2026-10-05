import type { Evidence } from "./evidence";
import type { Judge, JudgmentRequest } from "./interpret";
import type { Job, JobStore } from "./jobs";

/** Synthetic only: never copy supplier/mailbox fixtures into this module. */
export function syntheticEvidence(contentHash: string, engineRevision = "test-engine"): Evidence {
  return { schema: "invoice-evidence-v1", contentHash, engineRevision, engines: { docling: "synthetic" }, warnings: [],
    pages: [{ page: 1, preferred: "docling", warnings: [] }], elements: [
      ...["Invoice TEST-1", "Supplier Example Foods", "Buyer Example Restaurant", "Invoice date 2026-09-01", "Total HT 12.00 EUR"].map((text, i) => ({ id: `h${i}`, page: 1, source: "docling" as const, text })),
      ...["Sample flour", "2", "kg", "6.00", "12.00"].map((text, i) => ({ id: `c${i}`, page: 1, source: "docling" as const, text, table: "t1", row: 0, column: i, bbox: { l: i * 50, t: 100, r: i * 50 + 40, b: 110, origin: "top-left" as const, unit: "pt" as const, pageWidth: 600, pageHeight: 800 } })),
    ] };
}
export function syntheticAnswer(request: JudgmentRequest, overrides: Record<string, string> = {}) {
  const row = (request.state as { row?: { cells: Array<{ id: string }> } }).row;
  const isProduct = row?.cells.some((c) => c.id === "c0");
  const defaults: Record<string, string> = row ? isProduct ? { role: "product", description: "c0", quantity: "c1:n0", unitPriceHT: "c3:n0", lineHT: "c4:n0", priceBase: "one", billedUnit: "kg" } : { role: "total" }
    : { kind: "invoice", buyer: "same", supplier: "h1", reference: "h0", date: "h3:d0", totalHT: "h4:n0", currency: "EUR" };
  return { model: request.model, answers: Object.fromEntries(Object.entries(request.questions).map(([key, question]) => {
    const selected = overrides[key] ?? defaults[key] ?? "none";
    return [key, { type: "choice" as const, choice: selected, confidence: 1, probabilities: Object.fromEntries(Object.keys(question.criteria).map((option) => [option, Number(option === selected)])) }];
  })) };
}
export const syntheticJudge: Judge = async (request) => syntheticAnswer(request);
export class MemoryJobStore implements JobStore {
  records = new Map<string, Job>();
  async get(tenant: string, id: string) { const job = this.records.get(`${tenant}/${id}`); return job ? structuredClone(job) : undefined; }
  async create(job: Job) { const previous = await this.get(job.source.tenantId, job.id); if (previous) return previous; this.records.set(`${job.source.tenantId}/${job.id}`, structuredClone(job)); return structuredClone(job); }
  async swap(before: Job, after: Job) {
    const key = `${before.source.tenantId}/${before.id}`;
    if (this.records.get(key)?.version !== before.version || after.source.tenantId !== before.source.tenantId || before.id !== after.id || after.version !== before.version + 1) return false;
    this.records.set(key, structuredClone(after)); return true;
  }
}
