import { z } from "zod";
import { ExtractionError } from "./errors";
import { responseSchema } from "./response-schema";

// Codex financial output requires these otherwise optional
// observation arrays. Historical/local contracts retain their original shape.
const invoice = responseSchema.shape.invoices.element;
const product = invoice.shape.lines.element;
const charge = invoice.shape.charges.element;
export const financialResponseSchema = responseSchema.extend({
  invoices: z.array(invoice.extend({
    nonBilledAmounts: invoice.shape.nonBilledAmounts.unwrap(),
    lines: z.array(product.extend({ nonContentMeasurements: product.shape.nonContentMeasurements.unwrap() })),
    charges: z.array(charge.extend({ nonContentMeasurements: charge.shape.nonContentMeasurements.unwrap() })),
  })),
});

// Inline reused refined decimals so the runner receives their complete constraints.
const schema = z.toJSONSchema(financialResponseSchema, { target: "draft-2020-12", reused: "inline" });
delete schema.$schema;
export const financialJsonSchema: Readonly<Record<string, unknown>> = Object.freeze(schema);

/** Validate without filling arrays, normalizing observations or replacing input. */
export function validateFinancialResponse(raw: unknown): void {
  const wire = financialResponseSchema.safeParse(raw);
  const local = wire.success ? responseSchema.safeParse(raw) : wire;
  if (!local.success) {
    const paths = local.error.issues.slice(0, 8).map(issue => issue.path.join(".") || "response").join(", ");
    throw new ExtractionError("invalid_response", `Codex financial response is invalid: ${paths}`.slice(0, 800));
  }
}
