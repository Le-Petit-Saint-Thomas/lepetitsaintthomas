import { z } from "zod";
// Historical private audits only. No screening service is called by this module.
const SCREENING_OPTIONS = {
  documentType: ["invoice", "credit_note", "quotation", "delivery_note", "other", "uncertain"],
  buyerRole: ["buyer", "seller", "other_buyer", "mention_only", "uncertain"],
  readability: ["readable", "partially_readable", "unreadable", "uncertain"],
} as const;

const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const probability = z.number().min(0).max(1);
const tokens = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
function choiceSchema<const Options extends readonly [string, ...string[]]>(options: Options) {
  return z.strictObject({ choice: z.enum(options), confidence: probability,
    probabilities: z.record(z.enum(options), probability) }).refine(value => {
      const values = value.probabilities as Record<string, number>;
      return Math.abs(Object.values(values).reduce((sum, current) => sum + current, 0) - 1) <= 0.00001
        && Object.values(values).every(current => current <= values[value.choice]! + 0.00001);
    });
}

export const invoiceScreeningResultSchema = z.strictObject({
  version: z.literal(1), model: z.literal("gpt-6-luna"),
  pages: z.array(z.number().int().positive()).min(1).max(4).refine(pages => pages.every((page, index) => page === index + 1)),
  documentType: choiceSchema(SCREENING_OPTIONS.documentType), buyerRole: choiceSchema(SCREENING_OPTIONS.buyerRole),
  readability: choiceSchema(SCREENING_OPTIONS.readability),
  usage: z.strictObject({ inputTokens: tokens, outputTokens: tokens, totalTokens: tokens,
    cachedInputTokens: tokens, cacheWriteInputTokens: tokens, reasoningOutputTokens: tokens })
    .refine(value => value.totalTokens === value.inputTokens + value.outputTokens),
});

/** Server-owned audit only, additive to the historical Clef receipt. */
export const invoiceScreeningReceiptSchema = z.strictObject({
  version: z.literal(1), provider: z.literal("openai-decisions"), model: z.literal("gpt-6-luna"), region: z.enum(["global", "eu"]),
  documentId: z.string().min(1), sourceHash: hash, observedAt: z.iso.datetime(), identityPolicyHash: hash,
  images: z.array(z.strictObject({ page: z.number().int().positive(), sha256: hash })).min(1).max(4),
  result: invoiceScreeningResultSchema,
}).refine(value => value.images.length === value.result.pages.length
  && value.images.every((image, index) => image.page === index + 1 && image.page === value.result.pages[index]));
export type InvoiceScreeningResult = z.infer<typeof invoiceScreeningResultSchema>;
export type InvoiceScreeningReceipt = z.infer<typeof invoiceScreeningReceiptSchema>;

/** Historical Clef observations remain readable under their original private field. */
const clefScreeningResultSchema = z.strictObject({
  version: z.literal(1), model: z.literal("@cf/cloudflare/clef"),
  pages: z.array(z.number().int().positive()).min(1).max(4).refine(pages => pages.every((page, index) => page === index + 1)),
  documentType: choiceSchema(SCREENING_OPTIONS.documentType), buyerRole: choiceSchema(SCREENING_OPTIONS.buyerRole),
  readability: choiceSchema(SCREENING_OPTIONS.readability),
  usage: z.strictObject({ inputTokens: tokens, outputTokens: tokens }),
});
export const clefScreeningReceiptSchema = z.strictObject({
  documentId: z.string().min(1), sourceHash: hash, observedAt: z.iso.datetime(),
  images: z.array(z.strictObject({ page: z.number().int().positive(), sha256: hash })).min(1).max(4),
  result: clefScreeningResultSchema,
}).refine(value => value.images.length === value.result.pages.length
  && value.images.every((image, index) => image.page === index + 1 && image.page === value.result.pages[index]));
