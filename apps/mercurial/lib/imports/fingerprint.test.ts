import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { buildNativePartyCatalog } from "../extraction/native-party-catalog";
import { readPdf } from "../extraction/pdf";
import { invoiceFingerprint } from "./fingerprint";

describe("invoice business fingerprint", () => {
  it("ignores private source and review provenance while preserving quantity and price conflicts", async () => {
    const original = syntheticInvoice();
    const reviewed = structuredClone(original);
    const pdf = syntheticPdf(["Synthetic issuer", "", "Synthetic buyer", "", "Facture SYN-001"]);
    const sourceHash = createHash("sha256").update(pdf).digest("hex");
    reviewed.nativePartySource = buildNativePartyCatalog((await readPdf(pdf))[0]!, sourceHash)!;
    reviewed.nativePartyReviewRequested = true;
    reviewed.nativePartyObservation = {
      version: 1, provenance: "native-anchored-model-role", sourceHash: "a".repeat(64), catalogHash: "b".repeat(64),
      imageHash: "c".repeat(64), requestHash: "d".repeat(64), responseHash: "e".repeat(64),
      model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z", documentId: reviewed.documentId,
      invoiceId: reviewed.id, page: 1, complete: true,
      selection: { assignments: [], billingRegionId: "r0", issuerLegalRegionIds: ["r1"], invoiceAnchorRegionIds: ["r2"],
        judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
          imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] },
    };
    reviewed.sourceContext = { exclusivePages: [1], nativePages: [{ page: 1, text: "private source" }] };
    reviewed.sourceContext!.providerModel = "deepseek-v4.1-flash";
    const repeated = structuredClone(reviewed);
    repeated.sourceContext!.providerModel = "gpt-6-luna";
    repeated.nativePartyObservation!.observedAt = "2026-10-01T00:00:00.000Z";
    repeated.nativePartyObservation!.requestHash = "f".repeat(64);
    repeated.nativePartyObservation!.responseHash = "1".repeat(64);
    repeated.nativePartyReviewRequested = undefined;
    repeated.nativePartySource = undefined;
    repeated.sourceContext!.nativePages[0]!.text = "other private source";
    expect(invoiceFingerprint(original)).toBe(invoiceFingerprint(reviewed));
    expect(invoiceFingerprint(reviewed)).toBe(invoiceFingerprint(repeated));
    const changedPrice = structuredClone(reviewed);
    changedPrice.lines[0]!.netAmount!.value = "200";
    expect(invoiceFingerprint(changedPrice)).not.toBe(invoiceFingerprint(reviewed));
    const changedQuantity = structuredClone(reviewed);
    changedQuantity.lines[0]!.quantity!.value = "9";
    expect(invoiceFingerprint(changedQuantity)).not.toBe(invoiceFingerprint(reviewed));
  });
});
