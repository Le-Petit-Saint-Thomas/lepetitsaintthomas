import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import type { AssessmentIdentity, NativePartyObservation, NativePartySelection } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { nativePartyCorroboration } from "./native-party-billing";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { readPdf } from "./pdf";

const identity: AssessmentIdentity = { buyerNames: ["LE PETIT SAINT THOMAS"], buyerTaxIds: [], buyerPostalIdentities: [{
  version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["LE PETIT SAINT THOMAS"],
  addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"],
}] };

async function legacyInvoice(actual: string, coaddressee?: string) {
  const bytes = syntheticPdf([
    "Fournisseur synthetique", "8 avenue des Nuages", "69001 Ville Fictive", "TVA FR00000000000",
    "", "", "Facture SYN-2026-001", "Date facture : 01/09/2026",
    "", "", actual, ...(coaddressee ? [coaddressee] : []), "12 rue des Tests", "75001 Ville Exemple", "France",
    "", "", "Designation Quantite PU HT Montant HT", "Cafe synthetique 8 kg 30.52 195.36",
    "", "", "Total HT : 195.36",
  ]);
  const [page] = await readPdf(bytes);
  const hash = createHash("sha256").update(bytes).digest("hex");
  const catalog = buildNativePartyCatalog(page!, hash)!;
  expect(catalog).not.toBeNull();
  const find = (part: string) => catalog.regions.find(region => region.rows.some(row => row.text.includes(part)))!.id;
  const billingRegionId = find(actual), issuer = find("Fournisseur synthetique"), anchor = find("Facture ");
  const selection: NativePartySelection = {
    assignments: catalog.regions.map(region => ({ regionId: region.id, role: region.id === billingRegionId ? "billing"
      : region.id === issuer ? "legal_issuer" : region.id === anchor ? "invoice_metadata"
        : region.rows.some(row => /Designation|Cafe/.test(row.text)) ? "merchandise" : "totals" })),
    billingRegionId, issuerLegalRegionIds: [issuer], invoiceAnchorRegionIds: [anchor],
    judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
      imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [],
  };
  const observation: NativePartyObservation = { version: 1, provenance: "native-anchored-model-role", sourceHash: hash,
    catalogHash: catalog.catalogHash, imageHash: "a".repeat(64), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
    model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z", documentId: "document-synthetic",
    invoiceId: "invoice-synthetic", page: 1, complete: true, selection };
  return syntheticInvoice({ seller: { name: printed("Fournisseur synthetique"), taxId: printed("FR00000000000"), address: null },
    buyer: { name: printed([actual, coaddressee].filter(Boolean).join(" ")), taxId: null, address: null },
    nativePartyReviewRequested: true, nativePartySource: catalog, nativePartyObservation: observation,
    sourceContext: { exclusivePages: [1], nativePages: [{ page: 1, text: catalog.nativeText }] } });
}

test.each([
  ["LE PETIT SAINT THOMAS", "LE PETIT ST THOMAS CAMILLE EXEMPLE"],
  ["LE PETIT ST THOMAS CAMILLE EXEMPLE", "LE PETIT ST THOMAS"],
  ["LE PETIT ST THOMAS CAMILLE EXEMPLE", "LE PETIT ST THOMAS ALEX EXEMPLE"],
  ["LE PETIT SAINT THOMAS", "LE PETIT ST THOMAS"],
])("legacy native billing binds the complete printed buyer %s instead of %s", async (actual, observed) => {
  const invoice = await legacyInvoice(actual);
  expect(nativePartyCorroboration(invoice, identity).supported).toBe(true);
  invoice.buyer.name = printed(observed, actual);
  const before = structuredClone(invoice);
  expect(nativePartyCorroboration(invoice, identity).supported).toBe(false);
  expect(invoice).toEqual(before);
});

test("legacy native billing retains every actual recipient name line", async () => {
  const invoice = await legacyInvoice("LE PETIT ST THOMAS", "CAMILLE ET ALEX EXEMPLE");
  expect(nativePartyCorroboration(invoice, identity).supported).toBe(true);
  invoice.buyer.name = printed("LE PETIT ST THOMAS", "LE PETIT ST THOMAS\nCAMILLE ET ALEX EXEMPLE");
  expect(nativePartyCorroboration(invoice, identity).supported).toBe(false);
});
