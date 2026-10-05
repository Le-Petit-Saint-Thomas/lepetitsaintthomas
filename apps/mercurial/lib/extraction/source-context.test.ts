import { describe, expect, it } from "vitest";
import { extractionResultSchema, type ExtractedInvoice, type PdfSource } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { assessInvoice } from "../pricing/assessment";
import { extractInvoices } from "./index";
import type { PdfPage } from "./pdf";
import { responseJsonSchema } from "./response-schema";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const source: PdfSource = { id: "source-context", hash: "e".repeat(64),
  origin: { kind: "upload", externalId: null, connectionId: null },
  readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
const invoice = (id: string, pages: number[], changes: Partial<ExtractedInvoice> = {}): ExtractedInvoice =>
  JSON.parse(JSON.stringify(syntheticInvoice({ id, documentId: source.id, pages, ...changes }),
    (key, value) => key === "page" ? pages[0] : value));
const pages: PdfPage[] = [
  { page: 1, text: "  Original first row  \nUnchanged second row", image: null },
  { page: 2, text: "Another source page", image: null },
];

async function extract(invoices: unknown[], inputPages = pages) {
  return extractInvoices(source, { trustedIdentity: identity, readPdf: async () => inputPages,
    infer: async () => ({ complete: true, processedPages: inputPages.map(page => page.page), invoices: structuredClone(invoices) }),
    renderPage: async () => "data:image/png;base64,AA==" });
}

describe("server-owned invoice source context", () => {
  it("preserves complete native pages and assignment exclusivity through serialization and reassessment", async () => {
    const result = await extract([invoice("one", [1, 2])]);
    const saved = extractionResultSchema.parse(JSON.parse(JSON.stringify(result)));
    const expected = { exclusivePages: [1, 2], nativePages: pages.map(({ page, text }) => ({ page, text })) };
    expect(saved.invoices[0]).toMatchObject({ sourceContext: expected });
    expect(assessInvoice(saved.invoices[0]!, identity).extracted).toMatchObject({ sourceContext: expected });
  });

  it("does not mark an assigned shared page as exclusive native provenance", async () => {
    const result = await extract([invoice("one", [1]), invoice("two", [1, 2])]);
    expect(result.invoices[0]).toMatchObject({ sourceContext: { exclusivePages: [], nativePages: [] } });
    expect(result.invoices[1]).toMatchObject({ sourceContext: {
      exclusivePages: [2], nativePages: [{ page: 2, text: pages[1]!.text }],
    } });
  });

  it("never promotes image-only or oversized native text into a complete native span", async () => {
    const input = invoice("one", [1, 2, 3]);
    input.evidence = [{ page: 1, text: "A plausible model-transcribed invoice, issuer and addressee block" }];
    const result = await extract([input], [
      { page: 1, text: "", image: "data:image/png;base64,AA==" },
      { page: 2, text: "x".repeat(8193), image: null },
      { page: 3, text: " \n\t ", image: null },
    ]);
    expect(result.invoices[0]).toMatchObject({ sourceContext: { exclusivePages: [1, 2, 3], nativePages: [] } });
  });

  it("recomputes ownership after a visual correction changes page assignments", async () => {
    const first = [invoice("one", [1], { totals: { net: printed("200"), tax: null, gross: null } }), invoice("two", [2])];
    const second = [invoice("one", [1, 2]), invoice("two", [2])];
    let calls = 0;
    const result = await extractInvoices(source, { trustedIdentity: identity, readPdf: async () => pages,
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: [1, 2], invoices: structuredClone(++calls === 1 ? first : second) }),
    });
    expect(calls).toBe(2);
    expect(result.invoices[0]).toMatchObject({ sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text: pages[0]!.text }] } });
    expect(result.invoices[1]).toMatchObject({ sourceContext: { exclusivePages: [], nativePages: [] } });
  });

  it("rejects a provider-supplied provenance claim instead of trusting it", async () => {
    await expect(extract([{ ...invoice("one", [1, 2]),
      sourceContext: { exclusivePages: [1, 2], nativePages: [{ page: 1, text: "invented source" }] },
    }])).rejects.toMatchObject({ code: "invalid_response" });
    expect(JSON.stringify(responseJsonSchema)).not.toContain("sourceContext");
  });

  it("rejects repeated page entries instead of silently declaring them exclusive", async () => {
    await expect(extract([invoice("one", [1, 1, 2])])).rejects.toMatchObject({ code: "invalid_response" });
  });
});
