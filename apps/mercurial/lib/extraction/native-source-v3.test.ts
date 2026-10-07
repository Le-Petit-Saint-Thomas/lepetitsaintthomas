import { expect, test } from "vitest";
import { canInspectNativePartyCatalog } from "./native-party-billing";
import { fixture, identity } from "./native-source-v3.fixture";
test("new preflight retains the genuine negative fragment geometry and joins the complete split reference", async () => {
  const { catalog } = await fixture();
  expect(catalog.regions.some(region => !region.positiveGeometry)).toBe(true);
  expect(canInspectNativePartyCatalog(catalog)).toBe(false);
  const api = await import("./native-source-v3");
  expect(typeof api.buildNativeSourceV3Registry).toBe("function");
  const result = api.buildNativeSourceV3Registry(catalog, identity);
  expect(result?.table.rows).toHaveLength(2);
  expect(result?.table.rows[0]?.reference).toBe("X 1");
  expect(result?.overlaps).toHaveLength(1);
  expect(result?.groups.some(group => group.kind === "unknown")).toBe(false);
});
test.each(["2e0", "-2", "2,000.0", "0"])("source scalar %s cannot enter the own-row proof", async value => {
  const { catalog } = await fixture(["2", value]);
  const api = await import("./native-source-v3");
  expect(api.buildNativeSourceV3Registry(catalog, identity)).toBeNull();
});

import { financial, sourceAnswer } from "./native-source-v3.fixture";
import { buildNativeSourceV3Registry, verifyNativeSourceV3 } from "./native-source-v3";

test("the source relation verifies both original amount cells without manufacturing a unit", async () => {
  const { catalog } = await fixture(); const registry = buildNativeSourceV3Registry(catalog, identity)!;
  const invoice = financial(); const before = structuredClone(invoice);
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), invoice, identity)).toEqual(["line-pack", "line-unknown"]);
  expect(invoice).toEqual(before);
});
test.each(["LE PETIT ST THOMAS CAMILLE EXEMPLE", "SARL LE PETIT SAINT THOMAS"])("V3 retains the owner recipient policy for %s", async buyer => {
  const { catalog } = await fixture(["Facture a : LE PETIT SAINT THOMAS", `Facture a : ${buyer}`]);
  const registry = buildNativeSourceV3Registry(catalog, identity)!;
  expect(registry).not.toBeNull();
  const invoice = financial();
  invoice.buyer.name = { value: buyer, evidence: [{ page: 1, text: `Facture a : ${buyer}` }] };
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), invoice, identity)).toEqual(["line-pack", "line-unknown"]);
  invoice.buyer.name.value = "AUTRE RESTAURANT";
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), invoice, identity)).toBeNull();
});
test.each([
  ["LE PETIT SAINT THOMAS", "LE PETIT ST THOMAS CAMILLE EXEMPLE"],
  ["LE PETIT ST THOMAS CAMILLE EXEMPLE", "LE PETIT ST THOMAS"],
  ["LE PETIT ST THOMAS CAMILLE EXEMPLE", "LE PETIT ST THOMAS ALEX EXEMPLE"],
  ["LE PETIT SAINT THOMAS", "LE PETIT ST THOMAS"],
])("V3 binds the complete printed buyer %s instead of %s", async (actual, observed) => {
  const { catalog } = await fixture(["Facture a : LE PETIT SAINT THOMAS", `Facture a : ${actual}`]);
  const registry = buildNativeSourceV3Registry(catalog, identity)!;
  expect(registry).not.toBeNull();
  const invoice = financial();
  invoice.buyer.name = { value: actual, evidence: [{ page: 1, text: `Facture a : ${actual}` }] };
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), invoice, identity)).toEqual(["line-pack", "line-unknown"]);
  invoice.buyer.name.value = observed;
  const before = structuredClone(invoice);
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), invoice, identity)).toBeNull();
  expect(invoice).toEqual(before);
});
test.each([
  ["own scalar missing", (i: ReturnType<typeof financial>) => { i.lines[1]!.quantity = null; }],
  ["reference prefix only", (i: ReturnType<typeof financial>) => { i.lines[0]!.supplierReference!.value = "X"; }],
  ["selected gross rate", (i: ReturnType<typeof financial>) => { i.lines[0]!.unitPrice!.value = "12"; }],
  ["foreign NET heading", (i: ReturnType<typeof financial>) => { i.lines[0]!.unitPriceColumn!.value = "Prix brut"; }],
  ["opaque invoice issue", (i: ReturnType<typeof financial>) => { i.issues = ["unknown administrative meaning"]; }],
  ["opaque line issue", (i: ReturnType<typeof financial>) => { i.lines[1]!.issues = ["unresolved"]; }],
  ["extra fee", (i: ReturnType<typeof financial>) => { i.charges = [{ ...i.lines[0]!, id: "fee", kind: "fee" }]; }],
  ["discount", (i: ReturnType<typeof financial>) => { i.lines[0]!.discounts = [{ kind: "percent", value: "1", evidence: [{ page: 1, text: "1%" }] }]; }],
  ["other buyer", (i: ReturnType<typeof financial>) => { i.buyer.name!.value = "CFB"; }],
  ["personal buyer", (i: ReturnType<typeof financial>) => { i.buyer.name!.value = "David"; }],
  ["different seller", (i: ReturnType<typeof financial>) => { i.seller.name!.value = "Other Company"; }],
  ["total mismatch", (i: ReturnType<typeof financial>) => { i.totals.net!.value = "33"; }],
] as const)("%s cannot obtain source amount authority", async (_name, change) => {
  const { catalog } = await fixture(); const registry = buildNativeSourceV3Registry(catalog, identity)!; const invoice = financial(); change(invoice);
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), invoice, identity)).toBeNull();
});
test.each([
  ["tax inclusive", (a: ReturnType<typeof sourceAnswer>) => { a.rows[0]!.amountRole = "inclusive_of_tax" as never; }],
  ["person merchandise", (a: ReturnType<typeof sourceAnswer>) => { a.rows[1]!.billedRole = "unknown" as never; }],
  ["foreign continuation", (a: ReturnType<typeof sourceAnswer>) => { a.rows[0]!.continuations = ["other_role" as never]; }],
  ["missing continuation", (a: ReturnType<typeof sourceAnswer>) => { a.rows[0]!.continuations = []; }],
  ["coaddressee", (a: ReturnType<typeof sourceAnswer>) => { a.buyer = "conflict" as never; }],
  ["unrelated issuer", (a: ReturnType<typeof sourceAnswer>) => { a.issuerLink = "unknown" as never; }],
  ["unknown image", (a: ReturnType<typeof sourceAnswer>) => { a.image = "unknown" as never; }],
  ["financial image text", (a: ReturnType<typeof sourceAnswer>) => { a.image = "unrepresented_financial_text" as never; }],
  ["unknown mark", (a: ReturnType<typeof sourceAnswer>) => { a.imageIssuerLink = "unknown" as never; }],
  ["bank beneficiary", (a: ReturnType<typeof sourceAnswer>) => { a.banks[0]!.role = "beneficiary_or_person" as never; }],
  ["duplicate owner", (a: ReturnType<typeof sourceAnswer>) => { a.groups[1] = a.groups[0]!; }],
  ["reordered owner", (a: ReturnType<typeof sourceAnswer>) => { a.groups.reverse(); }],
  ["missing row", (a: ReturnType<typeof sourceAnswer>) => { a.rows.pop(); }],
] as const)("%s withholds even when the independent numbers reconcile", async (_name, change) => {
  const { catalog } = await fixture(); const registry = buildNativeSourceV3Registry(catalog, identity)!; const answer = sourceAnswer(registry); change(answer);
  expect(verifyNativeSourceV3(catalog, registry, answer, financial(), identity)).toBeNull();
});
test.each([
  ["Date limite de reglement : 30/09/2026", "Date limite de reglement : 31/02/2026"],
  ["Banque : Banque Exemple", "Banque : Banque Exemple beneficiaire David"],
  ["BIC : AGRIFRPP", "BIC : AGRIFRPP ; SWIFT : AGRIFRPP"],
  ["BIC : AGRIFRPP", "BIC : AGRIFRPP ; IBAN :"],
  ["Contact : David", "Contact : David et LE PETIT SAINT THOMAS"],
  ["Attention changement de banque pour les virements", "Frais administratifs 10"],
  ["Contact : David", "David 10 20"],
  ["SARL Moulins Exemple, 12 rue des Sources, 75002 Paris, SIREN : 123456789, TVA : FR00123456789", "SARL Moulins Exemple, 12 rue des Sources, 75002 Paris"],
] as [string, string][])("complete source field %s → %s remains unsupported", async (a, b) => {
  const { catalog } = await fixture([a, b]); const registry = buildNativeSourceV3Registry(catalog, identity);
  expect(registry === null || verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), financial(), identity) === null).toBe(true);
});
test.each(["crossing", "wrong-direction", "detached", "interposed", "collision"])("original %s geometry cannot be repaired by the model", async mode => {
  const { catalog } = await fixture(undefined, fields => {
    const ref = fields.find(f => f[0] === "X")!;
    if (mode === "crossing") ref[1] = 135;
    if (mode === "wrong-direction") ref[2] = 675;
    if (mode === "detached") ref[2] = 696;
    if (mode === "interposed") fields.push(["Contact : David", 40, 681]);
    if (mode === "collision") fields.push(["Other", 141, 679]);
  });
  expect(buildNativeSourceV3Registry(catalog, identity)).toBeNull();
});

test("registered issuer retains the frozen recipient-marker veto including a labelled supplier noun", async () => {
  const { catalog } = await fixture(["SARL Moulins Exemple, 12 rue des Sources, 75002 Paris, SIREN : 123456789, TVA : FR00123456789", "SARL Fournisseur Exemple, 12 rue des Sources, 75002 Paris, SIREN : 123456789, TVA : FR00123456789"]);
  const registry = buildNativeSourceV3Registry(catalog, identity)!; const invoice = financial(); invoice.seller.name!.value = "Fournisseur Exemple";
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), invoice, identity)).toBeNull();
});
test("money suffix grammar stays case-sensitive even within a folded total label", async () => {
  const { catalog } = await fixture(["Total HT : 32", "Total HT : 32 eur"]);
  expect(buildNativeSourceV3Registry(catalog, identity)).toBeNull();
});
test("a complete named native header can use the unchanged frozen issuer relation", async () => {
  const { catalog } = await fixture(["SARL Moulins Exemple, 12 rue des Sources, 75002 Paris, SIREN : 123456789, TVA : FR00123456789", "SIREN : 123456789 ; TVA : FR00123456789"], fields => fields.push(["Moulins Exemple", 40, 812]));
  const registry = buildNativeSourceV3Registry(catalog, identity)!;
  expect(registry).not.toBeNull();
  const answer = sourceAnswer(registry); answer.image = "none" as never;
  expect(verifyNativeSourceV3(catalog, registry, answer, financial(), identity)).toEqual(["line-pack", "line-unknown"]);
});

test("retains the frozen strict single-page residual counter exception without changing catalog flags", async () => {
  const { catalog } = await fixture(undefined, undefined, "BT /F1 8 Tf 1 .09 .2 1 700 30 Tm (Page 1 / 1) Tj ET");
  expect(catalog.nativeLayout.items.filter(i => catalog.residualItemIds.includes(i.id) && i.str.trim()).map(i => i.str)).toEqual(["Page 1 / 1"]);
  expect(catalog.regions.some(r => !r.positiveGeometry)).toBe(true);
  expect(buildNativeSourceV3Registry(catalog, identity)).not.toBeNull();
});

test("family B owns explicit HT amounts even when its source and observed scalar are absent", async () => {
  const { catalog } = await fixture(undefined, fields => {
    const next = fields.filter(f => !((f[2] === 712 && f[1] === 740) || f[2] === 700 || ([679, 665].includes(f[2]) && f[1] === 440) || f[0] === "3"));
    for (const f of next) {
      if (f[2] === 712) { if (f[1] === 440) f[0] = "PU HT"; if (f[1] === 540) f[0] = "TVA"; if (f[1] === 640) f[0] = "Montant HT"; f[2] = 700; }
      else if ([679, 665].includes(f[2])) { if (f[1] === 540) f[1] = 440; else if (f[1] === 740) f[1] = 540; }
    }
    fields.splice(0, fields.length, ...next);
  });
  const registry = buildNativeSourceV3Registry(catalog, identity)!; expect(registry).not.toBeNull(); expect(registry.table.family).toBe("B");
  const invoice = financial(); invoice.lines.forEach(l => { l.unitPriceColumn!.value = "PU HT"; }); invoice.lines[1]!.quantity = null;
  const answer = sourceAnswer(registry); answer.rows.forEach(r => { r.amountRole = "explicit_ht" as never; });
  expect(verifyNativeSourceV3(catalog, registry, answer, invoice, identity)).toEqual(["line-pack", "line-unknown"]);
  expect(invoice.lines[1]).toMatchObject({ quantity: null, quantityUnit: null, priceBasis: null });
});
test("two complete mechanical tables are ambiguous even with identical observed numbers", async () => {
  const { catalog } = await fixture(undefined, fields => {
    const table = fields.filter(f => f[2] >= 591 && f[2] <= 712).map(([s, x, y]) => [s, x, y - 200] as [string, number, number]);
    fields.forEach(f => { if (f[2] < 591) f[2] -= 250; }); fields.push(...table);
  });
  expect(buildNativeSourceV3Registry(catalog, identity)).toBeNull();
});
test.each([["10.005", true], ["10.01", false]] as const)("own-row decimal rounding %s is corroboration after role authority", async (rate, supported) => {
  const { catalog } = await fixture(["10", rate]); const registry = buildNativeSourceV3Registry(catalog, identity)!;
  const invoice = financial(); invoice.lines[0]!.unitPrice!.value = rate;
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), invoice, identity) !== null).toBe(supported);
});
test.each(["Prix brut Prix net", "Prix / kg", "prix brut :", "Montant HT TTC"])("inseparable or nonliteral heading %s is unavailable", async heading => {
  const { catalog } = await fixture(["brut", heading]); expect(buildNativeSourceV3Registry(catalog, identity)).toBeNull();
});

test("nameless issuer address may occupy one complete source baseline", async () => {
  const { catalog } = await fixture(undefined, fields => {
    fields.find(f => f[0] === "12 rue des Sources")![0] = "12 rue des Sources 75002 Paris";
    fields.splice(fields.findIndex(f => f[0] === "75002 Paris"), 1);
  });
  const registry = buildNativeSourceV3Registry(catalog, identity);
  expect(registry).not.toBeNull();
  expect(verifyNativeSourceV3(catalog, registry!, sourceAnswer(registry!), financial(), identity)).toEqual(["line-pack", "line-unknown"]);
});
test.each(["Banque Factor", "Banque M David"])("frozen bank identity marker in %s cannot acquire institution authority", async name => {
  const { catalog } = await fixture(["Banque : Banque Exemple", `Banque : ${name}`]);
  const registry = buildNativeSourceV3Registry(catalog, identity);
  expect(!registry || verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), financial(), identity) === null).toBe(true);
});


async function splitParentBankFixture(ys: number[], neighbor?: [string, number, number]) {
  return fixture(undefined, fields => {
    for (let i = fields.length - 1; i >= 0; i--) if (/^(Banque|IBAN|BIC) :/.test(fields[i]![0])) fields.splice(i, 1);
    for (const y of ys) fields.push(["IBAN : FR7630006000011234567890189 ;", 40, y], ["BIC : AGRIFRPP", 500, y]);
    if (neighbor) fields.push(neighbor);
  });
}
test("maximal bank run preserves an isolated complete split-parent pair", async () => {
  const { catalog } = await splitParentBankFixture([485]);
  const bankBaseline = catalog.baselineRows.find(b => b.fragments.some(f => f.text.startsWith("IBAN :")))!;
  expect(new Set(bankBaseline.fragments.map(f => f.regionId)).size).toBe(2);
  const registry = buildNativeSourceV3Registry(catalog, identity)!;
  expect(registry.groups.filter(g => g.bank)).toHaveLength(1);
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), financial(), identity)).toEqual(["line-pack", "line-unknown"]);
});
test("maximal bank run cannot split consecutive shared-parent pairs into favorable groups", async () => {
  const { catalog } = await splitParentBankFixture([485, 473]);
  const bankBaselines = catalog.baselineRows.filter(b => b.fragments.some(f => f.text.startsWith("IBAN :")));
  expect(bankBaselines).toHaveLength(2);
  expect(new Set(bankBaselines[0]!.fragments.map(f => f.regionId)).size).toBe(2);
  expect(bankBaselines[1]!.fragments.map(f => f.regionId)).toEqual(bankBaselines[0]!.fragments.map(f => f.regionId));
  const registry = buildNativeSourceV3Registry(catalog, identity);
  expect(registry && verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), financial(), identity)).toBeNull();
  expect(registry?.groups.some(g => g.bank) ?? false).toBe(false);
});
test.each([
  ["malformed preceding left", ["IBAN :", 40, 497]],
  ["duplicate following right", ["SWIFT : AGRIFRPP", 500, 473]],
] as [string, [string, number, number]][])("maximal bank run rejects the %s shared-parent extension", async (_name, neighbor) => {
  const { catalog } = await splitParentBankFixture([485], neighbor);
  const pair = catalog.baselineRows.find(b => b.fragments.some(f => f.text.startsWith("IBAN :") && f.text.includes("FR76")))!;
  const extension = catalog.baselineRows.find(b => b.fragments.some(f => f.text === neighbor[0]))!;
  expect(extension.fragments.some(f => pair.fragments.some(p => p.regionId === f.regionId))).toBe(true);
  const registry = buildNativeSourceV3Registry(catalog, identity);
  expect(registry?.groups.some(g => g.bank) ?? false).toBe(false);
  expect(registry && verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), financial(), identity)).toBeNull();
});

// Candidate labels grant positions only; the complete source judgment remains separate.
function aLabels(fields: [string, number, number][], gross = "Prix", tax = "T") {
  const brut = fields.findIndex(f => f[0] === "brut");
  fields.splice(brut, 1);
  fields.find(f => f[1] === 440 && f[2] === 712)![0] = gross;
  fields.find(f => f[1] === 740 && f[2] === 712)![0] = tax;
}
test.each([
  ["Prix", "T"], ["Prix", "TVA"], ["Prix brut", "T"], ["Prix brut", "TVA"],
])("complete A headings %s / %s retain independent NET amount authority", async (gross, tax) => {
  const { catalog } = await fixture(undefined, fields => {
    aLabels(fields, gross, tax);
  });
  const registry = buildNativeSourceV3Registry(catalog, identity);
  expect(registry).not.toBeNull();
  if (!registry) return;
  expect(registry.table.family).toBe("A");
  expect(verifyNativeSourceV3(catalog, registry, sourceAnswer(registry), financial(), identity)).toEqual(["line-pack", "line-unknown"]);
});
test.each([
  ["missing explicit NET", (fields: [string, number, number][]) => fields.splice(fields.findIndex(f => f[0] === "net"), 1)],
  ["non-distinct NET", (fields: [string, number, number][]) => { fields.find(f => f[1] === 540 && f[2] === 712)![0] = "Prix"; fields.find(f => f[0] === "net")![0] = "brut"; }],
  ["missing code-linked summary", (fields: [string, number, number][]) => { fields.find(f => f[0] === "A" && f[2] === 633)![0] = "B"; }],
  ["T outside A in summary", (fields: [string, number, number][]) => { fields.find(f => f[0] === "TVA" && f[2] === 647)![0] = "T"; }],
] as const)("A aliases do not recover %s", async (_name, adjust) => {
  const { catalog } = await fixture(undefined, fields => { aLabels(fields); adjust(fields); });
  expect(buildNativeSourceV3Registry(catalog, identity)).toBeNull();
});
test.each(["Prix:", "Pri", "Prix / kg", "Prix TTC"])("complete-only gross alias rejects %s", async label => {
  const { catalog } = await fixture(undefined, fields => { aLabels(fields); fields.find(f => f[1] === 440 && f[2] === 712)![0] = label; });
  expect(buildNativeSourceV3Registry(catalog, identity)).toBeNull();
});
test.each(["T:", "T VA", "Tax", "TV"])("complete-only tax alias rejects %s", async label => {
  const { catalog } = await fixture(undefined, fields => aLabels(fields, "Prix", label));
  expect(buildNativeSourceV3Registry(catalog, identity)).toBeNull();
});
test.each([[695.0625, true], [695.0615, false]] as const)("A alias retains exact header gap at NET y=%s", async (y, available) => {
  const { catalog } = await fixture(undefined, fields => { aLabels(fields); fields.find(f => f[0] === "net")![2] = y; });
  expect(buildNativeSourceV3Registry(catalog, identity) !== null).toBe(available);
});
test.each([["TVA", "PU HT", true], ["Code TVA", "PU HT", true], ["T", "PU HT", false], ["Prix", "PU HT", false], ["TVA", "Prix", false]] as const)("B retains independent heading vocabulary for %s / %s", async (tax, rate, available) => {
  const { catalog } = await fixture(undefined, fields => {
    const next = fields.filter(f => !((f[2] === 712 && f[1] === 740) || f[2] === 700 || ([679, 665].includes(f[2]) && f[1] === 440) || f[0] === "3"));
    for (const f of next) {
      if (f[2] === 712) { if (f[1] === 440) f[0] = rate; if (f[1] === 540) f[0] = tax; if (f[1] === 640) f[0] = "Montant HT"; f[2] = 700; }
      else if ([679, 665].includes(f[2])) { if (f[1] === 540) f[1] = 440; else if (f[1] === 740) f[1] = 540; }
    }
    fields.splice(0, fields.length, ...next);
  });
  const registry = buildNativeSourceV3Registry(catalog, identity);
  expect(registry !== null).toBe(available);
});
