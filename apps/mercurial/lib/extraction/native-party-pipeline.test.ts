import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { extractionResultSchema, type ExtractedInvoice, type NativePartyObservationMercurial, type NativePartySelectionMercurial, type AssessmentIdentity, type NativePartyCatalog, type NativePartyObservation, type NativePartySelection, type PdfSource } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { assessInvoice } from "../pricing/assessment";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { nativePartyCorroboration, canInspectNativePartyCatalog } from "./native-party-billing";
import { visualBillingCorroboration } from "./visual-billing";
import { readPdf, type PdfPage } from "./pdf";
import { nativePartyPdf } from "../testing/native-party-pdf";
import { nativePartyAtoms } from "./native-party-atoms";
import { inferNativePartyAtomSelection } from "./native-party-atom-provider";
import { ExtractionError, type ExtractionErrorCode } from "./errors";
import { listDocumentPage, type ImportDependencies } from "../imports";
import type { MercurialTransaction } from "../mercurial/data";
import { extractInvoices, type ExtractionDependencies } from "./index";
import type { VisualPartyObservation } from "../contracts";

// Keep the public serializer real while isolating the auth/service boundary.
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
afterEach(() => { vi.unstubAllEnvs(); });

const fixtureLines = [
  "Fournisseur synthetique", "8 avenue des Nuages", "69001 Ville Fictive", "TVA FR00000000000",
  "", "", "Facture SYN-2026-001", "Date facture : 01/09/2026",
  "", "", "Restaurant synthetique", "A l'attention de Camille Exemple",
  "12 rue des Tests", "75001 Ville Exemple", "France",
  "", "", "Designation Quantite PU HT Montant HT", "Cafe synthetique 8 kg 30.52 195.36",
  "", "", "Total HT : 195.36",
];
const bytes = syntheticPdf(fixtureLines);
const digest = (value: Uint8Array) => createHash("sha256").update(value).digest("hex");
const source: PdfSource = { id: "document-synthetic", hash: digest(bytes), origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes };
const identity: AssessmentIdentity = { buyerNames: ["Restaurant synthetique"], buyerTaxIds: [], buyerPostalIdentities: [{
  version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant synthetique"],
  addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"],
}] };
const image = `data:image/png;base64,${Buffer.from("synthetic image").toString("base64")}`;
function positionedPdf(lines: Array<[number, number, string]> = [
    [40, 760, "Fournisseur synthetique"], [40, 744, "8 avenue des Nuages"], [40, 728, "69001 Ville Fictive"], [40, 712, "TVA FR00000000000"],
    [40, 650, "Facture SYN-2026-001"], [40, 634, "Date facture : 01/09/2026"],
    [330, 760, "Restaurant synthetique"], [330, 744, "A l'attention de Camille Exemple"],
    [330, 728, "12 rue des Tests"], [330, 712, "75001 Ville Exemple"], [330, 696, "France"],
    [40, 500, "Designation Quantite PU HT Montant HT"], [40, 484, "Cafe synthetique 8 kg 30.52 195.36"],
    [40, 400, "Total HT : 195.36"],
    [40, 270, "IBAN :"], [330, 270, "FR7630006000011234567890189"],
    [40, 200, "E-mail :"], [330, 200, "factures@example.fr"],
  ], extraStream = ""): Buffer {
  const stream = [...lines.map(([x, y, text]) => `BT /F1 11 Tf ${x} ${y} Td (${text}) Tj ET`), extraStream].join("\n");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; }
  const startxref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF`;
  return Buffer.from(pdf);
}
const financial = () => syntheticInvoice({
  seller: { name: printed("Fournisseur synthetique"), taxId: printed("FR00000000000"), address: printed("8 avenue des Nuages, 69001 Ville Fictive, France") },
  buyer: { name: printed("Restaurant synthetique"), taxId: null, address: null },
});
const selection = (catalog: NativePartyCatalog): NativePartySelection => {
  const find = (part: string) => catalog.regions.find(region => region.rows.some(row => row.text.includes(part)))!.id;
  const billingRegionId = find("Restaurant synthetique");
  const legal = find("Fournisseur synthetique");
  const anchor = find("Facture ");
  return { assignments: catalog.regions.map(region => ({ regionId: region.id, role: region.id === billingRegionId ? "billing"
    : region.id === legal ? "legal_issuer" : region.id === anchor ? "invoice_metadata"
      : region.rows.some(row => /Designation|Cafe/.test(row.text)) ? "merchandise" : "totals" })),
    billingRegionId, issuerLegalRegionIds: [legal], invoiceAnchorRegionIds: [anchor],
    judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
    imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
};

async function runFixture(lines: string[], change?: (choice: NativePartySelection, catalog: NativePartyCatalog) => void,
  changeFinancial?: (value: ReturnType<typeof financial>) => void,
  changeObservation?: (value: NativePartyObservation) => void) {
  const input = syntheticPdf(lines);
  const document: PdfSource = { ...source, hash: digest(input), readBytes: async () => input };
  const original = financial();
  changeFinancial?.(original);
  let nativeCalls = 0;
  const result = await extractInvoices(document, { trustedIdentity: identity, renderPage: async () => image,
    infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
    inferPartyPanels: async () => { throw new Error("Visual party request must be replaced"); },
    inferNativeParties: async (_page, catalog) => {
      nativeCalls++;
      const choice = selection(catalog);
      change?.(choice, catalog);
      const observation = { version: 1, provenance: "native-anchored-model-role", sourceHash: document.hash, catalogHash: catalog.catalogHash,
        imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
        model: "gpt-6.1-sol", observedAt: "2026-09-30T00:00:00.000Z", documentId: document.id,
        invoiceId: original.id, page: 1, complete: true, selection: choice } satisfies NativePartyObservation;
      changeObservation?.(observation);
      return observation;
    },
  });
  return { invoice: result.invoices[0]!, original, nativeCalls };
}

// Keep this fixture's generic Date field; complete Date facture compatibility
// and historical native obligations are covered in visual-billing-admission.test.ts.
const partyBytes = syntheticPdf(fixtureLines.map(line => line.replace("Date facture :", "Date :")));
const partySource: PdfSource = { ...source, hash: digest(partyBytes), readBytes: async () => partyBytes };
const visualObservation = (): VisualPartyObservation => {
  const rectangle = { x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.8 };
  return { version: 1, provenance: "visual-model", model: "gpt-6.1-sol", observedAt: "2026-09-30T00:00:00.000Z",
    sourceHash: partySource.hash, requestHash: "b".repeat(64), responseHash: "c".repeat(64),
    images: [{ page: 1, sha256: digest(Buffer.from(image.split(",")[1]!, "base64")) }], complete: true, issues: [],
    review: { documentId: partySource.id, invoiceId: "invoice-synthetic", pages: [1], invoiceNumber: "SYN-2026-001",
      frameEvidence: [{ page: 1, quote: "Facture SYN-2026-001", rectangle }],
      panels: [
        { id: "buyer", page: 1, rectangle, roleHypothesis: "billing_recipient", issues: [],
          lines: ["Facture a :", ...fixtureLines.slice(10, 15)].map(text => ({ text, tag: "other" })) },
        { id: "issuer", page: 1, rectangle, roleHypothesis: "issuer", issues: [],
          lines: fixtureLines.slice(0, 4).map(text => ({ text, tag: "other" })) },
      ], selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["issuer"], issues: [] } };
};
const visualFinancial = () => {
  const invoice = financial();
  // Match the accepted visual fixture's separately printed issuer postal rows.
  invoice.seller.address = printed("8 avenue des Nuages\n69001 Ville Fictive");
  return invoice;
};
const partyDependencies = (overrides: Partial<ExtractionDependencies> = {}): ExtractionDependencies => ({
  trustedIdentity: identity, renderPage: async () => image,
  infer: async () => ({ complete: true, processedPages: [1], invoices: [visualFinancial()] }),
  inferPartyPanels: async () => [visualObservation()],
  inferNativeParties: async () => { throw new ExtractionError("invalid_response", "Synthetic native failure"); },
  ...overrides,
});

describe("explicit server party review mode", () => {
  it("selects the visual Codex stage with the fixed subscription profile", async () => {
    vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", "visual");
    const requests: import("../codex/contracts").CodexInferenceRequest[] = [];
    let nativeCalls = 0;
    const result = await extractInvoices(partySource, partyDependencies({ inferPartyPanels: undefined,
      inferNativeParties: async () => { nativeCalls++; return undefined; },
      codexInfer: async request => { requests.push(request); return { complete: true, inspectedPages: [1], invoices: [visualObservation().review], issues: [] }; },
    }));
    expect(nativeCalls).toBe(0); expect(requests.map(request => request.stage)).toEqual(["visual-party"]);
    const invoice = extractionResultSchema.parse(JSON.parse(JSON.stringify(result))).invoices[0]!;
    expect(invoice.visualPartyReviewRequested).toBe(true); expect(invoice.nativePartyReviewRequested).toBeUndefined();
    expect(invoice.sourceContext?.providerModel).toBe("gpt-6.1-sol");
    expect(invoice.lines).toEqual(financial().lines);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it.each([undefined, "native"])("keeps native dispatch without visual retry for mode %s", async mode => {
    vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", mode);
    let nativeCalls = 0; let visualCalls = 0;
    const result = await extractInvoices(partySource, partyDependencies({
      inferNativeParties: async () => { nativeCalls++; throw new ExtractionError("invalid_response", "Synthetic native failure"); },
      inferPartyPanels: async () => { visualCalls++; return [visualObservation()]; },
    }));
    expect([nativeCalls, visualCalls]).toEqual([1, 0]);
    expect(result.invoices[0]!.nativePartyReviewRequested).toBe(true);
    expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each(["native", "visual"] as const)("freezes %s before source work can change the environment", async mode => {
    vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", mode);
    let nativeCalls = 0; let visualCalls = 0;
    const result = await extractInvoices({ ...partySource, readBytes: async () => {
      vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", mode === "native" ? "visual" : "native");
      return partyBytes;
    } }, partyDependencies({
      inferNativeParties: async () => { nativeCalls++; throw new ExtractionError("incomplete", "Synthetic native failure"); },
      inferPartyPanels: async () => { visualCalls++; return [visualObservation()]; },
    }));
    expect([nativeCalls, visualCalls]).toEqual(mode === "native" ? [1, 0] : [0, 1]);
    expect(result.invoices[0]!.nativePartyReviewRequested).toBe(mode === "native" ? true : undefined);
  });

  it.each(["native", "visual"] as const)("explicit %s override wins over an invalid environment", async partyReviewMode => {
    vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", "invalid");
    const result = await extractInvoices(partySource, partyDependencies({ partyReviewMode }));
    expect(result.invoices[0]!.visualPartyReviewRequested).toBe(partyReviewMode === "visual" ? true : undefined);
    expect(result.invoices[0]!.nativePartyReviewRequested).toBe(partyReviewMode === "native" ? true : undefined);
  });

  it.each(["", " ", " visual", "visual ", "Visual", "NATIVE", "auto", "fallback"])("rejects invalid server mode %j before source or provider work", async mode => {
    vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", mode);
    const calls: string[] = [];
    await expect(extractInvoices({ ...partySource, readBytes: async () => { calls.push("source"); return partyBytes; } }, {
      readPdf: async () => { calls.push("pdf"); return []; },
      codexInfer: async () => { calls.push("provider"); throw new Error("Unexpected provider request"); },
    })).rejects.toMatchObject({ code: "invalid_response" });
    expect(calls).toEqual([]);
  });

  it.each(["", " visual", "Visual", "auto", null, 0, false, {}])("rejects malformed override %j before source or provider work", async mode => {
    vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", "visual");
    const calls: string[] = [];
    await expect(extractInvoices({ ...partySource, readBytes: async () => { calls.push("source"); return partyBytes; } }, {
      partyReviewMode: mode as ExtractionDependencies["partyReviewMode"],
      readPdf: async () => { calls.push("pdf"); return []; },
      codexInfer: async () => { calls.push("provider"); throw new Error("Unexpected provider request"); },
    })).rejects.toMatchObject({ code: "invalid_response" });
    expect(calls).toEqual([]);
  });

  it.each(["binding", "uncertainty", "wrong-recipient", "native-obligation"] as const)("keeps the existing %s admission gate under explicit visual selection", async kind => {
    vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", "visual");
    const observation = visualObservation();
    const original = visualFinancial();
    if (kind === "binding") observation.images[0]!.sha256 = "f".repeat(64);
    if (kind === "uncertainty") { observation.complete = false; observation.issues = ["Unclear recipient panel"]; }
    if (kind === "wrong-recipient") original.buyer.name = printed("Personne exemple", "Facture a : Personne exemple");
    const result = await extractInvoices(partySource, partyDependencies({
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferPartyPanels: async () => [observation],
    }));
    const invoice = result.invoices[0]!;
    expect(invoice.visualPartyReviewRequested).toBe(true);
    if (kind === "binding") expect(invoice.visualPartyObservation).toBeUndefined();
    else expect(invoice.visualPartyObservation).toEqual(observation);
    // Historical native obligations remain assessment authority after a mode change.
    if (kind === "native-obligation") invoice.nativePartyReviewRequested = true;
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });
});

describe("native party extraction and price admission", () => {
  it("reserves a source-bound visual reinspection after slow financial recovery", async () => {
    const document = partySource;
    const pages = await readPdf(partyBytes);
    const original = visualFinancial();
    const first = structuredClone(original);
    first.lines[0]!.quantityUnit = null;
    let financialCalls = 0, panelCalls = 0;
    const observation = visualObservation();
    vi.useFakeTimers();
    try {
      const outcome = extractInvoices(document, {
        trustedIdentity: identity, partyReviewMode: "visual",
        readPdf: async () => pages, renderPage: async () => image,
        infer: async () => {
          const initial = financialCalls++ === 0;
          await new Promise(resolve => setTimeout(resolve, 470_000));
          return { complete: true, processedPages: [1], invoices: [initial ? first : original] };
        },
        inferPartyPanels: async () => {
          const firstInspection = panelCalls++ === 0;
          await new Promise(resolve => setTimeout(resolve, 470_000));
          const result = structuredClone(observation);
          if (firstInspection) result.review.frameEvidence[0]!.quote = "Page 1 Client 42 FACTURE N° SYN-2026-001 REGLEMENT Virement";
          return [result];
        },
      }).then(value => ({ value, error: undefined }), error => ({ value: undefined, error }));
      await vi.advanceTimersByTimeAsync(1_880_000);
      const result = await outcome;
      expect(result.error).toBeUndefined();
      expect([financialCalls, panelCalls]).toEqual([2, 2]);
      const invoice = extractionResultSchema.parse(JSON.parse(JSON.stringify(result.value))).invoices[0]!;
      expect(invoice.visualPartyObservation?.review.frameEvidence).toEqual(observation.review.frameEvidence);
      expect(invoice.priorVisualPartyObservations?.[0]?.review.frameEvidence[0]?.quote)
        .toBe("Page 1 Client 42 FACTURE N° SYN-2026-001 REGLEMENT Virement");
      expect(assessInvoice(invoice, identity).status).toBe("accepted");
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it.each([
    { callerBudget: undefined, completes: true },
    { callerBudget: 900_000, completes: false },
  ])("reserves the required serial buyer check after financial recovery with caller budget $callerBudget", async ({ callerBudget, completes }) => {
    // Three individually bounded calls must fit one admitted attempt. Keep
    // the real PDF, source bindings and price assessment; only inference waits
    // are synthetic. Parallelizing them would violate the runner's busy guard.
    const pages = await readPdf(bytes);
    const original = financial();
    const first = structuredClone(original);
    first.lines[0]!.quantityUnit = null;
    let financialCalls = 0, running = false;
    const wait = async (duration: number, signal?: AbortSignal) => {
      if (running) throw new Error("Synthetic single-request runner is busy");
      running = true;
      try {
        await new Promise<void>((resolve, reject) => {
          const abort = () => { clearTimeout(timer); reject(new ExtractionError("timeout", "Synthetic cancelled inference")); };
          const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, duration);
          signal?.addEventListener("abort", abort, { once: true });
        });
      } finally { running = false; }
    };
    vi.useFakeTimers();
    try {
      const outcome = extractInvoices(source, {
        trustedIdentity: identity, timeBudgetMs: callerBudget,
        readPdf: async () => pages, renderPage: async () => image,
        infer: async (_pages, _hash, _reason, signal) => {
          const initial = financialCalls++ === 0;
          await wait(initial ? 350_000 : 330_000, signal);
          return { complete: true, processedPages: [1], invoices: [initial ? first : original] };
        },
        inferNativeParties: async (_page, catalog, _locator, signal) => {
          await wait(310_000, signal);
          return { version: 1, provenance: "native-anchored-model-role", sourceHash: source.hash, catalogHash: catalog.catalogHash,
            imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
            model: "gpt-6.1-sol", observedAt: "2026-09-30T00:00:00.000Z", documentId: source.id,
            invoiceId: original.id, page: 1, complete: true, selection: selection(catalog) } satisfies NativePartyObservation;
        },
      }).then(value => ({ value, error: undefined }), error => ({ value: undefined, error }));
      await vi.advanceTimersByTimeAsync(990_000);
      const result = await outcome;
      if (completes) {
        expect(result.error).toBeUndefined();
        const invoice = extractionResultSchema.parse(JSON.parse(JSON.stringify(result.value))).invoices[0]!;
        expect(assessInvoice(invoice, identity).status).toBe("accepted");
        expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
        expect(invoice.lines).toEqual(original.lines);
      } else expect(result.error).toMatchObject({ code: "timeout" });
      expect(running).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it.each(["billing", "legal_issuer"] as const)("rejects an unselected separate person assigned %s", async role => {
    const lines = [...fixtureLines, "", "", "Mme Durand"];
    const { invoice, nativeCalls } = await runFixture(lines, (choice, catalog) => {
      const extra = catalog.regions.find(region => region.rows.some(row => row.text === "Mme Durand"))!;
      expect(extra.id).not.toBe(choice.billingRegionId);
      expect(choice.issuerLegalRegionIds).not.toContain(extra.id);
      choice.assignments.find(item => item.regionId === extra.id)!.role = role;
    });
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each([
    ["legal ID after issuer name", "Fournisseur synthetique", "Fournisseur synthetique TVA FR00123456789"],
    ["foreign VAT after issuer name", "Fournisseur synthetique", "Fournisseur synthetique TVA DE123456789"],
    ["malformed SIREN after issuer name", "Fournisseur synthetique", "Fournisseur synthetique SIREN 1234"],
    ["RCS registration number after issuer name", "Fournisseur synthetique", "Fournisseur synthetique RCS de Ville Fictive 123456789"],
    ["person after issuer street", "8 avenue des Nuages", "8 avenue des Nuages Mme Durand"],
  ] as const)("rejects %s in a complete issuer row", async (_case, oldLine, replacement) => {
    const lines = [...fixtureLines];
    lines[lines.indexOf(oldLine)] = replacement;
    const { invoice, nativeCalls } = await runFixture(lines);
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("collects a legal ID printed after the full issuer name", async () => {
    const lines = [...fixtureLines];
    lines[lines.indexOf("Fournisseur synthetique")] = "Fournisseur synthetique TVA FR00000000000";
    lines.splice(lines.indexOf("TVA FR00000000000"), 1);
    const { invoice } = await runFixture(lines);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("preserves a complete neutral company clause without a registration number", async () => {
    const lines = [...fixtureLines];
    lines[lines.indexOf("Fournisseur synthetique")] =
      "Fournisseur synthetique, SAS au capital de 1000 EUR enregistre au RCS de Ville Fictive";
    const { invoice } = await runFixture(lines);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("rejects an administrative contact containing a legal ID", async () => {
    const lines = [...fixtureLines, "", "", "Contact : SIREN 123456789"];
    const { invoice, nativeCalls } = await runFixture(lines, (choice, catalog) => {
      const extra = catalog.regions.find(region => region.rows.some(row => row.text === "Contact : SIREN 123456789"))!;
      choice.assignments.find(item => item.regionId === extra.id)!.role = "administrative";
    });
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("rejects an organisation acronym presented as an administrative contact", async () => {
    const lines = [...fixtureLines, "", "", "Contact : CFB"];
    const { invoice, nativeCalls } = await runFixture(lines, (choice, catalog) => {
      const extra = catalog.regions.find(region => region.rows.some(row => row.text === "Contact : CFB"))!;
      choice.assignments.find(item => item.regionId === extra.id)!.role = "administrative";
    });
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("retains a complete explicitly labelled personal administrative contact", async () => {
    const lines = [...fixtureLines, "", "", "Contact : Camille Exemple"];
    const { invoice } = await runFixture(lines, (choice, catalog) => {
      const extra = catalog.regions.find(region => region.rows.some(row => row.text === "Contact : Camille Exemple"))!;
      choice.assignments.find(item => item.regionId === extra.id)!.role = "administrative";
    });
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("rejects a legal ID hidden in a shared-baseline administrative contact value", async () => {
    const input = positionedPdf(undefined, "BT /F1 11 Tf 40 120 Td (Contact :) Tj ET\nBT /F1 11 Tf 330 120 Td (SIREN 123456789) Tj ET");
    const document = { ...source, hash: digest(input), readBytes: async () => input };
    const original = financial();
    const result = await extractInvoices(document, { trustedIdentity: identity, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferPartyPanels: async () => { throw new Error("Unexpected visual request"); },
      inferNativeParties: async (_page, catalog) => {
        const choice = selection(catalog);
        for (const item of choice.assignments) {
          const text = catalog.regions.find(region => region.id === item.regionId)!.rows.map(row => row.text).join(" ");
          if (/IBAN|FR763/.test(text)) item.role = "payment";
          if (/E-mail|factures@example/.test(text)) item.role = "contact";
          if (/Contact :|SIREN 123456789/.test(text)) item.role = "administrative";
        }
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: document.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "gpt-6.1-sol", observedAt: "2026-09-30T00:00:00.000Z", documentId: document.id,
          invoiceId: original.id, page: 1, complete: true, selection: choice } satisfies NativePartyObservation;
      },
    });
    const invoice = result.invoices[0]!;
    expect(invoice.nativePartySource!.baselineRows.some(row => row.fragments.some(fragment => fragment.text === "Contact :")
      && row.fragments.some(fragment => fragment.text === "SIREN 123456789"))).toBe(true);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("supports the complete Total a regler field", async () => {
    const lines = [...fixtureLines];
    lines[lines.indexOf("Total HT : 195.36")] = "Total a regler : 195.36";
    const { invoice, nativeCalls } = await runFixture(lines);
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });
  it("admits the unchanged financial price through one native selector using the real PDF reader", async () => {
    const original = financial();
    let financialCalls = 0; let nativeCalls = 0; let visualCalls = 0;
    const result = await extractInvoices(source, { trustedIdentity: identity,
      renderPage: async () => image,
      infer: async () => { financialCalls++; return { complete: true, processedPages: [1], invoices: [original] }; },
      inferPartyPanels: async () => { visualCalls++; return []; },
      inferNativeParties: async (page: PdfPage, catalog: NativePartyCatalog) => {
        nativeCalls++;
        expect(page.nativeLayout).toBeDefined();
        expect(catalog).toEqual(buildNativePartyCatalog(page, source.hash));
        const choice = selection(catalog);
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: source.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "gpt-6.1-sol", observedAt: "2026-09-30T00:00:00.000Z", documentId: source.id,
          invoiceId: original.id, page: 1, complete: true, selection: choice } as NativePartyObservation;
      },
    });
    const invoice = result.invoices[0]!;
    const assessed = assessInvoice(invoice, identity);
    expect([financialCalls, nativeCalls, visualCalls]).toEqual([1, 1, 0]);
    expect(invoice.seller).toEqual(original.seller);
    expect(invoice.lines).toEqual(original.lines);
    expect(assessed.status).toBe("accepted");
    expect(assessed.lines[0]!.unitPrice).toBe("24.42000000");
    expect(assessInvoice(JSON.parse(JSON.stringify(invoice)), identity).status).toBe("accepted");
  });

  it("uses the production v2 native adapter after the financial observation", async () => {
    const { invoice, document, catalog } = await atomFinancialFixture();
    let calls = 0;
    vi.stubGlobal("fetch", async () => { throw new Error("Unexpected API inference"); });
    const codexInfer = async (request: import("../codex/contracts").CodexInferenceRequest) => {
      calls++;
      expect(request.stage).toBe("native-party-atom");
      expect(JSON.parse((request.content[0] as { text: string }).text)).toMatchObject({ version: 2, sourceHash: document.hash });
      return { complete: true, selection: atomChoice(catalog) };
    };
    try {
      const result = extractionResultSchema.parse(JSON.parse(JSON.stringify(await extractInvoices(document, {
        trustedIdentity: atomIdentity, codexInfer,
        infer: async () => ({ complete: true, processedPages: [1], invoices: [invoice] }),
        inferPartyPanels: async () => { throw new Error("Visual party request must not run"); },
      }))));
      expect(calls).toBe(1);
      expect(result.invoices[0]!.nativePartyObservation?.version).toBe(2);
      expect(assessInvoice(result.invoices[0]!, atomIdentity).lines[0]!.unitPrice).toBe("10.00000000");
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
  });

  it("ignores absent and separately formatted financial seller addresses when native legal text is complete", async () => {
    for (const address of [null, printed("8 avenue des Nuages\n69001 Ville Fictive")]) {
      const { invoice, original, nativeCalls } = await runFixture(fixtureLines, undefined, value => { value.seller.address = address; });
      expect(nativeCalls).toBe(1);
      expect(invoice.seller.address).toEqual(original.seller.address);
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
    }
  });

  it("consumes separate payment and contact label/value regions through complete shared baselines", async () => {
    const input = positionedPdf();
    const document = { ...source, hash: digest(input), readBytes: async () => input };
    const original = financial();
    const result = await extractInvoices(document, { trustedIdentity: identity, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferPartyPanels: async () => { throw new Error("Unexpected visual request"); },
      inferNativeParties: async (_page, catalog) => {
        const choice = selection(catalog);
        for (const item of choice.assignments) {
          const lines = catalog.regions.find(region => region.id === item.regionId)!.rows.map(row => row.text).join(" ");
          if (/IBAN|FR763/.test(lines)) item.role = "payment";
          if (/E-mail|factures@example/.test(lines)) item.role = "contact";
        }
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: document.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "gpt-6.1-sol", observedAt: "2026-09-30T00:00:00.000Z", documentId: document.id,
          invoiceId: original.id, page: 1, complete: true, selection: choice } satisfies NativePartyObservation;
      },
    });
    const invoice = result.invoices[0]!;
    expect(invoice.nativePartySource!.baselineRows.some(row => row.fragments.length > 1
      && row.fragments.some(fragment => fragment.text === "IBAN :")
      && row.fragments.some(fragment => fragment.text === "FR7630006000011234567890189"))).toBe(true);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("admits columnar merchandise, split totals, mixed administration and a complete inline legal footer", async () => {
    const layout: Array<[number, number, string]> = [
      [40, 760, "8 avenue des Nuages"], [40, 744, "69001 Ville Fictive"], [40, 728, "France"],
      [40, 712, "Tel : 06 47 79 52 56"], [40, 696, "Email : contact@example.fr"],
      [330, 760, "Restaurant synthetique"], [330, 744, "A l'attention de Camille Exemple"],
      [330, 728, "12 rue des Tests"], [330, 712, "75001 Ville Exemple"], [330, 696, "France"],
      [40, 650, "Facture SYN-2026-001"], [40, 634, "Date facture : 01/09/2026"],
      [40, 500, "Nom / Code"], [115, 500, "Description"], [300, 500, "Qte"], [365, 500, "PU HT"], [445, 500, "TVA"], [510, 500, "Total HT"],
      [40, 484, "113"], [115, 484, "Cafe synthetique"], [300, 484, "8"], [365, 484, "30.52"], [445, 484, "20 %"], [510, 484, "195.36"],
      [115, 468, "LOT TEST-001"],
      [380, 400, "Total net HT"], [510, 400, "195.36"], [380, 384, "TVA 20%"], [510, 384, "39.07"],
      [40, 310, "Moyen de reglement :"], [220, 310, "virement bancaire"],
      [40, 294, "Delai de reglement :"], [220, 294, "a 30 jours"],
      [40, 278, "Date limite de reglement :"], [220, 278, "09/11/2026"],
      [40, 262, "Banque :"], [220, 262, "Caisse d'Epargne Professionnels - COMPTE COURANT"],
      [220, 246, "BIC : CEPAFRPP450"], [220, 230, "IBAN : FR7614505000010800460146245"],
      [40, 214, "Numero de suivi :"], [220, 214, "123456789"],
      [40, 198, "Url de suivi :"], [220, 198, "https://example.invalid/tracking/123"],
      [40, 182, "Tel. fixe :"], [220, 182, "06 47 79 52 56"],
      [40, 166, "Tel. mobile :"], [220, 166, "06 47 79 52 56"],
      [40, 80, "Fournisseur synthetique, SAS au capital de 1000 EUR enregistre au RCS de Ville Fictive"],
      [40, 64, "8 avenue des Nuages, 69001 Ville Fictive / SIREN : 000000000 / TVA Intracom : FR00000000000"],
      [40, 48, "SAV : contact@example.fr"],
    ];
    const extract = async (lines: Array<[number, number, string]>) => {
      const input = positionedPdf(lines);
      const document = { ...source, hash: digest(input), readBytes: async () => input };
      const original = financial();
      const result = await extractInvoices(document, { trustedIdentity: identity, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferPartyPanels: async () => { throw new Error("Unexpected visual request"); },
      inferNativeParties: async (_page, catalog) => {
        const role = (region: NativePartyCatalog["regions"][number]): NativePartySelection["assignments"][number]["role"] => {
          const y = region.bounds.y0;
          if (y > 700) return "legal_issuer";
          if (y > 470) return "administrative";
          if (y > 385) return "totals";
          if (y > 280) return "merchandise";
          if (y > 140) return "invoice_metadata";
          return region.bounds.x0 > 250 ? "billing" : "issuer_header";
        };
        const assignments = catalog.regions.map(region => ({ regionId: region.id, role: role(region) }));
        const choice: NativePartySelection = { assignments,
          billingRegionId: assignments.find(item => item.role === "billing")!.regionId,
          issuerLegalRegionIds: assignments.filter(item => item.role === "legal_issuer").map(item => item.regionId),
          invoiceAnchorRegionIds: assignments.filter(item => item.role === "invoice_metadata").map(item => item.regionId),
          judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
            imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: document.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "gpt-6.1-sol", observedAt: "2026-09-30T00:00:00.000Z", documentId: document.id,
          invoiceId: original.id, page: 1, complete: true, selection: choice } satisfies NativePartyObservation;
      },
      });
      return result.invoices[0]!;
    };
    const invoice = await extract(layout);
    expect(invoice.nativePartySource!.baselineRows.some(row => row.fragments.length >= 5)).toBe(true);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
    const unlabelled = await extract([...layout, [40, 150, "Mme Durand"]]);
    expect(assessInvoice(unlabelled, identity).lines[0]!.unitPrice).toBeNull();
    const headerResidue = await extract(layout.map(([x, y, text]) =>
      [x, y, text === "8 avenue des Nuages" && y === 760 ? "8 avenue des Nuages Mme Durand" : text]));
    expect(assessInvoice(headerResidue, identity).lines[0]!.unitPrice).toBeNull();
    const contactEmail = await extract(layout.map(([x, y, text]) =>
      [x, y, text === "SAV : contact@example.fr" ? "SAV : service.client@example.fr" : text]));
    expect(assessInvoice(contactEmail, identity).lines[0]!.unitPrice).toBe("24.42000000");
    for (const explicitField of ["Client : Mme Durand", "SIREN 123456789"]) {
      const disguised = await extract([...layout, [115, 452, explicitField], [510, 452, "0.00"]]);
      const sourceRegion = disguised.nativePartySource!.regions.find(region =>
        region.rows.some(row => row.text.includes(explicitField)))!;
      const legacyObservation = disguised.nativePartyObservation;
      if (!legacyObservation || legacyObservation.version !== 1) throw new Error("Legacy fixture requires a v1 observation");
      expect(legacyObservation.selection.assignments.find(assignment =>
        assignment.regionId === sourceRegion.id)?.role).toBe("merchandise");
      expect(assessInvoice(disguised, identity).lines[0]!.unitPrice).toBeNull();
    }
  });

  it("selects the native test dependency without requiring a visual party dependency", async () => {
    const original = financial();
    let calls = 0;
    const result = await extractInvoices(source, { trustedIdentity: identity, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferNativeParties: async (_page, catalog) => {
        calls++;
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: source.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "gpt-6.1-sol", observedAt: "2026-09-30T00:00:00.000Z", documentId: source.id,
          invoiceId: original.id, page: 1, complete: true, selection: selection(catalog) } satisfies NativePartyObservation;
      },
    });
    expect(calls).toBe(1);
    expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("permits only a coherent complete two-item residual page counter", async () => {
    const base = [
      [40, 760, "Fournisseur synthetique"], [40, 744, "8 avenue des Nuages"], [40, 728, "69001 Ville Fictive"],
      [40, 712, "TVA FR00000000000"], [40, 650, "Facture SYN-2026-001"],
      [330, 760, "Restaurant synthetique"], [330, 744, "12 rue des Tests"], [330, 728, "75001 Ville Exemple"],
      [40, 500, "Designation Quantite PU HT Montant HT"], [40, 484, "Cafe synthetique 8 kg 30.52 195.36"],
      [40, 400, "Total HT : 195.36"],
    ] satisfies Array<[number, number, string]>;
    const catalogFor = async (secondX: number) => {
      const input = positionedPdf(base,
        `BT /F1 11 Tf 1 0 0.25 1 40 30 Tm (Page) Tj ET\nBT /F1 11 Tf 1 0 0.25 1 ${secondX} 30 Tm (1/1) Tj ET`);
      return buildNativePartyCatalog((await readPdf(input))[0]!, digest(input))!;
    };
    const coherent = await catalogFor(75);
    expect(coherent.residualItemIds.filter(id => coherent.nativeLayout.items.find(item => item.id === id)?.str.trim())).toHaveLength(2);
    expect(canInspectNativePartyCatalog(coherent)).toBe(true);
    expect(canInspectNativePartyCatalog(await catalogFor(450))).toBe(false);
  });

  it("falls back before native dispatch when source geometry is unsupported", async () => {
    let nativeCalls = 0, visualCalls = 0;
    const result = await extractInvoices(source, { trustedIdentity: identity,
      readPdf: async input => {
        const page = (await readPdf(input))[0]!;
        page.nativeLayout!.fonts[0]!.vertical = true;
        return [page];
      }, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [financial()] }),
      inferNativeParties: async () => { nativeCalls++; return null; },
      inferPartyPanels: async () => { visualCalls++; return []; },
    });
    expect([nativeCalls, visualCalls]).toEqual([0, 1]);
    expect(result.invoices[0]!.nativePartyReviewRequested).toBeUndefined();
    expect(result.invoices[0]!.visualPartyReviewRequested).toBe(true);
  });

  it.each([
    ["unmarked personal coaddressee", (lines: string[]) => lines.splice(lines.indexOf("Restaurant synthetique") + 1, 0, "Mme Durand")],
    ["inline composite recipient", (lines: string[]) => { lines[lines.indexOf("Restaurant synthetique")] = "Restaurant synthetique et Mme Durand"; }],
    ["CFB buyer", (lines: string[]) => lines.splice(lines.indexOf("Restaurant synthetique") + 1, 0, "CFB")],
    ["missing issuer legal ID", (lines: string[]) => lines.splice(lines.indexOf("TVA FR00000000000"), 1)],
    ["foreign issuer legal ID", (lines: string[]) => { lines[lines.indexOf("TVA FR00000000000")] = "TVA DE00000000000"; }],
    ["contradictory issuer legal IDs", (lines: string[]) => lines.splice(lines.indexOf("TVA FR00000000000") + 1, 0, "SIREN 123456789")],
    ["payment beneficiary inside issuer record", (lines: string[]) => lines.splice(lines.indexOf("TVA FR00000000000") + 1, 0, "Beneficiaire : Fournisseur synthetique")],
    ["wrong invoice reference", (lines: string[]) => { lines[lines.indexOf("Facture SYN-2026-001")] = "Facture OTHER-2026-001"; }],
    ["wrong invoice date", (lines: string[]) => { lines[lines.indexOf("Date facture : 01/09/2026")] = "Date facture : 02/09/2026"; }],
    ["unrelated person hidden in merchandise", (lines: string[]) => lines.splice(lines.indexOf("Cafe synthetique 8 kg 30.52 195.36") + 1, 0, "Mme Durand")],
    ["explicit competing client disguised as merchandise", (lines: string[]) => lines.splice(lines.indexOf("Cafe synthetique 8 kg 30.52 195.36") + 1, 0, "Client : Mme Durand 0.00")],
    ["explicit legal ID disguised as merchandise", (lines: string[]) => lines.splice(lines.indexOf("Cafe synthetique 8 kg 30.52 195.36") + 1, 0, "SIREN 123456789 0.00")],
    ["unrelated person hidden in totals", (lines: string[]) => { lines[lines.indexOf("Total HT : 195.36")] = "Total HT : 195.36 Mme Durand"; }],
    ["adjacent competing recipient", (lines: string[]) => lines.splice(lines.indexOf("France") + 1, 0, "Autre Restaurant")],
    ["table-shaped header outside merchandise scope", (lines: string[]) => lines.unshift("Designation Quantite PU HT Montant HT", "Faux article 1 kg 2.00", "", "")],
  ] as const)("withholds prices for %s from complete source", async (_name, edit) => {
    const lines = [...fixtureLines]; edit(lines);
    const { invoice, nativeCalls } = await runFixture(lines);
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each([
    ["shipping-only buyer", (choice: NativePartySelection) => { choice.judgments.recipientRole = "shipping"; }],
    ["different legal issuer", (choice: NativePartySelection) => { choice.judgments.legalIssuerRelation = "different_party"; }],
    ["unknown legal issuer", (choice: NativePartySelection) => { choice.judgments.legalIssuerRelation = "unknown"; }],
    ["conflicting legal issuer", (choice: NativePartySelection) => { choice.judgments.legalIssuerRelation = "conflicting"; }],
    ["unknown image agreement", (choice: NativePartySelection) => { choice.judgments.imageNativeAgreement = "unknown"; }],
    ["relevant non-native content", (choice: NativePartySelection) => { choice.judgments.nonNativeContent = "relevant_text"; }],
    ["unresolved content", (choice: NativePartySelection) => { choice.issues.push("Unknown source content"); }],
    ["provider issue about an allowed contact", (choice: NativePartySelection) => { choice.issues.push("Explicitly labelled attention contact present"); }],
    ["competing recipient conflict", (choice: NativePartySelection) => { choice.conflicts.push("Competing billed recipients"); }],
    ["unknown role", (choice: NativePartySelection) => { choice.assignments.find(item => item.role === "totals")!.role = "unknown"; }],
    ["payment beneficiary as legal issuer", (choice: NativePartySelection) => { choice.assignments.find(item => item.role === "legal_issuer")!.role = "payment"; }],
    ["duplicate legal selection", (choice: NativePartySelection) => { choice.issuerLegalRegionIds.push(choice.issuerLegalRegionIds[0]!); }],
  ] as const)("withholds prices for %s despite model assignment", async (_name, edit) => {
    const { invoice, nativeCalls } = await runFixture(fixtureLines, edit);
    expect(nativeCalls).toBe(1);
    const observation = structuredClone(invoice.nativePartyObservation);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.lines[0]!.unitPrice).toBeNull();
    expect(assessed.extracted.nativePartyObservation).toEqual(observation);
  });

  it("preserves the native inspection obligation after a malformed answer and serialization", async () => {
    const { invoice } = await runFixture(fixtureLines, choice => { choice.assignments.pop(); });
    expect(invoice.nativePartyReviewRequested).toBe(true);
    expect(invoice.visualPartyReviewRequested).toBeUndefined();
    expect(assessInvoice(JSON.parse(JSON.stringify(invoice)), identity).lines[0]!.unitPrice).toBeNull();
    const altered = structuredClone(invoice);
    altered.nativePartyReviewRequested = undefined;
    altered.nativePartyObservation = undefined;
    expect(assessInvoice(altered, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each([
    ["stale source", (item: NativePartyObservation) => { item.sourceHash = "d".repeat(64); }],
    ["stale catalog", (item: NativePartyObservation) => { item.catalogHash = "d".repeat(64); }],
    ["stale image", (item: NativePartyObservation) => { item.imageHash = "d".repeat(64); }],
    ["foreign page", (item: NativePartyObservation) => { item.page = 2; }],
    ["foreign invoice", (item: NativePartyObservation) => { item.invoiceId = "another-invoice"; }],
  ] as const)("keeps the native obligation when attachment reports %s", async (_name, edit) => {
    const { invoice } = await runFixture(fixtureLines, undefined, undefined, edit);
    expect(invoice.nativePartyReviewRequested).toBe(true);
    expect(invoice.nativePartyObservation).toBeDefined();
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("recomputes source membership and ignores stored review findings", async () => {
    const { invoice } = await runFixture(fixtureLines);
    const benign = { ...invoice, reviewFindings: [] };
    expect(assessInvoice(benign, identity).status).toBe("accepted");
    const altered = structuredClone(benign);
    altered.nativePartySource!.regions[0]!.rows[0]!.text = "Different issuer";
    expect(assessInvoice(altered, identity).lines[0]!.unitPrice).toBeNull();
    const financialIssue = { ...benign, issues: ["Unresolved printed amount"] };
    expect(assessInvoice(financialIssue, identity).lines[0]!.unitPrice).toBeNull();
  });
});

const atomSeller = "FOURNISSEUR SYNTHETIQUE DES CHAMPS";
const atomIdentity: AssessmentIdentity = { buyerNames: ["Restaurant Exemple"], buyerTaxIds: [], buyerPostalIdentities: [{
  version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant Exemple"],
  addressLines: ["9 rue des Jardins", "75001 Paris"], countryNames: ["France"],
  legalIds: [{ kind: "siren", value: "987654321" }],
}] };
function atomChoice(catalog: NativePartyCatalog, seller = atomSeller): NativePartySelectionMercurial {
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

async function atomFinancialFixture(unsupportedGeometry = false, seller = atomSeller) {
  const input = nativePartyPdf({ ...(unsupportedGeometry ? { additions: [{ text: "Uninspectable source context", x: -20, y: 400 }] } : {}), replacements: { [atomSeller]: seller, "6,125": "10", "12,25": "20", "15,75": "23,50" } });
  const page = (await readPdf(input))[0]!;
  const catalog = buildNativePartyCatalog(page, digest(input))!;
  const header = catalog.baselineRows.find(row => row.text.startsWith("Designation"))!;
  const body = catalog.baselineRows.filter(row => /Farine exemple|Pommes exemple/.test(row.text));
  expect(header.text).toBe("Designation | Quantite | Unite | Prix HT | Montant HT | TVA");
  expect(body.map(row => row.text)).toEqual(["Farine exemple | 2 | kg | 10 | 20 | A", "Pommes exemple | 1 | kg | 3,5 | 3,50 | B"]);
  const invoice = syntheticInvoice({ seller: { name: printed(seller), taxId: printed("FR00123456789"), address: null },
    buyer: { name: printed("Restaurant Exemple"), taxId: null, address: null },
    lines: body.map((row, index) => syntheticLine({ id: `atom-line-${index}`, position: index + 1,
      description: printed(index ? "Pommes exemple" : "Farine exemple", row.text), supplierReference: null,
      quantity: printed(index ? "1" : "2", `${header.text}\n${row.text}`), quantityUnit: printed("kg", `${header.text}\n${row.text}`),
      discounts: [], unitPrice: printed(index ? "3.5" : "10", row.text), unitPriceColumn: printed("Prix HT", header.text), priceBasis: null,
      netAmount: printed(index ? "3.5" : "20", `${header.text}\n${row.text}`), rawText: row.text })),
    totals: { net: printed("23.5"), tax: null, gross: null } });
  return { invoice, document: { ...source, hash: digest(input), readBytes: async () => input }, catalog };
}
async function runAtomRecovery(options: {
  seller?: string;
  incomplete?: boolean;
  invalidReply?: "malformed" | "truncated" | "refused" | "oversized";
  billingOnly?: boolean;
  before?: (invoice: ExtractedInvoice) => void;
  after?: (invoices: ExtractedInvoice[]) => void;
  observation?: (value: NativePartyObservationMercurial) => unknown;
  failure?: ExtractionErrorCode;
  roles?: boolean;
  dispatches?: string[];
  timeBudgetMs?: number;
  slowNative?: boolean;
  financialFailure?: boolean;
  unsupportedGeometry?: boolean;
} = {}) {
  const { invoice: corrected, document, catalog } = await atomFinancialFixture(options.unsupportedGeometry, options.seller);
  const choice = atomChoice(catalog, options.seller);
  if (options.incomplete) { choice.issues = ["Synthetic unresolved source context"]; choice.conflicts = ["Synthetic conflicting source role"]; }
  const reply: unknown = options.invalidReply === "malformed" ? { invalid: "PRIVATE_RAW_SENTINEL" }
    : options.invalidReply === "oversized" ? { invalid: "PRIVATE_RAW_SENTINEL".repeat(20_000) }
    : options.invalidReply === "refused" ? null : { complete: !options.incomplete, selection: choice };
  const raw = JSON.stringify(reply);
  let request = ""; let imageHash = ""; let receipt: NativePartyObservationMercurial | undefined;
  const original = structuredClone(corrected);
  if (!options.billingOnly) original.lines[0]!.netAmount = null;
  options.before?.(original);
  const final = [structuredClone(corrected)]; options.after?.(final);
  let financialCalls = 0; let nativeCalls = 0; let visualCalls = 0;
  const signals: AbortSignal[] = [];
  const result = await extractInvoices(document, { trustedIdentity: atomIdentity, timeBudgetMs: options.timeBudgetMs,
    infer: async (_pages, _hash, _reason, signal) => { if (signal) signals.push(signal); financialCalls++; options.dispatches?.push("financial");
      if (options.financialFailure && financialCalls === 2) throw new ExtractionError("incomplete", "Synthetic financial failure");
      return {
      complete: true, processedPages: [1], invoices: financialCalls === 1 ? [original] : final }; },
    ...(options.roles ? { inferRoles: async (_pages: PdfPage[], _hash: string, locators: Array<{ id: string; pages: number[] }>, signal?: AbortSignal) => {
      options.dispatches?.push("role"); if (signal) signals.push(signal);
      return { documentId: document.id, complete: true, reviews: [{ invoiceId: locators[0]!.id, pages: locators[0]!.pages,
        decision: "unresolved", issuer: null, billedRecipient: null, issuerSupport: [], recipientSupport: [],
        paymentContext: { role: "unresolved", evidence: [] }, contradictions: [], unresolvedReasons: ["Synthetic role unresolved"] }] };
    } } : {}),
    inferPartyPanels: async () => { visualCalls++; options.dispatches?.push("visual"); return []; },
    inferNativeParties: async (page, currentCatalog, locator, signal) => {
      nativeCalls++; options.dispatches?.push("native"); if (signal) signals.push(signal);
      expect(currentCatalog).toEqual(catalog);
      expect(page.nativeLayout).toBeDefined();
      expect(locator).toEqual({ documentId: document.id, invoiceId: corrected.id });
      if (options.failure) throw new ExtractionError(options.failure, "Synthetic selector failure");
      const observed = await inferNativePartyAtomSelection(page, currentCatalog, { ...locator, signal,
        codexInfer: async (input, abortSignal) => {
          request = JSON.stringify(input); imageHash = digest(Buffer.from(page.image!.split(",")[1]!, "base64"));
          if (options.invalidReply === "truncated") throw new ExtractionError("incomplete", "Synthetic incomplete turn");
          return options.slowNative ? new Promise<unknown>((_resolve, reject) => abortSignal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true })) : reply;
        } });
      receipt = structuredClone(observed);
      return options.observation ? options.observation(observed) : observed;
    },
  });
  return { result: extractionResultSchema.parse(JSON.parse(JSON.stringify(result))), original, corrected,
    calls: [financialCalls, nativeCalls, visualCalls], signals, receipt,
    bindings: { sourceHash: document.hash, catalogHash: catalog.catalogHash, imageHash, requestHash: digest(Buffer.from(request)), responseHash: digest(Buffer.from(raw)), documentId: document.id, invoiceId: corrected.id, page: 1 } };
}
describe("source-only native atom mixed recovery", () => {
  it("replaces the visual request once, recovers finances, and assesses the final invoice", async () => {
    const { result, original, corrected, calls, signals } = await runAtomRecovery();
    const invoice = result.invoices[0]!;
    expect(calls).toEqual([2, 1, 0]);
    expect(new Set(signals).size).toBe(1);
    expect(invoice.lines).toEqual(corrected.lines);
    expect(invoice.lines.map(row => row.rawText)).toEqual(original.lines.map(row => row.rawText));
    expect(invoice.nativePartyObservation?.version).toBe(2);
    expect(invoice.visualPartyReviewRequested).toBeUndefined();
    expect(assessInvoice(invoice, atomIdentity).status).toBe("accepted");
    expect(assessInvoice(invoice, atomIdentity).lines[0]!.unitPrice).toBe("10.00000000");
  });
  it("does not reread finances for billing-only inspection", async () => {
    const { result, calls } = await runAtomRecovery({ billingOnly: true });
    expect(calls).toEqual([1, 1, 0]);
    expect(assessInvoice(result.invoices[0]!, atomIdentity).status).toBe("accepted");
  });
  it("allows a final frame and party correction agreeing with complete selected source", async () => {
    const { result, calls } = await runAtomRecovery({ before: invoice => {
      invoice.number = printed("WRONG-001"); invoice.date = printed("2026-09-02"); invoice.seller.name = printed("Misread supplier"); invoice.buyer.name = printed("Misread buyer");
    } });
    expect(calls).toEqual([2, 1, 0]);
    expect(assessInvoice(result.invoices[0]!, atomIdentity).status).toBe("accepted");
  });
  it.each(["frame", "party"])("withholds admission when final %s disagrees with selected source", async kind => {
    const { result, calls } = await runAtomRecovery({ after: invoices => {
      if (kind === "frame") invoices[0]!.number = printed("WRONG-001"); else invoices[0]!.seller.name = printed("Wrong final supplier");
    } });
    expect(calls).toEqual([2, 1, 0]);
    expect(assessInvoice(result.invoices[0]!, atomIdentity).lines[0]!.unitPrice).toBeNull();
  });
  it("ordinary financial reread cannot clear an earlier source-role conflict", async () => {
    const { result, original, calls } = await runAtomRecovery({ before: invoice => {
      invoice.seller.name = printed(atomSeller, `Facture a : ${atomSeller}`);
    } });
    expect(calls).toEqual([2, 1, 0]);
    expect(result.invoices[0]!.seller).toEqual(original.seller);
    expect(assessInvoice(result.invoices[0]!, atomIdentity).lines[0]!.unitPrice).toBeNull();
  });
  it.each(["invalid_response", "incomplete", "limit"] as const)("retains inspection after %s with no visual fallback", async failure => {
    const { result, calls } = await runAtomRecovery({ failure });
    expect(calls).toEqual([2, 1, 0]);
    expect(result.invoices[0]!.nativePartyReviewRequested).toBe(true);
    expect(result.invoices[0]!.nativePartySource).toBeDefined();
    expect(assessInvoice(result.invoices[0]!, atomIdentity).lines[0]!.unitPrice).toBeNull();
  });
  it("retains semantic failure and final financial issues", async () => {
    const { result, calls } = await runAtomRecovery({ observation: value => { value.selection.judgments.recipientRole = "unknown"; return value; },
      after: invoices => { invoices[0]!.issues = ["Unresolved financial evidence"]; } });
    expect(calls).toEqual([2, 1, 0]);
    expect(result.invoices[0]!.issues).toEqual(["Unresolved financial evidence"]);
    expect(result.invoices[0]!.nativePartyObservation?.selection.judgments.recipientRole).toBe("unknown");
    expect(assessInvoice(result.invoices[0]!, atomIdentity).lines[0]!.unitPrice).toBeNull();
  });
  it.each(["sourceHash", "catalogHash", "imageHash", "documentId", "invoiceId", "page", "model"] as const)("retains foreign %s privately without retargeting", async key => {
    const { result, calls } = await runAtomRecovery({ observation: value => {
      if (key === "page") value.page = 2;
      else value[key] = key.endsWith("Hash") ? "f".repeat(64) : "foreign";
      return value;
    } });
    expect(calls).toEqual([2, 1, 0]);
    expect(result.invoices[0]!.nativePartyObservation?.[key]).toBe(key === "page" ? 2 : key.endsWith("Hash") ? "f".repeat(64) : "foreign");
    expect(result.invoices[0]!.issues).toContain("native_party_inspection_binding_mismatch");
    expect(assessInvoice(result.invoices[0]!, atomIdentity).lines[0]!.unitPrice).toBeNull();
  });
  it.each([false, true])("propagates ID-or-page inspection after a split, failed=%s", async failed => {
    const { result, calls } = await runAtomRecovery({ failure: failed ? "invalid_response" : undefined,
      after: invoices => { invoices.push({ ...structuredClone(invoices[0]!), id: "split-invoice", lines: [] }); } });
    expect(calls).toEqual([2, 1, 0]);
    expect(result.invoices).toHaveLength(2);
    for (const invoice of result.invoices) {
      expect(invoice.nativePartyReviewRequested).toBe(true);
      expect(invoice.nativePartySource).toBeDefined();
      expect(assessInvoice(invoice, atomIdentity).status).not.toBe("accepted");
      if (!failed) expect(invoice.nativePartyObservation?.invoiceId).toBe("invoice-synthetic");
    }
  });
  it.each(["document", "invoice", "page"])("rejects financial %s reassignment instead of rebinding inspection", async kind => {
    await expect(runAtomRecovery({ after: invoices => {
      if (kind === "document") invoices[0]!.documentId = "foreign";
      if (kind === "invoice") invoices[0]!.id = "foreign";
      if (kind === "page") invoices[0]!.pages = [2];
    } })).rejects.toMatchObject({ code: kind === "invoice" ? "incomplete" : "invalid_response" });
  });
  it("retains the existing guarded role recovery slot and its financial rows", async () => {
    const dispatches: string[] = [];
    const { result, original } = await runAtomRecovery({ roles: true, billingOnly: true, dispatches,
      before: invoice => { invoice.seller.name = printed(atomSeller, `Facture a : ${atomSeller}`); } });
    expect(dispatches).toEqual(["financial", "role", "native"]);
    expect(result.invoices[0]!.lines).toEqual(original.lines);
    expect(result.invoices[0]!.seller).toEqual(original.seller);
    expect(result.invoices[0]!.nativePartyObservation?.version).toBe(2);
    expect(assessInvoice(result.invoices[0]!, atomIdentity).lines[0]!.unitPrice).toBeNull();
  });
  it.each(["timeout", "suspended", "network"] as const)("propagates native %s without weaker recovery or another selector", async failure => {
    const dispatches: string[] = [];
    await expect(runAtomRecovery({ failure, dispatches })).rejects.toMatchObject({ code: failure });
    expect(dispatches).toEqual(["financial", "financial", "native"]);
  });
  it("cancels native transport at the common remaining extraction deadline", async () => {
    const dispatches: string[] = [];
    await expect(runAtomRecovery({ timeBudgetMs: 3000, slowNative: true, dispatches })).rejects.toMatchObject({ code: "timeout" });
    expect(dispatches).toEqual(["financial", "financial", "native"]);
  });
  it("propagates financial recovery failure before starting native inspection", async () => {
    const dispatches: string[] = [];
    await expect(runAtomRecovery({ financialFailure: true, dispatches })).rejects.toMatchObject({ code: "incomplete" });
    expect(dispatches).toEqual(["financial", "financial"]);
  });
  it.each(["missing quantity", "missing unit", "reconciliation", "provider issue"])("retains final %s veto despite positive native proof", async problem => {
    const { result } = await runAtomRecovery({ after: invoices => {
      const invoice = invoices[0]!;
      if (problem === "missing quantity") invoice.lines[0]!.quantity = null;
      if (problem === "missing unit") invoice.lines[0]!.quantityUnit = null;
      if (problem === "reconciliation") invoice.totals.net = printed("100");
      if (problem === "provider issue") invoice.issues = ["Unresolved source amount"];
    } });
    expect(result.invoices[0]!.nativePartyObservation?.selection.judgments.recipientRole).toBe("billing");
    expect(assessInvoice(result.invoices[0]!, atomIdentity).lines[0]!.unitPrice).toBeNull();
  });

  it("keeps retained foreign source/receipt and secret sentinels out of real public document summaries", async () => {
    const { result } = await runAtomRecovery({ observation: value => { value.imageHash = "f".repeat(64); return value; } });
    const stored = result.invoices[0]!;
    stored.nativeSourceV3 = { manifestRef: "PRIVATE_V3_RECEIPT", registryHash: "PRIVATE_V3_REGISTRY", response: "PRIVATE_V3_RESPONSE" } as never;
    const context = { userId: "synthetic-user", establishmentId: "synthetic-establishment" };
    const db = { $transaction: async (operation: (tx: MercurialTransaction) => Promise<unknown>) => operation({
      establishmentMember: { findUnique: async () => ({ id: "synthetic-member" }) },
      $queryRaw: async () => [{ id: stored.documentId, filename: "synthetic.pdf", status: "completed", issues: [],
        createdAt: new Date("2026-09-30T00:00:00.000Z"), total: 1n, rank: 1n,
        storageLocator: "PRIVATE_ORIGINAL_SENTINEL", rawPayload: "PRIVATE_PROVIDER_SENTINEL", apiKey: "PRIVATE_SECRET_SENTINEL" }],
      mercurialImportTask: { findMany: async () => [] },
      mercurialInvoice: { findMany: async () => [{ id: stored.id, documentId: stored.documentId, status: "indeterminate",
        reasons: ["native_party_inspection_binding_mismatch"], extracted: stored, rawPayload: "PRIVATE_PROVIDER_SENTINEL" }] },
    } as unknown as MercurialTransaction) } as unknown as NonNullable<ImportDependencies["db"]>;
    const summaries = (await listDocumentPage(context, {}, { db })).documents;
    expect(summaries).toEqual([{ id: stored.documentId, filename: "synthetic.pdf", status: "completed", issues: [],
      createdAt: "2026-09-30T00:00:00.000Z", task: null, invoices: [{ id: stored.id, status: "indeterminate", reasons: ["native_party_inspection_binding_mismatch"] }] }]);
    const serialized = JSON.stringify(summaries);
    expect(serialized).not.toMatch(/nativeParty|nativeSourceV3|manifestRef|registryHash|catalogHash|requestHash|responseHash|rawPayload|PRIVATE_|FOURNISSEUR|9 rue des Jardins/);
    expect(stored.nativePartyObservation?.imageHash).toBe("f".repeat(64));
  });

  it("routes mixed recovery through visual inspection before native dispatch for unsupported source geometry", async () => {
    const { result, calls } = await runAtomRecovery({ unsupportedGeometry: true });
    expect(calls).toEqual([2, 0, 1]);
    expect(result.invoices[0]!.nativePartyReviewRequested).toBeUndefined();
    expect(result.invoices[0]!.visualPartyReviewRequested).toBe(true);
  });
  it.each(["malformed", "truncated", "refused", "oversized"] as const)("keeps strict %s adapter failures sticky without retaining raw payloads", async invalidReply => {
    const logs = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
    try {
      const { result, calls } = await runAtomRecovery({ invalidReply });
      const invoice = result.invoices[0]!;
      expect(calls).toEqual([2, 1, 0]);
      expect(invoice.nativePartyReviewRequested).toBe(true);
      expect(invoice.nativePartySource).toBeDefined();
      expect(invoice.nativePartyObservation).toBeUndefined();
      expect(nativePartyCorroboration(invoice, atomIdentity).supported).toBe(false);
      expect(assessInvoice(invoice, atomIdentity).lines.every(line => line.unitPrice === null)).toBe(true);
      expect(JSON.stringify(result)).not.toContain("PRIVATE_RAW_SENTINEL");
      for (const log of logs) expect(log).not.toHaveBeenCalled();
    } finally { for (const log of logs) log.mockRestore(); }
  });
  it("retains the real adapter's complete:false selection issues, conflicts and bindings as private failed evidence", async () => {
    const { result, calls, receipt, bindings } = await runAtomRecovery({ incomplete: true });
    const invoice = result.invoices[0]!;
    expect(calls).toEqual([2, 1, 0]);
    expect(invoice.nativePartyObservation).toMatchObject({ ...bindings, version: 2, complete: false,
      model: "gpt-6.1-sol", provenance: "native-anchored-model-role",
      selection: { issues: ["Synthetic unresolved source context"], conflicts: ["Synthetic conflicting source role"] } });
    expect(invoice.nativePartyObservation).toEqual(receipt);
    expect(invoice.nativePartyReviewRequested).toBe(true);
    expect(invoice.nativePartySource?.sourceHash).toBe(bindings.sourceHash);
    expect(nativePartyCorroboration(invoice, atomIdentity).supported).toBe(false);
    expect(assessInvoice(invoice, atomIdentity).lines.every(line => line.unitPrice === null)).toBe(true);
  });
  it.each([
    ["Coordonnees bancaires : Banque Exemple", false],
    ["Paiement : Fournisseur Exemple", false],
    ["Virement : Fournisseur Exemple", false],
    [atomSeller, true],
  ] as const)("checks the whole seller field before copied equality: %s", async (seller, accepted) => {
    const { result, calls } = await runAtomRecovery({ billingOnly: true, seller });
    const invoice = result.invoices[0]!;
    expect(calls).toEqual([1, 1, 0]);
    expect(invoice.nativePartyObservation?.complete).toBe(true);
    expect(invoice.nativePartySource?.nativeText).toContain(seller);
    expect(invoice.seller.name?.value).toBe(seller);
    expect(nativePartyCorroboration(invoice, atomIdentity).supported).toBe(accepted);
    const assessment = assessInvoice(invoice, atomIdentity);
    expect(assessment.status === "accepted").toBe(accepted);
    expect(assessment.lines[0]!.unitPrice).toBe(accepted ? "10.00000000" : null);
  });

});
