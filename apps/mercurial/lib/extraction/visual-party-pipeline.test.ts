import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { ExtractedInvoice, PdfSource, VisualPartyObservation } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { assessInvoice } from "../pricing/assessment";
import { extractInvoices, ExtractionError, type ExtractionDependencies } from "./index";
import { hasVisualSourceOwnership } from "./visual-source";

const bytes = new TextEncoder().encode("%PDF synthetic party pipeline fixture");
const hash = (value: Uint8Array) => createHash("sha256").update(value).digest("hex");
const imageBytes = new TextEncoder().encode("synthetic rendered page");
const image = `data:image/png;base64,${Buffer.from(imageBytes).toString("base64")}`;
const source: PdfSource = { id: "document-synthetic", hash: hash(bytes),
  origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes };
const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] };
const rectangle = { x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.8 };
const makeInvoice = () => syntheticInvoice({ buyer: {
  name: printed("Restaurant synthétique"), address: null, taxId: null,
} });
const makeObservation = (): VisualPartyObservation => ({
  version: 1, provenance: "visual-model", model: "gpt-6.1-sol", observedAt: "2026-09-29T06:00:00.000Z",
  sourceHash: source.hash, requestHash: "b".repeat(64), responseHash: "c".repeat(64),
  images: [{ page: 1, sha256: hash(imageBytes) }], complete: true, issues: [],
  review: { invoiceId: "invoice-synthetic", documentId: source.id, pages: [1], invoiceNumber: "SYN-2026-001",
    frameEvidence: [{ page: 1, quote: "FACTURE SYN-2026-001", rectangle }],
    panels: [{ id: "buyer", page: 1, rectangle, roleHypothesis: "billing_recipient", issues: [],
      lines: [{ text: "Restaurant synthétique", tag: "name" }] }],
    selectedBillingPanelIds: ["buyer"], selectedIssuerPanelIds: [], issues: [] },
});
function dependencies(overrides: Partial<ExtractionDependencies> = {}): ExtractionDependencies {
  return { trustedIdentity: identity,
    readPdf: async () => [{ page: 1, text: "Native page retained by the server", image: null }],
    renderPage: async () => image,
    infer: async () => ({ complete: true, processedPages: [1], invoices: [makeInvoice()] }),
    ...overrides };
}

function assignedToPage(invoice: ExtractedInvoice, page: number): ExtractedInvoice {
  const assigned = structuredClone(invoice);
  assigned.pages = [page];
  const moveEvidence = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(moveEvidence); return; }
    const record = value as Record<string, unknown>;
    if (typeof record.page === "number" && typeof record.text === "string") record.page = page;
    Object.values(record).forEach(moveEvidence);
  };
  moveEvidence(assigned);
  return assigned;
}

describe("bounded visual party stage in canonical extraction", () => {
  it.each(["incomplete", "invalid_response"] as const)("obtains one new inspection after an unusable %s provider response", async code => {
    let calls = 0;
    const observation = makeObservation();
    const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual",
      inferPartyPanels: async () => {
        if (++calls === 1) throw new ExtractionError(code, "Synthetic unusable visual response");
        return [observation];
      },
    }));
    expect(calls).toBe(2);
    expect(result.invoices[0]!.visualPartyObservation).toEqual(observation);
    expect(hasVisualSourceOwnership(result.invoices[0]!, observation)).toBe(true);
  });

  it("stops after two unusable visual responses and keeps the inspection obligation", async () => {
    let calls = 0;
    const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual",
      inferPartyPanels: async () => { calls++; throw new ExtractionError("incomplete", "Synthetic response limit"); },
    }));
    expect(calls).toBe(2);
    expect(result.invoices[0]!.visualPartyReviewRequested).toBe(true);
    expect(result.invoices[0]!.visualPartyObservation).toBeUndefined();
    expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("keeps the second visual attempt inside the original shared deadline", async () => {
    vi.useFakeTimers();
    let financialCalls = 0, panelCalls = 0;
    let panelSignal: AbortSignal | undefined;
    try {
      const outcome = extractInvoices(source, dependencies({ partyReviewMode: "visual", timeBudgetMs: 240_000,
        infer: async () => {
          if (++financialCalls === 1) await new Promise(resolve => setTimeout(resolve, 100_000));
          return { complete: true, processedPages: [1], invoices: [makeInvoice()] };
        },
        inferPartyPanels: async (_pages, _hash, _locators, signal) => {
          panelSignal = signal;
          if (++panelCalls === 1) {
            await new Promise(resolve => setTimeout(resolve, 20_000));
            throw new ExtractionError("incomplete", "Synthetic response limit");
          }
          await new Promise(resolve => setTimeout(resolve, 150_000));
          return [makeObservation()];
        },
      })).then(value => ({ value, error: undefined }), error => ({ value: undefined, error }));
      await vi.advanceTimersByTimeAsync(240_000);
      expect((await outcome).error).toMatchObject({ code: "timeout" });
      expect(panelCalls).toBe(2);
      expect(panelSignal?.aborted).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it("obtains one new source-bound inspection for an invalid combined frame and retains the first privately", async () => {
    const first = makeObservation();
    first.review.frameEvidence[0]!.quote = "Page 1 Client 42 FACTURE N° SYN-2026-001 REGLEMENT Virement";
    const repaired = makeObservation(); repaired.responseHash = "d".repeat(64);
    let calls = 0;
    const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual",
      inferPartyPanels: async () => [++calls === 1 ? first : repaired],
    }));
    const invoice = result.invoices[0]!;
    expect(calls).toBe(2);
    expect(invoice.visualPartyObservation).toEqual(repaired);
    expect(hasVisualSourceOwnership(invoice, repaired)).toBe(true);
    expect(invoice).toHaveProperty("priorVisualPartyObservations", [first]);
    expect(first.review.frameEvidence[0]!.quote).toBe("Page 1 Client 42 FACTURE N° SYN-2026-001 REGLEMENT Virement");
  });

  it("does not repeat an invalid frame inspection indefinitely or grant source ownership", async () => {
    const first = makeObservation();
    first.review.frameEvidence[0]!.quote = "Page 1 Client 42 FACTURE N° SYN-2026-001 REGLEMENT Virement";
    let calls = 0;
    const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual",
      inferPartyPanels: async () => { calls++; return [structuredClone(first)]; },
    }));
    expect(calls).toBe(2);
    expect(hasVisualSourceOwnership(result.invoices[0]!, result.invoices[0]!.visualPartyObservation!)).toBe(false);
    expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBeNull();
  });

  // Catches a frame retry discarding a complete financial read when the first
  // visual response already abstained and a needless second request times out.
  it.each([
    ["response", (observation: VisualPartyObservation) => { observation.issues = ["Recipient is unreadable"]; }],
    ["invoice", (observation: VisualPartyObservation) => { observation.review.issues = ["Recipient name is clipped"]; }],
    ["panel", (observation: VisualPartyObservation) => { observation.review.panels[0]!.issues = ["Recipient name is clipped"]; }],
    ["incomplete observation", (observation: VisualPartyObservation) => { observation.complete = false; }],
  ] as const)("preserves a %s abstention without repeating its rejected frame inspection", async (_scope, abstain) => {
    const first = makeObservation();
    first.review.frameEvidence[0]!.quote = "Page 1 Client 42 FACTURE N° SYN-2026-001 REGLEMENT Virement";
    abstain(first);
    const original = makeInvoice();
    original.lines[0]!.quantityUnit = null;
    const frozen = structuredClone(first);
    let panelCalls = 0;
    const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual",
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferPartyPanels: async () => {
        if (++panelCalls > 1) throw new ExtractionError("timeout", "Unnecessary abstention reinspection");
        return [first];
      },
    }));
    const invoice = result.invoices[0]!;
    expect(result.complete).toBe(true);
    expect(invoice.lines).toEqual(original.lines);
    expect(invoice.totals).toEqual(original.totals);
    expect(invoice.visualPartyObservation).toEqual(frozen);
    expect(invoice.priorVisualPartyObservations).toBeUndefined();
    expect(first).toEqual(frozen);
    expect(hasVisualSourceOwnership(invoice, first)).toBe(false);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.lines[0]!.unitPrice).toBeNull();
    expect(panelCalls).toBe(1);
  });

  // Catches a batch-wide reinspection overwriting another invoice's explicit
  // abstention, or preventing an independent issue-free frame from being repaired.
  it("reinspects only the eligible invoice while retaining another invoice's first abstention", async () => {
    const invoiceA = makeInvoice();
    const invoiceB = assignedToPage(makeInvoice(), 2);
    invoiceB.id = "invoice-b";
    invoiceB.lines[0]!.id = "line-b";
    invoiceB.number = { ...printed("SYN-2026-002"), evidence: [{ page: 2, text: "SYN-2026-002" }] };
    const firstA = makeObservation();
    firstA.review.issues = ["Recipient name is clipped"];
    firstA.review.frameEvidence[0]!.quote = "Page 1 Client 42 FACTURE N° SYN-2026-001 REGLEMENT Virement";
    const firstB = makeObservation();
    firstB.images[0]!.page = 2;
    firstB.review.invoiceId = invoiceB.id;
    firstB.review.pages = [2];
    firstB.review.invoiceNumber = "SYN-2026-002";
    firstB.review.frameEvidence[0] = { page: 2, quote: "Page 2 Client 42 FACTURE N° SYN-2026-002 REGLEMENT Virement", rectangle };
    firstB.review.panels[0]!.page = 2;
    const repairedB = structuredClone(firstB);
    repairedB.responseHash = "d".repeat(64);
    repairedB.review.frameEvidence[0]!.quote = "FACTURE SYN-2026-002";
    const frozenA = structuredClone(firstA);
    let calls = 0;
    const result = await extractInvoices(source, dependencies({ partyReviewMode: "visual",
      readPdf: async () => [{ page: 1, text: "", image }, { page: 2, text: "", image }],
      infer: async () => ({ complete: true, processedPages: [1, 2], invoices: [invoiceA, invoiceB] }),
      inferPartyPanels: async (pages, _hash, locators, _signal, reinspection) => {
        if (++calls === 1) return [firstA, firstB];
        expect(pages.map(page => page.page)).toEqual([2]);
        expect(locators).toEqual([{ id: invoiceB.id, pages: [2], observedNumber: "SYN-2026-002" }]);
        expect(reinspection).toBe(true);
        return [repairedB];
      },
    }));
    expect(result.invoices[0]!.visualPartyObservation).toEqual(frozenA);
    expect(result.invoices[0]!.priorVisualPartyObservations).toBeUndefined();
    expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBeNull();
    expect(result.invoices[1]!.visualPartyObservation).toEqual(repairedB);
    expect(result.invoices[1]!.priorVisualPartyObservations).toEqual([firstB]);
    expect(hasVisualSourceOwnership(result.invoices[1]!, repairedB)).toBe(true);
    expect(firstA).toEqual(frozenA);
    expect(calls).toBe(2);
  });

  it.each([
    { label: "90-second visual completion", timeBudgetMs: undefined, financialMs: 100_000, visualMs: 90_000, completes: true },
    { label: "480-second visual cap", timeBudgetMs: undefined, financialMs: 100_000, visualMs: 480_000, completes: false },
    { label: "470 seconds remaining of a shorter caller budget", timeBudgetMs: 900_000, financialMs: 430_000, visualMs: 470_000, completes: false },
    { label: "40 seconds remaining of a shorter caller budget", timeBudgetMs: 150_000, financialMs: 110_000, visualMs: 40_000, completes: false },
  ])("uses the canonical Codex adapters for $label", async ({ timeBudgetMs, financialMs, visualMs, completes }) => {
    vi.useFakeTimers();
    let calls = 0, settled = false, cancelled = false;
    let panelSignal: AbortSignal | undefined;
    const codexInfer: import("../codex/contracts").CodexInferenceClient = async (request, signal) => {
      if (++calls === 1) {
        expect(request.stage).toBe("financial");
        await new Promise(resolve => setTimeout(resolve, financialMs));
        const invoice = makeInvoice();
        return { complete: true, processedPages: [1], invoices: [{ ...invoice, nonBilledAmounts: [], lines: invoice.lines.map(line => ({ ...line, nonContentMeasurements: [] })), charges: [] }] };
      }
      expect(calls).toBe(2); expect(request.stage).toBe("visual-party");
      panelSignal = signal;
      return new Promise((resolve, reject) => {
        const abort = () => { cancelled = true; clearTimeout(timer); reject(new ExtractionError("timeout", "Synthetic cancellation")); };
        const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve({ complete: true, inspectedPages: [1], invoices: [makeObservation().review], issues: [] }); }, visualMs);
        signal?.addEventListener("abort", abort, { once: true });
      });
    };
    try {
      const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==";
      const outcome = extractInvoices(source, {
        timeBudgetMs, codexInfer, readPdf: async () => [{ page: 1, text: "", image: png }],
        trustedIdentity: { ...identity, buyerPostalIdentities: [{ version: "synthetic-v1", sourceUrl: "https://example.org/registry",
          buyerNames: identity.buyerNames, addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"] }] },
      }).then(value => ({ value, error: undefined }), error => ({ value: undefined, error })).finally(() => { settled = true; });
      await vi.advanceTimersByTimeAsync(financialMs + visualMs - 1);
      expect(calls).toBe(2); expect(settled).toBe(false); expect(panelSignal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      const result = await outcome;
      if (completes) {
        expect(result.error).toBeUndefined();
        expect(result.value?.invoices[0]?.visualPartyObservation?.review).toEqual(makeObservation().review);
      } else {
        expect(result.error).toMatchObject({ code: "timeout" });
        expect(cancelled).toBe(true); expect(panelSignal?.aborted).toBe(true);
      }
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it("allows a slow financial read followed by a complete visual inspection within the total budget", async () => {
    vi.useFakeTimers();
    try {
      const result = extractInvoices(source, dependencies({
        infer: async () => {
          await new Promise(resolve => setTimeout(resolve, 150_000));
          return { complete: true, processedPages: [1], invoices: [makeInvoice()] };
        },
        inferPartyPanels: async () => {
          await new Promise(resolve => setTimeout(resolve, 55_000));
          return [makeObservation()];
        },
      })).then(value => ({ value, error: undefined }), error => ({ value: undefined, error }));
      await vi.advanceTimersByTimeAsync(205_000);
      const settled = await result;
      expect(settled.error).toBeUndefined();
      expect(settled.value?.complete).toBe(true);
      expect(settled.value?.invoices[0]?.visualPartyObservation).toEqual(makeObservation());
    } finally { vi.useRealTimers(); }
  });

  it("does not repeat a valid scan transcription when only billing evidence needs visual review", async () => {
    const original = makeInvoice();
    let financialCalls = 0;
    const result = await extractInvoices(source, dependencies({
      readPdf: async () => [{ page: 1, text: "", image }],
      infer: async () => {
        if (++financialCalls > 1) throw new ExtractionError("timeout", "Unnecessary financial reread");
        return { complete: true, processedPages: [1], invoices: [original] };
      },
      inferPartyPanels: async () => [],
    }));
    expect(financialCalls).toBe(1);
    expect(result.invoices[0]!.lines).toEqual(original.lines);
    expect(result.invoices[0]!.buyer).toEqual(original.buyer);
    expect(result.invoices[0]!.visualPartyReviewRequested).toBe(true);
    expect(assessInvoice(result.invoices[0]!, identity).status).toBe("indeterminate");
    expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("retains financial recovery for unsupported billing when no panel reader is available", async () => {
    let financialCalls = 0;
    const result = await extractInvoices(source, dependencies({
      infer: async () => {
        financialCalls++;
        return { complete: true, processedPages: [1], invoices: [makeInvoice()] };
      },
    }));
    expect(financialCalls).toBe(2);
    expect(result.invoices[0]!.visualPartyReviewRequested).toBeUndefined();
  });

  it("preserves protected role recovery when the additional panel request abstains", async () => {
    const initial = makeInvoice();
    initial.buyer.name = printed("Restaurant synthétique", "Emetteur : Restaurant synthétique");
    let fullCalls = 0, roleCalls = 0, panelCalls = 0;
    const result = await extractInvoices(source, dependencies({
      readPdf: async () => [{ page: 1, text: "FACTURE SYN-2026-001\nEmetteur : Restaurant synthétique\n1 rue synthétique", image: null }],
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++fullCalls === 1 ? initial : syntheticInvoice()] }),
      inferRoles: async () => { roleCalls++; return {}; },
      inferPartyPanels: async () => { panelCalls++; return []; },
    }));
    const assessed = assessInvoice(result.invoices[0]!, identity);
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.lines[0]!.unitPrice).toBeNull();
    expect(result.invoices[0]!.buyer).toEqual(initial.buyer);
    expect([fullCalls, roleCalls, panelCalls]).toEqual([1, 1, 1]);
  });

  it("recovers financial fields without erasing an unresolved prior party conflict", async () => {
    const initial = makeInvoice();
    initial.buyer.name = printed("Restaurant synthétique", "Emetteur : Restaurant synthétique");
    initial.lines[0]!.quantity = null;
    let fullCalls = 0;
    const result = await extractInvoices(source, dependencies({
      readPdf: async () => [{ page: 1, text: "", image }],
      infer: async () => ({ complete: true, processedPages: [1], invoices: [++fullCalls === 1 ? initial : syntheticInvoice()] }),
      inferPartyPanels: async () => [],
    }));
    const assessed = assessInvoice(result.invoices[0]!, identity);
    expect(result.invoices[0]!.lines[0]!.quantity?.value).toBe("8");
    expect(result.invoices[0]!.buyer).toEqual(initial.buyer);
    expect(assessed.status).toBe("indeterminate");
    expect(assessed.lines[0]!.unitPrice).toBeNull();
    expect(fullCalls).toBe(2);
  });

  it("rejects a financial page swap that would move preserved party conflict evidence onto another invoice", async () => {
    const initialA = makeInvoice();
    initialA.buyer.name = printed("Restaurant synthétique", "Emetteur : Restaurant synthétique");
    initialA.lines[0]!.quantity = null;
    initialA.evidence = [{ page: 1, text: "FACTURE SYN-2026-001" }];
    const initialB = assignedToPage(syntheticInvoice({ id: "invoice-b", number: printed("SYN-2026-002"),
      lines: [{ ...makeInvoice().lines[0]!, id: "line-b" }] }), 2);
    const recoveredA = assignedToPage(makeInvoice(), 2);
    const recoveredB = assignedToPage(initialB, 1);
    let fullCalls = 0;
    await expect(extractInvoices(source, dependencies({
      readPdf: async () => [{ page: 1, text: "", image }, { page: 2, text: "", image }],
      infer: async () => ({ complete: true, processedPages: [1, 2],
        invoices: ++fullCalls === 1 ? [initialA, initialB] : [recoveredA, recoveredB] }),
      inferPartyPanels: async () => [],
    }))).rejects.toMatchObject({ code: "invalid_response",
      message: expect.stringContaining("reassigned a conflicted invoice") });
    expect(fullCalls).toBe(2);
  });

  it("attaches server observations without replacing parties, financial rows or native source", async () => {
    const original = makeInvoice();
    const before = structuredClone(original);
    let financialCalls = 0;
    let partyCalls = 0;
    const observation = makeObservation();
    const result = await extractInvoices(source, dependencies({
      infer: async () => { financialCalls++; return { complete: true, processedPages: [1], invoices: [original] }; },
      inferPartyPanels: async (pages, sourceHash, locators) => {
        partyCalls++;
        expect(pages).toEqual([{ page: 1, text: "", image }]);
        expect(sourceHash).toBe(source.hash);
        expect(locators).toEqual([{ id: original.id, pages: [1], observedNumber: "SYN-2026-001" }]);
        return [observation];
      },
    }));
    expect(result.invoices[0]!.visualPartyObservation).toEqual(observation);
    expect(result.invoices[0]!.sourceContext!.nativePages).toEqual([{ page: 1, text: "Native page retained by the server" }]);
    expect(result.invoices[0]!.seller).toEqual(original.seller);
    expect(result.invoices[0]!.lines).toEqual(original.lines);
    expect(original).toEqual(before);
    expect([financialCalls, partyCalls]).toEqual([1, 1]);
  });

  it("finishes financial recovery before starting the Codex panel inspection", async () => {
    const stages: string[] = [];
    let calls = 0;
    const result = await extractInvoices(source, dependencies({ timeBudgetMs: 3000,
      infer: async () => {
        stages.push(++calls === 1 ? "financial" : "recovery");
        const invoice = makeInvoice();
        if (calls === 1) invoice.lines[0]!.quantity = null;
        return { complete: true, processedPages: [1], invoices: [invoice] };
      },
      inferPartyPanels: async () => { stages.push("panels"); expect(calls).toBe(2); return [makeObservation()]; },
    }));
    expect(stages).toEqual(["financial", "recovery", "panels"]);
    expect(result.invoices[0]!.visualPartyObservation?.sourceHash).toBe(source.hash);
  });

  it.each([
    ["foreign PDF", (observation: VisualPartyObservation) => { observation.sourceHash = "f".repeat(64); }],
    ["foreign image", (observation: VisualPartyObservation) => { observation.images[0]!.sha256 = "f".repeat(64); }],
    ["foreign document", (observation: VisualPartyObservation) => { observation.review.documentId = "other"; }],
    ["foreign invoice", (observation: VisualPartyObservation) => { observation.review.invoiceId = "other"; }],
    ["foreign page", (observation: VisualPartyObservation) => { observation.review.pages = [2]; }],
    ["missing image", (observation: VisualPartyObservation) => { observation.images = []; }],
    ["duplicate image", (observation: VisualPartyObservation) => { observation.images.push(observation.images[0]!); }],
  ] as const)("does not attach an observation bound to %s", async (_label, change) => {
    const observation = makeObservation(); change(observation);
    const result = await extractInvoices(source, dependencies({ inferPartyPanels: async () => [observation] }));
    expect(result.invoices[0]!.visualPartyObservation).toBeUndefined();
    expect(result.invoices[0]!.reviewFindings).toContainEqual(expect.objectContaining({ code: "billing_role", scope: "eligibility" }));
  });

  it("does not attach duplicate or incomplete invoice batches", async () => {
    for (const observations of [[], [makeObservation(), makeObservation()]]) {
      const result = await extractInvoices(source, dependencies({ inferPartyPanels: async () => observations }));
      expect(result.invoices[0]!.visualPartyObservation).toBeUndefined();
    }
  });

  it("retains a complete:false observation and its uncertainty for audit", async () => {
    const observation = { ...makeObservation(), complete: false, issues: ["Unclear recipient panel"] };
    const result = await extractInvoices(source, dependencies({ inferPartyPanels: async () => [observation] }));
    expect(result.invoices[0]!.visualPartyObservation).toEqual(observation);
    expect(result.invoices[0]!.reviewFindings).toContainEqual(expect.objectContaining({ code: "billing_role", scope: "eligibility" }));
  });

  it.each(["invalid_response", "incomplete", "limit"] as const)("withholds a %s panel reply while preserving the financial observation", async code => {
    const result = await extractInvoices(source, dependencies({ inferPartyPanels: async () => { throw new ExtractionError(code, "Synthetic review failure"); } }));
    expect(result.invoices[0]!.lines).toEqual(makeInvoice().lines);
    expect(result.invoices[0]!.visualPartyObservation).toBeUndefined();
    expect(result.invoices[0]!.reviewFindings).toContainEqual(expect.objectContaining({ code: "billing_role", scope: "eligibility" }));
  });

  it.each(["suspended", "network", "timeout"] as const)("propagates %s after the financial recovery", async code => {
    let financialCalls = 0;
    let panelSignal: AbortSignal | undefined;
    await expect(extractInvoices(source, dependencies({
      infer: async () => {
        if (++financialCalls > 1) {
        }
        const invoice = makeInvoice();
        if (financialCalls === 1) invoice.lines[0]!.quantity = null;
        return { complete: true, processedPages: [1], invoices: [invoice] };
      },
      inferPartyPanels: async (_pages, _hash, _locators, signal) => { panelSignal = signal; throw new ExtractionError(code, "Synthetic provider failure"); },
    }))).rejects.toMatchObject({ code });
    expect(financialCalls).toBe(2);
    expect(panelSignal?.aborted).toBe(true);
  });

  it("rejects a PDF hash that does not describe the actual source bytes before any panel request", async () => {
    let partyCalls = 0;
    await expect(extractInvoices({ ...source, hash: "f".repeat(64) }, dependencies({
      inferPartyPanels: async () => { partyCalls++; return [makeObservation()]; },
    }))).rejects.toMatchObject({ code: "invalid_response" });
    expect(partyCalls).toBe(0);
  });

  it("does not ask for party panels when the invoice has no party review finding", async () => {
    let partyCalls = 0;
    const result = await extractInvoices(source, dependencies({
      infer: async () => ({ complete: true, processedPages: [1], invoices: [syntheticInvoice()] }),
      inferPartyPanels: async () => { partyCalls++; return [makeObservation()]; },
    }));
    expect(result.invoices[0]!.visualPartyObservation).toBeUndefined();
    expect(partyCalls).toBe(0);
  });
});
