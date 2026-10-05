import { ZodError } from "zod";
import { describe, expect, it } from "vitest";
import { mercurialeRowSchema, type MercurialeRow } from "../contracts";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";
import { assessmentToRows, getMercurialeHistory, selectMercuriale } from "./selection";
const row = (changes: Partial<MercurialeRow> = {}): MercurialeRow => ({
  id: "row", variantKey: "variant", supplierKey: "supplier", supplierName: "Supplier",
  supplierReference: "TEA", description: "Green tea", unit: "kg", unitPrice: "15.00000000",
  invoiceDate: "2026-09-01", invoiceId: "invoice", documentId: "document", lineId: "line",
  position: 1, status: "ready", reasons: [], ...changes,
});

describe("historical mercuriale selection", () => {
  it("selects only the latest eligible observation at the chosen date", () => {
    const observations = [row({ id: "old", invoiceDate: "2026-08-01" }), row({ id: "future", invoiceDate: "2026-10-01" }), row({ id: "chosen" })];
    const unchanged = structuredClone(observations);
    expect(selectMercuriale(observations, "2026-09-01").map((item) => item.id)).toEqual(["chosen"]);
    expect(observations).toEqual(unchanged);
    expect(selectMercuriale(observations, "2026-07-31")).toEqual([]);
  });

  it("never backfills a latest incomplete observation with an older ready price", () => {
    expect(selectMercuriale([row({ id: "old", invoiceDate: "2026-08-01" }), row({ id: "new", status: "incomplete", unitPrice: null, reasons: ["missing_pack"] })], "2026-09-30")).toMatchObject([{ id: "new", status: "incomplete", unitPrice: null }]);
  });

  it("uses the final line in a document for the same variant", () => {
    expect(selectMercuriale([row({ id: "final", position: 4 }), row({ id: "first", position: 1 })], "2026-09-30")[0].id).toBe("final");
  });

  it("breaks same-date document ties by document id, then invoice id, independently of input order", () => {
    const observations = [row({ id: "a", documentId: "document-a", position: 99 }), row({ id: "b", documentId: "document-b", invoiceId: "invoice-a" }), row({ id: "c", documentId: "document-b", invoiceId: "invoice-b" })];
    expect(selectMercuriale(observations, "2026-09-30")[0].id).toBe("c");
    expect(selectMercuriale([...observations].reverse(), "2026-09-30")[0].id).toBe("c");
  });

  it("keeps suppliers separate even when a caller supplies colliding variant keys", () => {
    const observations = [row({ supplierKey: "supplier-a", id: "a" }), row({ supplierKey: "supplier-b", id: "b" })];
    expect(selectMercuriale(observations, "2026-09-30").map((item) => item.id).sort()).toEqual(["a", "b"]);
  });

  it("exposes every historical observation newest first with the same tie order", () => {
    const observations = [row({ id: "old", invoiceDate: "2026-08-01" }), row({ id: "last", position: 2 }), row({ id: "first", position: 1 }), row({ id: "different", variantKey: "other" }), row({ id: "future", invoiceDate: "2026-10-01" })];
    expect(getMercurialeHistory(observations, "variant", "2026-09-30").map((item) => item.id)).toEqual(["last", "first", "old"]);
    expect(getMercurialeHistory(observations, "variant").map((item) => item.id)).toEqual(["future", "last", "first", "old"]);
  });

  it("validates dates instead of silently comparing malformed strings", () => {
    expect(() => selectMercuriale([], "2026-02-30")).toThrow(ZodError);
    expect(() => getMercurialeHistory([], "variant", "09/01/2026")).toThrow(ZodError);
  });

  it("nulls an incomplete observation price even if the input contains a stale value", () => {
    expect(selectMercuriale([row({ status: "incomplete" })], "2026-09-30")[0].unitPrice).toBeNull();
  });

  it("projects accepted assessments into validated rows with auditable source identifiers", () => {
    const assessed = assessInvoice(syntheticInvoice(), { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] });
    const result = assessmentToRows(assessed);
    expect(result).toMatchObject([{ invoiceId: "invoice-synthetic", documentId: "document-synthetic", lineId: "line-coffee", unitPrice: "24.42000000" }]);
    expect(mercurialeRowSchema.safeParse(result[0]).success).toBe(true);
    expect(assessmentToRows(assessInvoice(syntheticInvoice()))).toEqual([]);
    expect(assessmentToRows({ ...assessed, status: "excluded" })).toEqual([]);
    expect(assessmentToRows({ ...assessed, invoiceDate: null })).toEqual([]);
    expect(assessmentToRows({ ...assessed, lines: [{ ...assessed.lines[0], status: "excluded" }] })).toEqual([]);
  });

  it("retains incomplete accepted articles in projected rows", () => {
    const assessed = assessInvoice(syntheticInvoice(), { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] });
    expect(assessmentToRows({ ...assessed, lines: [{ ...assessed.lines[0], status: "incomplete", unitPrice: null, reasons: ["unknown_pack"] }] })).toMatchObject([{ status: "incomplete", unitPrice: null }]);
  });
});

describe("latest eligible purchases with extraction uncertainty", () => {
  const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
  it.each(["net total does not reconcile", "financial column ambiguity", "partially extracted"])("retains later incomplete observations for %s", (issue) => {
    const older = assessInvoice(syntheticInvoice(), identity);
    const input = syntheticInvoice({ id: "newer-invoice", documentId: "newer-document", date: { value: "2026-09-02", evidence: [{ page: 1, text: "2026-09-02" }] }, issues: [issue] });
    const newer = assessInvoice(input, identity);
    expect(newer).toMatchObject({ status: "accepted", lines: [{ status: "incomplete", unitPrice: null }] });
    expect(newer.extracted).toEqual({ ...input, reviewFindings: expect.any(Array) });
    const rows = selectMercuriale([...assessmentToRows(older), ...assessmentToRows(newer)], "2026-09-30");
    expect(rows).toMatchObject([{ invoiceDate: "2026-09-02", status: "incomplete", unitPrice: null }]);
    expect(getMercurialeHistory([...assessmentToRows(older), ...assessmentToRows(newer)], rows[0].variantKey)).toHaveLength(2);
  });
  it("still excludes observations whose role or recipient is unknown", () => {
    for (const input of [syntheticInvoice({ kind: "unknown", issues: ["uncertain roles"] }), syntheticInvoice({ buyer: { name: null, taxId: null, address: null }, issues: ["uncertain recipient"] })]) {
      expect(assessmentToRows(assessInvoice(input, identity))).toEqual([]);
    }
  });
});
