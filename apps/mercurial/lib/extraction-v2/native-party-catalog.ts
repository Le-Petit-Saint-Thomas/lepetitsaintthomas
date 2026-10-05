import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { layoutText, type PdfPage } from "./pdf";
import { nativeLayoutSchema, nativePartyCatalogSchema, type NativeLayout, type NativePartyCatalog } from "./native-source";

const MAX_CATALOG_BYTES = 300_000;
type Bounds = { x0: number; y0: number; x1: number; y1: number };
type Positioned = { item: NativeLayout["items"][number]; baseline: number; height: number; bounds: Bounds };
type Fragment = { items: Positioned[]; baseline: number; bounds: Bounds; text: string; baselineId: string };

function validUnicode(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code === 0) return false;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(++index);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

function unionBounds(parts: Bounds[]): Bounds {
  return { x0: Math.min(...parts.map(part => part.x0)), y0: Math.min(...parts.map(part => part.y0)),
    x1: Math.max(...parts.map(part => part.x1)), y1: Math.max(...parts.map(part => part.y1)) };
}

function position(item: NativeLayout["items"][number], layout: NativeLayout): Positioned | null {
  const style = layout.fonts.find(font => font.name === item.fontName);
  if (!style || style.vertical || style.ascent <= 0 || style.descent > 0 || style.ascent <= style.descent
    || item.dir !== "ltr" || item.width <= 0 || item.height <= 0) return null;
  const [a, b, c, d, x, y] = item.transform;
  const [va, vb, vc, vd, vx, vy] = layout.viewport.transform;
  const aa = va * a + vc * b, bb = vb * a + vd * b;
  const cc = va * c + vc * d, dd = vb * c + vd * d;
  if (aa <= 0 || dd >= 0 || Math.abs(bb) > Math.abs(aa) * 0.06 || Math.abs(cc) > Math.abs(dd) * 0.06) return null;
  const widthScale = Math.hypot(va, vb);
  const heightScale = Math.hypot(vc, vd);
  if (!Number.isFinite(widthScale) || !Number.isFinite(heightScale) || widthScale <= 0 || heightScale <= 0) return null;
  const height = item.height * heightScale;
  const left = va * x + vc * y + vx;
  const baseline = vb * x + vd * y + vy;
  const bounds = { x0: left, x1: left + item.width * widthScale, y0: baseline - style.ascent * height,
    y1: baseline - style.descent * height };
  if (!Object.values(bounds).every(Number.isFinite) || bounds.x0 < -1 || bounds.y0 < -1
    || bounds.x1 > layout.viewport.width + 1 || bounds.y1 > layout.viewport.height + 1
    || bounds.x1 <= bounds.x0 || bounds.y1 <= bounds.y0) return null;
  return { item, baseline, height, bounds };
}

function joinText(items: Positioned[]): string {
  let end = Number.NEGATIVE_INFINITY;
  let text = "";
  for (const current of items) {
    const gap = current.bounds.x0 - end;
    if (text && gap > Math.max(1, current.height * 0.1)) text += " ";
    text += current.item.str;
    end = current.bounds.x1;
  }
  return text;
}

function sameBaseline(a: Positioned, b: Positioned): boolean {
  return Math.abs(a.baseline - b.baseline) <= 0.06 * Math.min(a.height, b.height);
}

function catalogPayload(page: PdfPage, sourceHash: string): Omit<NativePartyCatalog, "catalogHash"> | null {
  const parsed = nativeLayoutSchema.safeParse(page.nativeLayout);
  if (!parsed.success || page.page !== parsed.data.page || sourceHash !== parsed.data.sourceHash
    || !/^[a-f0-9]{64}$/.test(sourceHash) || !page.text || page.text.length > 8_192
    || !validUnicode(page.text)) return null;
  const original = parsed.data;
  if (original.viewBox[2] <= original.viewBox[0] || original.viewBox[3] <= original.viewBox[1]
    || ![0, 90, 180, 270].includes(((original.rotation % 360) + 360) % 360)) return null;
  const items = [...original.items].sort((a, b) => a.index - b.index);
  const fonts = [...original.fonts].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  if (new Set(fonts.map(font => font.name)).size !== fonts.length
    || items.some((item, index) => item.id !== `${sourceHash}:${page.page}:${item.index}`
      || item.index !== index || !validUnicode(item.str) || !fonts.some(font => font.name === item.fontName))) return null;
  const nativeLayout = { ...original, items, fonts };
  const text = layoutText(items.map(item => ({ str: item.str, x: item.transform[4], y: item.transform[5],
    width: item.width, height: item.height })));
  if (text !== page.text) return null;

  const residual = new Set<string>();
  const positioned: Positioned[] = [];
  for (const item of items) {
    const geometry = item.str.trim() ? position(item, nativeLayout) : null;
    if (geometry) positioned.push(geometry);
    else residual.add(item.id);
  }
  positioned.sort((a, b) => a.baseline - b.baseline || a.bounds.x0 - b.bounds.x0 || a.item.index - b.item.index);

  // Baseline rows span the page; their fragments retain independent ownership.
  const baselineGroups: Positioned[][] = [];
  for (const current of positioned) {
    const group = baselineGroups.at(-1);
    if (group && group.every(previous => sameBaseline(previous, current))) group.push(current);
    else baselineGroups.push([current]);
  }
  const fragments: Fragment[] = [];
  for (const group of baselineGroups) {
    group.sort((a, b) => a.bounds.x0 - b.bounds.x0 || a.item.index - b.item.index);
    if (group.some((value, index) => index > 0 && value.bounds.x0 < group[index - 1]!.bounds.x1 - 0.1)) {
      for (const value of group) residual.add(value.item.id);
      continue;
    }
    const baselineId = `b${Math.min(...group.map(value => value.item.index))}`;
    let current: Positioned[] = [];
    const flush = () => {
      if (!current.length) return;
      fragments.push({ items: current, baseline: current[0]!.baseline,
        bounds: unionBounds(current.map(value => value.bounds)), text: joinText(current), baselineId });
      current = [];
    };
    for (const next of group) {
      const last = current.at(-1);
      if (last) {
        const gap = next.bounds.x0 - last.bounds.x1;
        if (gap > 2 * Math.max(last.height, next.height)) flush();
      }
      current.push(next);
    }
    flush();
  }
  const safeFragments = fragments.filter(fragment => fragment.items.every(value => !residual.has(value.item.id)));
  const parent = safeFragments.map((_, index) => index);
  const root = (index: number): number => {
    while (parent[index] !== index) index = parent[index]!;
    return index;
  };
  const connect = (left: number, right: number) => { parent[root(right)] = root(left); };
  for (let left = 0; left < safeFragments.length; left++) for (let right = left + 1; right < safeFragments.length; right++) {
    const a = safeFragments[left]!, b = safeFragments[right]!;
    if (a.baselineId === b.baselineId || a.bounds.x0 >= b.bounds.x1 || b.bounds.x0 >= a.bounds.x1) continue;
    const gap = Math.max(0, a.bounds.y0 - b.bounds.y1, b.bounds.y0 - a.bounds.y1);
    const height = Math.max(...a.items.map(value => value.height), ...b.items.map(value => value.height));
    if (gap <= 1.5 * height) connect(left, right);
  }
  const components = new Map<number, Fragment[]>();
  safeFragments.forEach((fragment, index) => components.set(root(index), [...components.get(root(index)) ?? [], fragment]));
  const regionForItem = new Map<string, string>();
  const regions = [...components.values()].map(component => {
    component.sort((a, b) => a.bounds.y0 - b.bounds.y0 || a.bounds.x0 - b.bounds.x0);
    const minIndex = Math.min(...component.flatMap(fragment => fragment.items.map(value => value.item.index)));
    const id = `r${minIndex}`;
    const hasAmbiguousOverlap = component.some((left, leftIndex) => component.slice(leftIndex + 1).some(right =>
      left.baselineId !== right.baselineId && left.bounds.x0 < right.bounds.x1 && right.bounds.x0 < left.bounds.x1
      && Math.min(left.bounds.y1, right.bounds.y1) - Math.max(left.bounds.y0, right.bounds.y0)
        > 0.1 * Math.min(...left.items.map(value => value.height), ...right.items.map(value => value.height))));
    const rows = component.map(fragment => ({ id: `${id}:${fragment.baselineId}:i${Math.min(...fragment.items.map(value => value.item.index))}`, text: fragment.text,
      itemIds: fragment.items.map(value => value.item.id), bounds: fragment.bounds }));
    for (const row of rows) for (const itemId of row.itemIds) regionForItem.set(itemId, id);
    return { id, rows, bounds: unionBounds(component.map(fragment => fragment.bounds)), positiveGeometry: !hasAmbiguousOverlap };
  }).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  if (regions.length > 128) return null;

  const baselineRows = baselineGroups.flatMap(group => {
    const rowFragments = safeFragments.filter(fragment => fragment.baselineId === `b${Math.min(...group.map(value => value.item.index))}`)
      .sort((a, b) => a.bounds.x0 - b.bounds.x0);
    if (!rowFragments.length) return [];
    const rowItems = rowFragments.flatMap(fragment => fragment.items);
    return [{ id: rowFragments[0]!.baselineId, text: rowFragments.map(fragment => fragment.text).join(" | "),
      itemIds: rowItems.map(value => value.item.id), bounds: unionBounds(rowFragments.map(fragment => fragment.bounds)),
      fragments: rowFragments.map(fragment => ({ regionId: regionForItem.get(fragment.items[0]!.item.id)!,
        text: fragment.text, itemIds: fragment.items.map(value => value.item.id), bounds: fragment.bounds })) }];
  });
  const owned = regions.flatMap(region => region.rows.flatMap(row => row.itemIds));
  const residualItemIds = items.filter(item => residual.has(item.id)).map(item => item.id);
  if (new Set([...owned, ...residualItemIds]).size !== items.length || owned.length + residualItemIds.length !== items.length) return null;
  return { version: 1, sourceHash, page: page.page, nativeText: page.text, nativeLayout,
    regions, baselineRows, residualItemIds };
}

export function buildNativePartyCatalog(page: PdfPage, sourceHash: string): NativePartyCatalog | null {
  const payload = catalogPayload(page, sourceHash);
  if (!payload) return null;
  const catalogHash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  const catalog = { ...payload, catalogHash };
  return Buffer.byteLength(JSON.stringify(catalog)) <= MAX_CATALOG_BYTES && nativePartyCatalogSchema.safeParse(catalog).success
    ? catalog : null;
}

export function verifyNativePartyCatalog(catalog: NativePartyCatalog): boolean {
  if (!nativePartyCatalogSchema.safeParse(catalog).success) return false;
  const rebuilt = buildNativePartyCatalog({ page: catalog.page, text: catalog.nativeText, image: null,
    nativeLayout: catalog.nativeLayout }, catalog.sourceHash);
  return rebuilt !== null && isDeepStrictEqual(rebuilt, catalog);
}
