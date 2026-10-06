import { z } from "zod";

/** Wire values never pass through binary floating point. Persistence uses Decimal(28,8). */
export const decimalSchema = z
  .string()
  .regex(/^-?(?:0|[1-9]\d{0,19})(?:\.\d{1,8})?$/);
export const nonnegativeDecimalSchema = decimalSchema.refine(
  (value) => !value.startsWith("-"),
);
