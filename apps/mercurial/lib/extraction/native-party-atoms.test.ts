import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import * as contracts from "../contracts";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { nativePartyPdf, type NativePartyPdfOptions } from "../testing/native-party-pdf";
import { buildNativePartyCatalog, verifyNativePartyCatalog } from "./native-party-catalog";
import { canInspectNativePartyCatalog } from "./native-party-billing";
import { layoutText, readPdf, type PdfPage } from "./pdf";
import type { NativePartyCatalog } from "./native-source";

const hash = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");
let page: PdfPage;
let catalog: NativePartyCatalog;
async function readFixture(options?: NativePartyPdfOptions) {
  const bytes = nativePartyPdf(options);
  const [source] = await readPdf(bytes);
  const sourceCatalog = buildNativePartyCatalog(source!, hash(bytes));
  expect(sourceCatalog).not.toBeNull();
  return { page: source!, catalog: sourceCatalog! };
}
beforeAll(async () => { ({ page, catalog } = await readFixture()); });
const project = async (source: NativePartyCatalog = catalog) => (await import("./native-party-atoms")).nativePartyAtoms(source);

// Catches a malformed fixture or fake catalog: all representation tests start with reader output.
it("reads a valid synthetic PDF with fused frame/seller/header rows and separate complete buyer/footer", () => {
  expect(verifyNativePartyCatalog(catalog)).toBe(true);
  expect(canInspectNativePartyCatalog(catalog)).toBe(true);
  const fused = catalog.regions.find(region => region.rows.some(row => row.text === "Facture SYN-2026-001"))!;
  expect(fused.rows.map(row => row.text)).toEqual(expect.arrayContaining([
    "Facture SYN-2026-001", "Date facture : 01/09/2026", "FOURNISSEUR SYNTHETIQUE DES CHAMPS", "Designation", "Quantite",
  ]));
  const buyer = catalog.regions.find(region => region.rows.some(row => row.text === "Restaurant Exemple"))!;
  expect(buyer.id).not.toBe(fused.id);
  expect(buyer.rows.map(row => row.text)).toEqual(["Facture a :", "Restaurant Exemple", "9 rue des Jardins", "75001 Paris"]);
  const footer = catalog.regions.find(region => region.rows.some(row => row.text.includes("SIRET :")))!;
  expect(footer.id).not.toBe(fused.id);
  expect(footer.rows.map(row => row.text)).toEqual([
    "SARL au capital de 10 000 EUR ; R.C.S. Paris 123 456 789 ; SIRET : 123 456 789 00012",
    "TVA : FR00123456789 ; APE : 4639B", "Paiement : virement ; Echeance : 30/09/2026",
    "Penalites de retard : 3 % ; Indemnite forfaitaire de recouvrement : 40 EUR",
  ]);
});

describe("immutable native party atoms", () => {
  // Catches snippet projection, item loss/double ownership, guessed baseline links and source mutation.
  it("projects every existing whole row once with exact parent and baseline provenance", async () => {
    const before = JSON.stringify(catalog);
    const atoms = (await project())!;
    expect(atoms).not.toBeNull();
    expect(atoms.map(atom => atom.atomId)).toEqual(catalog.regions.flatMap(region => region.rows.map(row => row.id)));
    for (const region of catalog.regions) for (const row of region.rows) {
      const atom = atoms.find(value => value.atomId === row.id)!;
      const baseline = catalog.baselineRows.find(value => value.fragments.some(fragment =>
        fragment.regionId === region.id && JSON.stringify(fragment.itemIds) === JSON.stringify(row.itemIds)))!;
      expect(atom).toEqual({ atomId: row.id, parentRegionId: region.id, baselineId: baseline.id,
        text: row.text, itemIds: row.itemIds, bounds: row.bounds });
      expect(baseline.fragments).toContainEqual({ regionId: atom.parentRegionId, text: atom.text,
        itemIds: atom.itemIds, bounds: atom.bounds });
    }
    const owned = atoms.flatMap(atom => atom.itemIds);
    expect(new Set(owned).size).toBe(owned.length);
    expect([...owned, ...catalog.residualItemIds].sort()).toEqual(page.nativeLayout!.items.map(item => item.id).sort());
    const fused = atoms.filter(atom => atom.parentRegionId === atoms.find(atom => atom.text === "Facture SYN-2026-001")!.parentRegionId);
    const headers = fused.filter(atom => ["Designation", "Quantite"].includes(atom.text));
    expect(headers).toHaveLength(2);
    expect(headers[0]!.atomId).not.toBe(headers[1]!.atomId);
    expect(headers[0]!.baselineId).toBe(headers[1]!.baselineId);
    expect(JSON.stringify(catalog)).toBe(before);
    atoms[0]!.itemIds.push("invented-item");
    atoms[0]!.bounds.x0 = -1;
    expect(JSON.stringify(catalog)).toBe(before);
  });

  // Catches ID parsing/order dependence and schemas that alter provenance after persistence.
  it("reconstructs the same atom view after canonical permutation and private JSON/schema round-trip", async () => {
    const shuffled = { ...page, nativeLayout: { ...page.nativeLayout!,
      items: [...page.nativeLayout!.items].reverse(), fonts: [...page.nativeLayout!.fonts].reverse() } };
    const rebuilt = buildNativePartyCatalog(shuffled, catalog.sourceHash)!;
    expect(rebuilt).toEqual(catalog);
    const persisted = contracts.extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(
      syntheticInvoice({ nativePartySource: catalog })))).nativePartySource!;
    expect(await project(rebuilt)).toEqual(await project(persisted));
    expect(persisted.catalogHash).toBe(catalog.catalogHash);
  });

  const mutations: Array<[string, (value: NativePartyCatalog) => void]> = [
    ["row text", value => { value.regions[0]!.rows[0]!.text += " omitted suffix"; }],
    ["ordered glyph membership", value => { value.regions[0]!.rows[0]!.itemIds = value.regions[1]!.rows[0]!.itemIds; }],
    ["row bounds", value => { value.regions[0]!.rows[0]!.bounds.x1 += 1; }],
    ["nonpositive parent bounds", value => { value.regions[0]!.bounds.x1 = value.regions[0]!.bounds.x0; }],
    ["parent link", value => { value.baselineRows[0]!.fragments[0]!.regionId = "invented-parent"; }],
    ["baseline ID", value => { value.baselineRows[0]!.id = "invented-baseline"; }],
    ["baseline fragment text", value => { value.baselineRows[0]!.fragments[0]!.text += " changed"; }],
    ["baseline fragment bounds", value => { value.baselineRows[0]!.fragments[0]!.bounds.y0 += 1; }],
    ["missing baseline", value => { value.baselineRows.shift(); }],
    ["duplicate atom ID", value => { value.regions[0]!.rows[1]!.id = value.regions[0]!.rows[0]!.id; }],
    ["duplicate baseline link", value => { value.baselineRows.push(structuredClone(value.baselineRows[0]!)); }],
    ["catalog hash", value => { value.catalogHash = "0".repeat(64); }],
  ];
  it.each(mutations)("rejects altered %s rather than repairing its catalog", async (_name, mutate) => {
    const changed = structuredClone(catalog);
    mutate(changed);
    expect(await project(changed)).toBeNull();
  });

  // Catches promoting overlapping ink or a manually repaired positiveGeometry flag.
  it("rejects canonical ambiguous geometry and a manually repaired copy", async () => {
    const { catalog: ambiguous } = await readFixture({ additions: [{ text: "Mme Exemple", x: 365, y: 775 }] });
    expect(verifyNativePartyCatalog(ambiguous)).toBe(true);
    expect(ambiguous.regions.some(region => !region.positiveGeometry)).toBe(true);
    expect(await project(ambiguous)).toBeNull();
    const repaired = structuredClone(ambiguous);
    for (const region of repaired.regions) region.positiveGeometry = true;
    const { catalogHash: _old, ...payload } = repaired;
    repaired.catalogHash = hash(JSON.stringify(payload));
    expect(await project(repaired)).toBeNull();
  });

  // Catches dropping unsupported native runs from the source inventory or redefining residual eligibility.
  it("preserves nonblank residual inventory while the existing inspection helper vetoes it", async () => {
    const changed = structuredClone(page);
    const residual = changed.nativeLayout!.items.find(item => item.str === "Page 1/1")!;
    residual.dir = "rtl";
    residual.str = "Unknown competing party";
    changed.text = layoutText(changed.nativeLayout!.items.map(item => ({ str: item.str,
      x: item.transform[4], y: item.transform[5], width: item.width, height: item.height })));
    const source = buildNativePartyCatalog(changed, catalog.sourceHash)!;
    expect(verifyNativePartyCatalog(source)).toBe(true);
    expect(source.residualItemIds).toContain(residual.id);
    const atoms = (await project(source))!;
    expect(atoms).not.toBeNull();
    expect(atoms.flatMap(atom => atom.itemIds)).not.toContain(residual.id);
    expect(source.nativeLayout.items.find(item => item.id === residual.id)?.str).toBe("Unknown competing party");
    expect(canInspectNativePartyCatalog(source)).toBe(false);
  });

  it("prints whole literal replacements, positioned additions, glyph size and body gap into the actual PDF", async () => {
    const result = await readFixture({ replacements: { "Restaurant Exemple": "Restaurant Test (synthetique)" },
      additions: [{ text: "Contact : exemple@test.invalid", x: 40, y: 225 }], glyphSize: 9, bodyGap: 18 });
    expect(result.page.text).toContain("Restaurant Test (synthetique)");
    expect(result.page.text).toContain("Contact : exemple@test.invalid");
    expect(result.page.nativeLayout!.items.find(item => item.str === "Farine exemple")?.transform[5]).toBe(640);
    expect(result.page.nativeLayout!.items.find(item => item.str === "Farine exemple")?.height).toBe(9);
    expect(await project(result.catalog)).not.toBeNull();
  });
});

const selectionMercurial = () => ({ version: 2, assignments: [{ atomId: "atom-b", role: "billing" }], billingRegionId: "parent-b",
  issuerNameAddressAtomIds: ["atom-i"], issuerLegalAtomIds: ["atom-l"], invoiceAnchorAtomIds: ["atom-f"],
  table: { headerBaselineId: "baseline-h", bodyBaselineIds: ["baseline-r"], totalsBaselineIds: [] },
  judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
    imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] });
const selectionV1 = () => ({ assignments: [{ regionId: "parent-b", role: "billing" }], billingRegionId: "parent-b",
  issuerLegalRegionIds: ["parent-l"], invoiceAnchorRegionIds: ["parent-f"], judgments: selectionMercurial().judgments, conflicts: [], issues: [] });
const observation = (version: number, selection: unknown) => ({ version, provenance: "native-anchored-model-role",
  sourceHash: "a".repeat(64), catalogHash: "b".repeat(64), imageHash: "c".repeat(64), requestHash: "d".repeat(64),
  responseHash: "e".repeat(64), model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z",
  documentId: "document-synthetic", invoiceId: "invoice-synthetic", page: 1, complete: true, selection });

describe("versioned native party contracts", () => {
  // Catches silently reinterpreting historical JSON or losing current extraction serialization.
  it("round-trips each strict outer version while preserving v1 serialization and v2 extraction round-trips", () => {
    const legacy = observation(1, selectionV1());
    const modern = observation(2, selectionMercurial());
    for (const value of [legacy, modern]) {
      expect(JSON.stringify(contracts.nativePartyObservationAnySchema.parse(JSON.parse(JSON.stringify(value))))).toBe(JSON.stringify(value));
    }
    expect(JSON.stringify(contracts.nativePartyObservationSchema.parse(legacy))).toBe(JSON.stringify(legacy));
    expect(contracts.nativePartyObservationSchema.safeParse(modern).success).toBe(false);
    expect(contracts.extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(syntheticInvoice({ nativePartyObservation: modern as never })))).nativePartyObservation).toEqual(modern);
    expect(contracts.nativePartyObservationMercurialSchema.safeParse(legacy).success).toBe(false);
    expect(contracts.nativePartySelectionMercurialSchema.safeParse(selectionV1()).success).toBe(false);
  });

  const invalidSelections: Array<[string, () => unknown]> = [
    ["unsupported version", () => ({ ...selectionMercurial(), version: 3 })],
    ["extra source text", () => ({ ...selectionMercurial(), text: "invented" })],
    ["assignment extras", () => ({ ...selectionMercurial(), assignments: [{ atomId: "a", role: "billing", bounds: {} }] })],
    ["duplicate assignments", () => ({ ...selectionMercurial(), assignments: [{ atomId: "a", role: "billing" }, { atomId: "a", role: "unknown" }] })],
    ["over-limit assignments", () => ({ ...selectionMercurial(), assignments: Array.from({ length: 2001 }, (_, i) => ({ atomId: `a${i}`, role: "unknown" })) })],
    ...["issuerNameAddressAtomIds", "issuerLegalAtomIds", "invoiceAnchorAtomIds"].flatMap(key => [
      [`empty ${key}`, () => ({ ...selectionMercurial(), [key]: [] })],
      [`duplicate ${key}`, () => ({ ...selectionMercurial(), [key]: ["a", "a"] })],
      [`over-limit ${key}`, () => ({ ...selectionMercurial(), [key]: Array.from({ length: 2001 }, (_, i) => `a${i}`) })],
    ] as Array<[string, () => unknown]>),
    ["duplicate body baselines", () => ({ ...selectionMercurial(), table: { ...selectionMercurial().table, bodyBaselineIds: ["b", "b"] } })],
    ["duplicate totals baselines", () => ({ ...selectionMercurial(), table: { ...selectionMercurial().table, totalsBaselineIds: ["t", "t"] } })],
    ["over-limit body baselines", () => ({ ...selectionMercurial(), table: { ...selectionMercurial().table, bodyBaselineIds: Array.from({ length: 2001 }, (_, i) => `b${i}`) } })],
    ["empty table body", () => ({ ...selectionMercurial(), table: { ...selectionMercurial().table, bodyBaselineIds: [] } })],
    ["table extras", () => ({ ...selectionMercurial(), table: { ...selectionMercurial().table, text: "hidden" } })],
  ];
  it.each(invalidSelections)("rejects %s in v2 selection", (_name, value) => {
    expect(contracts.nativePartySelectionMercurialSchema.safeParse(value()).success).toBe(false);
  });

  it.each([
    observation(3, selectionMercurial()), observation(1, selectionMercurial()), observation(2, selectionV1()),
    { ...observation(2, selectionMercurial()), secret: "extra" }, { ...observation(2, selectionMercurial()), imageHash: "altered" },
    { ...observation(2, selectionMercurial()), selection: { ...selectionMercurial(), sourceText: "extra" } },
  ])("rejects unsupported, mixed or extra observation fields %#", value => {
    expect(contracts.nativePartyObservationAnySchema.safeParse(value).success).toBe(false);
  });
});
