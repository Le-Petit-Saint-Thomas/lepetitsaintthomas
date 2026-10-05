import { createHash } from "node:crypto";
import { assessedInvoiceSchema, businessDateSchema, mercurialeRowSchema, type AssessedInvoice, type MercurialeRow } from "../contracts";

const compareText = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

/** Dates are the authority. Equal-date documents use a stable opaque-id order;
 * position is only compared inside the selected document/invoice. */
function newestFirst(a: MercurialeRow, b: MercurialeRow): number {
  return compareText(b.invoiceDate, a.invoiceDate)
    || compareText(b.documentId, a.documentId)
    || compareText(b.invoiceId, a.invoiceId)
    || b.position - a.position
    || compareText(b.lineId, a.lineId)
    || compareText(b.id, a.id);
}

function observation(input: MercurialeRow): MercurialeRow {
  const row = mercurialeRowSchema.parse(input);
  if (row.status === "incomplete") row.unitPrice = null;
  return row;
}

/** Project only admitted purchase documents. Incomplete articles are observations
 * too: removing them here would silently resurrect a superseded historical price. */
export function assessmentToRows(input: AssessedInvoice): MercurialeRow[] {
  const invoice = assessedInvoiceSchema.parse(input);
  const { supplierKey, supplierName, invoiceDate } = invoice;
  if (invoice.status !== "accepted" || !supplierKey || !supplierName || !invoiceDate) return [];
  return invoice.lines.filter((line) => line.status !== "excluded").map((line) => observation({
    id: `observation:${createHash("sha256").update(JSON.stringify([invoice.documentId, invoice.id, line.id])).digest("hex")}`,
    variantKey: line.variantKey,
    supplierKey, supplierName,
    supplierReference: line.supplierReference,
    description: line.description,
    unit: line.unit,
    unitPrice: line.unitPrice,
    invoiceDate,
    invoiceId: invoice.id,
    documentId: invoice.documentId,
    lineId: line.id,
    position: line.position,
    status: line.status as "ready" | "incomplete",
    reasons: line.reasons,
  }));
}

export function selectMercuriale(observations: readonly MercurialeRow[], date: string): MercurialeRow[] {
  businessDateSchema.parse(date);
  const latest = new Map<string, MercurialeRow>();
  for (const row of observations.map(observation).filter((row) => row.invoiceDate <= date).sort(newestFirst)) {
    const group = JSON.stringify([row.supplierKey, row.variantKey]);
    if (!latest.has(group)) latest.set(group, row);
  }
  return [...latest.values()].sort((a, b) => compareText(a.supplierKey, b.supplierKey) || compareText(a.variantKey, b.variantKey));
}

export function getMercurialeHistory(observations: readonly MercurialeRow[], variantKey: string, date?: string): MercurialeRow[] {
  if (date !== undefined) businessDateSchema.parse(date);
  return observations.map(observation).filter((row) => row.variantKey === variantKey && (date === undefined || row.invoiceDate <= date)).sort(newestFirst);
}
