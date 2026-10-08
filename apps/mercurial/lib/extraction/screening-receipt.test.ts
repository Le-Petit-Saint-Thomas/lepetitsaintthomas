import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema } from "../contracts";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { invoiceScreeningReceiptSchema, type InvoiceScreeningReceipt } from "./screening-receipt";
import { qualifiedClefNonInvoice } from "./clef-skip";

const receipt = (): InvoiceScreeningReceipt => ({ version: 1, provider: "openai-decisions", model: "gpt-6-luna", region: "global",
  documentId: "document-synthetic", sourceHash: "a".repeat(64), observedAt: "2026-10-08T00:00:00.000Z", identityPolicyHash: "b".repeat(64),
  images: [{ page: 1, sha256: "c".repeat(64) }],
  result: { version: 1, model: "gpt-6-luna", pages: [1],
    documentType: { choice: "other", confidence: 0.54,
      probabilities: { invoice: 0.04, credit_note: 0.05, quotation: 0.06, delivery_note: 0.02, other: 0.54, uncertain: 0.29 } },
    buyerRole: { choice: "uncertain", confidence: 0.8,
      probabilities: { buyer: 0.05, seller: 0.05, other_buyer: 0.05, mention_only: 0.05, uncertain: 0.8 } },
    readability: { choice: "readable", confidence: 0.85,
      probabilities: { readable: 0.85, partially_readable: 0.05, unreadable: 0.05, uncertain: 0.05 } },
    usage: { inputTokens: 120, outputTokens: 0, totalTokens: 120, cachedInputTokens: 0, cacheWriteInputTokens: 0, reasoningOutputTokens: 0 } },
});
const marketing = [{ page: 1, image: null, text: "Document publicitaire\nCatalogue promotionnel synthétique\nOffre valable du 01/10/2026 au 31/10/2026\nSans valeur contractuelle" }];
const source = { id: "document-synthetic", hash: "a".repeat(64) };
const invalidReceipts: [string, (value: InvoiceScreeningReceipt) => unknown][] = [
  ["unrecognized provider", value => ({ ...value, provider: "clef" })],
  ["mismatched receipt model", value => ({ ...value, model: "@cf/cloudflare/clef" })],
  ["mismatched result model", value => ({ ...value, result: { ...value.result, model: "gpt-6-sol" } })],
  ["missing identity policy hash", value => { const { identityPolicyHash: _hash, ...unbound } = value; return unbound; }],
  ["invalid image hash", value => ({ ...value, images: [{ page: 1, sha256: "private-image" }] })],
  ["missing page", value => ({ ...value, images: [] })],
  ["out-of-order page", value => ({ ...value, result: { ...value.result, pages: [2] }, images: [{ page: 2, sha256: "c".repeat(64) }] })],
  ["five-page prefix", value => ({ ...value, result: { ...value.result, pages: [1, 2, 3, 4, 5] },
    images: [1, 2, 3, 4, 5].map(page => ({ page, sha256: "c".repeat(64) })) })],
  ["invalid probability", value => ({ ...value, result: { ...value.result, documentType: { ...value.result.documentType,
    probabilities: { ...value.result.documentType.probabilities, other: Number.NaN } } } })],
];

describe("private screening receipt compatibility and membership", () => {
  it("reloads the private Decisions audit without introducing financial fields", () => {
    const stored = syntheticInvoice({ invoiceScreening: receipt() });
    expect(extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
    expect(qualifiedClefNonInvoice(source, marketing, receipt())?.kind).toBe("non_invoice");
  });

  it.each(invalidReceipts)("cannot authorize a native skip with %s", (_reason, corrupt) => {
    const value = corrupt(receipt());
    expect(invoiceScreeningReceiptSchema.safeParse(value).success).toBe(false);
    expect(qualifiedClefNonInvoice(source, marketing, value as InvoiceScreeningReceipt)).toBeNull();
  });

  it("continues to load a historical Clef receipt under its original field and model", () => {
    const current = receipt();
    const { cachedInputTokens: _cached, cacheWriteInputTokens: _written, reasoningOutputTokens: _reasoning, totalTokens: _total, ...usage } = current.result.usage;
    const historical = { documentId: source.id, sourceHash: source.hash, observedAt: current.observedAt, images: current.images,
      result: { ...current.result, model: "@cf/cloudflare/clef", usage } };
    const stored = { ...syntheticInvoice(), clefScreening: historical };
    expect(extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
    expect(extractedInvoiceSchema.parse(stored)).not.toHaveProperty("invoiceScreening");
  });
});
