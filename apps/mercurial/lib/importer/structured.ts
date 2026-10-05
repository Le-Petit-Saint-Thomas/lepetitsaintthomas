import * as XLSX from "xlsx";
import { classifyDocument } from "./parser";
import type { DocumentKind } from "../types";

export type StructuredFormat = "xlsx" | "xls" | "ods";

export interface StructuredInvoiceEvidence {
  filename: string;
  format: StructuredFormat;
  text: string;
  kind: DocumentKind;
  hasInvoiceEvidence: boolean;
  hasFormula: boolean;
  macroBearing: boolean;
  rowCount: number;
  rejectionReason?: "macro" | "too_large" | "unsupported" | "unreadable";
}

const MAX_WORKBOOK_BYTES = 20 * 1024 * 1024;

function formatFor(filename: string, content: Buffer): StructuredFormat | undefined {
  const extension = filename.toLocaleLowerCase("fr-FR").split(".").at(-1);
  if (extension === "xlsx" || extension === "xls" || extension === "ods" || extension === "xlsm" || extension === "xlam") return extension === "xls" ? "xls" : extension === "ods" ? "ods" : "xlsx";
  if (content.subarray(0, 2).toString("ascii") === "PK") return "xlsx";
  if (content.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) return "xls";
  return undefined;
}

function macroBearing(filename: string, content: Buffer): boolean {
  const extension = filename.toLocaleLowerCase("fr-FR").split(".").at(-1);
  return extension === "xlsm" || extension === "xlam" || content.includes("vbaProject.bin");
}

function storedCellValue(cell: unknown): string {
  if (!cell || typeof cell !== "object") return "";
  const value = (cell as { v?: unknown }).v;
  if (value === undefined || value === null) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") return String(value);
  return "";
}

function workbookText(workbook: XLSX.WorkBook): { text: string; hasFormula: boolean; rowCount: number } {
  const lines: string[] = [];
  let hasFormula = false;
  let rowCount = 0;
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const ref = sheet?.["!ref"] as string | undefined;
    if (!sheet || !ref) continue;
    const range = XLSX.utils.decode_range(ref);
    for (let row = range.s.r; row <= range.e.r; row += 1) {
      const values: string[] = [];
      for (let column = range.s.c; column <= range.e.c; column += 1) {
        const address = XLSX.utils.encode_cell({ r: row, c: column });
        const cell = sheet[address] as { f?: string; v?: unknown } | undefined;
        if (cell?.f) hasFormula = true;
        values.push(storedCellValue(cell));
      }
      const line = values.join(" | ").replace(/(?:\s*\|\s*)+$/, "").trim();
      if (line.replace(/[|\s]/g, "")) {
        lines.push(line);
        rowCount += 1;
      }
    }
  }
  return { text: lines.join("\n"), hasFormula, rowCount };
}

function classifyStructuredText(text: string): { kind: DocumentKind; hasInvoiceEvidence: boolean } {
  const folded = text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr-FR");
  const rowWithAmounts = text.split(/\r?\n/).some((line) => {
    const amounts = [...line.matchAll(/\d[\d .]*[,\.]\d{1,4}/g)];
    return amounts.length >= 2 && /[a-zà-ÿ]{2,}/i.test(line);
  });
  const priceListSignals = /\b(?:mercuriale|tarif|catalogue|liste de prix|prix\s*[135]\s*colis|colisage)\b/.test(folded);
  const invoiceSignals = /\b(?:facture|invoice|total\s*(?:ht|ttc)|tva|net\s+a\s+payer)\b/.test(folded);
  const classified = classifyDocument(text);
  if (classified === "invoice") return { kind: "invoice", hasInvoiceEvidence: true };
  if (priceListSignals && !/\b(?:facture|invoice)\b/.test(folded)) return { kind: "price_list", hasInvoiceEvidence: false };
  if (invoiceSignals && rowWithAmounts && /\b(?:facture|invoice)\b/.test(folded)) return { kind: "invoice", hasInvoiceEvidence: true };
  return { kind: classified, hasInvoiceEvidence: false };
}

/** Read stored spreadsheet values only; formulas and macros are never executed. */
export function parseStructuredAttachment(content: Buffer, filename: string): StructuredInvoiceEvidence {
  const format = formatFor(filename, content);
  const base = {
    filename,
    format: format ?? "xlsx",
    text: "",
    kind: "unknown" as const,
    hasInvoiceEvidence: false,
    hasFormula: false,
    macroBearing: false,
    rowCount: 0,
  };
  if (!format) return { ...base, rejectionReason: "unsupported" };
  if (content.length > MAX_WORKBOOK_BYTES) return { ...base, format, rejectionReason: "too_large" };
  if (macroBearing(filename, content)) return { ...base, format, macroBearing: true, rejectionReason: "macro" };

  try {
    const workbook = XLSX.read(content, { type: "buffer", cellFormula: false, cellHTML: false, cellNF: false, bookVBA: false, WTF: false });
    const extracted = workbookText(workbook);
    const classification = classifyStructuredText(extracted.text);
    return { ...base, format, text: extracted.text, hasFormula: extracted.hasFormula, rowCount: extracted.rowCount, ...classification };
  } catch {
    return { ...base, format, rejectionReason: "unreadable" };
  }
}
