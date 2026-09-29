import * as XLSX from "xlsx";
import { describe, expect, test } from "vitest";
import { parseStructuredAttachment } from "./structured";

function workbookBytes(rows: unknown[][]): Buffer {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "Invoice");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

describe("lecture structurée sûre", () => {
  test("extrait les valeurs stockées d'une facture structurée", () => {
    const result = parseStructuredAttachment(workbookBytes([
      ["FACTURE", "FAC-XLSX-1"],
      ["Fournisseur", "Ferme Exemple"],
      ["Date de facture", "18/09/2026"],
      ["Produit", "Quantité", "Conditionnement", "Unité", "PU HT", "Total HT"],
      ["Farine T65", 2, "1 kg", "kg", "4.00", "8.00"],
      ["Total HT", "8.00"],
    ]), "invoice.xlsx");
    expect(result).toMatchObject({ kind: "invoice", hasInvoiceEvidence: true, rowCount: 6 });
    expect(result.text).toContain("Farine T65");
  });

  test("garde une mercuriale structurée hors des achats", () => {
    const result = parseStructuredAttachment(workbookBytes([
      ["MERCURIALE", "Semaine 38"],
      ["Description", "Colisage", "Prix 1 colis", "Prix 3 colis", "Prix 5 colis"],
      ["Pommes", "6 x 1 kg", 3, 2.8, 2.6],
    ]), "prices.xlsx");
    expect(result).toMatchObject({ kind: "price_list", hasInvoiceEvidence: false });
  });

  test("rejette un classeur macro", () => {
    const result = parseStructuredAttachment(Buffer.from("not a workbook"), "invoice.xlsm");
    expect(result.rejectionReason).toBe("macro");
  });
});
