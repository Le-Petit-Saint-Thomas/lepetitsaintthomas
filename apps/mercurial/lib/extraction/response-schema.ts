import { z } from "zod";
import { extractedInvoiceSchema, extractedLineSchema } from "../contracts";

/** One source of truth for provider instructions and server-side validation. */
const providerInvoiceSchema = extractedInvoiceSchema.omit({ clefScreening: true, invoiceScreening: true, sourceContext: true, priorPartyObservations: true, priorVisualPartyObservations: true, visualPartyObservation: true, visualPartyReviewRequested: true,
  nativeSourceV3: true, nativePartySource: true, nativePartyObservation: true, nativePartyReviewRequested: true, reviewFindings: true }).extend({
  lines: z.array(extractedLineSchema.extend({ kind: z.literal("product") })),
  charges: z.array(extractedLineSchema.extend({ kind: z.enum(["fee", "tax", "discount", "unknown"]) })),
});
export const responseSchema = z.strictObject({
  complete: z.boolean(),
  processedPages: z.array(z.number().int().positive()),
  invoices: z.array(providerInvoiceSchema),
});

export const responseJsonSchema = z.toJSONSchema(responseSchema, { target: "draft-7", reused: "ref" });
