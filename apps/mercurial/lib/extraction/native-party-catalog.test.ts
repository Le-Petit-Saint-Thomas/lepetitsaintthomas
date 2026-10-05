import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { layoutText, readPdf, type PdfPage } from "./pdf";
import { buildNativePartyCatalog, verifyNativePartyCatalog } from "./native-party-catalog";
import { canInspectNativePartyCatalog } from "./native-party-billing";
import { extractedInvoiceSchema } from "../contracts";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import type { NativeLayout } from "./native-source";

const hash = "a".repeat(64);
const item = (index: number, str: string, x: number, y: number, width = Math.max(2, str.length * 5)) => ({
  id: `${hash}:1:${index}`, index, str, transform: [10, 0, 0, 10, x, y] as [number, number, number, number, number, number],
  width, height: 10, dir: "ltr" as const, hasEOL: false, fontName: "F1",
});

function fixture(): PdfPage {
  const items = [
    item(0, "FOURNISSEUR TEST", 40, 760, 110), item(1, "Facturé à :", 330, 760, 60),
    item(2, "12 rue des Sources", 40, 746, 105), item(3, "Restaurant Démonstration", 330, 746, 145),
    item(4, " ", 480, 746, 2), item(5, "À l'attention", 330, 732, 59), item(6, " de Mme Martin", 390, 732, 73),
    item(7, "8 rue des Oliviers", 330, 718, 108), item(8, "75001 Paris", 330, 704, 65),
    item(9, "Mme Durand", 330, 690, 60), item(10, "Facture F-42 du 18 septembre 2026", 40, 670, 220),
    item(11, "Désignation", 40, 600, 75), item(12, "Farine 2 kg 15,00 €", 40, 584, 150),
    item(13, "Livraison :", 330, 500, 62), item(14, "Bistro des Fleurs", 330, 486, 110),
    item(15, "FOURNISSEUR TEST", 40, 120, 110), item(16, "12 rue des Sources", 40, 106, 105),
    item(17, "SIRET : 123 456 789 00012", 40, 92, 180),
  ];
  const nativeLayout: NativeLayout = { version: 1, sourceHash: hash, page: 1, viewBox: [0, 0, 600, 800], rotation: 0,
    viewport: { width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] }, hasRaster: false,
    fonts: [{ name: "F1", ascent: 0.9, descent: -0.2, vertical: false }], items };
  return { page: 1, image: null, text: layoutText(items.map(value => ({ str: value.str, x: value.transform[4],
    y: value.transform[5], width: value.width, height: value.height }))), nativeLayout };
}

function userUnitPdf(stream: string): Buffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /UserUnit 2 /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const startxref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

describe("native party catalog", () => {
  it("gives reconnecting baseline fragments unique stable row IDs without changing membership", () => {
    const page = fixture();
    page.nativeLayout!.items = [item(0, "Left", 40, 700, 30), item(1, "Right", 120, 700, 30),
      item(2, "Bridge", 40, 686, 110)];
    page.text = layoutText(page.nativeLayout!.items.map(value => ({ str: value.str, x: value.transform[4],
      y: value.transform[5], width: value.width, height: value.height })));
    const catalog = buildNativePartyCatalog(page, hash)!;
    expect(catalog.regions).toHaveLength(1);
    const rows = catalog.regions[0]!.rows;
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
    expect(rows.flatMap(row => row.itemIds).sort()).toEqual(page.nativeLayout!.items.map(value => value.id).sort());
    const permuted = { ...page, nativeLayout: { ...page.nativeLayout!, items: [...page.nativeLayout!.items].reverse() } };
    expect(buildNativePartyCatalog(permuted, hash)).toEqual(catalog);
  });

  it("keeps a coherent residual counter across viewport scaling and rejects a distant pair", () => {
    const counterPage = (secondX: number, scale: number): PdfPage => {
      const page = fixture();
      page.nativeLayout!.items = [item(0, "Anchor", 40, 700, 45),
        { ...item(1, "Page", 40, 30, 24), transform: [10, 0, 2.5, 10, 40, 30] },
        { ...item(2, "1/1", secondX, 30, 15), transform: [10, 0, 2.5, 10, secondX, 30] }];
      page.nativeLayout!.viewport = { width: 600 * scale, height: 800 * scale,
        transform: [scale, 0, 0, -scale, 0, 800 * scale] };
      page.text = layoutText(page.nativeLayout!.items.map(value => ({ str: value.str, x: value.transform[4],
        y: value.transform[5], width: value.width, height: value.height })));
      return page;
    };
    const ordinary = buildNativePartyCatalog(counterPage(75, 1), hash)!;
    const scaled = buildNativePartyCatalog(counterPage(75, 2), hash)!;
    const distant = buildNativePartyCatalog(counterPage(450, 2), hash)!;
    expect(ordinary.regions).toHaveLength(1);
    expect(ordinary.residualItemIds).toEqual(scaled.residualItemIds);
    expect(ordinary.residualItemIds).toHaveLength(2);
    expect(canInspectNativePartyCatalog(ordinary)).toBe(true);
    expect(canInspectNativePartyCatalog(scaled)).toBe(true);
    expect(canInspectNativePartyCatalog(distant)).toBe(false);
  });
  it("survives schema persistence without weakening exact rebuilt source membership", () => {
    const catalog = buildNativePartyCatalog(fixture(), hash)!;
    const parsed = extractedInvoiceSchema.parse(syntheticInvoice({ nativePartySource: catalog })).nativePartySource!;
    expect(verifyNativePartyCatalog(parsed)).toBe(true);
    const changed = structuredClone(parsed);
    changed.regions[0]!.rows[0]!.text += " changed";
    expect(verifyNativePartyCatalog(changed)).toBe(false);
    expect(canInspectNativePartyCatalog(changed)).toBe(false);
  });

  it("does not treat a nonhorizontal residual Page 1/1 as a coherent counter", () => {
    const page = fixture();
    page.nativeLayout!.items[4]!.str = "Page 1/1";
    page.nativeLayout!.items[4]!.dir = "rtl";
    page.text = layoutText(page.nativeLayout!.items.map(value => ({ str: value.str, x: value.transform[4],
      y: value.transform[5], width: value.width, height: value.height })));
    const catalog = buildNativePartyCatalog(page, hash)!;
    expect(catalog.residualItemIds).toContain(page.nativeLayout!.items[4]!.id);
    expect(canInspectNativePartyCatalog(catalog)).toBe(false);
  });
  it("keeps whole buyer and legal-footer components, with complete shared baselines and blank inventory", () => {
    const page = fixture();
    const catalog = buildNativePartyCatalog(page, hash)!;
    expect(verifyNativePartyCatalog(catalog)).toBe(true);
    const buyer = catalog.regions.find(region => region.rows.some(row => row.text.includes("Restaurant Démonstration")))!;
    expect(buyer.rows.map(row => row.text)).toEqual(["Facturé à :", "Restaurant Démonstration", "À l'attention de Mme Martin",
      "8 rue des Oliviers", "75001 Paris", "Mme Durand"]);
    expect(buyer.positiveGeometry).toBe(true);
    const footer = catalog.regions.find(region => region.rows.some(row => row.text.includes("SIRET")))!;
    expect(footer.rows.map(row => row.text)).toEqual(["FOURNISSEUR TEST", "12 rue des Sources", "SIRET : 123 456 789 00012"]);
    expect(catalog.regions.find(region => region.rows.some(row => row.text.includes("FOURNISSEUR TEST")))?.id).not.toBe(buyer.id);
    expect(catalog.residualItemIds).toContain(`${hash}:1:4`);
    const owned = catalog.regions.flatMap(region => region.rows.flatMap(row => row.itemIds));
    expect([...owned, ...catalog.residualItemIds].sort()).toEqual(page.nativeLayout!.items.map(value => value.id).sort());
    expect(catalog.baselineRows.find(row => row.itemIds.includes(`${hash}:1:0`))?.fragments.map(fragment => fragment.regionId))
      .toEqual(expect.arrayContaining([buyer.id, catalog.regions[0]!.id]));
    const permuted = { ...page, nativeLayout: { ...page.nativeLayout!, items: [...page.nativeLayout!.items].reverse() } };
    expect(buildNativePartyCatalog(permuted, hash)).toEqual(catalog);
  });

  it("keeps an inline personal suffix inside the same indivisible recipient region", () => {
    const page = fixture();
    page.nativeLayout!.items[3]!.str += " et Mme Petit";
    page.text = layoutText(page.nativeLayout!.items.map(value => ({ str: value.str, x: value.transform[4],
      y: value.transform[5], width: value.width, height: value.height })));
    const catalog = buildNativePartyCatalog(page, hash)!;
    expect(catalog.regions.some(region => region.rows.some(row => row.text.includes("et Mme Petit")))).toBe(true);
  });

  it("retains a sheared page counter as residual while keeping horizontal party components", () => {
    const page = fixture();
    page.nativeLayout!.items.push({ ...item(18, "Page 1", 510, 40, 38), transform: [10, 0, 2, 10, 510, 40] });
    page.text = layoutText(page.nativeLayout!.items.map(value => ({ str: value.str, x: value.transform[4],
      y: value.transform[5], width: value.width, height: value.height })));
    const catalog = buildNativePartyCatalog(page, hash)!;
    expect(catalog.residualItemIds).toContain(`${hash}:1:18`);
    expect(catalog.nativeLayout.items.find(value => value.index === 18)?.str).toBe("Page 1");
    expect(catalog.regions.some(region => region.rows.some(row => row.text.includes("Restaurant Démonstration")))).toBe(true);
    expect(catalog.regions.some(region => region.rows.some(row => row.text.includes("SIRET")))).toBe(true);
    expect(verifyNativePartyCatalog(catalog)).toBe(true);
  });

  it("marks overlapping ink rows as unsuitable for positive identity geometry", () => {
    const page = fixture();
    page.nativeLayout!.items.push(item(18, "Duplicate name", 330, 745, 90));
    page.text = layoutText(page.nativeLayout!.items.map(value => ({ str: value.str, x: value.transform[4],
      y: value.transform[5], width: value.width, height: value.height })));
    const catalog = buildNativePartyCatalog(page, hash)!;
    expect(catalog.regions.find(region => region.rows.some(row => row.text.includes("Restaurant Démonstration")))?.positiveGeometry)
      .toBe(false);
    expect(verifyNativePartyCatalog(catalog)).toBe(true);
  });

  it("keeps an ambiguous same-baseline closure entirely in residual inventory", () => {
    const page = fixture();
    page.nativeLayout!.items.push(item(18, "Overprint", 335, 746, 70));
    page.text = layoutText(page.nativeLayout!.items.map(value => ({ str: value.str, x: value.transform[4],
      y: value.transform[5], width: value.width, height: value.height })));
    const catalog = buildNativePartyCatalog(page, hash)!;
    expect(catalog.residualItemIds).toEqual(expect.arrayContaining([
      `${hash}:1:2`, `${hash}:1:3`, `${hash}:1:4`, `${hash}:1:18`,
    ]));
    expect(verifyNativePartyCatalog(catalog)).toBe(true);
  });

  it("rejects foreign identity, lost membership, invalid source, bad geometry and limits", () => {
    const page = fixture();
    const catalog = buildNativePartyCatalog(page, hash)!;
    expect(buildNativePartyCatalog(page, "b".repeat(64))).toBeNull();
    expect(buildNativePartyCatalog({ ...page, page: 2 }, hash)).toBeNull();
    expect(verifyNativePartyCatalog({ ...catalog, sourceHash: "b".repeat(64) })).toBe(false);
    expect(verifyNativePartyCatalog({ ...catalog, regions: catalog.regions.slice(1) })).toBe(false);
    expect(verifyNativePartyCatalog({ ...catalog, nativeLayout: { ...catalog.nativeLayout,
      items: catalog.nativeLayout.items.filter(value => value.index !== 4) } })).toBe(false);
    expect(verifyNativePartyCatalog({ ...catalog, catalogHash: "0".repeat(64) })).toBe(false);
    expect(buildNativePartyCatalog({ ...page, nativeLayout: { ...page.nativeLayout!,
      items: page.nativeLayout!.items.map(value => value.index === 3 ? { ...value, str: "\ud800" } : value) } }, hash)).toBeNull();
    expect(buildNativePartyCatalog({ ...page, nativeLayout: { ...page.nativeLayout!,
      items: page.nativeLayout!.items.map(value => value.index === 3 ? { ...value, width: Number.NaN } : value) } }, hash)).toBeNull();
    expect(buildNativePartyCatalog({ ...page, nativeLayout: { ...page.nativeLayout!,
      items: Array.from({ length: 2001 }, (_, index) => item(index, "x", 40, 760 - index)) } }, hash)).toBeNull();
  });

  it("uses geometry emitted by the real reader for a synthetic PDF", async () => {
    const bytes = syntheticPdf(["Facturé à : Restaurant Démonstration", "8 rue des Oliviers", "75001 Paris", "SIRET : 123 456 789 00012"]);
    const sourceHash = createHash("sha256").update(bytes).digest("hex");
    const [page] = await readPdf(bytes);
    const catalog = buildNativePartyCatalog(page!, sourceHash);
    expect(catalog).not.toBeNull();
    expect(verifyNativePartyCatalog(catalog!)).toBe(true);
    expect(catalog!.regions.flatMap(region => region.rows.map(row => row.text)).join("\n")).toContain("Restaurant Démonstration");
  });

  it("keeps adjacent recipient lines indivisible on a real UserUnit 2 PDF", async () => {
    const bytes = userUnitPdf([
      "BT /F1 10 Tf 40 300 Td (Restaurant Test) Tj ET",
      "BT /F1 10 Tf 40 286 Td (Mme Durand) Tj ET",
      "BT /F1 10 Tf 40 272 Td (8 rue Exemple) Tj ET",
      "BT /F1 10 Tf 40 258 Td (75001 Paris) Tj ET",
    ].join("\n"));
    const sourceHash = createHash("sha256").update(bytes).digest("hex");
    const [page] = await readPdf(bytes);
    expect(page!.nativeLayout?.viewport.transform[0]).toBe(2);
    const catalog = buildNativePartyCatalog(page!, sourceHash)!;
    expect(catalog.regions).toHaveLength(1);
    expect(catalog.regions[0]!.rows.map(row => row.text)).toEqual([
      "Restaurant Test", "Mme Durand", "8 rue Exemple", "75001 Paris",
    ]);
    expect(catalog.regions[0]!.positiveGeometry).toBe(true);
    expect(catalog.regions[0]!.bounds.x1 - catalog.regions[0]!.bounds.x0)
      .toBeGreaterThan(page!.nativeLayout!.items[0]!.width * 1.9);
  });

  it("does not promote horizontally overprinted runs on a real UserUnit 2 PDF", async () => {
    const bytes = userUnitPdf([
      "BT /F1 10 Tf 40 300 Td (Restaurant Test) Tj ET",
      "BT /F1 10 Tf 80 300 Td (Mme Durand) Tj ET",
    ].join("\n"));
    const sourceHash = createHash("sha256").update(bytes).digest("hex");
    const [page] = await readPdf(bytes);
    expect(page!.nativeLayout?.items).toHaveLength(2);
    const catalog = buildNativePartyCatalog(page!, sourceHash)!;
    expect(catalog.residualItemIds).toHaveLength(2);
    expect(catalog.regions).toHaveLength(0);
    expect(verifyNativePartyCatalog(catalog)).toBe(true);
  });
});
