import { describe, expect, it } from "vitest";
import { assessedInvoiceSchema, type ExtractedInvoice, type ExtractedLine, type PackFactor } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";

const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const factor = (amount: string, fromUnit: PackFactor["fromUnit"], toUnit: PackFactor["toUnit"]): PackFactor => ({ factor: amount, fromUnit, toUnit, evidence: [{ page: 1, text: `${amount} ${toUnit}/${fromUnit}` }] });
const line = (overrides: Partial<ExtractedLine> = {}) => syntheticLine({ discounts: [], unitPrice: null, unitPriceColumn: null, priceBasis: null, ...overrides });
const invoice = (product: ExtractedLine, overrides: Partial<ExtractedInvoice> = {}) => syntheticInvoice({ lines: [product], totals: { net: product.netAmount, tax: null, gross: null }, ...overrides });
const assess = (product: ExtractedLine, overrides: Partial<ExtractedInvoice> = {}) => assessInvoice(invoice(product, overrides), identity);

describe("evidenced price assessment", () => {
  it("uses the effective coffee net amount, including rounded discounted unit arithmetic", () => {
    const input = syntheticInvoice();
    const result = assessInvoice(input, identity);
    expect(result).toMatchObject({ status: "accepted", reconciliation: "matched", lines: [{ baseQuantity: "8", unit: "kg", unitPrice: "24.42000000", status: "ready" }] });
    expect(result.lines[0].printed).toEqual(input.lines[0]);
    expect(assessedInvoiceSchema.safeParse(result).success).toBe(true);
    expect(input.lines[0].unitPrice?.value).toBe("30.52");
  });

  it("converts 18 bottles of 75 cL into 13.5 L at 15.60 per L", () => {
    expect(assess(line({ quantity: printed("18"), quantityUnit: printed("piece"), packFactors: [factor("75", "piece", "cL")], netAmount: printed("210.60"), unitPrice: printed("11.70"), unitPriceColumn: printed("PU HT"), priceBasis: { unit: "piece", quantity: "1", evidence: [{ page: 1, text: "bouteille" }] } })).lines[0]).toMatchObject({ status: "ready", baseQuantity: "13.5", unit: "L", unitPrice: "15.60000000" });
  });

  it("does not divide a sack price expressed per kg twice", () => {
    expect(assess(line({ quantity: printed("1"), quantityUnit: printed("pack"), packFactors: [factor("5", "pack", "kg")], packaging: printed("Sac 5 kg"), unitPrice: printed("3"), unitPriceColumn: printed("PU/kg"), priceBasis: { unit: "kg", quantity: "1", evidence: [{ page: 1, text: "PU/kg" }] }, netAmount: printed("15") })).lines[0]).toMatchObject({ status: "ready", baseQuantity: "5", unit: "kg", unitPrice: "3.00000000" });
  });

  it.each([
    ["Sacs poubelle 130 L", "C/5X20", [factor("5", "pack", "pack"), factor("20", "pack", "piece")], "100", "0.20000000", [{ value: "130", unit: "L", kind: "capacity", evidence: [{ page: 1, text: "Sacs poubelle 130 L" }] }]],
    ["Papier cuisson", "C/500", [factor("500", "pack", "piece")], "500", "0.04000000", []],
  ] as const)("counts %s from its package factors, never from capacity", (description, packaging, packFactors, quantity, price, nonContentMeasurements) => {
    expect(assess(line({ description: printed(description), packaging: printed(packaging), quantity: printed("1"), quantityUnit: printed("pack"), packFactors: [...packFactors], nonContentMeasurements: nonContentMeasurements.map((measurement) => ({ ...measurement, evidence: [...measurement.evidence] })), netAmount: printed("20") })).lines[0]).toMatchObject({ status: "ready", unit: "piece", baseQuantity: quantity, unitPrice: price });
  });

  it.each([
    ["g", "2500", "kg", "2.5", "8.00000000"],
    ["mg", "1000000", "kg", "1", "20.00000000"],
    ["l", "2", "L", "2", "10.00000000"],
    ["dL", "20", "L", "2", "10.00000000"],
    ["dl", "20", "L", "2", "10.00000000"],
    ["cl", "200", "L", "2", "10.00000000"],
    ["mL", "2000", "L", "2", "10.00000000"],
    ["ml", "2000", "L", "2", "10.00000000"],
  ] as const)("normalizes printed %s without changing the evidence", (rawUnit, quantity, unit, baseQuantity, unitPrice) => {
    const result = assess(line({ quantity: printed(quantity), quantityUnit: printed(rawUnit), netAmount: printed("20") })).lines[0];
    expect(result).toMatchObject({ status: "ready", unit, baseQuantity, unitPrice, printed: { quantity: { value: quantity }, quantityUnit: { value: rawUnit } } });
  });

  it.each([
    { quantityUnit: printed("pack" as const), packaging: printed("Carton sans détail") },
    { quantity: null },
    { quantityUnit: null },
    { netAmount: null },
    { quantity: printed("0") },
    { quantity: printed("-2") },
    { netAmount: printed("-1") },
    { issues: ["uncertain price basis"] },
  ])("keeps uncertain articles visible with no price: %j", (changes) => {
    const result = assess(line(changes)).lines[0];
    expect(result).toMatchObject({ status: "incomplete", unitPrice: null, description: "Café synthétique" });
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it("does not manufacture base quantity by dividing amount by the printed price", () => {
    expect(assess(line({ quantity: null, unitPrice: printed("10"), netAmount: printed("20") })).lines[0]).toMatchObject({ baseQuantity: null, unitPrice: null });
  });

  it("does not accept a contradictory net price column as authority", () => {
    expect(assess(line({ quantity: printed("2"), unitPrice: printed("10"), unitPriceColumn: printed("PU NET HT"), priceBasis: { unit: "kg", quantity: "1", evidence: [{ page: 1, text: "PU/kg" }] }, netAmount: printed("30") })).lines[0]).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("reconciles product amounts, fees and global discounts without treating taxes as merchandise", () => {
    const result = assess(line({ netAmount: printed("100") }), { charges: [line({ id: "fee", kind: "fee", netAmount: printed("5") }), line({ id: "discount", kind: "discount", netAmount: printed("10") }), line({ id: "tax", kind: "tax", netAmount: printed("19") })], totals: { net: printed("95"), tax: printed("19"), gross: printed("114") } });
    expect(result.reconciliation).toBe("matched");
    expect(result.lines.map((row) => row.status)).toEqual(["ready", "excluded", "excluded", "excluded"]);
    expect(result.lines[0].unitPrice).toBe("12.50000000");
  });

  it.each([["10.02", "matched", "ready"], ["10.03", "mismatch", "incomplete"]] as const)("allows at most two cents total discrepancy: %s", (total, reconciliation, status) => {
    const result = assess(line({ netAmount: printed("10") }), { totals: { net: printed(total), tax: null, gross: null } });
    expect(result.reconciliation).toBe(reconciliation);
    expect(result.lines[0].status).toBe(status);
  });

  it("withholds all prices when invoice charges are missing or totals disagree", () => {
    for (const overrides of [
      { charges: [line({ id: "fee", kind: "fee" as const, netAmount: null })] },
      { totals: { net: printed("195.36"), tax: printed("10"), gross: printed("999") } },
    ]) expect(assess(line(), overrides).lines[0].unitPrice).toBeNull();
  });

  it("does not admit an unknown line kind", () => {
    expect(assess(line({ kind: "unknown" })).lines[0]).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("reports decimal overflow explicitly rather than throwing or storing invalid precision", () => {
    const result = assess(line({ quantity: printed("99999999999999999999"), quantityUnit: printed("pack"), packFactors: [factor("500", "pack", "piece")] }));
    expect(result.lines[0]).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
    expect(result.lines[0].reasons).toContain("base_quantity_out_of_range");
    expect(assessedInvoiceSchema.safeParse(result).success).toBe(true);
  });
});

describe("trusted document eligibility", () => {
  it("requires trusted buyer identity even if the extractor says purchase", () => {
    expect(assessInvoice(syntheticInvoice())).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
    expect(assessInvoice(syntheticInvoice(), { buyerNames: ["Different business"], buyerTaxIds: [] }).status).toBe("indeterminate");
  });

  it("excludes the restaurant as seller even when mislabeled a purchase", () => {
    expect(assessInvoice(syntheticInvoice({ seller: { name: printed("Restaurant synthétique"), taxId: null, address: null } }), identity)).toMatchObject({ status: "excluded", lines: [{ status: "excluded", unitPrice: null }] });
  });

  it.each(["credit_note", "delivery_note", "order", "quote", "price_list", "membership"] as const)("excludes %s", (kind) => {
    expect(assessInvoice(syntheticInvoice({ kind }), identity).status).toBe("excluded");
  });

  it("excludes a sale with role-consistent parties", () => {
    const sale = syntheticInvoice({ kind: "sales_invoice",
      seller: { name: printed("Restaurant synthétique", "Émetteur : Restaurant synthétique"), taxId: null, address: null },
      buyer: { name: printed("Client synthétique", "Facturé à : Client synthétique"), taxId: null, address: null } });
    expect(assessInvoice(sale, identity).status).toBe("excluded");
  });

  it.each([{ number: null }, { date: null }, { currency: null }, { kind: "unknown" as const }, { seller: { name: null, taxId: null, address: null } }])("withholds prices with incomplete invoice identity: %j", (changes) => {
    expect(assessInvoice(syntheticInvoice(changes), identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it("matches trusted tax identity across formatting while rejecting a conflicting tax id", () => {
    const invoiceByTax = syntheticInvoice({ buyer: { name: printed("Restaurant synthétique", "Client : Restaurant synthétique"), taxId: printed("FR 12 345"), address: null } });
    expect(assessInvoice(invoiceByTax, { buyerNames: [], buyerTaxIds: ["FR12345"] }).status).toBe("accepted");
    expect(assessInvoice(invoiceByTax, { ...identity, buyerTaxIds: ["FR999"] }).status).toBe("indeterminate");
  });

  it("keeps distinct descriptions, packs, and suppliers as separate variants", () => {
    const first = assess(line({ description: printed("Thé vert"), supplierReference: printed("TEA"), packaging: printed("100 g") }));
    const second = assess(line({ description: printed("Thé noir"), supplierReference: printed("TEA"), packaging: printed("100 g") }));
    const third = assess(line({ description: printed("Thé vert"), supplierReference: printed("TEA"), packaging: printed("500 g") }));
    const fourth = assess(line({ description: printed("Thé vert"), supplierReference: printed("TEA"), packaging: printed("100 g") }), { seller: { name: printed("Other supplier"), taxId: printed("FR999"), address: null } });
    expect(new Set([first, second, third, fourth].map((item) => item.lines[0].variantKey)).size).toBe(4);
  });
});

describe("ambiguous observations remain incomplete", () => {
  it("does not treat disconnected or contradictory package factors as ordinary pieces", () => {
    for (const factors of [
      [factor("5", "pack", "kg")],
      [factor("5", "pack", "piece"), factor("2", "kg", "L")],
    ]) expect(assess(line({ quantityUnit: printed("piece"), packFactors: factors })).lines[0]).toMatchObject({ status: "incomplete", unitPrice: null, baseQuantity: null });
  });

  it("leaves quantity already expressed in kg unchanged when the package states 5 kg", () => {
    expect(assess(line({ quantity: printed("5"), quantityUnit: printed("kg"), packFactors: [factor("5", "pack", "kg")], netAmount: printed("15") })).lines[0]).toMatchObject({ status: "ready", baseQuantity: "5", unitPrice: "3.00000000" });
  });

  it("never admits invalid discounts merely because a printed price matches the net", () => {
    expect(assess(line({ quantity: printed("2"), netAmount: printed("20"), unitPrice: printed("10"), unitPriceColumn: printed("PU HT"), priceBasis: { unit: "kg", quantity: "1", evidence: [{ page: 1, text: "par kg" }] }, discounts: [{ kind: "percent", value: "120", evidence: [{ page: 1, text: "120 %" }] }] })).lines[0]).toMatchObject({ status: "incomplete", unitPrice: null });
  });

  it("keeps package variants separate even when packaging text is missing but factors differ", () => {
    const first = assess(line({ quantityUnit: printed("pack"), packFactors: [factor("50", "pack", "piece")] }));
    const second = assess(line({ quantityUnit: printed("pack"), packFactors: [factor("100", "pack", "piece")] }));
    expect(first.lines[0].variantKey).not.toBe(second.lines[0].variantKey);
  });

  it("distinguishes namesake suppliers by their documented addresses when tax ids are absent", () => {
    const first = assess(line(), { seller: { name: printed("Supplier"), taxId: null, address: printed("1 rue A") } });
    const second = assess(line(), { seller: { name: printed("Supplier"), taxId: null, address: printed("2 rue B") } });
    expect(first.supplierKey).not.toBe(second.supplierKey);
  });

  it("does not normalize a quantity below storage precision to zero", () => {
    expect(assess(line({ quantity: printed("0.00000001"), quantityUnit: printed("mg") })).lines[0]).toMatchObject({ status: "incomplete", baseQuantity: null, unitPrice: null });
  });

  it("rejects structurally missing observations at the contract boundary", () => {
    const input = syntheticInvoice();
    delete (input.lines[0] as Partial<ExtractedLine>).issues;
    expect(() => assessInvoice(input, identity)).toThrow();
  });

  it("does not admit a price that overflows Decimal(28,8)", () => {
    expect(assess(line({ quantity: printed("0.00000001"), netAmount: printed("99999999999999999999") })).lines[0]).toMatchObject({ status: "incomplete", unitPrice: null, reasons: ["unit_price_out_of_range"] });
  });

  it("treats a valid zero-price free product as ready", () => {
    expect(assess(line({ netAmount: printed("0") })).lines[0]).toMatchObject({ status: "ready", unitPrice: "0.00000000" });
  });

  it("uses amount discounts as line amounts and preserves sequential percent discounts", () => {
    const product = line({ quantity: printed("2"), netAmount: printed("139"), unitPrice: printed("100"), unitPriceColumn: printed("PU brut HT"), priceBasis: { unit: "kg", quantity: "1", evidence: [{ page: 1, text: "par kg" }] }, discounts: [
      { kind: "percent", value: "20", evidence: [{ page: 1, text: "20%" }] },
      { kind: "percent", value: "10", evidence: [{ page: 1, text: "10%" }] },
      { kind: "amount", value: "5", evidence: [{ page: 1, text: "5 EUR" }] },
    ] });
    expect(assess(product).lines[0]).toMatchObject({ status: "ready", unitPrice: "69.50000000" });
  });
});

describe("reviewed printed price authority", () => {
  const discounted = (column: string, net: string) => line({
    quantity: printed("2"), quantityUnit: printed("kg"), unitPrice: printed("100"),
    unitPriceColumn: printed(column),
    priceBasis: { unit: "kg", quantity: "1", evidence: [{ page: 1, text: "par kg" }] },
    discounts: [{ kind: "percent", value: "20", evidence: [{ page: 1, text: "remise 20%" }] }],
    netAmount: printed(net),
  });
  it("vetoes gross price equality when the documented discount contradicts the net", () => {
    expect(assess(discounted("PU HT avant remise", "200")).lines[0]).toMatchObject({ status: "incomplete", unitPrice: null });
    expect(assess(discounted("PU HT avant remise", "160")).lines[0]).toMatchObject({ status: "ready", unitPrice: "80.00000000" });
  });
  it("accepts the legitimate net column counterpart without applying its discount again", () => {
    expect(assess(discounted("PU NET HT", "200")).lines[0]).toMatchObject({ status: "ready", unitPrice: "100.00000000" });
    expect(assess(discounted("PU NET HT", "160")).lines[0]).toMatchObject({ status: "incomplete", unitPrice: null });
  });
  it("does not treat an unknown column as net to bypass an observed discount", () => {
    expect(assess(discounted("PU HT", "200")).lines[0]).toMatchObject({ status: "incomplete", unitPrice: null });
  });
  it("retains an evidenced net price through legitimate rounding of the line amount", () => {
    const product = line({ quantity: printed("0.333"), unitPrice: printed("15"), unitPriceColumn: printed("PU NET HT/kg"), priceBasis: { unit: "kg", quantity: "1", evidence: [{ page: 1, text: "PU NET HT/kg" }] }, netAmount: printed("5.00") });
    expect(assess(product).lines[0]).toMatchObject({ status: "ready", unitPrice: "15.00000000", netAmount: "5.00" });
    expect(assess({ ...product, unitPriceColumn: printed("PU brut HT") }).lines[0]).toMatchObject({ status: "ready", unitPrice: "15.01501502" });
  });
  it("normalizes the evidenced net rate using its own documented basis", () => {
    const product = line({ quantity: printed("0.333"), unitPrice: printed("1.50"), unitPriceColumn: printed("PU NET HT/100g"), priceBasis: { unit: "g", quantity: "100", evidence: [{ page: 1, text: "PU NET HT/100g" }] }, netAmount: printed("5.00") });
    expect(assess(product).lines[0]).toMatchObject({ status: "ready", unitPrice: "15.00000000" });
  });
});
