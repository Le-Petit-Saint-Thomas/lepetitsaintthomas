import { createHash } from "node:crypto";
import { readPdf } from "./pdf";
import { buildNativePartyCatalog } from "./native-party-catalog";
import type { AssessmentIdentity } from "../contracts";

export const identity: AssessmentIdentity = { buyerNames: ["LE PETIT SAINT THOMAS"], buyerTaxIds: [], buyerPostalIdentities: [{ version: "synthetic-v3", sourceUrl: "https://example.invalid/registry", buyerNames: ["LE PETIT SAINT THOMAS"], addressLines: ["9 rue des Jardins", "75001 Paris"], countryNames: [] }] };
export function pdf(replace?: [string, string], adjust?: (fields: [string, number, number][]) => void, extraCommands = "") {
  const fields: [string, number, number][] = [];
  const line = (text: string, x: number, y: number) => fields.push([text, x, y]);
  line("12 rue des Sources", 40, 800); line("75002 Paris", 40, 788);
  line("Facture a : LE PETIT SAINT THOMAS", 500, 800); line("9 rue des Jardins", 500, 788); line("75001 Paris", 500, 776);
  line("Facture SYN-2026-001", 40, 748); line("Date facture : 01/09/2026", 40, 736);
  const xs = [92, 140, 340, 440, 540, 640, 740];
  ["Reference", "Designation", "Quantite", "Prix", "Prix", "Montant", "TVA"].forEach((t, i) => line(t, xs[i]!, 712));
  line("brut", 440, 700); line("net", 540, 700);
  line("X", 130, 684);
  ["1", "SACS PAR 6", "2", "12", "10", "20", "A"].forEach((t, i) => line(t, i === 0 ? 120 : xs[i]!, 679));
  ["Y", "Pommes exemple", "3", "5", "4", "12", "A"].forEach((t, i) => line(t, xs[i]!, 665));
  ["TVA", "Base HT", "Taux", "Montant TVA"].forEach((t, i) => line(t, [80, 300, 500, 700][i]!, 647));
  ["A", "32", "20%", "6,40"].forEach((t, i) => line(t, [80, 300, 500, 700][i]!, 633));
  line("Total HT : 32", 40, 619); line("Total TVA : 6,40", 40, 605); line("Total TTC : 38,40", 40, 591);
  line("Contact : David", 40, 565); line("Telephone : 01 00 00 00 00", 40, 551);
  line("Attention changement de banque pour les virements", 40, 525);
  line("Date limite de reglement : 30/09/2026", 40, 511);
  line("Banque : Banque Exemple", 40, 485); line("IBAN : FR7630006000011234567890189", 40, 473); line("BIC : AGRIFRPP", 40, 461);
  line("SARL Moulins Exemple, 12 rue des Sources, 75002 Paris, SIREN : 123456789, TVA : FR00123456789", 40, 435);
  adjust?.(fields);
  const stream = extraCommands + "\nq 0.1 0.2 0.4 rg 40 816 30 10 re f Q\n" + fields.map(([t, x, y]) => `BT /F1 8 Tf 1 0 0 1 ${x} ${y} Tm (${(replace && t === replace[0] ? replace[1] : t).replace(/[\\()]/g, "\\$&")}) Tj ET`).join("\n");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 850 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>", `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
  let result = "%PDF-1.4\n"; const offsets: number[] = [];
  for (const [index, object] of objects.entries()) { offsets.push(result.length); result += `${index + 1} 0 obj\n${object}\nendobj\n`; }
  const xref = result.length;
  result += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(result, "latin1");
}
export async function fixture(replace?: [string, string], adjust?: (fields: [string, number, number][]) => void, extraCommands = "") {
  const bytes = pdf(replace, adjust, extraCommands); const [page] = await readPdf(bytes);
  const catalog = buildNativePartyCatalog(page!, createHash("sha256").update(bytes).digest("hex"))!;
  if (!catalog) throw new Error("synthetic catalog unavailable"); return { bytes, page: page!, catalog };
}

import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import type { NativeSourceV3Registry } from "./native-source-v3";
export function financial(documentId = "document-synthetic") {
  const a = "Reference | Designation | Quantite | Prix brut | Prix net | Montant | TVA\nX 1 | SACS PAR 6 | 2 | 12 | 10 | 20 | A";
  const b = "Reference | Designation | Quantite | Prix brut | Prix net | Montant | TVA\nY | Pommes exemple | 3 | 5 | 4 | 12 | A";
  return syntheticInvoice({ documentId, seller: { name: printed("Moulins Exemple"), taxId: printed("FR00123456789"), address: printed("12 rue des Sources 75002 Paris") },
    buyer: { name: printed("LE PETIT SAINT THOMAS", "Facture a : LE PETIT SAINT THOMAS"), taxId: null, address: printed("9 rue des Jardins 75001 Paris") },
    lines: [syntheticLine({ id: "line-pack", supplierReference: printed("X 1", a), description: printed("SACS PAR 6", a), quantity: printed("2", "Quantite 2"), quantityUnit: printed("pack", "SACS PAR 6"),
      packaging: printed("SACS PAR 6"), packFactors: [{ fromUnit: "pack", toUnit: "piece", factor: "6", evidence: printed("", "SACS PAR 6").evidence }],
      unitPrice: printed("10", a), unitPriceColumn: printed("Prix net", a), priceBasis: { unit: "pack", quantity: "1", evidence: printed("", "SACS PAR 6").evidence }, netAmount: printed("20", a), discounts: [], rawText: a }),
    syntheticLine({ id: "line-unknown", position: 2, supplierReference: printed("Y", b), description: printed("Pommes exemple", b), quantity: printed("3", b), quantityUnit: null, packFactors: [],
      unitPrice: printed("4", b), unitPriceColumn: printed("Prix net", b), priceBasis: null, netAmount: printed("12", b), discounts: [], rawText: b })],
    totals: { net: printed("32", "Total HT : 32"), tax: printed("6.4", "Total TVA : 6,40"), gross: printed("38.4", "Total TTC : 38,40") } });
}
export const sourceAnswer = (registry: NativeSourceV3Registry) => ({ version: 3 as const, complete: true, groups: registry.groups.map(g => ({ id: g.id, role: g.kind })),
  rows: registry.table.rows.map(r => ({ id: r.id, billedRole: "product" as const, amountRole: "extended_net_before_tax" as const, continuations: Array.from({ length: r.continuationCount }, () => "same_billed_row" as const) })),
  banks: registry.groups.filter(g => g.bank).map(g => ({ id: g.id, role: "bank_institution_only" as const })), buyer: "supported" as const, frame: "supported" as const, issuerLink: "supported" as const,
  image: "issuer_mark_only" as const, imageIssuerLink: "supported" as const, issues: [], conflicts: [] });
export const envelope = (answer: unknown) => JSON.stringify({ model: "deepseek-flash", choices: [{ finish_reason: "stop", message: { content: JSON.stringify(answer) } }] });
