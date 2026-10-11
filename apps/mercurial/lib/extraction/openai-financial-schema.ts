import { z } from "zod";
import { ExtractionError } from "./errors";
import { responseSchema } from "./response-schema";

// Direct OpenAI and subscription Sol financial output require these otherwise optional
// observation arrays. Historical/local contracts retain their original shape.
const invoice = responseSchema.shape.invoices.element;
const product = invoice.shape.lines.element;
const charge = invoice.shape.charges.element;
export const openaiFinancialResponseSchema = responseSchema.extend({
  invoices: z.array(invoice.extend({
    nonBilledAmounts: invoice.shape.nonBilledAmounts.unwrap(),
    lines: z.array(product.extend({ nonContentMeasurements: product.shape.nonContentMeasurements.unwrap() })),
    charges: z.array(charge.extend({ nonContentMeasurements: charge.shape.nonContentMeasurements.unwrap() })),
  })),
});

// Zod's reused refined decimals can emit type/pattern beside $ref. OpenAI
// rejects those siblings; inlining preserves their constraints on the wire.
const schema = z.toJSONSchema(openaiFinancialResponseSchema, { target: "draft-2020-12", reused: "inline" });
delete schema.$schema;
export const openaiFinancialJsonSchema: Readonly<Record<string, unknown>> = Object.freeze(schema);
export const openaiFinancialFormat = Object.freeze({
  type: "json_schema" as const,
  name: "mercurial_financial_v1",
  schema: openaiFinancialJsonSchema,
  strict: true as const,
});

/** Validate without filling arrays, normalizing observations or replacing input. */
export function validateOpenAiFinancialResponse(raw: unknown): void {
  const wire = openaiFinancialResponseSchema.safeParse(raw);
  const local = wire.success ? responseSchema.safeParse(raw) : wire;
  if (!local.success) {
    const paths = local.error.issues.slice(0, 8).map(issue => issue.path.join(".") || "response").join(", ");
    throw new ExtractionError("invalid_response", `OpenAI financial response is invalid: ${paths}`.slice(0, 800));
  }
}
