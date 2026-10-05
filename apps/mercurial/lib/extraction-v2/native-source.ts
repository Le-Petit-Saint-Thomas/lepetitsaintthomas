import { z } from "zod";

export const NATIVE_LAYOUT_LIMITS = { itemsPerPage: 2_000, itemsPerDocument: 10_000, bytes: 2 * 1024 * 1024 } as const;
const finite = z.number().finite();
const matrix = z.tuple([finite, finite, finite, finite, finite, finite]);
const bounds = z.strictObject({ x0: finite, y0: finite, x1: finite, y1: finite });

export const nativeLayoutSchema = z.strictObject({
  version: z.literal(1), sourceHash: z.string().regex(/^[a-f0-9]{64}$/), page: z.number().int().positive(),
  viewBox: z.tuple([finite, finite, finite, finite]), rotation: finite,
  viewport: z.strictObject({ width: finite.positive(), height: finite.positive(), transform: matrix }),
  hasRaster: z.boolean(),
  fonts: z.array(z.strictObject({ name: z.string().min(1).max(200), ascent: finite, descent: finite, vertical: z.boolean() })).max(256),
  items: z.array(z.strictObject({
    id: z.string().max(100), index: z.number().int().nonnegative(), str: z.string().max(120_000),
    transform: matrix, width: finite.nonnegative(), height: finite.nonnegative(),
    dir: z.enum(["ltr", "rtl", "ttb"]), hasEOL: z.boolean(), fontName: z.string().min(1).max(200),
  })).min(1).max(NATIVE_LAYOUT_LIMITS.itemsPerPage),
});
export type NativeLayout = z.infer<typeof nativeLayoutSchema>;

const row = z.strictObject({ id: z.string().min(1).max(100), text: z.string(), itemIds: z.array(z.string()), bounds });
export const nativePartyCatalogSchema = z.strictObject({
  version: z.literal(1), sourceHash: z.string().regex(/^[a-f0-9]{64}$/), page: z.number().int().positive(),
  nativeText: z.string().max(8_192), nativeLayout: nativeLayoutSchema,
  regions: z.array(z.strictObject({ id: z.string().min(1).max(100), rows: z.array(row).min(1), bounds,
    positiveGeometry: z.boolean() })).max(128),
  baselineRows: z.array(z.strictObject({ id: z.string().min(1).max(100), text: z.string(), itemIds: z.array(z.string()).min(1),
    fragments: z.array(z.strictObject({ regionId: z.string().min(1).max(100), text: z.string(), itemIds: z.array(z.string()).min(1), bounds })).min(1), bounds })).max(2_000),
  residualItemIds: z.array(z.string()), catalogHash: z.string().regex(/^[a-f0-9]{64}$/),
});
export type NativePartyCatalog = z.infer<typeof nativePartyCatalogSchema>;
