import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema, type AssessmentIdentity, type ExtractedInvoice, type PdfSource, type VisualPartyObservation } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { extractInvoices, type ExtractionDependencies } from "./index";
import { responseJsonSchema, responseSchema } from "./response-schema";
import { reviewFindings } from "./review";

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const bytes = new TextEncoder().encode("%PDF synthetic visual admission");
const imageBytes = new TextEncoder().encode("synthetic rendered invoice");
const image = `data:image/png;base64,${Buffer.from(imageBytes).toString("base64")}`;
const source: PdfSource = { id: "document-synthetic", hash: sha(bytes),
  origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes };
const identity: AssessmentIdentity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [],
  buyerPostalIdentities: [{ version: "synthetic-postal-v1", sourceUrl: "https://example.org/registry",
    buyerNames: ["Restaurant synthétique"], addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"] }] };
const uncorroborated = () => syntheticInvoice({ buyer: { name: printed("Restaurant synthétique"), taxId: null, address: null } });
const rectangle = { x0: 0.1, y0: 0.1, x1: 0.8, y1: 0.7 };
function observation(): VisualPartyObservation {
  return { version: 1, provenance: "visual-model", model: "deepseek-v4.1-flash", observedAt: "2026-09-01T00:00:00.000Z",
    sourceHash: source.hash, requestHash: "b".repeat(64), responseHash: "c".repeat(64),
    images: [{ page: 1, sha256: sha(imageBytes) }], complete: true, issues: [],
    review: { invoiceId: "invoice-synthetic", documentId: source.id, pages: [1], invoiceNumber: "SYN-2026-001",
      frameEvidence: [{ page: 1, quote: "Facture SYN-2026-001", rectangle }],
      panels: [
        { id: "buyer", page: 1, rectangle, roleHypothesis: "billing_recipient", issues: [],
          lines: ["Restaurant synthétique", "À l’attention de Camille Exemple", "12 rue des Tests", "75001 Ville Exemple", "France"].map(text => ({ text, tag: "other" })) },
        { id: "issuer", page: 1, rectangle, roleHypothesis: "issuer", issues: [],
          lines: ["Fournisseur synthétique", "8 avenue des Nuages", "69001 Ville Fictive", "TVA FR00000000000"].map(text => ({ text, tag: "other" })) },
      ], selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: ["issuer"], issues: [] } };
}
const dependencies = (overrides: Partial<ExtractionDependencies> = {}): ExtractionDependencies => ({
  trustedIdentity: identity, readPdf: async () => [{ page: 1, text: "", image }],
  infer: async () => ({ complete: true, processedPages: [1], invoices: [uncorroborated()] }),
  inferPartyPanels: async () => [observation()], ...overrides,
});
function assigned(invoice: ExtractedInvoice, page: number): ExtractedInvoice {
  const copy = structuredClone(invoice);
  copy.pages = [page];
  const move = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(move); return; }
    const record = value as Record<string, unknown>;
    if (typeof record.page === "number" && typeof record.text === "string") record.page = page;
    Object.values(record).forEach(move);
  };
  move(copy);
  return copy;
}
const hasBillingFinding = (invoice: ExtractedInvoice, configured = identity) =>
  reviewFindings(invoice, configured).some(finding => finding.code === "billing_role");

describe("visual corroboration through extraction and assessment", () => {
  it.each(["whole buyer", "missing buyer", "partial buyer", "unmarked person", "conflicting legal ID", "foreign invoice", "historical native obligation"])(
    "checks complete buyer admission beside matching Date facture metadata: %s", async mode => {
      const candidate = observation();
      candidate.review.panels.push({ id: "metadata", page: 1, rectangle, roleHypothesis: "unknown", issues: [],
        lines: ["Date facture : 01/09/2026", "Devise : EUR"].map(text => ({ text, tag: "other" })) });
      if (mode === "missing buyer") { candidate.review.panels.shift(); candidate.review.selectedBillingPanelIds = []; }
      if (mode === "partial buyer") candidate.review.panels[0]!.lines.splice(2, 2);
      if (mode === "unmarked person") candidate.review.panels[0]!.lines[1]!.text = "Camille Exemple";
      if (mode === "conflicting legal ID") candidate.review.panels[0]!.lines.push({ text: "SIREN : 987654321", tag: "other" });
      if (mode === "foreign invoice") candidate.review.frameEvidence.push({ page: 1, rectangle, quote: "Facture OTHER-2026-001" });
      const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual", inferPartyPanels: async () => [candidate] }));
      const invoice = result.invoices[0]!;
      if (mode === "historical native obligation") invoice.nativePartyReviewRequested = true;
      const assessed = assessInvoice(invoice, identity);
      expect(assessed.lines[0]!.unitPrice).toBe(mode === "whole buyer" ? "24.42000000" : null);
      expect(assessed.status).toBe(mode === "whole buyer" ? "accepted" : "indeterminate");
      expect(invoice.visualPartyObservation).toEqual(candidate);
    });

  it("recovers the exact price from fresh whole-panel support without changing printed or native observations", async () => {
    const original = uncorroborated();
    expect(hasBillingFinding(original)).toBe(true);
    const result = await extractInvoices(source, dependencies());
    const invoice = result.invoices[0]!;
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.status).toBe("accepted");
    expect(assessed.lines[0]!.unitPrice).toBe("24.42000000");
    expect(hasBillingFinding(invoice)).toBe(false);
    expect(invoice).toHaveProperty("visualPartyReviewRequested", true);
    expect(invoice.issues).toEqual([]);
    expect(invoice.lines).toEqual(original.lines);
    expect(invoice.buyer).toEqual(original.buyer);
    expect(invoice.sourceContext!.nativePages).toEqual([]);
    expect(invoice.visualPartyObservation!.provenance).toBe("visual-model");
    expect(assessInvoice(JSON.parse(JSON.stringify(invoice)), identity)).toEqual(assessed);
  });

  it.each([
    ["document kind", "FACTURE"],
    ["page counter", "Page 1 / 1"],
    ["date", "En date du 01/09/2026"],
    ["parent delivery reference", "Document parent BL-2026-042"],
    ["repeated numbered frame", "Facture SYN-2026-001"],
  ])("uses the numbered frame alongside a separate %s fragment", async (_kind, quote) => {
    const candidate = observation();
    candidate.review.frameEvidence.push({ page: 1, rectangle, quote });
    const original = structuredClone(candidate);
    const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual", inferPartyPanels: async () => [candidate] }));
    const assessed = assessInvoice(result.invoices[0]!, identity);
    expect(assessed.status).toBe("accepted");
    expect(assessed.lines[0]!.unitPrice).toBe("24.42000000");
    expect(candidate).toEqual(original);
    expect(result.invoices[0]!.visualPartyObservation!.review.frameEvidence).toHaveLength(2);
  });

  it.each(["same recipient", "extra personal name", "different recipient", "different address", "missing numbered continuation", "conflicting numbered continuation"])(
    "checks every repeated whole recipient occurrence: %s", async mode => {
      const candidate = observation();
      const invoice = uncorroborated();
      invoice.pages = [1, 2];
      candidate.images.push({ page: 2, sha256: sha(imageBytes) });
      candidate.review.pages = [1, 2];
      candidate.review.frameEvidence.push({ page: 2, rectangle, quote: mode === "missing numbered continuation"
        ? "Page 2 / 2" : mode === "conflicting numbered continuation" ? "Facture OTHER-2026-004" : "Facture SYN-2026-001 — Page 2 / 2" });
      const repeated = { ...structuredClone(candidate.review.panels[0]!), id: "buyer-repeat", page: 2 };
      if (mode === "extra personal name") repeated.lines.splice(1, 0, { text: "Dominique Exemple", tag: "name" });
      if (mode === "different recipient") repeated.lines[0]!.text = "Autre Entreprise";
      if (mode === "different address") repeated.lines[2]!.text = "24 rue des Tests";
      candidate.review.panels.push(repeated);
      candidate.review.selectedBillingPanelIds.push(repeated.id);
      const result = await extractInvoices(source, dependencies({
        readPdf: async () => [{ page: 1, text: "", image }, { page: 2, text: "", image }],
        infer: async () => ({ complete: true, processedPages: [1, 2], invoices: [structuredClone(invoice)] }),
        inferPartyPanels: async () => [candidate],
      }));
      const assessed = assessInvoice(result.invoices[0]!, identity);
      expect(assessed.status).toBe(mode === "same recipient" ? "accepted" : "indeterminate");
      expect(assessed.lines[0]!.unitPrice).toBe(mode === "same recipient" ? "24.42000000" : null);
      expect(result.invoices[0]!.visualPartyObservation!.review.selectedBillingPanelIds).toEqual(["buyer", "buyer-repeat"]);
    },
  );

  it.each(["conflicting same-page invoice", "foreign page", "metadata without numbered frame"])("withholds invalid grouped frames: %s", async mode => {
    const candidate = observation();
    candidate.review.frameEvidence.push({ page: mode === "foreign page" ? 2 : 1, rectangle,
      quote: mode === "conflicting same-page invoice" ? "Facture OTHER-2026-004" : "Page 1 / 1" });
    if (mode === "metadata without numbered frame") candidate.review.frameEvidence.shift();
    const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual", inferPartyPanels: async () => [candidate] }));
    const assessed = assessInvoice(result.invoices[0]!, identity);
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.lines[0]!.unitPrice).toBeNull();
  });

  it.each(["Facture Numéro", "Invoice #", "Facture n°", "Facture N°:", "Invoice No.", "Invoice number", "Facture référence", "Facture réf.", "Facture №", "Invoice ID:"])(
    "compares each explicitly labelled invoice reference: %s", async label => {
      for (const reference of ["SYN-2026-001", "OTHER-2026-004"]) {
        const candidate = observation();
        candidate.review.frameEvidence.push({ page: 1, rectangle, quote: `${label} ${reference}` });
        const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual", inferPartyPanels: async () => [candidate] }));
        const assessed = assessInvoice(result.invoices[0]!, identity);
        expect(assessed.status).toBe(reference === "SYN-2026-001" ? "accepted" : "indeterminate");
        expect(assessed.lines[0]!.unitPrice).toBe(reference === "SYN-2026-001" ? "24.42000000" : null);
      }
    },
  );

  it.each(["Facture Numéro", "Invoice # ???", "Invoice number OTHER", "Facture N°\nOTHER-2026-004",
    "Facture identifiant OTHER-2026-004", "Invoice document code OTHER-2026-004", "Facture identifiant SYN-2026-001",
    "Autre référence OTHER-2026-004", "Camille Exemple"])(
    "withholds incomplete or conflicting explicitly numbered fragments: %s", async quote => {
      const candidate = observation();
      candidate.review.frameEvidence.push({ page: 1, rectangle, quote });
      const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual", inferPartyPanels: async () => [candidate] }));
      const assessed = assessInvoice(result.invoices[0]!, identity);
      expect(assessed.status).toBe("indeterminate");
      expect(assessed.lines[0]!.unitPrice).toBeNull();
    },
  );

  it.each(["absent", "invalid", "incomplete", "foreign"])("withholds after %s visual inspection even when the financial reread looks positively billed", async mode => {
    let calls = 0;
    const initial = uncorroborated();
    initial.lines[0]!.quantity = null;
    const candidate = observation();
    if (mode === "incomplete") candidate.complete = false;
    if (mode === "foreign") candidate.sourceHash = "e".repeat(64);
    const result = await extractInvoices(source, dependencies({
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++calls === 1 ? initial : syntheticInvoice()] }),
      inferPartyPanels: async () => mode === "absent" ? [] : mode === "invalid" ? [{ broken: true }] : [candidate],
    }));
    const invoice = result.invoices[0]!;
    expect(assessInvoice(invoice, identity).status).toBe("indeterminate");
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    expect(hasBillingFinding(invoice)).toBe(true);
    expect(invoice).toHaveProperty("visualPartyReviewRequested", true);
    expect(calls).toBe(2);
  });

  it.each(["personal buyer", "coaddressee", "native recipient", "restaurant payee"])("retains the %s veto with otherwise complete panels", async mode => {
    const candidate = observation();
    const raw = uncorroborated();
    if (mode === "personal buyer") raw.buyer.name = printed("Camille Exemple");
    if (mode === "coaddressee") candidate.review.panels[0]!.lines[1]!.text = "Camille Exemple";
    if (mode === "restaurant payee") candidate.review.panels.push({ id: "payment", page: 1, rectangle,
      roleHypothesis: "payment", issues: [], lines: [{ text: "Bénéficiaire : Restaurant synthétique", tag: "name" }] });
    const result = await extractInvoices(source, dependencies({
      readPdf: async () => [{ page: 1, text: mode === "native recipient" ? "Facture SYN-2026-001\n\nFacturé à : Autre Entreprise\n24 rue Inconnue\n75002 Ville Autre" : "", image }],
      infer: async () => ({ complete: true, processedPages: [1], invoices: [structuredClone(raw)] }),
      inferPartyPanels: async () => [candidate],
    }));
    const invoice = result.invoices[0]!;
    expect(assessInvoice(invoice, identity).status).toBe("indeterminate");
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
    expect(hasBillingFinding(invoice)).toBe(true);
  });

  it.each(["missing quantity", "unreconciled total", "provider issue"])("never repairs a %s by confirming the buyer", async mode => {
    const raw = uncorroborated();
    if (mode === "missing quantity") raw.lines[0]!.quantity = null;
    if (mode === "unreconciled total") raw.totals.net = printed("196.36");
    if (mode === "provider issue") raw.issues.push("Uncertain printed source field");
    const before = JSON.stringify(raw);
    const result = await extractInvoices(source, dependencies({ infer: async () => ({ complete: true, processedPages: [1], invoices: [structuredClone(raw)] }) }));
    expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBeNull();
    expect(result.invoices[0]!.lines).toEqual(raw.lines);
    expect(result.invoices[0]!.totals).toEqual(raw.totals);
    if (mode === "provider issue") expect(result.invoices[0]!.issues).toContain("Uncertain printed source field");
    expect(JSON.stringify(raw)).toBe(before);
  });

  it.each(["swap", "additional"])("keeps inspection obligations on affected pages after %s invoice assignment", async mode => {
    const first = uncorroborated();
    first.lines[0]!.quantity = null;
    const second = assigned(syntheticInvoice({ id: "invoice-b", number: printed("SYN-2026-002") }), 2);
    const cleanFirst = syntheticInvoice();
    const final = mode === "swap" ? [assigned(cleanFirst, 2), assigned(second, 1)]
      : [cleanFirst, second, syntheticInvoice({ id: "invoice-c", number: printed("SYN-2026-003") })];
    let calls = 0;
    const result = await extractInvoices(source, dependencies({
      readPdf: async () => [1, 2].map(page => ({ page, text: "", image })),
      infer: async () => ({ complete: true, processedPages: [1, 2], invoices: structuredClone(++calls === 1 ? [first, second] : final) }),
      inferPartyPanels: async () => [],
    }));
    const affected = result.invoices.filter(invoice => invoice.id === first.id || invoice.pages.includes(1));
    expect(affected).toHaveLength(2);
    for (const invoice of affected) {
      expect(assessInvoice(invoice, identity).status).toBe("indeterminate");
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
      expect(invoice).toHaveProperty("visualPartyReviewRequested", true);
      expect(hasBillingFinding(invoice)).toBe(true);
    }
    if (mode === "additional") expect(assessInvoice(result.invoices.find(invoice => invoice.id === "invoice-b")!, identity).status).toBe("accepted");
  });

  it("retains native-only and unconfigured audit-only admission", () => {
    const invoice = syntheticInvoice();
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
    expect(hasBillingFinding(invoice)).toBe(false);
    invoice.visualPartyObservation = observation();
    invoice.visualPartyObservation.complete = false;
    const unconfigured = { buyerNames: identity.buyerNames, buyerTaxIds: [] };
    expect(assessInvoice(invoice, unconfigured).lines[0]!.unitPrice).toBe("24.42000000");
    expect(hasBillingFinding(invoice, unconfigured)).toBe(false);
  });

  it("keeps a persisted inspection obligation when postal configuration is no longer available", () => {
    const invoice = { ...syntheticInvoice(), visualPartyReviewRequested: true as const };
    for (const configured of [undefined, { buyerNames: identity.buyerNames, buyerTaxIds: [], buyerPostalIdentities: [] }]) {
      expect(assessInvoice(invoice, configured).lines[0]!.unitPrice).toBeNull();
      expect(reviewFindings(invoice, configured).some(finding => finding.code === "billing_role")).toBe(true);
    }
  });

  it("persists the server inspection marker while rejecting it in financial model output", () => {
    const marked = { ...syntheticInvoice(), visualPartyReviewRequested: true };
    expect(extractedInvoiceSchema.safeParse(marked).success).toBe(true);
    expect(responseSchema.safeParse({ complete: true, processedPages: [1], invoices: [marked] }).success).toBe(false);
    expect(JSON.stringify(responseJsonSchema)).not.toContain("visualPartyReviewRequested");
  });
});
