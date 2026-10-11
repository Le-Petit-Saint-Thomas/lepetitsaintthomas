import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema, nativePartyObservationAnySchema, type AssessmentIdentity, type ExtractedInvoice,
  type NativePartyCatalog, type NativePartyObservationMercurial, type NativePartySelection, type NativePartySelectionMercurial } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { nativePartyPdf, type NativePartyPdfOptions } from "../testing/native-party-pdf";
import { assessInvoice } from "../pricing/assessment";
import { nativePartyAtoms } from "./native-party-atoms";
import { nativePartyCorroboration } from "./native-party-billing";
import { nativePartyAtomAssignmentsSupported } from "./native-party-atom-billing";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { layoutText, readPdf } from "./pdf";
import { configuredAssessmentIdentity } from "./identity";
import { hasSupportedInvoiceBilling } from "./billing-support";
import { visualBillingCorroboration } from "./visual-billing";

const seller = "FOURNISSEUR SYNTHETIQUE DES CHAMPS";
const legal = "SARL au capital de 10 000 EUR ; R.C.S. Paris 123 456 789 ; SIRET : 123 456 789 00012";
const identity: AssessmentIdentity = { buyerNames: ["Restaurant Exemple"], buyerTaxIds: [], buyerPostalIdentities: [{
  version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant Exemple"],
  addressLines: ["9 rue des Jardins", "75001 Paris"], countryNames: ["France"],
  legalIds: [{ kind: "siren", value: "987654321" }],
}] };
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
function choice(catalog: NativePartyCatalog): NativePartySelectionMercurial {
  const atoms = nativePartyAtoms(catalog)!;
  const billing = catalog.regions.find(region => region.rows.some(row => row.text.startsWith("Facture a")))!;
  const header = catalog.baselineRows.find(row => /Designation/.test(row.text))!;
  const body = catalog.baselineRows.filter(row => /Farine exemple|Pommes exemple/.test(row.text));
  const totals = catalog.baselineRows.filter(row => /Total HT/.test(row.text));
  const role = (atom: typeof atoms[number]): NativePartySelectionMercurial["assignments"][number]["role"] => {
    if (atom.parentRegionId === billing.id) return "billing";
    if (atom.baselineId === header.id || body.some(row => row.id === atom.baselineId)) return "merchandise";
    if (totals.some(row => row.id === atom.baselineId)) return "totals";
    if (/^(?:Facture |Date facture|Commande|Reference client|Bon de livraison)/.test(atom.text)) return "invoice_metadata";
    if (atom.text === seller || /^(?:12 rue|75002)/.test(atom.text)) return "issuer_header";
    if (/^(?:SARL|TVA :|SIRET|SIREN|R.C.S.|APE :)/.test(atom.text)) return "legal_issuer";
    if (/^(?:Telephone|Fax|Contact|E-mail)/.test(atom.text) || catalog.baselineRows.find(row => row.id === atom.baselineId)?.text.startsWith("E-mail :")) return "contact";
    if (/^(?:Banque|IBAN|BIC|Paiement|Penalites)/.test(atom.text)) return "payment";
    return "administrative";
  };
  const assignments = atoms.map(atom => ({ atomId: atom.atomId, role: role(atom) }));
  const ids = (type: string) => assignments.filter(item => item.role === type).map(item => item.atomId);
  return { version: 2, assignments, billingRegionId: billing.id, issuerNameAddressAtomIds: ids("issuer_header"),
    issuerLegalAtomIds: ids("legal_issuer"), invoiceAnchorAtomIds: atoms.filter(atom => role(atom) === "invoice_metadata" && /^(?:Facture |Date facture)/.test(atom.text)).map(atom => atom.atomId),
    table: { headerBaselineId: header.id, bodyBaselineIds: body.map(row => row.id), totalsBaselineIds: totals.map(row => row.id) },
    judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
      imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
}
async function fixture(options: NativePartyPdfOptions = {}, reverseDrawing = false, transform?: (bytes: Buffer) => Buffer) {
  let bytes = nativePartyPdf({ ...options, replacements: { "6,125": "10", "12,25": "20", "15,75": "23,50", ...options.replacements } });
  if (transform) bytes = transform(bytes);
  if (reverseDrawing) {
    // Preserve every synthetic field, coordinate and stream/file length while
    // changing PDF command order independently of canonical reading order.
    const raw = bytes.toString("latin1");
    const commands = raw.match(/^BT .* ET$/gm)!.reverse();
    let index = 0;
    const reordered = Buffer.from(raw.replace(/^BT .* ET$/gm, () => commands[index++]!), "latin1");
    expect(reordered.length).toBe(bytes.length);
    expect(index).toBe(commands.length);
    bytes = reordered;
  }
  const [page] = await readPdf(bytes);
  const catalog = buildNativePartyCatalog(page!, hash(bytes))!;
  if (!catalog && transform) return { invoice: syntheticInvoice({ nativePartyReviewRequested: true }), selection: null!, catalog: null!, atoms: [] };
  expect(catalog).not.toBeNull();
  const selection = choice(catalog);
  const observation: NativePartyObservationMercurial = { version: 2, provenance: "native-anchored-model-role",
    sourceHash: catalog.sourceHash, catalogHash: catalog.catalogHash, imageHash: "a".repeat(64), requestHash: "b".repeat(64),
    responseHash: "c".repeat(64), model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z",
    documentId: "document-synthetic", invoiceId: "invoice-synthetic", page: 1, complete: true, selection };
  const header = catalog.baselineRows.find(row => row.id === selection.table.headerBaselineId)!;
  const sourceLine = catalog.baselineRows.find(row => row.text.includes("Farine exemple"))?.text ?? "Farine exemple 2 kg 10 20 A";
  const sourceApples = catalog.baselineRows.find(row => row.text.includes("Pommes exemple"))?.text ?? "Pommes exemple 1 kg 3,5 3,50 B";
  const lineEvidence = `${header.text}\n${sourceLine}`;
  const line = syntheticLine({ description: printed("Farine exemple", sourceLine), supplierReference: null, quantity: printed("2", lineEvidence),
    quantityUnit: printed("kg", lineEvidence), discounts: [], unitPrice: printed("10", lineEvidence), unitPriceColumn: printed("Prix HT", header.text),
    priceBasis: null,
    netAmount: printed("20", lineEvidence), rawText: sourceLine });
  const invoice = syntheticInvoice({ seller: { name: printed(seller), taxId: printed("FR00123456789"), address: null },
    buyer: { name: printed("Restaurant Exemple"), taxId: null, address: null }, lines: [line, syntheticLine({ ...line, id: "line-apples", position: 2, description: printed("Pommes exemple", sourceApples), quantity: printed("1", `${header.text}\n${sourceApples}`), unitPrice: printed("3.5", sourceApples), netAmount: printed("3.5", `${header.text}\n${sourceApples}`), rawText: sourceApples })],
    totals: { net: printed("23.5"), tax: null, gross: null }, nativePartySource: catalog,
    nativePartyObservation: observation as never, nativePartyReviewRequested: true,
    sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text: catalog.nativeText }] } });
  return { invoice, selection, catalog, atoms: nativePartyAtoms(catalog)! };
}
const supported = (invoice: ExtractedInvoice) => nativePartyCorroboration(invoice, identity).supported;

it("direct native atom admission rejects a missing observed buyer name", async () => {
  const { invoice, catalog, selection } = await fixture();
  expect(nativePartyAtomAssignmentsSupported(catalog, selection, invoice, identity.buyerPostalIdentities![0]!)).toBe(true);
  invoice.buyer.name = null;
  expect(nativePartyAtomAssignmentsSupported(catalog, selection, invoice, identity.buyerPostalIdentities![0]!)).toBe(false);
});

it.each(["LE PETIT ST THOMAS CAMILLE EXEMPLE", "SARL LE PETIT SAINT THOMAS"])("uses the configured St Thomas policy in native billing for %s", async name => {
  const { invoice } = await fixture({ replacements: { "Restaurant Exemple": name } });
  invoice.buyer.name = printed(name);
  const configured = { ...identity, buyerNames: ["Le Petit Saint Thomas"],
    buyerPostalIdentities: identity.buyerPostalIdentities!.map(record => ({ ...record, buyerNames: ["Le Petit Saint Thomas"] })) };
  expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
  expect(assessInvoice(invoice, configured).lines.every(line => line.status === "ready")).toBe(true);
  invoice.buyer.name = printed("AUTRE RESTAURANT");
  expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
});

it.each([
  ["LE PETIT SAINT THOMAS", "LE PETIT ST THOMAS CAMILLE EXEMPLE"],
  ["LE PETIT ST THOMAS CAMILLE EXEMPLE", "LE PETIT ST THOMAS"],
  ["LE PETIT ST THOMAS CAMILLE EXEMPLE", "LE PETIT ST THOMAS ALEX EXEMPLE"],
  ["LE PETIT SAINT THOMAS", "LE PETIT ST THOMAS"],
])("native atom billing binds the complete printed buyer %s instead of %s", async (actual, observed) => {
  const { invoice } = await fixture({ replacements: { "Restaurant Exemple": actual } });
  const configured = { ...identity, buyerNames: ["Le Petit Saint Thomas"],
    buyerPostalIdentities: identity.buyerPostalIdentities!.map(record => ({ ...record, buyerNames: ["Le Petit Saint Thomas"] })) };
  invoice.buyer.name = printed(actual);
  expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
  invoice.buyer.name = printed(observed, actual);
  const before = structuredClone(invoice);
  expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
  expect(assessInvoice(invoice, configured).lines.every(line => line.unitPrice === null)).toBe(true);
  expect(invoice).toEqual(before);
});

function unicodePdfField(bytes: Buffer, marker: string, field: string): Buffer {
    // PDF Unicode strings keep normalization/control cases in the synthetic
    // source rather than substituting an observation after the reader runs.
    const characters = [...new Set([...field].filter(character => !/^[ -~]$/.test(character)))];
    const codes = new Map(characters.map((character, index) => [character, index + 128]));
    const encoded = [...field].map(character => (codes.get(character) ?? character.charCodeAt(0)).toString(16).padStart(2, "0")).join("");
    const objects = [...bytes.toString("latin1").matchAll(/\d+ 0 obj\n([\s\S]*?)\nendobj/g)]
      .map(match => match[1]!.replace(`(${marker}) Tj`, `<${encoded}> Tj`));
    const entries = Array.from({ length: 95 }, (_, index) => [index + 32, String.fromCharCode(index + 32)] as const)
      .concat(characters.map(character => [codes.get(character)!, character] as const));
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Synthetic) /Ordering (Unicode) /Supplement 0 >> def\n/CMapName /SyntheticUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<00> <ff>\nendcodespacerange\n${entries.length} beginbfchar\n${entries.map(([code, character]) => `<${code.toString(16).padStart(2, "0")}> <${Buffer.from(character, "utf16le").swap16().toString("hex")}>`).join("\n")}\nendbfchar\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
    objects[4] = objects[4]!.replace(" >>", " /ToUnicode 6 0 R >>");
    objects.push(`<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream`);
    objects[3] = objects[3]!.replace(/\/Length \d+/, `/Length ${Buffer.byteLength(objects[3]!.split("stream\n")[1]!.split("\nendstream")[0]!, "latin1")}`);
    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((object, index) => {
      offsets.push(Buffer.byteLength(pdf, "latin1"));
      pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xref = Buffer.byteLength(pdf, "latin1");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach(offset => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
    return Buffer.from(`${pdf}trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`, "latin1");
}

async function totalsFixture(field: string, options: NativePartyPdfOptions = {}) {
  const marker = "SYNTHETIC TOTAL FIELD";
  const result = await fixture({ ...options,
    replacements: { ...options.replacements, "Total HT": "", "15,75": "" },
    additions: [{ text: marker, x: 40, y: 602 }, ...options.additions ?? []],
  }, false, bytes => {
    return unicodePdfField(bytes, marker, field);
  });
  if (!result.catalog) return { ...result, baseline: null! };
  const baseline = result.catalog.baselineRows.find(row => row.itemIds.some(id =>
    result.catalog.nativeLayout.items.find(item => item.id === id)?.transform[5] === 602))!;
  expect(baseline).toBeDefined();
  result.selection.table.totalsBaselineIds = [baseline.id];
  result.selection.assignments.forEach(assignment => {
    if (result.atoms.find(atom => atom.atomId === assignment.atomId)!.baselineId === baseline.id) assignment.role = "totals";
  });
  return { ...result, baseline };
}

describe("native totals spelling compatibility", () => {
  it.each(["Total H.T. 1", "Total H.T.\n1", "Total H.T.\r1", "Total H.T.\t1", "Total H.T.\u20281", "Total H.T.\u20291"])(
    "characterizes identical supported predicate input from PDF field %j", async field => {
      const { invoice, baseline, catalog } = await totalsFixture(field);
      expect(catalog.nativeLayout.items.filter(item => item.transform[5] === 602).map(item => item.str)).toEqual(["Total H.T. 1"]);
      expect(baseline.fragments.map(fragment => fragment.text)).toEqual(["Total H.T. 1"]);
      expect(nativePartyCorroboration(invoice, identity)).toEqual({ supported: true, reasons: [], identityVersion: "synthetic-v1" });
    },
  );
  it("keeps a known-good complete replacement totals baseline", async () => {
    const { invoice, baseline, atoms, selection } = await totalsFixture("Total HT");
    expect(baseline.fragments.map(fragment => fragment.text)).toEqual(["Total HT"]);
    expect(atoms.filter(atom => atom.baselineId === baseline.id).every(atom =>
      selection.assignments.find(item => item.atomId === atom.atomId)!.role === "totals")).toBe(true);
    expect(nativePartyCorroboration(invoice, identity)).toEqual({ supported: true, reasons: [], identityVersion: "synthetic-v1" });
  });

  it.each([
    "Total H.T.", "Total T.T.C.", "Total T.V.A.", "Total TVA", "Total net H.T.", "Montant total T.T.C.",
    "TOTAL  NET  H . T .", "Móntant total T . V . A .", "Ｔｏｔａｌ H.T.",
    "TVA 5,50%", "TVA 5.50 %", "T.V.A. 0,0000%", "T . V . A . 100.0000 %",
    "Total H.T. 23,50", "Total T.T.C.:+23.50 EUR", "Total T.V.A. | -1 234,56 €",
    "Total TVA 123456789012", "Total net H.T. 1 234 567 890,12 eur", "T.V.A. 5,5%:2,35€",
    "TVA 5,50% | 2.35", "Total H.T. 000,01", "Total H.T. 123 456 789 012",
  ])("recognizes the complete added totals spelling %j", async field => {
    const { invoice, baseline } = await totalsFixture(field);
    expect(baseline.fragments.map(fragment => fragment.text)).toEqual([field.replace(/ +/g, " ")]);
    expect(nativePartyCorroboration(invoice, identity)).toEqual({ supported: true, reasons: [], identityVersion: "synthetic-v1" });
  });

  it.each([
    "Total H.T", "Total H T", "Total H..T.", "Total H.T.:", "Total H.T. |", "Total H.T.::23", "Total H.T. ||23",
    "Total H.T.23", "Total H.T. +", "Total H.T. 1,", "Total H.T. .5", "Total H.T. 1.2.3", "Total H.T. 1,234",
    "Total H.T. 1234567890123", "Total H.T. 12 34", "Total H.T. 1234 567", "Total H.T. 1 234 567 890 123",
    "Total H.T. 1 2 3", "Total H.T. 1,00 2,00", "Total H.T. --1", "Total H.T. 1€ EUR", "Total H.T. 1/USD",
    "Total H.T. David", "Total H.T. 1 David", "Total H.T. 1 ; Contact : David", "Total H.T. 1 | David",
    "T.V.A. 101,0%", "T.V.A. 100,0001%", "T.V.A. 1000,0%", "T.V.A. -1,0%", "T.V.A. 5,%",
    "T.V.A. ,5%", "T.V.A. 5,12345%", "T.V.A. 5,5", "T.V.A. 5,5%%", "T.V.A. 5%", "TVA 5,5%%",
    "Total H.T.\u200b1", "Total H.T.\ufffd1",
    "Port H.T.", "Base", "Taux", "Montant", "H.T. T.V.A. T.T.C.", "Note Total H.T. 1",
  ])("adds no support for malformed or unrelated field %j", async field => {
    const { invoice, baseline } = await totalsFixture(field);
    if (field.includes("\ufffd")) expect(baseline.fragments.map(fragment => fragment.text)).toEqual([field]);
    expect(supported(invoice)).toBe(false);
  });

  it.each(["Total H.T.\u00011", "Total H.T.\u007f1"])(
    "rejects a forbidden character that survives PDF preprocessing in %j", async field => {
      const { invoice, baseline } = await totalsFixture(field);
      expect(baseline.fragments.map(fragment => fragment.text)).toEqual([field]);
      expect(supported(invoice)).toBe(false);
    },
  );

  it("withholds native corroboration when a source NUL removes native provenance", async () => {
    const { invoice, catalog } = await totalsFixture("Total H.T.\u00001");
    expect(catalog).toBeNull();
    expect(nativePartyCorroboration(invoice, identity)).toEqual({ supported: false, reasons: ["native_billing_invalid_contract"] });
  });

  it("keeps a PDF field split by a long geometric gap outside whole-field support", async () => {
    const { invoice, baseline } = await totalsFixture(`Total${" ".repeat(151)}H.T.`);
    expect(baseline.fragments.map(fragment => fragment.text)).toEqual(["Total", "H.T."]);
    expect(supported(invoice)).toBe(false);
  });

  it.each(["\u200b", "\u2060"])("characterizes the reader's removed format %j without lexical control authority", async character => {
    const { invoice, baseline } = await totalsFixture(`Total H.T.${character}1`);
    expect(baseline.fragments.map(fragment => fragment.text)).toEqual(["Total H.T.1"]);
    expect(supported(invoice)).toBe(false);
  });

  it.each(["TVA 101%", "TVA 5,50", "Total HT 1 2 3", "Total HT\n1"])(
    "characterizes preserved legacy lexical support only for %j", async field => {
      const { invoice } = await totalsFixture(field);
      expect(supported(invoice)).toBe(true);
      invoice.lines[0]!.quantityUnit = null;
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    },
  );

  it.each(["wrong role", "outside totals", "foreign source", "missing source", "missing issuer", "foreign issuer", "missing frame", "foreign frame", "inspection issue", "missing inspection"])(
    "preserves %s withholding beside a compatible totals label", async mutation => {
      const { invoice, selection, baseline, atoms } = await totalsFixture("Total H.T.");
      if (mutation === "wrong role") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.baselineId === baseline.id)!.atomId)!.role = "administrative";
      if (mutation === "outside totals") {
        selection.table.totalsBaselineIds = [];
        selection.assignments.filter(item => atoms.find(atom => atom.atomId === item.atomId)!.baselineId === baseline.id).forEach(item => { item.role = "administrative"; });
      }
      if (mutation === "foreign source") invoice.nativePartyObservation!.sourceHash = "f".repeat(64);
      if (mutation === "missing source") delete invoice.nativePartySource;
      if (mutation === "missing issuer") selection.issuerNameAddressAtomIds = selection.issuerNameAddressAtomIds.slice(1);
      if (mutation === "foreign issuer") invoice.seller.name = printed("Autre Fournisseur");
      if (mutation === "missing frame") selection.invoiceAnchorAtomIds = atoms.filter(atom => atom.text.startsWith("Date facture")).map(atom => atom.atomId);
      if (mutation === "foreign frame") invoice.number = printed("FOREIGN-2026-002");
      if (mutation === "inspection issue") selection.issues = ["retained unresolved issue"];
      if (mutation === "missing inspection") delete invoice.nativePartyObservation;
      expect(supported(invoice)).toBe(false);
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    },
  );

  it.each(["quantity", "unit", "amount", "basis", "arithmetic", "invoice issue", "line issue"])(
    "keeps independent financial %s evidence required", async mutation => {
      const { invoice } = await totalsFixture("Total T.V.A. 2,35");
      const line = invoice.lines[0]!;
      if (mutation === "quantity") line.quantity = null;
      if (mutation === "unit") line.quantityUnit = null;
      if (mutation === "amount") line.netAmount = printed("20", "Montant TTC ligne : 20");
      if (mutation === "basis") line.priceBasis = { unit: "kg", quantity: "100", evidence: [{ page: 1, text: "unknown basis" }] };
      if (mutation === "arithmetic") line.netAmount = printed("25");
      if (mutation === "invoice issue") invoice.issues = ["retained provider issue"];
      if (mutation === "line issue") line.issues = ["retained line issue"];
      expect(supported(invoice)).toBe(true);
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    },
  );

  it("withholds the whole tax grid with unresolved Base/Taux/amount ownership", async () => {
    const { invoice, selection, catalog, atoms } = await totalsFixture("Total H.T.", { additions: [
      { text: "Base", x: 40, y: 588 }, { text: "Taux", x: 180, y: 588 }, { text: "Montant", x: 300, y: 588 },
      { text: "23,50", x: 40, y: 574 }, { text: "5,50%", x: 180, y: 574 }, { text: "1,29", x: 300, y: 574 },
    ] });
    const rows = catalog.baselineRows.filter(row => row.itemIds.some(id => {
      const item = catalog.nativeLayout.items.find(item => item.id === id)!;
      return item.transform[5] === 588 || item.transform[5] === 574;
    }));
    expect(rows).toHaveLength(2);
    selection.table.totalsBaselineIds.push(...rows.map(row => row.id));
    selection.assignments.forEach(item => { if (rows.some(row => row.id === atoms.find(atom => atom.atomId === item.atomId)!.baselineId)) item.role = "totals"; });
    expect(supported(invoice)).toBe(false);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });
});

const restaurantNames = ["LE PETIT SAINT THOMAS", "SARL LE PETIT SAINT THOMAS"] as const;
async function siteFixture(field: string | null = "Site de production : ATELIER", options: NativePartyPdfOptions = {}, buyerName: string = restaurantNames[0], reverseDrawing = false) {
  const configured = configuredAssessmentIdentity({ MERCURIAL_BUYER_NAMES: undefined, MERCURIAL_BUYER_TAX_IDS: undefined, MERCURIAL_BUYER_POSTAL_IDENTITIES: JSON.stringify([{
    ...identity.buyerPostalIdentities![0], buyerNames: [...restaurantNames],
  }]) });
  const result = await fixture({ ...options, replacements: { "Restaurant Exemple": buyerName, ...options.replacements },
    additions: [...(field === null ? [] : [{ text: field, x: 40, y: 350 }]), ...options.additions ?? []] }, reverseDrawing);
  result.invoice.buyer.name = printed(buyerName);
  return { ...result, configured };
}

describe("native-only asserted production site field", () => {
  it("counts a fragmented second site despite reversed PDF drawing order", async () => {
    const ordinary = await siteFixture(undefined, {}, restaurantNames[0], true);
    expect(nativePartyCorroboration(ordinary.invoice, ordinary.configured).supported).toBe(true);
    expect(assessInvoice(ordinary.invoice, ordinary.configured).lines[0]!.unitPrice).toBe("10.00000000");
    const options = { replacements: { "2": "Site de", "kg": "production :", "6,125": "AUTRE" } };
    const single = await siteFixture(null, options, restaurantNames[0], true);
    expect(nativePartyCorroboration(single.invoice, single.configured).supported).toBe(true);
    const { invoice, configured, catalog, atoms, selection } = await siteFixture(undefined, options, restaurantNames[0], true);
    const baseline = catalog.baselineRows.find(row => row.text.includes("Farine exemple"))!;
    const members = atoms.filter(atom => atom.baselineId === baseline.id);
    expect(members.every(atom => selection.assignments.find(item => item.atomId === atom.atomId)!.role === "merchandise")).toBe(true);
    expect(baseline.fragments.map(fragment => fragment.text).join(" ")).toContain("Site de production : AUTRE");
    expect(members.map(atom => atom.text).join(" ")).not.toContain("Site de production : AUTRE");
    const before = JSON.stringify(invoice);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it("reserves the Account-holder compound without rejecting ordinary hyphens or substrings", async () => {
    for (const value of ["Atelier-1", "Clientville", "Account-holderville"]) {
      const { invoice, configured } = await siteFixture(`Site de production : ${value}`);
      expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
      expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBe("10.00000000");
    }
    const { invoice, configured } = await siteFixture("Site de production : Account-holder");
    const before = JSON.stringify(invoice);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["Account'holder", "Account-holder-Atelier", "Atelier-Account-holder"])("keeps bounded account-holder token %s out of site authority", async value => {
    const { invoice, configured } = await siteFixture(`Site de production : ${value}`);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
  });

  it.each(restaurantNames)("accounts for one complete site field after independently proving %s", async buyerName => {
    const { invoice, configured } = await siteFixture("Site de production : ATELIER", {}, buyerName);
    const before = JSON.stringify(invoice);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBe("10.00000000");
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["David", "Martin", "Atelier-1", "Clientville", "i".repeat(80)])("asserts only a nonbilling field role for %s", async value => {
    const { invoice, configured } = await siteFixture(`Site de production : ${value}`);
    const before = JSON.stringify(invoice);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBe("10.00000000");
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it("keeps a separately marked David contact on a complete restaurant buyer", async () => {
    const { invoice, configured } = await siteFixture("Site de production : David", {
      additions: [{ text: "A l'attention de David", x: 365, y: 734 }],
    });
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBe("10.00000000");
  });

  it("reconstructs a complete same-parent site field only on its original baseline", async () => {
    const { invoice, configured, atoms } = await siteFixture(null, { additions: [
      { text: "Site de production :", x: 40, y: 350 }, { text: "ATELIER", x: 132, y: 350 },
    ] });
    expect(new Set(atoms.filter(atom => /Site de production|ATELIER/.test(atom.text)).map(atom => atom.parentRegionId)).size).toBe(1);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
  });

  it.each([
    "Site de production :", "Site production : ATELIER", "Site de production ATELIER", "Site de production : ATELIER David",
    "Site de production : ATELIER | David", "Site de production : ATELIER ; Contact : David", "Site de production : ATELIER,David",
    "Site de production : ATELIER/David", "Site de production : ATELIER.David", "Site de production : [ATELIER]",
    "Site de production : ATELIER\nDavid", "Site\tde production : ATELIER\tDavid", "Site de production : ATELIER\tDavid",
    `Site de production : ${"i".repeat(81)}`, "Site de production : 123", "Site de production : Mme", "Site de production : M",
    "Site de production : Monsieur", "Site de production : SARL", "Site de production : SIRET", "Site de production : TVA",
    "Site de production : Client", "Site de production : Buyer", "Site de production : Billing", "Site de production : Livraison",
    "Site de production : Fournisseur", "Site de production : Virement", "Site de production : Contact", "Site de production : Invoice",
    "Site de production : Mrs", "Site de production : Dr", "Site de production : Site de production : AUTRE",
    "Site de production : Reglement",
  ])("withholds incomplete, extra or reserved field %j", async field => {
    const { invoice, configured } = await siteFixture(field);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
  });

  it("does not borrow a value from the next baseline", async () => {
    const { invoice, configured } = await siteFixture("Site de production :", { additions: [{ text: "ATELIER", x: 40, y: 336 }] });
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
  });

  it("does not join a field from disjoint parent fragments", async () => {
    const { invoice, configured, atoms } = await siteFixture(null, { additions: [
      { text: "Site de production :", x: 40, y: 350 }, { text: "ATELIER", x: 400, y: 350 },
    ] });
    expect(new Set(atoms.filter(atom => /Site de production|ATELIER/.test(atom.text)).map(atom => atom.parentRegionId)).size).toBe(2);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
  });

  it.each(["contact", "payment", "invoice_metadata", "shipping", "issuer_header", "legal_issuer", "billing", "merchandise", "totals"] as const)(
    "does not give the site field %s authority", async role => {
      const { invoice, configured, selection, atoms } = await siteFixture();
      const site = atoms.find(atom => atom.text.startsWith("Site de production"))!;
      selection.assignments.find(item => item.atomId === site.atomId)!.role = role;
      expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
    },
  );

  it("requires the full unconsumed baseline rather than a site left after metadata consumption", async () => {
    const { invoice, configured, atoms } = await siteFixture(null, { additions: [
      { text: "Commande : CMD-2026-001", x: 40, y: 350 }, { text: "Site de production : ATELIER", x: 245, y: 350 },
    ] });
    const site = atoms.find(atom => atom.text.startsWith("Site de production"))!;
    expect(atoms.filter(atom => atom.baselineId === site.baselineId)).toHaveLength(2);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
  });

  it.each(["whole duplicate", "fragmented duplicate", "consumed embedded duplicate"])("counts every source site occurrence: %s", async mode => {
    const options: NativePartyPdfOptions = mode === "whole duplicate"
      ? { additions: [{ text: "Site de production : AUTRE", x: 40, y: 330 }] }
      : { replacements: mode === "fragmented duplicate"
        ? { "2": "Site de", "kg": "production :", "6,125": "AUTRE" }
        : { "Farine exemple": "Farine exemple ; Site de production : AUTRE" } };
    // A single source occurrence (even in a consumed body) does not fail source
    // accounting. Adding the independent administrative field creates the veto.
    const single = await siteFixture(null, options);
    expect(nativePartyCorroboration(single.invoice, single.configured).supported).toBe(true);
    const { invoice, configured, catalog, selection, atoms } = await siteFixture(undefined, options);
    if (mode !== "whole duplicate") {
      const row = catalog.baselineRows.find(row => row.text.includes("Farine exemple"))!;
      expect(atoms.filter(atom => atom.baselineId === row.id).every(atom => selection.assignments.find(item => item.atomId === atom.atomId)!.role === "merchandise")).toBe(true);
      if (mode === "fragmented duplicate") {
        expect(row.text).not.toContain("Site de production :");
        expect(atoms.filter(atom => atom.baselineId === row.id).map(atom => atom.text).join(" ")).toContain("Site de production :");
      }
    }
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
  });

  it("counts two embedded labels on a single already consumed baseline", async () => {
    const replacements = { "2": "Site de", "kg": "production :", "6,125": "ATELIER", "12,25": "Site de", "A": "production : A" };
    const single = await siteFixture(null, { replacements: { ...replacements, "12,25": "20" } });
    expect(nativePartyCorroboration(single.invoice, single.configured).supported).toBe(true);
    const { invoice, configured, atoms, selection } = await siteFixture(null, { replacements });
    const baseline = atoms.find(atom => atom.text === "Farine exemple")!.baselineId;
    const members = atoms.filter(atom => atom.baselineId === baseline);
    expect(members.every(atom => selection.assignments.find(item => item.atomId === atom.atomId)!.role === "merchandise")).toBe(true);
    expect([...members.map(atom => atom.text).join(" ").matchAll(/Site de production :/g)]).toHaveLength(2);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
  });

  it("cannot claim a site from a mixed-role full baseline", async () => {
    const { invoice, configured, selection, atoms } = await siteFixture(null, { additions: [
      { text: "Site de production : ATELIER", x: 40, y: 350 }, { text: "Contact : David", x: 220, y: 350 },
    ] });
    const site = atoms.find(atom => atom.text.startsWith("Site de production"))!;
    const members = atoms.filter(atom => atom.baselineId === site.baselineId);
    expect(members).toHaveLength(2);
    expect(new Set(members.map(atom => selection.assignments.find(item => item.atomId === atom.atomId)!.role)).size).toBe(2);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
  });

  it.each(["administrative", "contact", "payment", "unknown", "other_party", "omitted", "merchandise", "totals", "remote"] as const)(
    "retains the bare native David next to a site when %s", async mutation => {
      const { invoice, configured, selection, atoms } = await siteFixture(undefined, {
        additions: [{ text: "David", x: mutation === "remote" ? 400 : 40, y: mutation === "remote" ? 420 : 336 }],
      });
      const neighbor = atoms.find(atom => atom.text === "David")!;
      expect(neighbor).toBeDefined();
      if (mutation === "omitted") selection.assignments = selection.assignments.filter(item => item.atomId !== neighbor.atomId);
      else if (mutation !== "remote") {
        selection.assignments.find(item => item.atomId === neighbor.atomId)!.role = mutation;
        if (mutation === "merchandise") selection.table.bodyBaselineIds.push(neighbor.baselineId);
        if (mutation === "totals") selection.table.totalsBaselineIds.push(neighbor.baselineId);
      }
      const before = JSON.stringify(invoice);
      expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
      expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
      expect(JSON.stringify(invoice)).toBe(before);
    },
  );

  it.each(["David", "CFB"])("never makes an unrelated printed buyer %s eligible", async buyerName => {
    const { invoice, configured } = await siteFixture("Site de production : ATELIER", {}, buyerName);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
  });

  it.each(["LE PETIT SAINT THOMAS David", "LE PETIT ST THOMAS / David"])("accepts the owner-authorized printed recipient %s", async buyerName => {
    const { invoice, configured } = await siteFixture("Site de production : ATELIER", {}, buyerName);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).not.toBeNull();
  });

  it("does not account for the recipient name as a production site", async () => {
    const { invoice, configured } = await siteFixture("Site de production : Saint-Thomas");
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
  });

  it.each(["\t", "\n", "\r", "\0", "\u2028", "\u2029", "\uFFFD"])("withholds a preserved canonical field containing raw %j", async control => {
    const { invoice, configured, atoms, catalog } = await siteFixture();
    const site = atoms.find(atom => atom.text.startsWith("Site de production"))!;
    const item = catalog.nativeLayout.items.find(item => site.itemIds.includes(item.id))!;
    // The real PDF reader can normalize controls before capture. Rebuild the
    // synthetic native catalog to exercise preserved controls, not PDF bytes.
    item.str = `Site de production : ATELIER${control}`;
    const nativeText = layoutText(catalog.nativeLayout.items.map(item => ({ str: item.str, x: item.transform[4],
      y: item.transform[5], width: item.width, height: item.height })));
    const rebuilt = buildNativePartyCatalog({ page: 1, text: nativeText, image: null, nativeLayout: catalog.nativeLayout }, catalog.sourceHash);
    if (control === "\0") expect(rebuilt).toBeNull(); // Existing catalog Unicode veto.
    else {
      expect(rebuilt).not.toBeNull();
      expect(nativePartyAtoms(rebuilt!)!.find(atom => atom.text.startsWith("Site de production"))!.text).toContain(control);
      invoice.nativePartySource = rebuilt!;
      invoice.nativePartyObservation!.catalogHash = rebuilt!.catalogHash;
      invoice.nativePartyObservation!.selection = choice(rebuilt!);
      invoice.sourceContext!.nativePages = [{ page: 1, text: nativeText }];
    }
    const before = JSON.stringify(invoice);
    expect(nativePartyCorroboration(invoice, configured).supported).toBe(false);
    expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it("cannot reuse the current seller as a site value", async () => {
    for (const field of [null, "Site de production : ATELIER"]) {
      const { invoice, configured, selection, atoms } = await siteFixture(field, { replacements: { [seller]: "ATELIER" } });
      const issuer = atoms.find(atom => atom.text === "ATELIER")!;
      invoice.seller.name = printed("ATELIER");
      selection.assignments.find(item => item.atomId === issuer.atomId)!.role = "issuer_header";
      selection.issuerNameAddressAtomIds.push(issuer.atomId);
      expect(nativePartyCorroboration(invoice, configured).supported).toBe(field === null);
    }
  });

  it.each(["failed", "missing"])("a clean visual observation cannot rescue %s requested native inspection", async state => {
    const { invoice, configured, selection } = await siteFixture();
    const rectangle = { x0: 0.1, y0: 0.1, x1: 0.8, y1: 0.8 };
    invoice.visualPartyObservation = { version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash",
      observedAt: "2026-10-01T00:00:00.000Z", sourceHash: invoice.nativePartySource!.sourceHash,
      requestHash: "d".repeat(64), responseHash: "e".repeat(64), images: [{ page: 1, sha256: "a".repeat(64) }],
      complete: true, issues: [], review: { invoiceId: invoice.id, documentId: invoice.documentId, pages: [1],
        invoiceNumber: invoice.number!.value, frameEvidence: [{ page: 1, quote: "Facture SYN-2026-001", rectangle }],
        panels: [
          { id: "buyer", page: 1, rectangle, roleHypothesis: "billing_recipient", issues: [],
            lines: [restaurantNames[0], "9 rue des Jardins", "75001 Paris"].map(text => ({ text, tag: "other" })) },
          { id: "issuer", page: 1, rectangle, roleHypothesis: "issuer", issues: [],
            lines: [seller, "12 rue des Sources", "75002 Paris", "TVA : FR00123456789"].map(text => ({ text, tag: "other" })) },
        ], selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["issuer"], issues: [] } };
    // Check the standalone image-only fixture's complete visual candidate.
    // The retained native source/context below stays intact and obligatory.
    const imageOnly = structuredClone(invoice);
    imageOnly.sourceContext!.nativePages = [];
    delete imageOnly.nativePartySource;
    delete imageOnly.nativePartyObservation;
    delete imageOnly.nativePartyReviewRequested;
    expect(visualBillingCorroboration(imageOnly, configured).supported).toBe(true);
    if (state === "failed") selection.issues.push("retained native source failure");
    else delete invoice.nativePartyObservation;
    const before = JSON.stringify(invoice);
    const reloaded = extractedInvoiceSchema.parse(JSON.parse(before));
    expect(hasSupportedInvoiceBilling(reloaded, configured)).toBe(false);
    expect(assessInvoice(reloaded, configured).lines[0]!.unitPrice).toBeNull();
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it.each(["issues", "conflicts", "recipientRole", "legalIssuerRelation", "nativeRemainder", "imageNativeAgreement", "nonNativeContent", "incomplete", "missing native", "source mismatch", "catalog mismatch", "model mismatch", "foreign page", "foreign invoice", "foreign document", "foreign date", "foreign frame", "missing anchor", "site anchor"])(
    "preserves the historical/source %s veto beside a complete site", async mutation => {
      const { invoice, configured, selection, atoms } = await siteFixture();
      if (mutation === "issues") selection.issues.push("retained unresolved issue");
      else if (mutation === "conflicts") selection.conflicts.push("retained unresolved source conflict");
      else if (mutation === "incomplete") invoice.nativePartyObservation!.complete = false;
      else if (mutation === "missing native") delete invoice.nativePartyObservation;
      else if (mutation === "source mismatch") invoice.nativePartyObservation!.sourceHash = "f".repeat(64);
      else if (mutation === "catalog mismatch") invoice.nativePartyObservation!.catalogHash = "f".repeat(64);
      else if (mutation === "model mismatch") invoice.nativePartyObservation!.model = "deepseek-v4.1-pro";
      else if (mutation === "foreign page") invoice.nativePartyObservation!.page = 2;
      else if (mutation === "foreign invoice") invoice.nativePartyObservation!.invoiceId = "foreign-invoice";
      else if (mutation === "foreign document") invoice.nativePartyObservation!.documentId = "foreign-document";
      else if (mutation === "foreign date") invoice.date = printed("2026-09-02");
      else if (mutation === "foreign frame") invoice.number = printed("FOREIGN-2026-002");
      else if (mutation === "missing anchor") selection.invoiceAnchorAtomIds = atoms.filter(atom => atom.text.startsWith("Facture SYN-")).map(atom => atom.atomId);
      else if (mutation === "site anchor") {
        const site = atoms.find(atom => atom.text.startsWith("Site de production"))!;
        selection.assignments.find(item => item.atomId === site.atomId)!.role = "invoice_metadata";
        selection.invoiceAnchorAtomIds = [site.atomId];
      }
      else (selection.judgments as Record<string, string>)[mutation] = "unknown";
      const before = JSON.stringify(invoice);
      const reloaded = extractedInvoiceSchema.parse(JSON.parse(before));
      expect(hasSupportedInvoiceBilling(reloaded, configured)).toBe(false);
      expect(assessInvoice(reloaded, configured).lines[0]!.unitPrice).toBeNull();
      expect(JSON.stringify(invoice)).toBe(before);
    },
  );

  it.each(["missing quantity", "missing unit", "unsupported basis", "unsupported amount", "opaque invoice issue", "opaque line issue", "mismatched total"])(
    "keeps independent %s price withholding after native site accounting", async mutation => {
      const { invoice, configured } = await siteFixture();
      const line = invoice.lines[0]!;
      if (mutation === "missing quantity") line.quantity = null;
      if (mutation === "missing unit") line.quantityUnit = null;
      if (mutation === "unsupported basis") line.priceBasis = { unit: "kg", quantity: "100", evidence: [{ page: 1, text: "unknown basis" }] };
      if (mutation === "unsupported amount") line.netAmount = printed("20", "Montant TTC : 20");
      if (mutation === "opaque invoice issue") invoice.issues = ["retained provider issue"];
      if (mutation === "opaque line issue") line.issues = ["retained line issue"];
      if (mutation === "mismatched total") invoice.totals.net = printed("99");
      const before = JSON.stringify(invoice);
      expect(nativePartyCorroboration(invoice, configured).supported).toBe(true);
      expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
      expect(JSON.stringify(invoice)).toBe(before);
    },
  );
});

describe("native atom party corroboration", () => {
  // Catches falling back to whole-region validation or using fused parent bottom as the anchor.
  it("represents fused frame/seller/header without repairing the reader catalog and admits ordinary 10/kg", async () => {
    const { invoice, selection, catalog, atoms } = await fixture();
    const frame = atoms.find(atom => atom.text === "Facture SYN-2026-001")!;
    expect(atoms.filter(atom => atom.parentRegionId === frame.parentRegionId).map(atom => atom.text)).toEqual(expect.arrayContaining([seller, "Designation"]));
    expect(supported(invoice)).toBe(true);
    const assessment = assessInvoice(invoice, identity);
    expect(assessment.status).toBe("accepted");
    expect(assessment.lines[0]!.unitPrice).toBe("10.00000000");
    const legacy = structuredClone(invoice);
    const legalRegion = catalog.regions.find(region => region.rows.some(row => row.text.startsWith("SARL")))!.id;
    const legacySelection: NativePartySelection = {
      assignments: catalog.regions.map(region => ({ regionId: region.id,
        role: region.id === selection.billingRegionId ? "billing" : region.id === frame.parentRegionId ? "invoice_metadata"
          : region.id === legalRegion ? "legal_issuer" : selection.assignments.find(item =>
            atoms.find(atom => atom.atomId === item.atomId)?.parentRegionId === region.id)?.role ?? "unknown" })),
      billingRegionId: selection.billingRegionId, issuerLegalRegionIds: [legalRegion],
      invoiceAnchorRegionIds: [frame.parentRegionId], judgments: selection.judgments, issues: [], conflicts: [],
    };
    legacy.nativePartyObservation = { ...invoice.nativePartyObservation!, version: 1, selection: legacySelection };
    expect(supported(legacy)).toBe(false);
  });

  it("round-trips strict v2 observations through extraction without accepting mixed versions", async () => {
    const { invoice } = await fixture();
    expect(extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(invoice))).nativePartyObservation).toEqual(invoice.nativePartyObservation);
    expect(nativePartyObservationAnySchema.safeParse({ ...invoice.nativePartyObservation, version: 1 }).success).toBe(false);
    expect(nativePartyObservationAnySchema.safeParse({ ...invoice.nativePartyObservation, version: 3 }).success).toBe(false);
  });

  it.each(["Beneficiaire", "Titulaire"])("rejects self-consistent %s text as seller-name proof", async qualifier => {
    const name = `${qualifier} : ${seller}`;
    const { invoice, selection, atoms } = await fixture({ replacements: { [seller]: name } });
    invoice.seller.name = printed(name);
    const atom = atoms.find(atom => atom.text === name)!;
    selection.assignments.find(item => item.atomId === atom.atomId)!.role = "issuer_header";
    selection.issuerNameAddressAtomIds.push(atom.atomId);
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    "Contact : Camille Exemple et Mme Autre",
    "Contact : Camille Exemple et Autre Personne",
    "Contact : Camille Exemple SAS Autre",
    "Commande : CMD-2026-001 ; Contact : Camille Exemple et Mme Autre",
    "Commande : CMD-2026-001 ; Contact : Camille Exemple SAS Autre",
  ])("bounds one named contact inside a complete field: %s", async text => {
    const { invoice } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["Commande : CMD-2026-001 ; Contact : Mme Camille Exemple", true],
    ["Commande : CMD-2026-001 ; Contact : Camille Exemple SA Autre", false],
    ["Commande : CMD-2026-001 ; Contact : Camille Exemple SAS Autre", false],
    ["Commande : CMD-2026-001 ; Contact : Camille Exemple Company Autre", false],
    ["Contact : Camille Exemple SA Autre", false],
  ] as const)("bounds company qualifications in the shared complete contact consumer: %s", async (text, want) => {
    const { invoice, atoms } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(atoms.some(atom => atom.text === text)).toBe(true);
    expect(supported(invoice)).toBe(want);
  });

  it("rejects a personal title split across the complete header baseline", async () => {
    const { invoice, catalog, selection } = await fixture({ replacements: { "Prix HT": "M.", "Montant HT": "Camille" } });
    expect(catalog.baselineRows.find(row => row.id === selection.table.headerBaselineId)!.text).toBe("Designation | Quantite | Unite | M. | Camille | TVA");
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["NAF clause", { replacements: { "TVA : FR00123456789 ; APE : 4639B": "TVA : FR00123456789 ; NAF : 4639B" } }],
    ["dated order", { additions: [{ text: "Commande : CMD-2026-001 ; Date : 01/09/2026", x: 40, y: 350 }] }],
    ["dated client reference", { additions: [{ text: "Reference client : CLI-2026-001 ; Date : 01/09/2026", x: 40, y: 350 }] }],
    ["dated delivery reference", { additions: [{ text: "Bon de livraison : LIV-2026-001 ; Date : 01/09/2026", x: 40, y: 350 }] }],
    ["order acknowledgment", { replacements: { "Merci pour votre confiance": "Merci pour votre commande" } }],
    ["titled order contact", { additions: [{ text: "Commande : CMD-2026-001 ; Contact : Mme Camille Exemple", x: 40, y: 350 }] }],
  ] satisfies Array<[string, NativePartyPdfOptions]>)("supports the specified finite %s", async (_name, options) => {
    const { invoice } = await fixture(options);
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    ["NAF person suffix", { replacements: { "TVA : FR00123456789 ; APE : 4639B": "TVA : FR00123456789 ; NAF : 4639B Mme Autre" } }],
    ["malformed NAF", { replacements: { "TVA : FR00123456789 ; APE : 4639B": "TVA : FR00123456789 ; NAF : 4639" } }],
    ["dated reference person suffix", { additions: [{ text: "Commande : CMD-2026-001 ; Date : 01/09/2026 Mme Autre", x: 40, y: 350 }] }],
    ["dated reference extra invoice frame", { additions: [{ text: "Commande : CMD-2026-001 ; Date : 01/09/2026 ; Facture AUTRE-2026-002", x: 40, y: 350 }] }],
    ["acknowledgment person suffix", { replacements: { "Merci pour votre confiance": "Merci pour votre commande Mme Autre" } }],
    ["acknowledgment company suffix", { replacements: { "Merci pour votre confiance": "Merci pour votre commande SAS Autre" } }],
  ] satisfies Array<[string, NativePartyPdfOptions]>)("withholds proof for finite %s", async (_name, options) => {
    const { invoice } = await fixture(options);
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["same-line coaddressee", "Restaurant Exemple", "Restaurant Exemple Mme Camille"],
    ["buyer address suffix", "9 rue des Jardins", "9 rue des Jardins Societe Inconnue"],
    ["conflicting seller SIRET", legal, legal.replace("123 456 789 00012", "987 654 321 00012")],
    ["malformed SIRET", legal, legal.replace("123 456 789 00012", "1234")],
    ["conflicting RCS", legal, legal.replace("Paris 123 456 789", "Paris 987 654 321")],
    ["malformed RCS", legal, legal.replace("Paris 123 456 789", "Paris 1234")],
    ["conflicting VAT", "TVA : FR00123456789 ; APE : 4639B", "TVA : FR00987654321 ; APE : 4639B"],
    ["malformed VAT", "TVA : FR00123456789 ; APE : 4639B", "TVA : FR1234 ; APE : 4639B"],
    ["legal company suffix", legal, `${legal} ; Societe Inconnue`],
    ["legal person suffix", legal, `${legal} ; Mme Camille`],
    ["seller person suffix", seller, `${seller} Mme Camille`],
    ["beneficiary issuer", seller, `Beneficiaire : ${seller}`],
    ["frame conflict", "Facture SYN-2026-001", "Facture AUTRE-2026-002"],
    ["date conflict", "Date facture : 01/09/2026", "Date facture : 02/09/2026"],
    ["arbitrary prose", "Merci pour votre confiance", "Votre partenaire exceptionnel accompagne votre activite"],
    ["acknowledgment name suffix", "Merci pour votre confiance", "Merci pour votre confiance Mme Camille"],
    ["bank beneficiary suffix", "Banque : Banque Exemple", "Banque : Banque Exemple ; Beneficiaire : Societe Inconnue"],
    ["bank legal ID suffix", "Banque : Banque Exemple", "Banque : Banque Exemple ; SIREN : 987654321"],
    ["table hides person", "Farine exemple", "Mme Camille"],
    ["table hides buyer", "Farine exemple", "Restaurant Exemple"],
    ["mixed totals recipient", "Total HT", "Total HT Restaurant Exemple"],
    ["payment name suffix", "Paiement : virement ; Echeance : 30/09/2026", "Paiement : virement ; Echeance : 30/09/2026 ; Societe Inconnue"],
  ])("positive role tags cannot hide %s", async (_name, old, replacement) => {
    const { invoice } = await fixture({ replacements: { [old]: replacement } });
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["neighbor person", 365, 734, "Mme Camille"], ["side-by-side company", 505, 776, "Autre SAS"],
    ["boundary recipient", 365, 723.75, "Societe Inconnue"],
    ["remote buyer payment", 40, 340, "Beneficiaire : Restaurant Exemple"],
    ["conflicting buyer SIREN", 365, 734, "SIREN : 123456789"],
    ["hidden table legal", 40, 643, "SIREN : 987654321"],
    ["skipped payment baseline", 40, 643, "Paiement : virement"],
  ] as const)("complete source rejects %s", async (_name, x, y, text) => {
    const { invoice } = await fixture({ bodyGap: _name.includes("baseline") || _name.includes("table legal") ? 30 : 14, additions: [{ x, y, text }] });
    expect(supported(invoice)).toBe(false);
  });

  it("allows one complete labelled attention line in the buyer parent", async () => {
    const { invoice } = await fixture({ additions: [{ text: "A l'attention de Camille Exemple", x: 365, y: 734 }] });
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    ["bank heading and credentials", "Banque : Banque Exemple ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX"],
    ["both explicit credentials without heading", "Banque Exemple ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX"],
    ["empty Fax", "Fax :"],
    ["complete contact", "Contact : Camille Exemple"],
    ["order reference", "Commande : CMD-2026-001 ; Contact : Camille Exemple"],
    ["client reference", "Reference client : CLI-2026-001"],
    ["delivery reference", "Bon de livraison : LIV-2026-001"],
    ["name-free acknowledgment", "Nous vous remercions de votre confiance"],
  ])("consumes %s as a whole finite field", async (_name, text) => {
    const { invoice } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(true);
  });

  it("account credentials do not establish an unknown name's bank/issuer identity", async () => {
    const { invoice, selection } = await fixture({ replacements: { "Banque : Banque Exemple": "Camille Exemple ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX" } });
    selection.judgments.nativeRemainder = "unknown";
    expect(supported(invoice)).toBe(false);
  });

  it("cannot borrow an empty contact value from an unrelated next baseline", async () => {
    const { invoice } = await fixture({ additions: [{ text: "Contact :", x: 40, y: 350 }, { text: "Camille Exemple", x: 40, y: 320 }] });
    expect(supported(invoice)).toBe(false);
  });

  it("consumes a split complete contact through its original shared baseline", async () => {
    const { invoice } = await fixture({ additions: [{ text: "E-mail :", x: 40, y: 350 }, { text: "exemple@test.invalid", x: 245, y: 350 }] });
    expect(supported(invoice)).toBe(true);
  });

  // Each extra case mutates printed PDF source, never a success catalog.
  it.each([[365, true], [364.999, false], [408.33, true], [408.331, false]] as const)("bounds horizontal run anchor %s at half a glyph", async (x, want) => {
    const { invoice } = await fixture({ replacements: { "6,125": "" }, additions: [{ text: "10", x, y: 644 }] });
    expect(supported(invoice)).toBe(want);
  });

  it.each([[26.171875, true], [26.172, false]] as const)("bounds adjacent same-parent bank fields at 1.5 glyphs (%s)", async (distance, want) => {
    const { invoice } = await fixture({ replacements: { "Banque : Banque Exemple": "", "IBAN : FR76 0000 0000 0000 0000 0000 000": "", "BIC : EXEMFRPPXXX": "" }, additions: [
      { text: "Banque : Banque Exemple", x: 40, y: 350 },
      { text: "IBAN : FR76 0000 0000 0000 0000 0000 000", x: 40, y: 350 - distance },
      { text: "BIC : EXEMFRPPXXX", x: 40, y: 350 - 2 * distance },
    ] });
    expect(supported(invoice)).toBe(want);
  });

  it("supports one body atom containing two distinct original runs in separate columns", async () => {
    const { invoice, catalog } = await fixture({ replacements: {
      "Farine exemple": "Farine exemple en sac pour cuisine locale", "kg": "", "6,125": "", "12,25": "", "A": "",
      "Pommes exemple": "", "1": "", "3,5": "", "3,50": "", "B": "",
    } });
    const body = catalog.baselineRows.find(row => row.text.startsWith("Farine exemple"))!;
    expect(body.fragments).toHaveLength(1);
    expect(body.fragments[0]!.itemIds).toHaveLength(2);
    expect(supported(invoice)).toBe(true);
  });

  it.each(["header", "body"])("rejects a single unsegmented %s run that cannot establish two columns", async part => {
    const replacements: Record<string, string> = part === "header"
      ? { "Designation": "Designation Quantite Unite Prix HT Montant HT TVA", "Quantite": "", "Unite": "", "Prix HT": "", "Montant HT": "", "TVA": "" }
      : { "Farine exemple": "Farine exemple 2 kg 10 20 A", "2": "", "kg": "", "6,125": "", "12,25": "", "A": "", "Pommes exemple": "", "1": "", "3,5": "", "3,50": "", "B": "" };
    const { invoice } = await fixture({ replacements });
    expect(supported(invoice)).toBe(false);
  });

  it("totals are complete baselines without merchandise column alignment", async () => {
    const { invoice } = await fixture({ replacements: { "15,75": "" }, additions: [{ text: "23,5", x: 545, y: 602 }] });
    expect(supported(invoice)).toBe(true);
  });

  it.each(["partial header", "partial totals", "skipped body", "invented baseline", "totals before body"])("rejects %s even with plausible positive roles", async mutation => {
    const { invoice, selection, atoms } = await fixture();
    if (mutation === "partial header") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.text === "Quantite")!.atomId)!.role = "administrative";
    if (mutation === "partial totals") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.text === "23,50")!.atomId)!.role = "administrative";
    if (mutation === "skipped body") selection.table.bodyBaselineIds.shift();
    if (mutation === "invented baseline") selection.table.bodyBaselineIds[0] = "invented";
    if (mutation === "totals before body") selection.table.totalsBaselineIds = [selection.table.headerBaselineId];
    expect(supported(invoice)).toBe(false);
  });

  it("supports a whole literal seller name containing a company word", async () => {
    const name = "Societe Synthetique des Champs";
    const { invoice, selection, atoms } = await fixture({ replacements: { [seller]: name } });
    invoice.seller.name = printed(name);
    const atom = atoms.find(atom => atom.text === name)!;
    selection.assignments.find(item => item.atomId === atom.atomId)!.role = "issuer_header";
    selection.issuerNameAddressAtomIds.push(atom.atomId);
    expect(supported(invoice)).toBe(true);
  });

  it("accounts for an explicitly bounded configured buyer contact without making it buyer proof", async () => {
    const { invoice } = await fixture({ additions: [{ text: "Contact : Restaurant Exemple", x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    "Commande : CMD-2026-001 ; Contact : Camille Exemple ; Contact : Autre Personne",
    "Contact : Camille Exemple ; Contact : Autre Personne",
    "Banque Exemple ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX ; Camille Exemple",
  ])("rejects a second name-bearing field in one complete ancillary atom: %s", async text => {
    const { invoice } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["labelled titled contact", "Contact : Mme Camille Exemple"],
    ["email containing a company word", "E-mail : facture@societe.invalid"],
  ])("consumes %s within the whole contact field", async (_name, text) => {
    const { invoice } = await fixture({ additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(true);
  });

  it.each(["12 rue des Sources Mme Camille", "12 rue des Sources SAS Autre", "75002 Paris Mme Camille", "12 rue des Sources M. Camille"])("rejects explicit party suffix in an issuer postal atom: %s", async text => {
    const old = text.startsWith("12") ? "12 rue des Sources" : "75002 Paris";
    const { invoice } = await fixture({ replacements: { [old]: text } });
    expect(supported(invoice)).toBe(false);
  });

  it("cannot use RCS/capital/APE alone as the required labelled seller identifier", async () => {
    const { invoice } = await fixture({ replacements: {
      [legal]: "SARL au capital de 10 000 EUR ; R.C.S. Paris 123 456 789",
      "TVA : FR00123456789 ; APE : 4639B": "APE : 4639B",
    } });
    invoice.seller.taxId = null;
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    "Banque : Banque Exemple SAS Autre ; IBAN : FR76 0000 0000 0000 0000 0000 000 ; BIC : EXEMFRPPXXX",
    "Farine exemple SAS Autre",
  ])("cannot hide a company-form suffix in complete bank/table syntax: %s", async text => {
    const { invoice } = await fixture(text.startsWith("Farine") ? { replacements: { "Farine exemple": text } }
      : { additions: [{ text, x: 40, y: 350 }] });
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["number marker", { "Facture SYN-2026-001": "Facture n° SYN-2026-001" }],
    ["leading number marker", { "Facture SYN-2026-001": "N° Facture SYN-2026-001" }],
    ["ISO invoice date", { "Date facture : 01/09/2026": "Date facture : 2026-09-01" }],
    ["date without colon", { "Date facture : 01/09/2026": "Date facture 01/09/2026" }],
    ["complete combined reference/date", { "Facture SYN-2026-001": "Facture SYN-2026-001 du 01/09/2026", "Date facture : 01/09/2026": "" }],
  ])("reuses complete frame agreement for %s", async (_name, replacements) => {
    const { invoice, selection, atoms } = await fixture({ replacements });
    const sourceFrame = atoms.find(atom => /^(?:N° )?Facture /.test(atom.text) && !atom.text.startsWith("Facture a"))!;
    selection.assignments.find(item => item.atomId === sourceFrame.atomId)!.role = "invoice_metadata";
    if (!selection.invoiceAnchorAtomIds.includes(sourceFrame.atomId)) selection.invoiceAnchorAtomIds.push(sourceFrame.atomId);
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    ["Farine exemple", "Farine exemple M. Camille"],
    ["Banque : Banque Exemple", "Banque : Banque Exemple M. Camille"],
  ])("retains the abbreviated personal title inside the complete field: %s", async (old, text) => {
    const { invoice } = await fixture({ replacements: { [old]: text } });
    expect(supported(invoice)).toBe(false);
  });

  it("cannot skip a complete ancillary baseline between merchandise and totals", async () => {
    const { invoice, catalog, selection } = await fixture({ additions: [{ text: "Paiement : virement", x: 40, y: 616 }] });
    const intervening = catalog.baselineRows.findIndex(row => row.text === "Paiement : virement");
    expect(intervening).toBe(catalog.baselineRows.findIndex(row => row.id === selection.table.bodyBaselineIds.at(-1)) + 1);
    expect(supported(invoice)).toBe(false);
  });

  it("inspects a personal title split between complete merchandise atoms on a shared baseline", async () => {
    const { invoice, selection, catalog, atoms } = await fixture({ replacements: { "Farine exemple": "M.", "2": "Camille" } });
    const title = atoms.find(atom => atom.text === "M.")!;
    const row = catalog.baselineRows.find(row => row.id === title.baselineId)!;
    expect(row.fragments.some(fragment => fragment.text === "Camille")).toBe(true);
    selection.table.bodyBaselineIds.unshift(row.id);
    for (const atom of atoms.filter(atom => atom.baselineId === row.id)) selection.assignments.find(item => item.atomId === atom.atomId)!.role = "merchandise";
    expect(supported(invoice)).toBe(false);
  });

  it.each(["recipientRole", "legalIssuerRelation", "nativeRemainder", "imageNativeAgreement", "nonNativeContent"] as const)("requires independent %s judgment", async field => {
    const { invoice, selection } = await fixture();
    (selection.judgments as Record<string, string>)[field] = "unknown";
    expect(supported(invoice)).toBe(false);
  });

  it.each(["missing atom", "duplicate atom", "buyer snippet", "unknown", "other_party", "missing baseline", "duplicate baseline", "extra header role"])("rejects %s ownership", async mutation => {
    const { invoice, selection, atoms } = await fixture();
    if (mutation === "missing atom") selection.assignments.pop();
    if (mutation === "duplicate atom") selection.assignments.push(selection.assignments[0]!);
    if (mutation === "buyer snippet") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.text === "9 rue des Jardins")!.atomId)!.role = "administrative";
    if (mutation === "unknown" || mutation === "other_party") selection.assignments[0]!.role = mutation;
    if (mutation === "missing baseline") selection.table.bodyBaselineIds.pop();
    if (mutation === "duplicate baseline") selection.table.bodyBaselineIds.push(selection.table.bodyBaselineIds[0]!);
    if (mutation === "extra header role") selection.assignments.find(item => item.atomId === atoms.find(atom => atom.text === "Fax :")!.atomId)!.role = "issuer_header";
    expect(supported(invoice)).toBe(false);
  });

  it.each([[30, true], [41.171875, true], [41.172, false], [45, false]] as const)("bounds table baseline gap %s", async (bodyGap, want) => {
    const { invoice } = await fixture({ bodyGap });
    expect(supported(invoice)).toBe(want);
  });

  it("keeps non-monetary syntax out of party proof", async () => {
    const { invoice } = await fixture({ replacements: { "6,125": "10,0", "12,25": "20,0", "3,5": "", "3,50": "" } });
    expect(supported(invoice)).toBe(true);
  });

  it.each([
    ["footer-only IDs", (_invoice: ExtractedInvoice, selection: NativePartySelectionMercurial) => { selection.issuerNameAddressAtomIds = selection.issuerNameAddressAtomIds.slice(1); }],
    ["seller tax mismatch", (invoice: ExtractedInvoice) => { invoice.seller.taxId = printed("FR00987654321"); }],
    ["personal buyer", (invoice: ExtractedInvoice) => { invoice.buyer.name = printed("Mme Camille"); }],
    ["foreign buyer", (invoice: ExtractedInvoice) => { invoice.buyer.name = printed("Restaurant Etranger"); }],
  ])("withholds proof for %s", async (_name, change) => {
    const { invoice, selection } = await fixture();
    (change as (invoice: ExtractedInvoice, selection: NativePartySelectionMercurial) => void)(invoice, selection);
    expect(supported(invoice)).toBe(false);
  });

  it.each(["missing unit", "unsupported HT", "unsupported NET amount", "asserted unsupported basis", "arithmetic conflict", "provider issue"])("party proof leaves %s financially blocked", async mutation => {
    const { invoice } = await fixture();
    const line = invoice.lines[0]!;
    if (mutation === "missing unit") line.quantityUnit = null;
    if (mutation === "unsupported HT") line.netAmount = printed("20", "Montant TTC ligne : 20");
    if (mutation === "unsupported NET amount") { line.unitPriceColumn = printed("NET HT"); line.priceBasis = null; line.netAmount = printed("20"); }
    if (mutation === "asserted unsupported basis") line.priceBasis = { unit: "kg", quantity: "100", evidence: [{ page: 1, text: line.rawText }] };
    if (mutation === "arithmetic conflict") line.netAmount = printed("25");
    if (mutation === "provider issue") invoice.issues = ["provider original issue"];
    expect(supported(invoice)).toBe(true);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.lines[0]!.unitPrice).toBeNull();
    expect(assessed.extracted.issues).toEqual(invoice.issues);
  });
});

// Model roles below are synthetic judgments; each field still comes from a real
// positioned PDF, with the source/catalog/issuer/table gates exercised unchanged.
async function ancillaryFixture(fields: Array<{ text: string; x?: number; y?: number; role?: "contact" | "payment" | "administrative" }>, reverseDrawing = false,
  options: NativePartyPdfOptions = {}) {
  const additions = fields.map((field, index) => ({ text: field.text, x: field.x ?? 40, y: field.y ?? 350 - index * 14 }));
  const result = await fixture({ ...options, additions: [...options.additions ?? [], ...additions] }, reverseDrawing);
  for (const atom of result.atoms) {
    const field = fields.find((_, index) => atom.itemIds.some(id => {
      const item = result.catalog.nativeLayout.items.find(item => item.id === id)!;
      return item.transform[4] === additions[index]!.x && item.transform[5] === additions[index]!.y;
    }));
    if (field) result.selection.assignments.find(item => item.atomId === atom.atomId)!.role = field.role ?? "payment";
  }
  return result;
}
const iban = "FR76 0000 0000 0000 0000 0000 000";
const bic = "EXEMFRPPXXX";

describe("bounded native ancillary recovery", () => {
  it.each([false, true])("consumes the complete canonical split-parent telephone with reverse drawing %s", async reversed => {
    const { invoice, catalog, atoms } = await ancillaryFixture([
      { text: "Telephone :", x: 40, y: 350, role: "contact" },
      { text: "01 00 00 00 00", x: 245, y: 350, role: "contact" },
    ], reversed);
    const row = catalog.baselineRows.find(row => row.text.startsWith("Telephone :") && row.bounds.y0 > 400)!;
    const members = atoms.filter(atom => atom.baselineId === row.id);
    expect(row.fragments.map(fragment => fragment.text)).toEqual(["Telephone :", "01 00 00 00 00"]);
    expect(new Set(members.map(atom => atom.parentRegionId)).size).toBe(2);
    if (reversed) expect(members.map(atom => atom.text)).toEqual(["01 00 00 00 00", "Telephone :"]);
    expect(nativePartyCorroboration(JSON.parse(JSON.stringify(invoice)), identity).supported).toBe(true);
  });

  it.each([
    ["bank-change notice", ["ATTENTION CHANGEMENT DE BANQUE POUR LES VIREMENTS"]],
    ["three-row headed notice", ["Notes :", "ATTENTION CHANGEMENT DE BANQUE", "POUR LES VIREMENTS"]],
    ["wrapped debit notice", ["POUR LES PRÉLÈVEMENTS,", "VOUS N'AVEZ RIEN À FAIRE"]],
    ["two methods", ["Moyen de règlement : virement bancaire, prélèvement"]],
    ["accented valid date", ["Date limite de règlement : 29/02/2024"]],
    ["wrapped valid date", ["Date limite de règlement :", "01-01-0001"]],
    ["IBAN then BIC", [`IBAN : ${iban}`, `BIC : ${bic}`]],
    ["SWIFT then IBAN", [`SWIFT : ${bic}`, `IBAN : ${iban}`]],
    ["semicolon identifiers", [`IBAN : ${iban} ; BIC : ${bic}`]],
    ["pipe identifiers", [`SWIFT : ${bic} | IBAN : ES0000000000000000000000`]],
  ] as const)("supports only the complete strict %s", async (_name, lines) => {
    const { invoice } = await ancillaryFixture(lines.map(text => ({ text })));
    expect(nativePartyCorroboration(invoice, identity)).toEqual({ supported: true, reasons: [], identityVersion: "synthetic-v1" });
  });

  it.each([
    ["orphan notes", ["Notes :"]],
    ["notice missing ending", ["ATTENTION CHANGEMENT DE BANQUE POUR LES"]],
    ["notice second sentence", ["ATTENTION CHANGEMENT DE BANQUE POUR LES VIREMENTS. Merci"]],
    ["notice bare name", ["ATTENTION CHANGEMENT DE BANQUE POUR LES VIREMENTS Camille Exemple"]],
    ["debit beneficiary", ["POUR LES PRÉLÈVEMENTS, VOUS N'AVEZ RIEN À FAIRE ; Titulaire : Camille Exemple"]],
    ["mode duplicate", ["Moyen de règlement : virement bancaire, virement bancaire"]],
    ["mode unknown", ["Moyen de règlement : virement bancaire, espèces"]],
    ["mode trailing name", ["Moyen de règlement : virement bancaire, prélèvement Camille Exemple"]],
    ["date invalid leap", ["Date limite de règlement : 29/02/2023"]],
    ["date impossible day", ["Date limite de règlement : 31/04/2026"]],
    ["date year zero", ["Date limite de règlement : 01/01/0000"]],
    ["date mixed separators", ["Date limite de règlement : 01/01-2026"]],
    ["date missing colon", ["Date limite de règlement 01/01/2026"]],
    ["date duplicated", ["Date limite de règlement : 01/01/2026 02/01/2026"]],
    ["date trailing name", ["Date limite de règlement : 01/01/2026 Camille Exemple"]],
    ["bank missing kind", [`IBAN : ${iban}`]],
    ["bank invalid grouping", [`IBAN : FR7 60000 0000 0000 0000 0000 0000 ; BIC : ${bic}`]],
    ["bank lowercase", [`IBAN : ${iban.toLowerCase()} ; BIC : ${bic}`]],
    ["bank BIC lowercase", [`IBAN : ${iban} ; BIC : ${bic.toLowerCase()}`]],
    ["bank unknown country", [`IBAN : DE0000000000000000000000 ; BIC : ${bic}`]],
    ["bank extra empty clause", [`IBAN : ${iban} ; BIC : ${bic} ;`]],
    ["bank holder clause", [`IBAN : ${iban} ; BIC : ${bic} ; Titulaire : Camille Exemple`]],
    ["bank wrapped value", ["IBAN : FR76 0000 0000", "0000 0000 0000 000", `BIC : ${bic}`]],
    ["four-row notice", ["Notes :", "ATTENTION CHANGEMENT", "DE BANQUE POUR LES", "VIREMENTS"]],
    ["intervening prose", ["ATTENTION CHANGEMENT DE BANQUE", "Merci pour votre confiance", "POUR LES VIREMENTS"]],
  ] as const)("withholds complete %s", async (_name, lines) => {
    const { invoice } = await ancillaryFixture(lines.map(text => ({ text })));
    expect(supported(invoice)).toBe(false);
  });

  it.each(["contact", "administrative"] as const)("payment recovery cannot use %s role", async role => {
    const { invoice } = await ancillaryFixture([{ text: "ATTENTION CHANGEMENT DE BANQUE POUR LES VIREMENTS", role }]);
    expect(supported(invoice)).toBe(false);
  });

  it.each([
    ["third duplicate", [`IBAN : ${iban}`, `BIC : ${bic}`, `IBAN : ${iban}`]],
    ["fourth pair", [`IBAN : ${iban}`, `BIC : ${bic}`, `IBAN : ${iban}`, `BIC : ${bic}`]],
    ["partial third", [`IBAN : ${iban}`, `BIC : ${bic}`, "SWIFT :"]],
    ["conflicting third", [`IBAN : ${iban}`, `BIC : ${bic}`, "BIC : AUTRFRPPXXX"]],
    ["duplicate kinds", [`BIC : ${bic}`, `SWIFT : ${bic}`]],
    ["consumed legacy prefix", ["Banque : Banque Exemple", `IBAN : ${iban}`, `BIC : ${bic}`, `IBAN : ${iban}`, `BIC : ${bic}`]],
  ] as const)("rejects the maximal source bank run with %s", async (_name, lines) => {
    const { invoice, atoms } = await ancillaryFixture(lines.map(text => ({ text })), false, { replacements: {
      "Banque : Banque Exemple": "", "IBAN : FR76 0000 0000 0000 0000 0000 000": "", "BIC : EXEMFRPPXXX": "",
    } });
    const members = atoms.filter(atom => atom.itemIds.some(id => {
      const item = invoice.nativePartySource!.nativeLayout.items.find(item => item.id === id)!;
      return item.transform[5] <= 350 && item.transform[5] >= 350 - (lines.length - 1) * 14;
    }));
    expect(new Set(members.map(atom => atom.parentRegionId)).size).toBe(1);
    expect(supported(invoice)).toBe(false);
  });

  it("does not open the reordered legacy named-bank branch", async () => {
    const suffix = `Exemple David ; IBAN : ${iban} ; BIC : ${bic}`;
    const { invoice, atoms, catalog } = await ancillaryFixture([
      { text: "Banque : Banque", x: 40, y: 350 }, { text: suffix, x: 150, y: 350 },
    ], true);
    const row = catalog.baselineRows.find(row => row.text.startsWith("Banque : Banque") && row.bounds.y0 > 400)!;
    expect(row.fragments.map(fragment => fragment.text)).toEqual(["Banque : Banque", suffix]);
    expect(atoms.filter(atom => atom.baselineId === row.id).map(atom => atom.text)).toEqual([suffix, "Banque : Banque"]);
    expect(supported(invoice)).toBe(false);
  });

  it("characterizes the legacy wider named-bank grammar on its original complete group", async () => {
    const { invoice } = await ancillaryFixture([{ text: `Banque : Banque Exemple David ; IBAN : ${iban} ; BIC : ${bic}` }]);
    expect(supported(invoice)).toBe(true);
  });

  it("characterizes the unchanged unaccented legacy impossible-date positive", async () => {
    const { invoice } = await ancillaryFixture([{ text: "Date limite de reglement : 31/02/2026" }]);
    expect(supported(invoice)).toBe(true);
  });

  it("canonical contact omits only an independently proven buyer neighbor", async () => {
    const { invoice, catalog } = await ancillaryFixture([
      { text: "Telephone :", x: 40, y: 748, role: "contact" },
      { text: "01 00 00 00 00", x: 245, y: 748, role: "contact" },
    ], true, { replacements: { "Fax :": "" } });
    expect(catalog.baselineRows.find(row => row.text.includes("Telephone :") && row.text.includes("75001 Paris"))!.fragments.map(fragment => fragment.text)).toEqual([
      "Telephone :", "01 00 00 00 00", "75001 Paris",
    ]);
    expect(supported(invoice)).toBe(true);
  });

  it.each(["mixed role", "unconsumed name", "compound contact"])("canonical contact cannot hide %s", async mutation => {
    const fields: Parameters<typeof ancillaryFixture>[0] = [
      { text: "Telephone :", x: 40, y: 350, role: "contact" },
      { text: mutation === "compound contact" ? "01 00 00 00 00 ; Fax :" : "01 00 00 00 00", x: 245, y: 350,
        role: mutation === "mixed role" ? "administrative" : "contact" },
    ];
    if (mutation === "unconsumed name") fields.push({ text: "Camille Exemple", x: 440, y: 350, role: "contact" });
    const { invoice } = await ancillaryFixture(fields, true);
    expect(supported(invoice)).toBe(false);
  });

  it.each(["absent", "duplicate", "ordered-item mismatch"])("rejects %s canonical fragment membership", async mutation => {
    const { invoice, catalog } = await ancillaryFixture([
      { text: "Telephone :", x: 40, y: 350, role: "contact" },
      { text: "01 00 00 00 00", x: 245, y: 350, role: "contact" },
    ], true);
    const row = catalog.baselineRows.find(row => row.text.startsWith("Telephone :") && row.bounds.y0 > 400)!;
    if (mutation === "absent") row.fragments.pop();
    if (mutation === "duplicate") row.fragments.push(row.fragments[0]!);
    if (mutation === "ordered-item mismatch") row.fragments[0]!.itemIds = row.fragments[1]!.itemIds;
    expect(supported(invoice)).toBe(false);
  });

  it.each([[10.5, false], [26.171875, true], [26.172, false], [40, false]] as const)("bounds strict payment wrap geometry %s", async (distance, want) => {
    const { invoice } = await ancillaryFixture([
      { text: "ATTENTION CHANGEMENT DE BANQUE", y: 350 },
      { text: "POUR LES VIREMENTS", y: 350 - distance },
    ]);
    expect(supported(invoice)).toBe(want);
  });

  it.each(["cross parent", "reversed rows", "intervening consumed row", "mixed role"])("cannot construct payment around %s", async mutation => {
    const fields: Parameters<typeof ancillaryFixture>[0] = [
      { text: "ATTENTION CHANGEMENT DE BANQUE", y: 350 },
      { text: "POUR LES VIREMENTS", y: mutation === "reversed rows" ? 364 : mutation === "intervening consumed row" ? 322 : 336,
        x: mutation === "cross parent" ? 350 : 40, role: mutation === "mixed role" ? "administrative" : "payment" },
    ];
    if (mutation === "intervening consumed row") fields.push({ text: "Commande : CMD-2026-001", y: 336 });
    const { invoice, selection, atoms } = await ancillaryFixture(fields);
    if (mutation === "intervening consumed row") selection.assignments.find(assignment =>
      atoms.find(atom => atom.atomId === assignment.atomId)!.text.startsWith("Commande :"))!.role = "invoice_metadata";
    expect(supported(invoice)).toBe(false);
  });

  it.each([false, true])("supports one complete split-parent identifier baseline with reverse drawing %s", async reversed => {
    const { invoice, atoms } = await ancillaryFixture([
      { text: `IBAN : ${iban} ;`, x: 40, y: 350 },
      { text: `BIC : ${bic}`, x: 350, y: 350 },
    ], reversed);
    expect(new Set(atoms.filter(atom => atom.bounds.y0 > 480 && atom.bounds.y0 < 500).map(atom => atom.parentRegionId)).size).toBe(2);
    expect(supported(invoice)).toBe(true);
  });

  it.each(["IBAN :", `BIC : ${bic}`])("shared-parent adjacent %s extends a split-parent pair", async extension => {
    const { invoice, atoms } = await ancillaryFixture([
      { text: `IBAN : ${iban} ;`, x: 40, y: 350 },
      { text: `BIC : ${bic}`, x: 350, y: 350 },
      { text: extension, x: 350, y: 336 },
    ]);
    const first = atoms.find(atom => atom.text === `BIC : ${bic}` && atom.itemIds.some(id =>
      invoice.nativePartySource!.nativeLayout.items.find(item => item.id === id)!.transform[5] === 350))!;
    expect(atoms.some(atom => atom.baselineId !== first.baselineId && atom.parentRegionId === first.parentRegionId && atom.text === extension)).toBe(true);
    expect(supported(invoice)).toBe(false);
  });

  it.each([false, true])("rejects overlapping two-pair bank runs with reverse drawing %s", async reversed => {
    const pair = `IBAN : ${iban} ; BIC : ${bic}`;
    const { invoice, catalog, atoms, selection } = await ancillaryFixture([
      { text: pair, y: 350 }, { text: pair, y: 339.5 },
    ], reversed, { replacements: {
      "Banque : Banque Exemple": "", "IBAN : FR76 0000 0000 0000 0000 0000 000": "", "BIC : EXEMFRPPXXX": "",
    } });
    const rows = catalog.baselineRows.filter(row => row.text === pair);
    expect(rows).toHaveLength(2);
    expect(catalog.baselineRows.indexOf(rows[1]!)).toBe(catalog.baselineRows.indexOf(rows[0]!) + 1);
    expect(rows[1]!.bounds.y0 - rows[0]!.bounds.y1).toBe(-0.671875);
    const members = atoms.filter(atom => rows.some(row => row.id === atom.baselineId));
    expect(members).toHaveLength(2);
    expect(new Set(members.map(atom => atom.parentRegionId)).size).toBe(1);
    expect(members.every(atom => selection.assignments.find(item => item.atomId === atom.atomId)!.role === "payment")).toBe(true);
    expect(nativePartyCorroboration(invoice, identity).supported).toBe(false);
  });

  it.each([false, true])("rejects a consumed legacy identifier overlapping the new pair with reverse drawing %s", async reversed => {
    const pair = `IBAN : ${iban} ; BIC : ${bic}`;
    const { invoice, catalog, atoms } = await ancillaryFixture([
      { text: "Banque : Banque Exemple", y: 378 }, { text: `IBAN : ${iban}`, y: 364 },
      { text: `BIC : ${bic}`, y: 350 }, { text: pair, y: 339.5 },
    ], reversed, { replacements: {
      "Banque : Banque Exemple": "", "IBAN : FR76 0000 0000 0000 0000 0000 000": "", "BIC : EXEMFRPPXXX": "",
    } });
    const preceding = catalog.baselineRows.find(row => row.text === `BIC : ${bic}`)!;
    const current = catalog.baselineRows.find(row => row.text === pair)!;
    expect(catalog.baselineRows.indexOf(current)).toBe(catalog.baselineRows.indexOf(preceding) + 1);
    expect(current.bounds.y0 - preceding.bounds.y1).toBe(-0.671875);
    expect(new Set(atoms.filter(atom => atom.baselineId === preceding.id || atom.baselineId === current.id)
      .map(atom => atom.parentRegionId)).size).toBe(1);
    // Legacy consumes the complete named-bank prefix before the new pair is
    // attempted; its original BIC occurrence still participates in lookbehind.
    expect(nativePartyCorroboration(invoice, identity).supported).toBe(false);
  });

  it("preserves genuinely separated complete identifier records", async () => {
    const pair = `IBAN : ${iban} ; BIC : ${bic}`;
    const { invoice, catalog, atoms } = await ancillaryFixture([
      { text: pair, y: 350 }, { text: pair, y: 323.828 },
    ], false, { replacements: {
      "Banque : Banque Exemple": "", "IBAN : FR76 0000 0000 0000 0000 0000 000": "", "BIC : EXEMFRPPXXX": "",
    } });
    const rows = catalog.baselineRows.filter(row => row.text === pair);
    expect(rows[1]!.bounds.y0 - rows[0]!.bounds.y1).toBeGreaterThan(15);
    expect(new Set(atoms.filter(atom => rows.some(row => row.id === atom.baselineId)).map(atom => atom.parentRegionId)).size).toBe(2);
    expect(supported(invoice)).toBe(true);
  });

  it("preserves disjoint-parent records with overlapping vertical bounds", async () => {
    const pair = `IBAN : ${iban} ; BIC : ${bic}`;
    const { invoice, catalog, atoms } = await ancillaryFixture([
      { text: pair, x: 40, y: 350 }, { text: `SWIFT : ${bic} | IBAN : ES0000000000000000000000`, x: 350, y: 342 },
    ], false, { glyphSize: 8, replacements: {
      "Banque : Banque Exemple": "", "IBAN : FR76 0000 0000 0000 0000 0000 000": "", "BIC : EXEMFRPPXXX": "",
    } });
    const rows = catalog.baselineRows.filter(row => row.text === pair || row.text.startsWith("SWIFT :"));
    expect(rows).toHaveLength(2);
    expect(rows[1]!.bounds.y0 - rows[0]!.bounds.y1).toBeLessThan(0);
    expect(new Set(atoms.filter(atom => rows.some(row => row.id === atom.baselineId)).map(atom => atom.parentRegionId)).size).toBe(2);
    expect(supported(invoice)).toBe(true);
  });

  it("allows independent disjoint-parent complete records", async () => {
    const { invoice } = await ancillaryFixture([
      { text: `IBAN : ${iban} ; BIC : ${bic}`, x: 40, y: 350 },
      { text: `SWIFT : ${bic} | IBAN : ES0000000000000000000000`, x: 350, y: 336 },
    ], false, { glyphSize: 8 });
    expect(supported(invoice)).toBe(true);
  });

  it.each([299, 300, 301])("characterizes reader padding removal at requested byte length %s", async length => {
    // The fixed grammar has no 300-character valid literal. The reader also
    // removes this padding; requested byte lengths cannot establish an isolated
    // accepted 300-character incoming candidate or a byte-level bound.
    const field = "Moyen de règlement : virement bancaire, prélèvement";
    const { invoice, catalog } = await ancillaryFixture([{ text: field + " ".repeat(length - field.length) }]);
    const incoming = catalog.baselineRows.find(row => row.text.startsWith("Moyen de"))!.fragments.map(fragment => fragment.text).join(" ");
    expect(incoming).toBe(field);
    expect(supported(invoice)).toBe(true);
  });

  it.each(["\u0000", "\u0001", "\u200b", "\u2028", "\u2029", "\ufffd"])("characterizes actual native control boundary %j", async character => {
    const marker = "SYNTHETIC ANCILLARY FIELD";
    const field = `ATTENTION CHANGEMENT${character} DE BANQUE POUR LES VIREMENTS`;
    const result = await fixture({ additions: [{ text: marker, x: 40, y: 350 }] }, false,
      bytes => unicodePdfField(bytes, marker, field));
    if (!result.catalog) { expect(supported(result.invoice)).toBe(false); return; }
    const row = result.catalog.baselineRows.find(row => row.bounds.y0 > 480 && row.bounds.y0 < 500)!;
    result.selection.assignments.forEach(assignment => {
      if (result.atoms.find(atom => atom.atomId === assignment.atomId)!.baselineId === row.id) assignment.role = "payment";
    });
    const incoming = row.fragments.map(fragment => fragment.text).join(" ");
    if (character === "\u2028" || character === "\u2029" || character === "\u200b") {
      expect(incoming).toBe("ATTENTION CHANGEMENT DE BANQUE POUR LES VIREMENTS");
      expect(supported(result.invoice)).toBe(true);
    } else {
      expect(incoming).toContain(character);
      expect(supported(result.invoice)).toBe(false);
    }
  });

  it.each(["source binding", "opaque issue", "conflict", "native image disagreement", "relevant image", "buyer", "issuer", "table"])(
    "payment recovery preserves %s veto", async mutation => {
      const { invoice, selection } = await ancillaryFixture([{ text: "ATTENTION CHANGEMENT DE BANQUE POUR LES VIREMENTS" }]);
      if (mutation === "source binding") (invoice.nativePartyObservation as NativePartyObservationMercurial).sourceHash = "0".repeat(64);
      if (mutation === "opaque issue") selection.issues.push("original issue");
      if (mutation === "conflict") selection.conflicts.push("original conflict");
      if (mutation === "native image disagreement") selection.judgments.imageNativeAgreement = "unknown";
      if (mutation === "relevant image") selection.judgments.nonNativeContent = "unknown";
      if (mutation === "buyer") invoice.buyer.name = printed("Mme Camille");
      if (mutation === "issuer") selection.issuerNameAddressAtomIds.shift();
      if (mutation === "table") selection.table.bodyBaselineIds.pop();
      expect(supported(invoice)).toBe(false);
    },
  );

});
