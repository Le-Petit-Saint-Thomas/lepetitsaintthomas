import * as XLSX from "xlsx";
import type { ExportSnapshot, Inventory } from "../contracts";
import { MercurialHttpError } from "../mercurial/http";
import { assessInventoryExport, excelNumber } from "./export-validation";

export { incompleteLine } from "./export-validation";

export function snapshotLines(
  inventory: Inventory,
): Pick<ExportSnapshot, "lines" | "total"> {
  const assessment = assessInventoryExport(inventory);
  if (!assessment.ok) {
    const message = assessment.code === "excel_precision"
      ? "Le total dépasse la précision Excel."
      : "Des lignes restent à compléter ou dépassent la précision Excel.";
    throw new MercurialHttpError(422, message, assessment.code, assessment.lineIds);
  }
  return assessment.values;
}
export function buildInventoryWorkbook(snapshot: ExportSnapshot): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet([
    [
      "Produit",
      "Fournisseur",
      "Référence",
      "Unité",
      "Quantité comptée",
      "Prix HT",
      "Valeur HT",
    ],
    ...snapshot.lines.map((line) => [
      line.description,
      line.supplierName,
      line.supplierReference,
      line.unit,
      excelNumber(line.quantity),
      line.unitPrice === null ? null : excelNumber(line.unitPrice),
      excelNumber(line.value),
    ]),
    ["TOTAL HT", null, null, null, null, null, excelNumber(snapshot.total)],
  ]);
  snapshot.lines.forEach((line, index) => {
    const row = index + 2;
    sheet[`G${row}`] = {
      t: "n",
      f: `ROUND(E${row}*F${row},2)`,
      v: excelNumber(line.value),
      z: "0.00",
    };
    if (sheet[`F${row}`]) sheet[`F${row}`].z = "0.00000000";
    sheet[`E${row}`].z = "0.########";
  });
  const end = snapshot.lines.length + 2;
  sheet[`G${end}`] = {
    t: "n",
    f: snapshot.lines.length ? `SUM(G2:G${end - 1})` : "0",
    v: excelNumber(snapshot.total),
    z: "0.00",
  };
  sheet["!cols"] = [
    { wch: 45 },
    { wch: 28 },
    { wch: 20 },
    { wch: 10 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
  ];
  const workbook = XLSX.utils.book_new();
  workbook.Props = {
    Title: `Inventaire du ${snapshot.date}`,
    CreatedDate: new Date(snapshot.createdAt),
  };
  XLSX.utils.book_append_sheet(workbook, sheet, "Inventaire");
  return XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
    compression: true,
  });
}
