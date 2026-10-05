import { describe, expect, it, vi } from "vitest";
import type { ExtractedInvoice, ExtractedLine, PdfSource } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const source: PdfSource = { id: "row-placement-source", hash: "b".repeat(64),
  origin: { kind: "upload", externalId: null, connectionId: null },
  readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
const charge = (kind: ExtractedLine["kind"] = "fee") => syntheticLine({
  id: "delivery", position: 2, kind, description: printed("Frais synthétiques"),
  supplierReference: null, discounts: [], quantity: null, quantityUnit: null,
  unitPrice: null, unitPriceColumn: null, priceBasis: null, netAmount: printed("4"),
  rawText: "Frais synthétiques 4",
});
const invoice = (changes: Partial<ExtractedInvoice> = {}) => syntheticInvoice({
  documentId: source.id, totals: { net: printed("199.36"), tax: null, gross: null }, ...changes,
});

function extract(input: unknown) {
  const infer = vi.fn(async () => ({ complete: true, processedPages: [1], invoices: [structuredClone(input)] }));
  const result = extractInvoices(source, { trustedIdentity: identity,
    readPdf: async () => [{ page: 1, text: "Facturé à : Restaurant synthétique", image: null }],
    renderPage: async () => "data:image/png;base64,AA==", infer });
  return { infer, result };
}

describe("declared row category placement", () => {
  it.each([
    ["fee", "199.36"], ["tax", "195.36"], ["discount", "191.36"],
  ] as const)("retains a misplaced %s without another model transcription", async (kind, net) => {
    const product = syntheticLine();
    const extra = charge(kind);
    const input = invoice({ lines: [product, extra], charges: [], totals: { net: printed(net), tax: null, gross: null } });
    const { infer, result } = extract(input);
    const actual = (await result).invoices[0]!;
    expect(infer).toHaveBeenCalledTimes(1);
    expect(actual.lines).toEqual([product]);
    expect(actual.charges).toEqual([extra]);
    expect(actual.issues).toEqual([]);
    expect(assessInvoice(actual, identity)).toMatchObject({ reconciliation: "matched", lines: [
      { id: product.id, status: "ready", unitPrice: "24.42000000" },
      { id: extra.id, status: "excluded", unitPrice: null },
    ] });
  });

  it("retains the observations and printed order when products and fees are in opposite arrays", async () => {
    const first = syntheticLine();
    const second = syntheticLine({ id: "second-product", position: 3 });
    const extra = charge();
    const input = invoice({ lines: [extra, second], charges: [first], totals: { net: printed("394.72"), tax: null, gross: null } });
    const { infer, result } = extract(input);
    const actual = (await result).invoices[0]!;
    expect(infer).toHaveBeenCalledTimes(1);
    expect(actual.lines).toEqual([first, second]);
    expect(actual.charges).toEqual([extra]);
    expect(input.lines).toEqual([extra, second]);
    expect(input.charges).toEqual([first]);
  });

  it.each([
    { lines: [syntheticLine(), charge("unknown")], charges: [] },
    { lines: [syntheticLine(), { ...charge(), id: "" }], charges: [] },
    { lines: [syntheticLine(), charge()], charges: [charge()] },
    { lines: [syntheticLine(), charge()], charges: undefined },
    { lines: [syntheticLine(), { ...charge(), netAmount: { value: "not-a-number", evidence: [{ page: 1, text: "unreadable" }] } }], charges: [] },
    { lines: [syntheticLine(), { ...charge(), description: { value: "Frais", evidence: [{ page: 2, text: "Frais" }] } }], charges: [] },
  ])("does not repair ambiguous, invalid, duplicate or foreign-page observations", async (changes) => {
    const { result } = extract({ ...invoice(), ...changes });
    await expect(result).rejects.toMatchObject({ code: "invalid_response" });
  });

  it.each([
    { totals: { net: printed("205"), tax: null, gross: null } },
    { issues: ["unreadable tax calculation"] },
    { lines: [syntheticLine(), { ...charge(), netAmount: null }] },
  ])("keeps unresolved financial findings after moving a row: %j", async (changes) => {
    const input = invoice({ lines: [syntheticLine(), charge()], charges: [], ...changes });
    const actual = (await extract(input).result).invoices[0]!;
    expect(actual.charges).toEqual([input.lines[1]]);
    expect(assessInvoice(actual, identity).lines.every((line) => line.unitPrice === null)).toBe(true);
  });
});
