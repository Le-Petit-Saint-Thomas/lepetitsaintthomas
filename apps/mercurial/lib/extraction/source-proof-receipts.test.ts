import { expect, test } from "vitest";
import { syntheticInvoice } from "../test-fixtures/mercurial";

test("a JSON approval and a structurally copied capability cannot grant source authority", async () => {
  const api = await import("./source-proof-receipts");
  expect(typeof api.verifiedNativeSourceV3Amounts).toBe("function");
  const invoice = syntheticInvoice();
  const identity = { buyerNames: ["LE PETIT SAINT THOMAS"], buyerTaxIds: [] };
  expect(api.verifiedNativeSourceV3Amounts(invoice, identity, { supported: true })).toBeNull();
  expect(api.verifiedNativeSourceV3Amounts(invoice, identity, JSON.parse('{"verified":true}'))).toBeNull();
});

import { hasSupportedInvoiceBilling } from "./billing-support";

test("a private V3 binding itself retains the native inspection obligation", () => {
  const invoice = syntheticInvoice();
  expect(hasSupportedInvoiceBilling(invoice)).toBe(true);
  invoice.nativeSourceV3 = {} as never;
  expect(hasSupportedInvoiceBilling(invoice)).toBe(false);
});
