import { expect, it } from "vitest";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { assessInvoice } from "./assessment";
import { hasSupportedNetAmountEvidence } from "./net-amount-evidence";
import { hasSupportedQuantityEvidence } from "./unit-evidence";

const header = "Designation | Quantite | Unite | Prix NET | Montant HT";
const row = "Article exemple | 2 | kg | 6 | 12";
const ownAmount = `${header}\n${row}`;
const line = () => syntheticLine({
  description: printed("Article exemple", row), supplierReference: null,
  quantity: printed("2", "Quantite facturee : 2 kg"), quantityUnit: printed("kg", "Quantite facturee : 2 kg"),
  unitPrice: printed("6"), unitPriceColumn: printed("Prix NET"), priceBasis: null,
  discounts: [], netAmount: printed("12", ownAmount), rawText: row,
});
const invoice = () => syntheticInvoice({ lines: [line()], totals: { net: printed("12"), tax: null, gross: null } });
const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };

// The instruction clarification must not become an alternative admission path.
it.each([
  ["detached generic pair", "Montant | 12", false],
  ["detached HT pair", "Montant HT | 12", false],
  ["full generic amount column", ownAmount.replace("Montant HT", "Montant"), false],
  ["own complete HT row", ownAmount, true],
  ["different row", ownAmount.replace("Article exemple", "Autre article"), false],
  ["rate-column leakage", `${header}\nArticle exemple | 2 | kg | 12 | 6`, false],
  ["other row amount", `${header}\nArticle exemple | 2 | kg | 6 | 10\nAutre article | 1 | kg | 12 | 12`, false],
] as const)("requires source amount role and own-row context: %s", (_name, quote, supported) => {
  const current = invoice();
  current.lines[0]!.netAmount = printed("12", quote);
  expect(hasSupportedNetAmountEvidence(current.lines[0]!)).toBe(supported);
  expect(assessInvoice(current, identity).lines[0]!.unitPrice).toBe(supported ? "6.00000000" : null);
});

it.each([
  ["literal heading/newline/own row with trailing blank", `${header} | Note\n${row} |`, true, true],
  ["flattened heading loses amount alignment but retains inline quantity", `${header} | Note | ${row} |`, true, false],
  ["detached amount without own row", "Montant HT | 12", false, false],
  ["competing quantities hold despite one complete own amount row", `${header}\n${row}\nArticle exemple | 3 | kg | 6 | 18`, false, true],
] as const)("preserves headed-row source boundaries: %s", (_name, quote, quantitySupported, amountSupported) => {
  const current = line(); const before = structuredClone(current);
  current.quantity = printed("2", quote); current.netAmount = printed("12", quote);
  expect(hasSupportedQuantityEvidence(current)).toBe(quantitySupported);
  expect(hasSupportedNetAmountEvidence(current)).toBe(amountSupported);
  const assessed = assessInvoice(syntheticInvoice({ lines: [current], totals: { net: printed("12"), tax: null, gross: null } }), identity).lines[0]!;
  expect(assessed.unitPrice).toBe(quantitySupported && amountSupported ? "6.00000000" : null);
  expect(current.quantity.value).toBe(before.quantity!.value);
  expect(current.netAmount.value).toBe(before.netAmount!.value);
  expect(current.quantity.evidence[0]!.text).toBe(quote);
});

it.each([
  ["mixed product mass", "Quantite 2 ; produit 5 kg", "kg", false],
  ["own billed unit", "Quantite facturee : 2 kg", "Quantite facturee : 2 kg", true],
  ["price denominator", "Quantite 2", "Prix NET / kg", false],
] as const)("preserves descriptive mass without borrowing billed quantity semantics: %s", (_name, quote, unitQuote, supported) => {
  const current = invoice();
  const product = current.lines[0]!;
  product.description = printed("Article exemple format 5 kg", "Article exemple format 5 kg");
  product.rawText = "Article exemple format 5 kg ; Quantite facturee : 2 kg ; Prix NET / kg : 6 ; Montant HT : 12";
  product.netAmount = printed("12", ownAmount.replace("Article exemple", product.description.value));
  product.quantity = printed("2", quote);
  product.quantityUnit = printed("kg", unitQuote);
  const before = structuredClone(current);
  expect(hasSupportedQuantityEvidence(product)).toBe(supported);
  expect(assessInvoice(current, identity).lines[0]!.unitPrice).toBe(supported ? "6.00000000" : null);
  expect(current).toEqual(before);
});

it.each(["unknown unit", "unknown pack", "global issue", "line issue", "unknown charge", "mismatch"])("complete observation context retains %s veto", mode => {
  const current = invoice();
  if (mode === "unknown unit") current.lines[0]!.quantityUnit = null;
  if (mode === "unknown pack") current.lines[0]!.quantityUnit = printed("pack", "2 colis");
  if (mode === "global issue") current.issues = ["unresolved source context"];
  if (mode === "line issue") current.lines[0]!.issues = ["unresolved measurement role"];
  if (mode === "unknown charge") current.charges = [syntheticLine({ id: "charge", kind: "unknown", netAmount: null })];
  if (mode === "mismatch") current.totals.net = printed("13");
  expect(assessInvoice(current, identity).lines[0]!.unitPrice).toBeNull();
});
