import { describe, expect, test } from "vitest";
import { acceptedPriceEvidence, assertNotShadow } from "./acceptance";
import { autoMatchLedger } from "./auto-match";
import { createSeedLedger } from "./fixtures";
import { latestValidatedPrice } from "./pricing";

describe("non-bypassable price acceptance", () => {
  test.each(["review", "failed", "rejected"] as const)("parent %s blocks even a confirmed priced child", (status) => {
    const ledger = createSeedLedger(); ledger.documents[0]!.status = status;
    expect(acceptedPriceEvidence(ledger.lines[0]!, ledger.documents[0])).toBe(false);
    expect(latestValidatedPrice(ledger, "product-farine-t65", { asOf: new Date("2026-09-22") })).toBeNull();
  });
  test("missing parent, reconciliation failure, excluded duplicate and shadow provenance block valuation", () => {
    const ledger = createSeedLedger(); const doc = ledger.documents[0]!, line = ledger.lines[0]!;
    expect(acceptedPriceEvidence(line)).toBe(false);
    expect(acceptedPriceEvidence(line, { ...doc, reconciliationFailures: ["bad totals"] })).toBe(false);
    expect(acceptedPriceEvidence(line, { ...doc, duplicateExcluded: true })).toBe(false);
    expect(acceptedPriceEvidence({ ...line, pipeline: "shadow-v1" }, doc)).toBe(false);
    doc.pipeline = "shadow-v1";
    expect(acceptedPriceEvidence(line, doc)).toBe(false);
    expect(() => assertNotShadow(line, doc)).toThrow("ombre");
    expect(latestValidatedPrice(ledger, "product-farine-t65", { asOf: new Date("2026-09-22") })).toBeNull();
  });
  test("matching cannot erase extraction, model or arithmetic review", async () => {
    for (const reason of ["OCR incomplete", "TypeSafe unavailable", "reconciliation failed"]) {
      const ledger = createSeedLedger(); const line = ledger.lines[0]!;
      line.productId = undefined; line.status = "review"; line.reviewReason = reason;
      const stocks = structuredClone(ledger.stocks);
      const result = await autoMatchLedger(ledger);
      expect(line.productId).toBe("product-farine-t65");
      expect(line.status).toBe("review"); expect(line.reviewReason).toBe(reason); expect(result.confirmed).toBe(0);
      expect(ledger.stocks).toEqual(stocks);
    }
  });
  test("unapproved review/shadow outputs cannot create products even if manually relabelled confirmed", async () => {
    const ledger = createSeedLedger(); ledger.products = [];
    ledger.lines[0]!.productId = undefined; ledger.lines[0]!.pipeline = "shadow-v1";
    ledger.lines[1]!.status = "review";
    await autoMatchLedger(ledger);
    expect(ledger.products).toEqual([]);
  });
  test("late older accepted invoices never replace a newer accepted invoice date", () => {
    const ledger = createSeedLedger();
    ledger.lines.push({ ...ledger.lines[0]!, id: "late-old", invoiceDate: "2026-01-01", normalizedUnitPriceHT: 999 });
    expect(latestValidatedPrice(ledger, "product-farine-t65", { asOf: new Date("2026-09-22") })?.line.normalizedUnitPriceHT).toBe(12.5);
  });
});
