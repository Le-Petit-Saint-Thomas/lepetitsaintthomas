import { createSeedLedger } from "./fixtures";
import type { InvoiceDocument, InvoiceLine, Ledger } from "./types";

export const PRICE_HISTORY_AS_OF = new Date("2026-09-22T00:00:00.000Z");

type RejectedObservation = {
  name: string;
  document?: Partial<InvoiceDocument> | null;
  line?: Partial<InvoiceLine>;
};

// Each case changes only the intervening price of 1, between accepted 10 and 12.
export const rejectedPriceObservations: RejectedObservation[] = [
  { name: "parent review", document: { status: "review" } },
  { name: "parent rejected", document: { status: "rejected" } },
  { name: "parent failed", document: { status: "failed" } },
  { name: "missing parent", document: null },
  { name: "credit note", document: { kind: "credit_note" } },
  { name: "quote", document: { kind: "quote" } },
  { name: "excluded duplicate", document: { duplicateExcluded: true } },
  { name: "duplicate print", document: { isDuplicatePrint: true } },
  { name: "reconciliation failure", document: { reconciliationFailures: ["Totals do not match"] } },
  { name: "child review", line: { status: "review" } },
  { name: "child rejected", line: { status: "rejected" } },
  { name: "child failed", line: { status: "failed" } },
  { name: "child review reason", line: { reviewReason: "Unresolved extraction" } },
  { name: "excluded child", line: { excludedFromValuation: true } },
  ...(["transport", "consigne", "deposit", "rounding", "free_gift", "header"] as const).map((feeKind) => ({
    name: `fee ${feeKind}`, line: { feeKind },
  })),
  { name: "parent shadow provenance", document: { pipeline: "shadow-v1" } },
  { name: "child shadow provenance", line: { pipeline: "shadow-v1" } },
  { name: "parent and child shadow provenance", document: { pipeline: "shadow-v1" }, line: { pipeline: "shadow-v1" } },
  { name: "future date", line: { invoiceDate: "2026-09-23" } },
  { name: "invalid date", line: { invoiceDate: "invalid" } },
  { name: "missing date", line: { invoiceDate: undefined } },
  { name: "mismatched unit", line: { normalizedUnit: "L" } },
  { name: "missing unit", line: { normalizedUnit: undefined } },
  { name: "negative price", line: { normalizedUnitPriceHT: -1 } },
  { name: "NaN price", line: { normalizedUnitPriceHT: Number.NaN } },
  { name: "infinite price", line: { normalizedUnitPriceHT: Number.POSITIVE_INFINITY } },
  { name: "missing price", line: { normalizedUnitPriceHT: undefined } },
];

export function createPriceHistoryLedger(rejection?: RejectedObservation): Ledger {
  const ledger = createSeedLedger();
  const document = ledger.documents[0]!;
  const line = ledger.lines[0]!;
  const observations = [
    { id: "before", date: "2026-09-01", price: 10 },
    { id: "blocked", date: "2026-09-10", price: 1 },
    { id: "latest", date: "2026-09-15", price: 12 },
  ];
  ledger.products = [ledger.products[0]!];
  ledger.documents = observations.map(({ id, date }) => ({
    ...document, id, invoiceDate: date, lineIds: [id],
  }));
  ledger.lines = observations.map(({ id, date, price }) => ({
    ...line, id, documentId: id, invoiceDate: date,
    normalizedUnitPriceHT: price, normalizedQuantity: 1,
  }));
  if (rejection?.document === null) ledger.documents.splice(1, 1);
  else Object.assign(ledger.documents[1]!, rejection?.document);
  Object.assign(ledger.lines[1]!, rejection?.line);
  return ledger;
}
