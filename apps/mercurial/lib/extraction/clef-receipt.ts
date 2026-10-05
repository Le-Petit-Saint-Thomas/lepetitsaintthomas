import { z } from "zod";
import { parseScreeningResponse } from "../../../../services/mercurial/invoice-screening/index.mjs";

const screening = z.unknown().transform((value, context) => {
  try {
    if (!value || typeof value !== "object" || !("pages" in value) || !Array.isArray(value.pages)) throw new Error();
    return parseScreeningResponse(value, value.pages);
  } catch {
    context.addIssue({ code: "custom", message: "Invalid private Clef screening result" });
    return z.NEVER;
  }
});
/** Private classification audit only. It is never financial or party proof. */
export const clefScreeningReceiptSchema = z.strictObject({
  documentId: z.string().min(1), sourceHash: z.string().regex(/^[a-f0-9]{64}$/), observedAt: z.iso.datetime(),
  images: z.array(z.strictObject({ page: z.number().int().positive(), sha256: z.string().regex(/^[a-f0-9]{64}$/) })).min(1).max(4),
  result: screening,
}).refine((value) => value.images.length === value.result.pages.length
  && value.images.every((image, index) => image.page === index + 1 && image.page === value.result.pages[index]));
export type ClefScreeningReceipt = z.infer<typeof clefScreeningReceiptSchema>;
