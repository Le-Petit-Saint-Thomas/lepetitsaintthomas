import { hasInspectableNativePartyResiduals } from "./native-party-billing";
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { AssessmentIdentity, ExtractedInvoice, NativePartyCatalog } from "../contracts";
import { assessmentIdentitySchema } from "../contracts";
import { verifyNativePartyCatalog } from "./native-party-catalog";
import type { NativePartyAtom } from "./native-party-atoms";
import { boundedContact, configuredContact, issuerSupported, metadata, productionSiteField } from "./native-party-atom-billing";
import { wholeBuyerFields, shippingAddress } from "./visual-billing";
import { buyerLegalFieldsAgree } from "./buyer-legal-fields";
import { invoiceFramesAgree } from "./visual-source";
import { sourceRoleConflicts } from "./source-role";
import { matchesBuyerName } from "../buyer-name";

export { nativeSourceV3ResponseSchema } from "../contracts";
import { nativeSourceV3ResponseSchema, type NativeSourceV3Response } from "../contracts";
const role = z.enum(["buyer", "issuer-header", "registered-issuer", "frame", "shipping", "contact", "payment", "table", "unknown"]);
type Bounds = { x0: number; x1: number; y0: number; y1: number };
type Item = Bounds & { id: string; index: number; text: string; height: number };
type Baseline = { id: string; items: Item[]; atoms: NativePartyAtom[]; bounds: Bounds; height: number };
type Column = { heading: string; itemIds: string[]; left: number; right: number; final: boolean };
type Header = { first: number; end: number; columns: Column[] };
type Decimal = { n: bigint; scale: number; suffix: string };
export type V3Row = { id: string; baselines: string[]; cells: string[][]; reference: string; description: string;
  scalar: string | null; rate: string; amount: string; code: string; continuationCount: number };
type Registered = { name: string; legalName: string; street: string; locality: string; siren: string; vat: string | null };
export type V3Group = { id: string; kind: z.infer<typeof role>; atomIds: string[]; baselineIds: string[]; text: string[]; bank: boolean; registered?: Registered };
export type NativeSourceV3Registry = { version: 3; catalogHash: string; groups: V3Group[];
  table: { family: "A" | "B"; header: Header; rows: V3Row[]; summaryHeader: Header; taxes: { code: string; base: string; rate: string; tax: string }[]; totals: string[] };
  overlaps: [string, string][]; registryHash: string };

const forbidden = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\uFFFD]/u;
function text(value: string, max = 300): string | null {
  if (value.length > max || forbidden.test(value)) return null;
  const normalized = value.normalize("NFKC").replace(/^ +| +$/g, "");
  return normalized.length <= max && !forbidden.test(normalized) ? normalized : null;
}
const fold = (value: string) => value.normalize("NFKC").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("’", "'").replace(/^ +| +$/g, "");
const equal = (a: string, b: string) => fold(a) === fold(b);
function decimal(value: string, places: number, type: "money" | "rate" | "scalar" | "percent"): Decimal | null {
  // NBSP/grouping is not repaired by NFKC at this boundary.
  if (forbidden.test(value) || /[^\x20-\x7e€]/u.test(value)) return null;
  let input = value.replace(/^ +| +$/g, ""), suffix = "";
  if (type === "rate") { const match = / \/ (kg|l|u|piece|colis)$/.exec(input); if (match) { suffix = match[1]!; input = input.slice(0, match.index); } }
  if (type === "money" || type === "rate") input = input.replace(/ (EUR|€)$/, "");
  if (type === "percent") { if (!/ ?%$/.test(input)) return null; input = input.replace(/ ?%$/, ""); }
  const match = /^([+-]?)(\d{1,12}|\d{1,3}(?: \d{3}){1,3})(?:[.,](\d+))?$/.exec(input);
  if (!match || (match[3]?.length ?? 0) > places || match[2]!.replaceAll(" ", "").length > 12) return null;
  const n = BigInt(`${match[2]!.replaceAll(" ", "")}${match[3] ?? ""}`) * (match[1] === "-" ? -1n : 1n);
  const scale = match[3]?.length ?? 0;
  if (n < 0n || ((type === "rate" || type === "scalar") && n === 0n) || type === "percent" && n > 100n * 10n ** BigInt(scale)) return null;
  return { n, scale, suffix };
}
const cents = (a: Decimal) => a.scale <= 2 ? a.n * 10n ** BigInt(2 - a.scale) : (a.n + 5n * 10n ** BigInt(a.scale - 3)) / 10n ** BigInt(a.scale - 2);
const close = (a: bigint, b: bigint) => a >= b - 1n && a <= b + 1n;
const sameDecimal = (a: Decimal, b: Decimal) => a.n * 10n ** BigInt(b.scale) === b.n * 10n ** BigInt(a.scale);
const product = (a: Decimal, b: Decimal): Decimal => ({ n: a.n * b.n, scale: a.scale + b.scale, suffix: "" });
const joins = (items: Item[], max = 300) => text(items.map(item => item.text).join(" "), max);
const bounds = (items: Bounds[]): Bounds => ({ x0: Math.min(...items.map(i => i.x0)), x1: Math.max(...items.map(i => i.x1)), y0: Math.min(...items.map(i => i.y0)), y1: Math.max(...items.map(i => i.y1)) });
const intersects = (a: Bounds, b: Bounds) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0);
const gap = (a: Baseline, b: Baseline) => b.bounds.y0 - a.bounds.y1;
const follows = (a: Baseline, b: Baseline, multiple: number) => gap(a, b) >= 0 && gap(a, b) <= multiple * Math.max(a.height, b.height);
function project(catalog: NativePartyCatalog): Baseline[] | null {
  if (!verifyNativePartyCatalog(catalog)) return null;
  // Preserve the frozen strict counter/blank policy; never recover residual geometry.
  if (!hasInspectableNativePartyResiduals(catalog)) return null;
  const [va, vb, vc, vd, vx, vy] = catalog.nativeLayout.viewport.transform;
  const heightScale = Math.hypot(vc, vd), widthScale = Math.hypot(va, vb);
  const items = new Map<string, Item>();
  for (const original of catalog.nativeLayout.items.filter(i => !catalog.residualItemIds.includes(i.id))) {
    const font = catalog.nativeLayout.fonts.find(f => f.name === original.fontName)!;
    const x0 = va * original.transform[4] + vc * original.transform[5] + vx;
    const y = vb * original.transform[4] + vd * original.transform[5] + vy;
    const height = original.height * heightScale;
    const item = { id: original.id, index: original.index, text: original.str, height, x0, x1: x0 + original.width * widthScale,
      y0: y - font.ascent * height, y1: y - font.descent * height };
    if (!text(item.text, 8192) || !Number.isFinite(height) || height <= 0) return null;
    items.set(item.id, item);
  }
  const seen = new Set<string>();
  const result: Baseline[] = [];
  for (const baseline of catalog.baselineRows) {
    const own = baseline.itemIds.map(id => items.get(id)!);
    if (own.some(i => !i || seen.has(i.id))) return null;
    own.sort((a, b) => a.x0 - b.x0 || a.index - b.index);
    own.forEach(i => seen.add(i.id));
    if (own.some((a, i) => own.slice(i + 1).some(b => intersects(a, b) || a.x0 === b.x0 && a.index === b.index))) return null;
    const atoms: NativePartyAtom[] = [];
    for (const f of baseline.fragments) {
      const rows = catalog.regions.find(r => r.id === f.regionId)?.rows.filter(r => JSON.stringify(r.itemIds) === JSON.stringify(f.itemIds));
      if (rows?.length !== 1) return null;
      atoms.push({ atomId: rows[0]!.id, parentRegionId: f.regionId, baselineId: baseline.id, text: f.text, itemIds: f.itemIds, bounds: f.bounds });
    }
    result.push({ id: baseline.id, items: own, atoms, bounds: baseline.bounds, height: Math.max(...own.map(i => i.height)) });
  }
  return seen.size === items.size && result.length ? result : null;
}
const A = [["ref", "reference"], ["designation", "description"], ["qte", "quantite"], ["prix brut", "pu brut", "prix"], ["prix net", "pu net", "net"], ["montant"], ["code tva", "tva", "t"]];
const B = [A[0]!, A[1]!, A[2]!, ["pu ht", "prix unitaire ht"], ["code tva", "tva"], ["montant ht", "total ht"]];
const TAX = [["code tva", "tva"], ["base ht"], ["taux"], ["montant tva"]];
function columnFor(item: Item, columns: Column[]): number {
  const matches = columns.flatMap((column, i) => item.x0 >= column.left && (column.final ? item.x1 <= column.right : item.x1 < column.right) ? [i] : []);
  return matches.length === 1 ? matches[0]! : -1;
}
function headers(lines: Baseline[], first: number, labels: string[][], width: number): Header[] {
  const initial = lines[first];
  if (!initial || initial.items.length !== labels.length) return [];
  const results: Header[] = [];
  for (let count = 1; count <= 3 && first + count <= lines.length; count++) {
    const span = lines.slice(first, first + count);
    if (span.some((line, i) => i > 0 && !follows(span[i - 1]!, line, 1))) break;
    const assigned = initial.items.map(item => [item]);
    const rest = span.slice(1).flatMap(line => line.items.map(item => ({ item, baseline: line.id })));
    // At most 12 columns and 2 later baselines; bound exhaustive search. A cap
    // is unavailable, never a first-solution selection.
    let visits = 0, exhausted = false;
    const search = (index: number) => {
      if (++visits > 100_000) { exhausted = true; return; }
      if (results.length > 1) return;
      if (index < rest.length) {
        const current = rest[index]!;
        for (let c = 0; c < assigned.length; c++) {
          const set = assigned[c]!;
          if (set.some(i => rest.some(r => r.baseline === current.baseline && r.item.id === i.id))) continue;
          const proposed = [...set, current.item];
          const joined = joins(proposed, 40);
          if (!joined || !labels[c]!.some(label => label.startsWith(fold(joined)))) continue;
          set.push(current.item); search(index + 1); set.pop();
        }
        return;
      }
      const rectangles = assigned.map(bounds);
      const headings = assigned.map(set => joins(set, 40));
      if (headings.some((value, i) => !value || !labels[i]!.includes(fold(value)))) return;
      const centers = rectangles.map(r => (r.x0 + r.x1) / 2);
      if (rectangles.some((r, i) => i > 0 && (r.x0 < rectangles[i - 1]!.x1 || centers[i]! <= centers[i - 1]!))) return;
      const columns = assigned.map((set, i): Column => ({ heading: headings[i]!, itemIds: set.map(j => j.id), left: i ? (centers[i - 1]! + centers[i]!) / 2 : 0,
        right: i + 1 < centers.length ? (centers[i]! + centers[i + 1]!) / 2 : width, final: i === centers.length - 1 }));
      if (assigned.some((set, i) => set.some(item => columnFor(item, columns) !== i))) return;
      results.push({ first, end: first + count, columns });
    };
    search(0);
    if (exhausted) throw new Error("v3_search_bound");
  }
  return results;
}
function cells(line: Baseline, columns: Column[]): Item[][] | null {
  const result = columns.map(() => [] as Item[]);
  for (const item of line.items) { const c = columnFor(item, columns); if (c < 0) return null; result[c]!.push(item); }
  return result;
}
function tableCandidates(lines: Baseline[], width: number): { table: NativeSourceV3Registry["table"]; first: number; end: number; overlaps: [string, string][] }[] {
  const solutions: ReturnType<typeof tableCandidates> = [];
  for (let first = 0; first < lines.length; first++) for (const [family, labels] of [["A", A], ["B", B]] as const) {
    for (const header of headers(lines, first, labels, width)) {
      let index = header.end; const rows: V3Row[] = []; const overlaps: [string, string][] = [];
      while (index < lines.length && rows.length < 20) {
        const start = index; let preceding: Baseline | undefined;
        let body = lines[index]!; let parts = cells(body, header.columns);
        if (parts && parts[0]!.length && parts.slice(1).every(p => !p.length)) {
          preceding = body; body = lines[++index]!; if (!body) break; parts = cells(body, header.columns);
        }
        if (!parts || parts[0]!.length > 8 || !parts[1]!.length || parts[1]!.length > 8 || parts.slice(2).some((p, i) => p.length !== 1 && !(family === "B" && i === 0 && p.length === 0))) break;
        const reference = joins([...(preceding?.items ?? []), ...parts[0]!], 40), description = joins(parts[1]!);
        const rateIndex = family === "A" ? 4 : 3, amountIndex = 5, codeIndex = family === "A" ? 6 : 4;
        const q = parts[2]![0]?.text ?? null, r = parts[rateIndex]![0]!.text, m = parts[amountIndex]![0]!.text, code = parts[codeIndex]![0]!.text;
        if (reference === null || !description || q !== null && !decimal(q, 6, "scalar") || !decimal(r, 6, "rate") || !decimal(m, 2, "money")
          || family === "A" && !decimal(parts[3]![0]!.text, 6, "rate") || !/^[A-Z0-9]{1,3}$/.test(code)) break;
        if (!follows(lines[start - 1]!, lines[start]!, 2)) break;
        if (preceding) {
          const g = gap(preceding, body);
          if (g < 0) {
            if (g < -0.5 * Math.min(preceding.height, body.height) || preceding.bounds.y0 >= body.bounds.y0 || preceding.bounds.y1 >= body.bounds.y1
              || preceding.items.some(a => body.items.some(b => intersects(a, b)))) break;
            overlaps.push([preceding.id, body.id]);
          } else if (!follows(preceding, body, 1)) break;
        }
        const baselines = [...(preceding ? [preceding.id] : []), body.id];
        const descriptionItems = [...parts[1]!]; index++;
        for (let n = 0; n < 2 && index < lines.length; n++) {
          const next = cells(lines[index]!, header.columns);
          if (!next || !next[1]!.length || next.some((p, i) => i !== 1 && p.length)) break;
          if (next[1]!.length > 8 || !follows(lines[index - 1]!, lines[index]!, 1)) { index = lines.length; break; }
          descriptionItems.push(...next[1]!); baselines.push(lines[index]!.id); index++;
        }
        const completeDescription = joins(descriptionItems);
        if (!completeDescription) break;
        rows.push({ id: `row${rows.length}`, baselines, cells: parts.map((p, i) => (i === 0 ? [...(preceding?.items ?? []), ...p] : i === 1 ? descriptionItems : p).map(item => item.id)),
          reference, description: completeDescription, scalar: q, rate: r, amount: m, code, continuationCount: baselines.length - 1 });
      }
      if (!rows.length || index >= lines.length) continue;
      for (const summaryHeader of headers(lines, index, TAX, width)) {
        if (!follows(lines[index - 1]!, lines[index]!, 2)) continue;
        let end = summaryHeader.end; const taxes: NativeSourceV3Registry["table"]["taxes"] = [];
        while (end < lines.length && taxes.length < 4) {
          const c = cells(lines[end]!, summaryHeader.columns);
          if (!c || c.some(p => p.length !== 1) || !follows(lines[end - 1]!, lines[end]!, 2)) break;
          const [code, base, rate, tax] = c.map(p => p[0]!.text) as [string, string, string, string];
          if (!/^[A-Z0-9]{1,3}$/.test(code) || !decimal(base, 2, "money") || !decimal(rate, 4, "percent") || !decimal(tax, 2, "money")) break;
          taxes.push({ code, base, rate, tax }); end++;
        }
        if (!taxes.length || new Set(taxes.map(t => t.code)).size !== taxes.length || rows.some(r => !taxes.some(t => t.code === r.code)) || taxes.some(t => !rows.some(r => r.code === t.code))) continue;
        const totals: string[] = [];
        for (const label of ["ht", "tva", "ttc"]) {
          const line = lines[end]; if (!line || !follows(lines[end - 1]!, line, 2)) break;
          const joined = joins(line.items), match = joined && /^(total +(?:ht|tva|ttc)) ?: ?(.+)$/i.exec(joined);
          const value = match && fold(match[1]!).replace(/ +/g, " ") === `total ${label}` ? match[2] : null;
          if (!value || !decimal(value, 2, "money")) break;
          totals.push(value); end++;
        }
        if (totals.length === 3) solutions.push({ table: { family, header, rows, summaryHeader, taxes, totals }, first, end, overlaps });
        if (solutions.length > 1) return solutions;
      }
    }
  }
  return solutions;
}
const marker = /\b(?:mme|madame|monsieur|mr|mrs|dr|m(?= +\p{L})|beneficiaire|titulaire|payee|account|holder|affacturage|factoring|factor|societe|association|entreprise|company|sarl|sas|sasu|eurl|sa|siren|siret|vat|rcs|tva|facturation|facture|invoice|billing|acheteur|buyer|customer|client|livraison|delivery|fournisseur|supplier|seller|vendeur|restaurant|contact|attention)\b/u;
function headerAddress(lines: string[]): [string, string] | null {
  const street = "\\d{1,4}[A-Z]? [\\p{L}](?:[\\p{L} '’\\-]{0,98}[\\p{L}])?";
  const locality = "\\d{5} [\\p{L}](?:[\\p{L} '’\\-]{0,58}[\\p{L}])?";
  if (lines.length === 2 && new RegExp(`^${street}$`, "u").test(lines[0]!) && new RegExp(`^${locality}$`, "u").test(lines[1]!)) return [lines[0]!, lines[1]!];
  const match = lines.length === 1 && new RegExp(`^(${street}) (${locality})$`, "u").exec(lines[0]!);
  return match ? [match[1]!, match[2]!] : null;
}
function registered(lines: string[]): Registered | null {
  const joined = text(lines.join(" / "), 600); if (!joined) return null;
  const clauses = joined.split(/, | \/ /);
  if (clauses.length < 4 || clauses.length > 6 || clauses.some(c => /[,/]/.test(c))) return null;
  const name = /^(SARL|SAS|SASU|EURL|SA) ([\p{L}][\p{L}\d '&’\-]{0,99})$/u.exec(clauses[0]!);
  if (!name || /  /.test(name[2]!) || marker.test(fold(name[2]!)) || !/^\d{1,4}[A-Z]? [\p{L}](?:[\p{L} '’\-]{0,98}[\p{L}])?$/u.test(clauses[1]!)
    || !/^\d{5} [\p{L}](?:[\p{L} '’\-]{0,58}[\p{L}])?$/u.test(clauses[2]!)) return null;
  const ids = clauses.slice(3).map(c => /^(SIREN|SIRET|TVA) ?: ?(\d{9}|\d{14}|FR[A-Z0-9]{2}\d{9})$/.exec(c));
  if (ids.some(i => !i) || ids[0]![1] === "TVA" || new Set(ids.map(i => i![1])).size !== ids.length) return null;
  if (ids.some((i, n) => i![1] === "TVA" && n !== ids.length - 1 || i![1] === "SIREN" && !/^\d{9}$/.test(i![2]!) || i![1] === "SIRET" && !/^\d{14}$/.test(i![2]!) || i![1] === "TVA" && !/^FR[A-Z0-9]{2}\d{9}$/.test(i![2]!))) return null;
  const siren = ids[0]![2]!.slice(0, 9);
  if (ids.some(i => (i![1] === "TVA" ? i![2]!.slice(-9) : i![2]!.slice(0, 9)) !== siren)) return null;
  return { name: name[2]!, legalName: clauses[0]!, street: clauses[1]!, locality: clauses[2]!, siren, vat: ids.find(i => i![1] === "TVA")?.[2] ?? null };
}
function bank(lines: string[]): boolean {
  const clauses = lines.flatMap(line => line.split(/ ?[;|] ?/));
  if (lines.some(line => line.includes(";") && line.includes("|")) || clauses.length < 2 || clauses.length > 3) return false;
  let offset = 0;
  if (clauses.length === 3) {
    const named = /^(?:banque|bank) *: *([\p{L}](?:[\p{L}'’ -]{0,78}[\p{L}])?)$/u.exec(fold(clauses[0]!));
    if (!named || /  /.test(named[1]!) || marker.test(named[1]!)) return false; offset = 1;
  }
  const iban = /^iban *: *(.*)$/i.exec(clauses[offset]!), bic = /^(?:bic|swift) *: *([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)$/i.exec(clauses[offset + 1]!);
  if (!iban || !bic || bic[1] !== bic[1]!.toUpperCase()) return false;
  const value = iban[1]!;
  if (value.includes(" ") && !/^(?:[A-Z0-9]{4} ){1,8}[A-Z0-9]{1,4}$/.test(value)) return false;
  return /^(?:FR\d{12}[A-Z0-9]{11}\d{2}|ES\d{22})$/.test(value.replaceAll(" ", ""));
}
function payment(value: string): boolean {
  const s = fold(value);
  if (/^(?:notes *: +)?attention changement de banque pour les virements$/.test(s)
    || /^pour les prelevements,? vous n'avez rien a faire$/.test(s)
    || /^moyen de reglement *: *virement bancaire *, *prelevement$/.test(s)
    || /^(?:merci (?:de|pour) votre (?:confiance|commande)|nous vous remercions de votre confiance)$/.test(s)
    || /^(?:paiement|moyen de reglement)\s*:?\s*(?:virement(?: bancaire)?|prelevement|cheque|carte bancaire)$/.test(s)
    || /^delai de reglement\s*:?\s*a \d+ jours$/.test(s)
    || /^penalites de retard\s*:?\s*\d+(?:[.,]\d+)?\s*%$/.test(s)
    || /^indemnite forfaitaire de recouvrement\s*:?\s*\d+(?:[.,]\d+)?\s*(?:eur|euros?|€)$/.test(s)
    || /^page\s*1\s*(?:\/|sur|of)\s*1$/.test(s) || /^fax\s*:\s*$/.test(s)) return true;
  const date = /^date limite de reglement *: *(\d{2})([/.-])(\d{2})\2(\d{4})$/.exec(s);
  if (!date || date[4] === "0000") return false;
  const iso = `${date[4]}-${date[3]}-${date[1]}`, instant = new Date(`${iso}T00:00:00.000Z`);
  return Number.isFinite(instant.valueOf()) && instant.toISOString().slice(0, 10) === iso;
}
function fields(lines: Baseline[], tableFirst: number, tableEnd: number, identity: AssessmentIdentity): V3Group[] | null {
  const remaining = lines.flatMap((line, i) => i >= tableFirst && i < tableEnd ? [] : line.atoms);
  const candidates: V3Group[] = [];
  const positions = new Map(lines.map((line, i) => [line.id, i]));
  const mk = (atoms: NativePartyAtom[], values: string[], kind: V3Group["kind"], extra: Partial<V3Group> = {}) => {
    candidates.push({ id: "", kind, atomIds: atoms.map(a => a.atomId), baselineIds: [...new Set(atoms.map(a => a.baselineId))], text: values, bank: false, ...extra });
  };
  const maximalBankRun = (atoms: NativePartyAtom[]) => {
    const parents = new Set(atoms.map(atom => atom.parentRegionId));
    const first = positions.get(atoms[0]!.baselineId)!, last = positions.get(atoms.at(-1)!.baselineId)!;
    // Inspect both original neighbors before claims, regardless of gap or value
    // validity. A split-parent field cannot hide an extension on either parent.
    return [first - 1, last + 1].every(index => !lines[index]?.atoms.some(atom => parents.has(atom.parentRegionId)
      && /(?:^|[;|] *)(?:IBAN|BIC|SWIFT) *:/i.test(atom.text)));
  };
  for (const start of remaining) {
    const chain: NativePartyAtom[] = [start];
    for (let n = 1; n <= 3; n++) {
      if (n > 1) {
        const previous = chain.at(-1)!; const index = positions.get(previous.baselineId)!;
        const next = remaining.filter(a => a.parentRegionId === start.parentRegionId && positions.get(a.baselineId) === index + 1);
        if (next.length !== 1 || !follows(lines[index]!, lines[index + 1]!, 1.5)) break;
        chain.push(next[0]!);
      }
      const values = chain.map(a => joins(lines[positions.get(a.baselineId)!]!.items.filter(i => a.itemIds.includes(i.id)), 600));
      if (values.some(v => v === null)) continue;
      const strings = values as string[];
      const reg = registered(strings);
      if (reg) mk([...chain], strings, "registered-issuer", { registered: reg });
      if (!text(strings.join(" "))) continue;
      if (identity.buyerPostalIdentities?.some(record => wholeBuyerFields(strings, record))) mk([...chain], strings, "buyer");
      if (identity.buyerPostalIdentities?.some(record => shippingAddress(strings, record))) mk([...chain], strings, "shipping");
      if (headerAddress(strings)) mk([...chain], strings, "issuer-header");
      if (strings.length === 3 && /^[\p{L}][\p{L}\d '&’\-]{0,100}$/u.test(strings[0]!) && !marker.test(fold(strings[0]!))
        && /^\d{1,4}[A-Z]? [\p{L}][\p{L} '’\-]+$/u.test(strings[1]!) && /^\d{5} [\p{L}][\p{L} '’\-]+$/u.test(strings[2]!)) mk([...chain], strings, "issuer-header");
      if (!reg && strings.every(value => /^(?:SIREN|SIRET|TVA|VAT|R\.?C\.?S\.?|SARL au capital|SAS au capital)\b/i.test(value)))
        mk([...chain], strings, "registered-issuer");
      if (bank(strings) && maximalBankRun(chain)) mk([...chain], strings, "payment", { bank: true });
      if (n === 1) {
        if (boundedContact(strings[0]!)) mk([...chain], strings, "contact");
        if (payment(strings[0]!)) mk([...chain], strings, "payment");
        if (/^(?:facture (?!a *:)|date facture *:|date *:|commande *:|reference client *:|bon de livraison *:)/i.test(strings[0]!)) mk([...chain], strings, "frame");
        if (/^site +de +production *:/i.test(strings[0]!)) mk([...chain], strings, "payment");
      }
    }
  }
  // Whole same-baseline split-parent fields retain every atom.
  for (const line of lines.filter((_, i) => i < tableFirst || i >= tableEnd)) if (line.atoms.length > 1) {
    const s = joins(line.items);
    if (s && bank([s]) && maximalBankRun(line.atoms)) mk(line.atoms, [s], "payment", { bank: true });
    if (s && boundedContact(s)) mk(line.atoms, [s], "contact");
    if (s && payment(s)) mk(line.atoms, [s], "payment");
  }
  const solutions: V3Group[][] = []; let visits = 0;
  const solve = (used: Set<string>, picked: V3Group[]) => {
    if (++visits > 100_000) throw new Error("v3_search_bound");
    if (solutions.length >= 2) return;
    const next = remaining.find(a => !used.has(a.atomId));
    if (!next) { solutions.push(picked); return; }
    const choices = candidates.filter(c => c.atomIds.includes(next.atomId) && c.atomIds.every(id => !used.has(id)));
    // Unknowns cannot replace a recognized complete field to manufacture ambiguity.
    if (!candidates.some(c => c.atomIds.includes(next.atomId))) choices.push({ id: "", kind: "unknown", atomIds: [next.atomId], baselineIds: [next.baselineId], text: [next.text], bank: false });
    for (const choice of choices) solve(new Set([...used, ...choice.atomIds]), [...picked, choice]);
  };
  solve(new Set(), []);
  if (solutions.length !== 1) return null;
  const tableAtoms = lines.slice(tableFirst, tableEnd).flatMap(l => l.atoms);
  const groups = [...solutions[0]!, { id: "", kind: "table" as const, atomIds: tableAtoms.map(a => a.atomId), baselineIds: lines.slice(tableFirst, tableEnd).map(l => l.id), text: [], bank: false }];
  groups.sort((a, b) => positions.get(a.baselineIds[0]!)! - positions.get(b.baselineIds[0]!)! || remaining.findIndex(x => x.atomId === a.atomIds[0]) - remaining.findIndex(x => x.atomId === b.atomIds[0]));
  return groups.map((g, i) => ({ ...g, id: `group${i}` }));
}
export function buildNativeSourceV3Registry(catalog: NativePartyCatalog, identity: AssessmentIdentity): NativeSourceV3Registry | null {
  try {
    if (!assessmentIdentitySchema.safeParse(identity).success) return null;
    const lines = project(catalog); if (!lines) return null;
    const solutions = tableCandidates(lines, catalog.nativeLayout.viewport.width);
    if (solutions.length !== 1) return null;
    const solution = solutions[0]!;
    // Preserve the original catalog flags. Only the certified reference/body
    // pair can explain any cross-baseline overlap in any original fragment.
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i]!, b = lines[j]!;
      if (a.atoms.some(x => b.atoms.some(y => intersects(x.bounds, y.bounds)))
        && !solution.overlaps.some(([x, y]) => x === a.id && y === b.id)) return null;
    }
    const groups = fields(lines, solution.first, solution.end, identity); if (!groups) return null;
    const result = { version: 3 as const, catalogHash: catalog.catalogHash, groups, table: solution.table, overlaps: solution.overlaps };
    const raw = JSON.stringify(result);
    if (Buffer.byteLength(raw) > 300_000 || groups.length > 2000 || groups.flatMap(g => g.atomIds).length > 2000) return null;
    return { ...result, registryHash: createHash("sha256").update(raw).digest("hex") };
  } catch { return null; }
}

/** No money, quantity or evidence is rewritten. This returns only the IDs whose
 * complete observed amount cells have the independently judged source role. */
export function verifyNativeSourceV3(catalog: NativePartyCatalog, registry: NativeSourceV3Registry,
  raw: unknown, invoice: ExtractedInvoice, identity: AssessmentIdentity): string[] | null {
  const parsed = nativeSourceV3ResponseSchema.safeParse(raw);
  const rebuilt = buildNativeSourceV3Registry(catalog, identity);
  if (!parsed.success || !rebuilt || !isDeepStrictEqual(rebuilt, registry)) return null;
  const observation = parsed.data;
  if (!observation.complete || observation.issues.length || observation.conflicts.length || invoice.issues.length || invoice.charges.length
    || invoice.kind !== "purchase_invoice" || invoice.pages.length !== 1 || invoice.pages[0] !== catalog.page || invoice.lines.length !== registry.table.rows.length
    || !invoice.number || !invoice.date || !invoice.seller.name || !invoice.buyer.name || sourceRoleConflicts(invoice, identity).length
    || invoice.visualPartyReviewRequested || invoice.nativePartyObservation
    || observation.buyer !== "supported" || observation.frame !== "supported" || observation.issuerLink !== "supported"
    || !["none", "nontext_decoration", "issuer_mark_only"].includes(observation.image)
    || observation.groups.length !== registry.groups.length || observation.rows.length !== registry.table.rows.length) return null;
  if (observation.groups.some((g, i) => g.id !== registry.groups[i]!.id || g.role !== registry.groups[i]!.kind || g.role === "unknown")) return null;
  const banks = registry.groups.filter(g => g.bank);
  if (observation.banks.length !== banks.length || observation.banks.some((b, i) => b.id !== banks[i]!.id || b.role !== "bank_institution_only")) return null;
  if (observation.rows.some((r, i) => r.id !== registry.table.rows[i]!.id || r.billedRole !== "product"
    || r.amountRole !== (registry.table.family === "A" ? "extended_net_before_tax" : "explicit_ht")
    || r.continuations.length !== registry.table.rows[i]!.continuationCount || r.continuations.some(c => c !== "same_billed_row"))) return null;
  const buyer = invoice.buyer.name.value;
  if (!matchesBuyerName(buyer, ["Le Petit Saint Thomas"]) || !matchesBuyerName(buyer, identity.buyerNames)) return null;
  const buyers = registry.groups.filter(g => g.kind === "buyer"), issuers = registry.groups.filter(g => g.kind === "registered-issuer"), headers = registry.groups.filter(g => g.kind === "issuer-header");
  const matches = identity.buyerPostalIdentities?.filter(record => matchesBuyerName(buyer, record.buyerNames)) ?? [];
  const exact = matches.filter(record => record.buyerNames.some(n => equal(n, buyer)));
  const records = exact.length ? exact : matches.filter(record => buyers.length === 1 && wholeBuyerFields(buyers[0]!.text, record, false, buyer) !== null);
  if (records.length !== 1 || buyers.length !== 1 || issuers.length !== 1 || headers.length !== 1) return null;
  const record = records[0]!, ids = wholeBuyerFields(buyers[0]!.text, record, false, buyer);
  if (!ids || !buyerLegalFieldsAgree(ids, record) || invoice.buyer.taxId && !ids.some(id => id.value === invoice.buyer.taxId!.value.replaceAll(" ", ""))) return null;
  const issuer = issuers[0]!.registered;
  if (issuer) {
    if (![issuer.name, issuer.legalName].some(n => equal(n, invoice.seller.name!.value))
      || !headerAddress(headers[0]!.text) || !equal(headerAddress(headers[0]!.text)![0], issuer.street) || !equal(headerAddress(headers[0]!.text)![1], issuer.locality)
      || invoice.seller.taxId && invoice.seller.taxId.value !== issuer.vat
      || observation.image === "issuer_mark_only" && observation.imageIssuerLink !== "supported") return null;
  } else {
    const atoms = project(catalog)!.flatMap(line => line.atoms);
    if (observation.image === "issuer_mark_only" || !issuerSupported(atoms.filter(a => headers[0]!.atomIds.includes(a.atomId)),
      atoms.filter(a => issuers[0]!.atomIds.includes(a.atomId)), invoice, record)) return null;
  }
  const frames = registry.groups.filter(g => g.kind === "frame").flatMap(g => g.text);
  if (!frames.length || frames.some(value => !metadata(value, invoice)) || !invoiceFramesAgree(frames.join("\n"), invoice.number.value, true, invoice.date.value)
    || !invoiceFramesAgree(catalog.nativeText, invoice.number.value, false, invoice.date.value)) return null;
  for (const group of registry.groups) {
    if (group.kind === "contact" && (group.text.length !== 1 || !boundedContact(group.text[0]!)
      || !configuredContact(group.text[0]!, record) && (matchesBuyerName(group.text[0]!, record.buyerNames)
        || record.buyerNames.some(n => fold(group.text[0]!).includes(fold(n))) || fold(group.text[0]!).includes(fold(invoice.seller.name.value))))) return null;
    if (group.kind === "payment" && group.text.some(s => /^site +de +production *:/i.test(s)) && !productionSiteField(group.text.join(" "), invoice, record)) return null;
  }
  const used = new Set<string>(); const amounts: string[] = [];
  for (const row of registry.table.rows) {
    const ownRate = decimal(row.rate, 6, "rate")!, ownAmount = decimal(row.amount, 2, "money")!, ownQ = row.scalar === null ? null : decimal(row.scalar, 6, "scalar")!;
    const matches = invoice.lines.filter(line => {
      if (line.kind !== "product" || line.issues.length || line.discounts.length || !line.unitPrice || !line.netAmount || !line.unitPriceColumn
        || text(line.description.value) !== row.description || (line.supplierReference ? text(line.supplierReference.value, 40) : "") !== row.reference) return false;
      const rate = decimal(line.unitPrice.value, 6, "rate"), amount = decimal(line.netAmount.value, 2, "money"), q = line.quantity ? decimal(line.quantity.value, 6, "scalar") : null;
      if (!rate || !amount || !sameDecimal(rate, ownRate) || !sameDecimal(amount, ownAmount) || ownQ && (!q || !sameDecimal(q, ownQ)) || !ownQ && q) return false;
      if (!equal(line.unitPriceColumn.value, registry.table.header.columns[registry.table.family === "A" ? 4 : 3]!.heading)) return false;
      if (ownRate.suffix && !line.unitPrice.evidence.some(e => e.text.includes(row.rate))) return false;
      return [line.description, line.unitPrice, line.netAmount, ...(line.quantity ? [line.quantity] : []), ...(line.supplierReference ? [line.supplierReference] : [])]
        .every(field => field.evidence.length > 0 && field.evidence.every(e => e.page === catalog.page));
    });
    if (matches.length !== 1 || used.has(matches[0]!.id) || ownQ && !close(cents(product(ownQ, ownRate)), cents(ownAmount))) return null;
    used.add(matches[0]!.id); amounts.push(matches[0]!.id);
  }
  let bases = 0n, taxes = 0n;
  for (const tax of registry.table.taxes) {
    const base = decimal(tax.base, 2, "money")!, percent = decimal(tax.rate, 4, "percent")!, amount = decimal(tax.tax, 2, "money")!;
    const sum = registry.table.rows.filter(r => r.code === tax.code).reduce((s, r) => s + cents(decimal(r.amount, 2, "money")!), 0n);
    const computed = product(base, percent); computed.scale += 2;
    if (!close(sum, cents(base)) || !close(cents(computed), cents(amount))) return null;
    bases += cents(base); taxes += cents(amount);
  }
  const totals = registry.table.totals.map(s => cents(decimal(s, 2, "money")!));
  if (!close(bases, totals[0]!) || !close(taxes, totals[1]!) || !close(totals[0]! + totals[1]!, totals[2]!)) return null;
  for (const [i, field] of [invoice.totals.net, invoice.totals.tax, invoice.totals.gross].entries()) {
    const value = field && decimal(field.value, 2, "money"); if (!value || cents(value) !== totals[i]) return null;
  }
  return amounts;
}
