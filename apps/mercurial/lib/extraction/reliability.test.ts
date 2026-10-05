import { describe, expect, it } from "vitest";
import type { ExtractedInvoice, ExtractedLine, PdfSource } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";

const source: PdfSource = { id: "source", hash: "c".repeat(64),
  origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const good = syntheticLine({ id: "good", quantity: printed("2"), discounts: [], unitPrice: null,
  unitPriceColumn: null, priceBasis: null, netAmount: printed("10") });
const uncertain = syntheticLine({ ...good, id: "uncertain", position: 2, quantityUnit: printed("pack"), packFactors: [] });
const invoice = (changes: Partial<ExtractedInvoice> = {}) => syntheticInvoice({ documentId: source.id,
  buyer: { name: printed("Restaurant synthétique", "Client : Restaurant synthétique"), taxId: null, address: null },
  lines: [good, uncertain], totals: { net: printed("20"), tax: null, gross: null }, ...changes });
const extract = (input: ExtractedInvoice, onReason?: (reason?: string) => void) => extractInvoices(source, {
  trustedIdentity: identity, readPdf: async () => [{ page: 1, text: "Client : Restaurant synthétique", image: null }],
  renderPage: async () => "data:image/png;base64,AA==",
  infer: async (_pages, _hash, reason) => { onReason?.(reason); return { complete: true, processedPages: [1], invoices: [input] }; },
});

describe("bounded extraction reliability", () => {
  it.each([false, true])("preserves a printed row when recovery corrects its category (charge first: %s)", async (chargeFirst) => {
    const product = { ...good, id: "reclassified" };
    const charge: ExtractedLine = { ...product, kind: "fee" };
    const before = invoice({ pages: [1], lines: chargeFirst ? [good] : [good, product], charges: chargeFirst ? [charge] : [] });
    const after = invoice({ pages: [1, 2], lines: chargeFirst ? [good, product] : [good], charges: chargeFirst ? [] : [charge] });
    let calls = 0;
    const result = await extractInvoices(source, { trustedIdentity: identity,
      readPdf: async () => [1, 2].map((page) => ({ page, text: "Client : Restaurant synthétique", image: null })),
      infer: async () => ({ complete: true, processedPages: [1, 2], invoices: [++calls === 1 ? before : after] }),
    });
    expect(result.invoices[0]?.lines.map((line) => line.id)).toEqual(chargeFirst ? ["good", "reclassified"] : ["good"]);
    expect(result.invoices[0]?.charges.map((line) => line.id)).toEqual(chargeFirst ? [] : ["reclassified"]);
  });

  it("targets a unit recovery at its row and leaves a reconciled neighbouring row ready", async () => {
    let reason = "";
    const result = await extract(invoice(), (value) => { if (value) reason = value; });
    const actual = result.invoices[0]!;
    expect(reason).toContain('"lineId":"uncertain"');
    expect(actual.issues).toEqual([]);
    expect(actual.lines[1]?.issues).toEqual([]);
    expect(assessInvoice(actual, identity)).toMatchObject({ reconciliation: "matched", lines: [
      { id: "good", status: "ready", unitPrice: "5.00000000" },
      { id: "uncertain", status: "incomplete", unitPrice: null, reasons: ["base_quantity_unestablished"] },
    ] });
  });

  it.each([
    { issues: ["provider could not read an amount"] },
    { lines: [good, { ...uncertain, issues: ["provider ambiguity"] }] },
    { lines: [good, { ...uncertain, netAmount: null }] },
    { totals: { net: printed("21"), tax: null, gross: null } },
  ])("retains financial and original provider gates: %j", async (changes) => {
    const input = invoice(changes);
    const actual = (await extract(input)).invoices[0]!;
    expect(actual.lines.map((line) => line.issues)).toEqual(input.lines.map((line) => line.issues));
    for (const issue of input.issues) expect(actual.issues).toContain(issue);
    expect(assessInvoice(actual, identity).lines.every((line) => line.unitPrice === null)).toBe(true);
  });
});
