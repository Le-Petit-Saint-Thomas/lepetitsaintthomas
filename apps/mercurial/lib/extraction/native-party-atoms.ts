import { isDeepStrictEqual } from "node:util";
import { verifyNativePartyCatalog } from "./native-party-catalog";
import type { NativePartyCatalog } from "./native-source";

/** A complete existing row; catalogHash binds its source and baseline provenance. */
export type NativePartyAtom = {
  atomId: string;
  parentRegionId: string;
  baselineId: string;
  text: string;
  itemIds: string[];
  bounds: NativePartyCatalog["regions"][number]["bounds"];
};

/** Project verified source rows without repairing source or reclassifying residual items. */
export function nativePartyAtoms(catalog: NativePartyCatalog): NativePartyAtom[] | null {
  if (!verifyNativePartyCatalog(catalog)) return null;
  const atoms: NativePartyAtom[] = [];
  const ids = new Set<string>();
  const ownedItems = new Set<string>();
  for (const region of catalog.regions) {
    if (!region.positiveGeometry || region.bounds.x1 <= region.bounds.x0 || region.bounds.y1 <= region.bounds.y0) return null;
    for (const row of region.rows) {
      if (ids.has(row.id) || row.bounds.x1 <= row.bounds.x0 || row.bounds.y1 <= row.bounds.y0) return null;
      const links = catalog.baselineRows.flatMap(baseline => baseline.fragments.filter(fragment =>
        fragment.regionId === region.id && fragment.text === row.text
        && isDeepStrictEqual(fragment.itemIds, row.itemIds) && isDeepStrictEqual(fragment.bounds, row.bounds))
        .map(() => baseline.id));
      if (links.length !== 1 || row.itemIds.some(itemId => ownedItems.has(itemId))) return null;
      ids.add(row.id);
      for (const itemId of row.itemIds) ownedItems.add(itemId);
      atoms.push({ atomId: row.id, parentRegionId: region.id, baselineId: links[0]!, text: row.text,
        itemIds: [...row.itemIds], bounds: { ...row.bounds } });
      if (atoms.length > 2_000) return null;
    }
  }
  return atoms;
}
