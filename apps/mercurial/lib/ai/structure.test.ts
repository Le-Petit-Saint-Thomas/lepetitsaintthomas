import { describe, expect, test } from "vitest";
import { parseInvoiceText } from "../importer/parser";
import {
  collectStructureCandidates,
  isHighConfidencePurchaseLine,
  isUnusablePurchaseLine,
  mergePurchaseLines,
  rebuildInvoicePipeText,
  shouldRecoverInvoiceStructure,
  type StructureJudgment,
} from "./structure";
import type { InvoiceLine } from "../types";

export const FLATTENED_OCR_INVOICE = "FACTURE n° FAC-OCR-12 Date de facture : 12/03/2026 SAS MOULIN DU VAL Farine T65 25 kg 4 12,40 49,60 Huile olive 5 L 1 8,90 8,90 Total HT 58,50 TVA 7,51 Total TTC 66,01";

function line(partial: Partial<InvoiceLine> & Pick<InvoiceLine, "originalDescription" | "quantity" | "status">): InvoiceLine {
  return {
    id: partial.id ?? "line-1",
    documentId: "doc-1",
    printedUnit: "kg",
    evidence: { text: partial.originalDescription, source: "ocr" },
    ...partial,
  };
}

describe("candidats de structure OCR aplati", () => {
  test("sépare les lignes d'achat d'un texte OCR aplati synthétique", () => {
    const candidates = collectStructureCandidates(FLATTENED_OCR_INVOICE);
    expect(candidates.rows.some((row) => /farine t65/i.test(row.text) && row.numbers.some((number) => number.raw === "4"))).toBe(true);
    expect(candidates.rows.some((row) => /huile olive/i.test(row.text) && row.numbers.some((number) => number.raw === "8,90"))).toBe(true);
    expect(candidates.suppliers.some((item) => /moulin du val/i.test(item.raw))).toBe(true);
    expect(candidates.dates.some((item) => item.iso === "2026-03-12")).toBe(true);
    expect(candidates.amounts.map((item) => item.value)).toEqual(expect.arrayContaining([58.5, 7.51, 66.01]));
    expect(candidates.rows.some((row) => /farine t65/i.test(row.text) && row.packaging.some((item) => /25\s*kg/i.test(item.raw)))).toBe(true);
  });

  test("reconstruit des lignes pipe puis laisse le parseur confirmer", () => {
    const candidates = collectStructureCandidates(FLATTENED_OCR_INVOICE);
    const farine = candidates.rows.find((row) => /farine t65/i.test(row.text));
    const huile = candidates.rows.find((row) => /huile olive/i.test(row.text));
    expect(farine && huile).toBeTruthy();
    const pickNumber = (row: NonNullable<typeof farine>, raw: string) => row.numbers.find((number) => number.raw === raw)?.id ?? "none";
    const pickPack = (row: NonNullable<typeof farine>, raw: string) => row.packaging.find((item) => item.raw.toLocaleLowerCase("fr-FR").includes(raw))?.id ?? "none";
    const judgment: StructureJudgment = {
      purchaseNoul: { [farine!.id]: 0.95, [huile!.id]: 0.95 },
      roleChoice: {
        [farine!.id]: { choice: "product", confidence: 0.9 },
        [huile!.id]: { choice: "product", confidence: 0.9 },
      },
      quantityChoice: {
        [farine!.id]: { choice: pickNumber(farine!, "4"), confidence: 0.9 },
        [huile!.id]: { choice: pickNumber(huile!, "1"), confidence: 0.9 },
      },
      packagingChoice: {
        [farine!.id]: { choice: pickPack(farine!, "25"), confidence: 0.9 },
        [huile!.id]: { choice: pickPack(huile!, "5"), confidence: 0.9 },
      },
      unitPriceChoice: {
        [farine!.id]: { choice: pickNumber(farine!, "12,40"), confidence: 0.9 },
        [huile!.id]: { choice: pickNumber(huile!, "8,90"), confidence: 0.9 },
      },
      lineHtChoice: {
        [farine!.id]: { choice: pickNumber(farine!, "49,60"), confidence: 0.9 },
        [huile!.id]: { choice: pickNumber(huile!, "8,90"), confidence: 0.9 },
      },
      supplier: { choice: candidates.suppliers.find((item) => /moulin du val/i.test(item.raw))?.id, confidence: 0.9 },
      invoiceDate: { choice: candidates.dates.find((item) => item.iso === "2026-03-12")?.id, confidence: 0.9 },
      totalHt: { choice: candidates.amounts.find((item) => item.value === 58.5)?.id, confidence: 0.9 },
      totalVat: { choice: candidates.amounts.find((item) => item.value === 7.51)?.id, confidence: 0.9 },
      totalTtc: { choice: candidates.amounts.find((item) => item.value === 66.01)?.id, confidence: 0.9 },
    };
    const pipe = rebuildInvoicePipeText({ candidates, judgment });
    expect(pipe).toMatch(/Farine T65\s*\|\s*4\s*\|\s*25 kg\s*\|\s*kg\s*\|\s*12,40\s*\|\s*49,60/);
    expect(pipe).toMatch(/Huile olive\s*\|\s*1\s*\|\s*5 L\s*\|\s*L\s*\|\s*8,90\s*\|\s*8,90/);
    const parsed = parseInvoiceText(pipe, { id: "document-pipe", extractionSource: "ocr" });
    expect(parsed.kind).toBe("invoice");
    expect(parsed.supplier).toMatch(/moulin du val/i);
    expect(parsed.invoiceDate).toBe("2026-03-12");
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines.every((line) => line.status === "confirmed")).toBe(true);
    expect(parsed.lines.find((line) => /farine t65/i.test(line.originalDescription))).toMatchObject({ quantity: 4, unitPriceHT: 12.4, totalHT: 49.6 });
  });

  test("garde les lignes déterministes sûres et remplace le bruit OCR", () => {
    const keep = line({ originalDescription: "Courgette | 3 | 1 kg | kg | 2,20 | 6,60", quantity: 3, unitPriceHT: 2.2, totalHT: 6.6, normalizedUnitPriceHT: 2.2, status: "confirmed" });
    const junk = line({ originalDescription: "Fromage | 4 | kg", quantity: 0, status: "failed" });
    const recovered = line({ originalDescription: "Huile olive 5 L 1 8,90 8,90", quantity: 1, unitPriceHT: 8.9, totalHT: 8.9, status: "review" });
    expect(isHighConfidencePurchaseLine(keep)).toBe(true);
    expect(isUnusablePurchaseLine(junk)).toBe(true);
    const merged = mergePurchaseLines([keep, junk], [recovered]);
    expect(merged).toHaveLength(2);
    expect(merged.map((item) => item.originalDescription)).toEqual([keep.originalDescription, recovered.originalDescription]);
  });

  test("déclenche la reconstruction sur OCR inutilisable, pas sur un tarif", () => {
    expect(shouldRecoverInvoiceStructure({ extractionState: "ocr", kind: "invoice", lines: [], text: FLATTENED_OCR_INVOICE })).toBe(true);
    expect(shouldRecoverInvoiceStructure({ extractionState: "embedded", kind: "price_list", lines: [], text: "CATALOGUE" })).toBe(false);
    expect(shouldRecoverInvoiceStructure({
      extractionState: "embedded",
      kind: "invoice",
      lines: [line({ originalDescription: "Farine | 2 | 1 kg | kg | 4,00 | 8,00", quantity: 2, unitPriceHT: 4, totalHT: 8, normalizedUnitPriceHT: 4, status: "confirmed" })],
      text: "Facture",
    })).toBe(false);
  });
});
