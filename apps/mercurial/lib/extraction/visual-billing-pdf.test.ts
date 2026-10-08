import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { AssessmentIdentity, ExtractedInvoice, VisualPartyReview } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { readPdf, renderPdfPage } from "./pdf";
import { visualBillingCorroboration } from "./visual-billing";

// Every label, identity, position and financial value below is invented public
// test data. The visual observation is supplied offline; no provider is called.
const header = "Code | Description | Qté | P.U. HT | Montant HT | TVA | % Rem";
const recipient = ["Restaurant des Exemples", "31 rue des Simulations", "75004 Ville Inventée"];
const issuer = ["Fournisseur du Test", "17 avenue des Nuages", "69004 Cité Imaginaire",
  "Tél : 0130405060", "Tél portable :", "Site web : www.supplier.example", "Email : sales@supplier.example"];
const legal = "TVA FR00555555555";
const identity: AssessmentIdentity = {
  buyerNames: ["Restaurant des Exemples"], buyerTaxIds: [],
  buyerPostalIdentities: [{ version: "synthetic-pdf-postal-v1", sourceUrl: "https://example.org/registry/pdf-test",
    buyerNames: ["Restaurant des Exemples"], addressLines: ["31 rue des Simulations", "75004 Ville Inventée"], countryNames: ["France"] }],
};
type PositionedText = { str: string; x: number; y: number };
const sha256 = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

/** Real positioned PDF.js input, with no text item in the final discount cell. */
function positionedPdf(description: string, discount?: "0"): Buffer {
  const text = (str: string, y: number, x = 35): PositionedText => ({ str, x, y });
  const items: PositionedText[] = [
    ...issuer.map((line, index) => text(line, 760 - index * 18)),
    text("Numéro", 634), text(recipient[0]!, 616, 350), text("Facture", 598), text("TEST-2026-058", 580),
    text(recipient[1]!, 562, 350), text("Date : 11/09/2026", 544), text(recipient[2]!, 544, 350),
    text("buyer@restaurant.example", 526, 350),
    text("Code client", 508), text("Date d'échéance", 508, 250), text("Mode de règlement", 508, 490),
    text("DEMO-58", 490), text("11/10/2026", 490, 250), text("Chèque", 490, 490),
    text("N° de TVA Intracom :", 472), text("Date de livraison : 11/09/2026", 454),
    text("Code", 436), text("Description", 436, 215), text("Qté", 436, 480), text("P.U. HT", 436, 545),
    text("Montant HT", 436, 620), text("TVA", 436, 705), text("% Rem", 436, 755),
    text("REG-58", 406, 25), text(description, 406, 90), text("4,000", 406, 486), text("3,17", 406, 568),
    text("12,68", 406, 644), text("8,25", 406, 716), ...(discount === undefined ? [] : [text(discount, 406, 770)]),
    text("Total HT", 376), text("12,68", 376, 644), text(legal, 358),
  ];
  const escape = (value: string) => value.replace(/([()\\])/g, "\\$1");
  const stream = items.map(item => `BT /F1 10 Tf ${item.x} ${item.y} Td (${escape(item.str)}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 850 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

function panel(id: string, lines: readonly string[], rectangle: VisualPartyReview["panels"][number]["rectangle"],
  roleHypothesis: VisualPartyReview["panels"][number]["roleHypothesis"]): VisualPartyReview["panels"][number] {
  return { id, page: 1, rectangle, roleHypothesis, lines: lines.map(text => ({ text, tag: "other" })), issues: [] };
}

async function fixture(hasUnit = true, discount?: "0") {
  const description = hasUnit ? "Article de demonstration vendu a la piece" : "Article de demonstration";
  const row = `REG-58 | ${description} | 4,000 | 3,17 | 12,68 | 8,25 | ${discount ?? ""}`;
  const quote = `${header}\n${row}`;
  const bytes = positionedPdf(description, discount);
  const pages = await readPdf(bytes);
  const image = await renderPdfPage(bytes, 1);
  const invoice: ExtractedInvoice = syntheticInvoice({
    id: "invoice-pdf-test", documentId: "document-pdf-test", pages: [1],
    seller: { name: printed(issuer[0]!), taxId: printed("FR00555555555", legal), address: printed(`${issuer[1]}\n${issuer[2]}`) },
    buyer: { name: printed(recipient[0]!), taxId: null, address: printed(`${recipient[1]}\n${recipient[2]}`) },
    number: printed("TEST-2026-058", "Facture\nTEST-2026-058"), date: printed("2026-09-11", "Date : 11/09/2026"),
    lines: [syntheticLine({ id: "line-pdf-test", description: printed(description), supplierReference: printed("REG-58", row),
      quantity: printed("4.000", quote), quantityUnit: hasUnit ? printed("piece", description) : null,
      unitPrice: printed("3.17", quote), unitPriceColumn: printed("P.U. HT", header), netAmount: printed("12.68", quote),
      packaging: null, packFactors: [], discounts: discount === undefined ? [] : [{ kind: "percent", value: discount, evidence: [{ page: 1, text: quote }] }],
      priceBasis: null, rawText: row })],
    totals: { net: printed("12.68", "Total HT | 12,68"), tax: null, gross: null },
    sourceContext: { providerModel: "deepseek-v4.1-flash", exclusivePages: [1], nativePages: pages.map(({ page, text }) => ({ page, text })) },
  });
  const review: VisualPartyReview = {
    invoiceId: invoice.id, documentId: invoice.documentId, pages: [1], invoiceNumber: "TEST-2026-058",
    frameEvidence: [{ page: 1, quote: "Facture\nTEST-2026-058", rectangle: { x0: 0.025, y0: 0.24, x1: 0.3, y1: 0.29 } }],
    panels: [panel("buyer", recipient, { x0: 0.4, y0: 0.21, x1: 0.8, y1: 0.34 }, "billing_recipient"),
      panel("issuer", issuer, { x0: 0.025, y0: 0.03, x1: 0.6, y1: 0.2 }, "issuer"),
      panel("legal", [legal], { x0: 0.025, y0: 0.54, x1: 0.4, y1: 0.57 }, "issuer")],
    selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["issuer", "legal"], issues: [],
  };
  invoice.visualPartyObservation = {
    version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash", observedAt: "2026-09-11T00:00:00.000Z",
    sourceHash: sha256(bytes), requestHash: sha256("offline synthetic visual request"), responseHash: sha256(JSON.stringify(review)),
    images: [{ page: 1, sha256: sha256(Buffer.from(image.split(",")[1]!, "base64")) }], complete: true, issues: [], review,
  };
  return { invoice, pages, bytes, row };
}

describe("positioned PDF blank discount through billing and pricing", () => {
  it("corroborates the real reader's blank tail without adding a discount or changing printed numbers", async () => {
    const { invoice, pages, bytes, row } = await fixture();
    expect(pages).toHaveLength(1);
    expect(pages[0]!.text).toContain(`${header}\nREG-58 | Article de demonstration vendu a la piece | 4,000 | 3,17 | 12,68 | 8,25 | \nTotal HT | 12,68`);
    expect(pages[0]!.nativeLayout!.sourceHash).toBe(sha256(bytes));
    const body = pages[0]!.nativeLayout!.items.filter(item => item.transform[5] === 406);
    expect(body.filter(item => item.str.trim()).map(item => item.str)).toEqual(["REG-58", "Article de demonstration vendu a la piece", "4,000", "3,17", "12,68", "8,25"]);
    expect(body.some(item => item.transform[4] >= 755)).toBe(false);
    expect(invoice.sourceContext!.nativePages).toEqual(pages.map(({ page, text }) => ({ page, text })));
    const before = JSON.stringify(invoice), sourceBefore = JSON.stringify(pages);
    expect(visualBillingCorroboration(invoice, identity)).toEqual({ supported: true, identityVersion: "synthetic-pdf-postal-v1", reasons: [] });
    const assessed = assessInvoice(invoice, identity);
    expect(assessed).toMatchObject({ status: "accepted", reconciliation: "matched", lines: [{
      status: "ready", unit: "piece", baseQuantity: "4", unitPrice: "3.17000000", netAmount: "12.68",
      printed: { quantity: { value: "4.000" }, unitPrice: { value: "3.17" }, netAmount: { value: "12.68" }, discounts: [], rawText: row },
    }] });
    expect(assessed.lines[0]!.printed).toEqual(invoice.lines[0]);
    expect(assessed.extracted.lines).toEqual(invoice.lines);
    expect(JSON.stringify(invoice)).toBe(before);
    expect(JSON.stringify(pages)).toBe(sourceBefore);
  });

  it("does not turn the real reader's blank discount into an observed zero", async () => {
    const { invoice, pages, row } = await fixture();
    invoice.lines[0]!.discounts = [{ kind: "percent", value: "0", evidence: [{ page: 1, text: `${header}\n${row}` }] }];
    const before = JSON.stringify(invoice), sourceBefore = JSON.stringify(pages);
    expect(pages[0]!.text).toContain(`${row}\n`);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.lines[0]).toMatchObject({ status: "incomplete", unitPrice: null, printed: { discounts: [{ kind: "percent", value: "0" }] } });
    expect(assessed.lines[0]!.printed).toEqual(invoice.lines[0]);
    expect(JSON.stringify(invoice)).toBe(before);
    expect(JSON.stringify(pages)).toBe(sourceBefore);
  });

  it("corroborates an explicitly printed zero with its own unchanged observation", async () => {
    const { invoice, pages, row } = await fixture(true, "0");
    const before = JSON.stringify(invoice), sourceBefore = JSON.stringify(pages);
    expect(pages[0]!.text).toContain("REG-58 | Article de demonstration vendu a la piece | 4,000 | 3,17 | 12,68 | 8,25 | 0\n");
    expect(pages[0]!.nativeLayout!.items.filter(item => item.transform[5] === 406 && item.str.trim()).map(item => item.str))
      .toEqual(["REG-58", "Article de demonstration vendu a la piece", "4,000", "3,17", "12,68", "8,25", "0"]);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed).toMatchObject({ status: "accepted", reconciliation: "matched", lines: [{ status: "ready", unitPrice: "3.17000000" }] });
    expect(assessed.lines[0]!.printed.discounts).toEqual([{ kind: "percent", value: "0", evidence: [{ page: 1, text: `${header}\n${row}` }] }]);
    expect(assessed.lines[0]!.printed).toEqual(invoice.lines[0]);
    expect(JSON.stringify(invoice)).toBe(before);
    expect(JSON.stringify(pages)).toBe(sourceBefore);
  });

  it("keeps an absent billed unit held after the blank discount and buyer are corroborated", async () => {
    const { invoice, pages, row } = await fixture(false);
    const before = JSON.stringify(invoice), sourceBefore = JSON.stringify(pages);
    expect(pages[0]!.text).toContain("REG-58 | Article de demonstration | 4,000 | 3,17 | 12,68 | 8,25 | \n");
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed).toMatchObject({ status: "accepted", reconciliation: "matched", lines: [{
      status: "incomplete", baseQuantity: null, unit: null, unitPrice: null,
      reasons: ["base_quantity_unestablished"],
      printed: { quantity: { value: "4.000" }, quantityUnit: null, unitPrice: { value: "3.17" }, netAmount: { value: "12.68" }, discounts: [], rawText: row },
    }] });
    expect(assessed.extracted.reviewFindings).toContainEqual(expect.objectContaining({ code: "unit_missing", blocksInvoice: false }));
    expect(assessed.lines[0]!.printed).toEqual(invoice.lines[0]);
    expect(assessed.extracted.lines).toEqual(invoice.lines);
    expect(JSON.stringify(invoice)).toBe(before);
    expect(JSON.stringify(pages)).toBe(sourceBefore);
  });
});
