import { describe, expect, it } from "vitest";
import type { ExtractedInvoice } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { billingIdentityEvidence, hasSupportedBillingIdentity } from "./billing";

const recipient = "Restaurant synthétique";
const complete = `Adresse de facturation\n${recipient}\n14 rue Fictive\n44000 Exemple`;
const invoice = (quote: string, changes: Partial<ExtractedInvoice> = {}) => syntheticInvoice({
  buyer: { name: printed(recipient, quote), taxId: null, address: null },
  ...changes,
});

describe("native billing evidence state", () => {
  it("has neither positive nor unsupported parsed blocks when no billing block exists", () => {
    const input = invoice(recipient);
    expect(billingIdentityEvidence(input)).toEqual({ supported: false, hasUnsupportedBlocks: false, unsupportedBlocks: [] });
    expect(hasSupportedBillingIdentity(input)).toBe(false);
  });

  it("reports a matching complete block without an unsupported block", () => {
    const input = invoice(complete);
    expect(billingIdentityEvidence(input)).toEqual({ supported: true, hasUnsupportedBlocks: false, unsupportedBlocks: [] });
    expect(hasSupportedBillingIdentity(input)).toBe(true);
  });

  it("keeps positive evidence separate from a competing recipient", () => {
    const input = invoice(complete, { evidence: [{ page: 1, text: "Facturé à : Mme Claire Exemple\n20 rue Autre" }] });
    const state = billingIdentityEvidence(input);
    expect(state.supported).toBe(true);
    expect(state.hasUnsupportedBlocks).toBe(true);
    expect(state.unsupportedBlocks).toMatchObject([{ page: 1, sourceKind: "billing_block", recipient: ["Mme Claire Exemple"], complete: true }]);
    expect(hasSupportedBillingIdentity(input)).toBe(false);
  });

  it("retains a malformed or incomplete billing block as unsupported evidence", () => {
    const input = invoice("Facturé à | Livré à\nRestaurant synthétique");
    const state = billingIdentityEvidence(input);
    expect(state).toMatchObject({ supported: false, hasUnsupportedBlocks: true,
      unsupportedBlocks: [{ sourceKind: "billing_block", complete: false }] });
    expect(hasSupportedBillingIdentity(input)).toBe(false);
  });

  it("allows only the existing same-page compatible empty address fragment", () => {
    const input = invoice(complete, { evidence: [{ page: 1, text: "Adresse de facturation" }] });
    expect(billingIdentityEvidence(input)).toEqual({ supported: true, hasUnsupportedBlocks: false, unsupportedBlocks: [] });
    expect(hasSupportedBillingIdentity(input)).toBe(true);
  });

  it("reports a conflicting empty address fragment without erasing the complete match", () => {
    const input = invoice(complete, { evidence: [{ page: 1, text: "Facturé à | Livré à\n20 rue Autre | 14 rue Fictive" }] });
    const state = billingIdentityEvidence(input);
    expect(state).toMatchObject({ supported: true, hasUnsupportedBlocks: true,
      unsupportedBlocks: [{ sourceKind: "billing_block", recipient: [], fragment: true, address: "20 rue autre" }] });
    expect(hasSupportedBillingIdentity(input)).toBe(false);
  });

  it("distinguishes an empty contact-layout placeholder from a competing billing identity", () => {
    const attention = invoice(complete, { evidence: [{ page: 1,
      text: "Contact : Mme Claire Exemple\nClient : Restaurant synthétique\n14 rue Fictive" }] });
    const placeholder = billingIdentityEvidence(attention);
    expect(placeholder).toMatchObject({ supported: true, hasUnsupportedBlocks: true,
      unsupportedBlocks: [{ sourceKind: "other_role_placeholder", recipient: [], complete: false, fragment: false }] });
    expect(hasSupportedBillingIdentity(attention)).toBe(false);

    const competing = billingIdentityEvidence(invoice(complete, { evidence: [{ page: 1,
      text: "Facturé à : Mme Claire Exemple\n20 rue Autre" }] }));
    expect(competing.unsupportedBlocks).toMatchObject([{ sourceKind: "billing_block", recipient: ["Mme Claire Exemple"] }]);
  });

  it("does not make parsed conflicting billing evidence disappear when the buyer is missing", () => {
    const input = invoice(recipient, { buyer: { name: null, taxId: null, address: null },
      evidence: [{ page: 1, text: "Facturé à : Mme Claire Exemple\n20 rue Autre" }] });
    const state = billingIdentityEvidence(input);
    expect(state).toMatchObject({ supported: false, hasUnsupportedBlocks: true,
      unsupportedBlocks: [{ sourceKind: "billing_block", recipient: ["Mme Claire Exemple"] }] });
    expect(hasSupportedBillingIdentity(input)).toBe(false);
  });
});
