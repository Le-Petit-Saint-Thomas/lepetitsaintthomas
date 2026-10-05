import { createHash } from "node:crypto";
import type { ExtractedInvoice } from "../contracts";

export function invoiceFingerprint(invoice: ExtractedInvoice): string {
  // Business observations only. Source geometry, model runs, review requests,
  // audit findings and other server provenance cannot create a new version.
  const { kind, seller, buyer, number, date, currency, lines, charges, totals } = invoice;
  const simplify = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(simplify)
      : value && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
          .filter(([key]) => !["id", "documentId", "pages", "evidence", "rawText", "issues"].includes(key))
          .map(([key, item]) => [key, simplify(item)]))
        : value;
  return createHash("sha256").update(JSON.stringify(simplify({ kind, seller, buyer, number, date,
    currency, lines, charges, totals }))).digest("hex");
}
