import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { applyLedgerAction } from "./actions";
import { matchEstablishmentLedger } from "./auto-match";
import { createInitialLedger } from "./fixtures";
import { latestValidatedPrice } from "./pricing";
import { netPurchasesHT } from "./analytics";
import { mutateRetryableDocument, readLedger, writeLedger } from "./store";
import type { InvoiceDocument, InvoiceLine, Ledger } from "./types";

let storage: string | undefined;

afterEach(async () => {
  if (storage) await rm(storage, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
  delete process.env.INVOICE_TRACKER_STORAGE;
});

function ledgerWithLine(lineOverrides: Partial<InvoiceLine> = {}, documentOverrides: Partial<InvoiceDocument> = {}): Ledger {
  const ledger = createInitialLedger();
  ledger.products.push({ id: "product-farine", name: "Farine T65", unit: "kg", aliases: ["farine t65"], createdAt: "2026-01-01T00:00:00.000Z" });
  ledger.documents.push({
    id: "document-1",
    contentHash: "hash-1",
    filename: "facture.pdf",
    storagePath: "documents/hash-1.pdf",
    source: "upload",
    kind: "invoice",
    status: "review",
    lineIds: ["line-1"],
    importedAt: "2026-01-01T00:00:00.000Z",
    ...documentOverrides,
  });
  ledger.lines.push({
    id: "line-1",
    documentId: "document-1",
    originalDescription: "Serviette papier | 5 | carton | piece | 20,00 | 100,00",
    quantity: 5,
    printedUnit: "carton",
    unitPriceHT: 20,
    totalHT: 100,
    invoiceDate: "2026-01-05",
    evidence: { text: "Serviette papier | 5 | carton | piece | 20,00 | 100,00", source: "pdf-text" },
    status: "review",
    excludedFromValuation: true,
    reviewReason: "Conditionnement ambigu.",
    ...lineOverrides,
  });
  return ledger;
}

async function setup(ledger: Ledger): Promise<void> {
  storage = await mkdtemp(path.join(os.tmpdir(), "invoice-actions-test-"));
  process.env.INVOICE_TRACKER_STORAGE = storage;
  await writeLedger(ledger);
}

function ledgerWithBusinessDuplicates(): Ledger {
  const ledger = ledgerWithLine(
    { productId: "product-farine", normalizedUnit: "kg", normalizedUnitPriceHT: 2, status: "confirmed", excludedFromValuation: false, reviewReason: undefined },
    { status: "confirmed", businessKey: "supplier-reference-date", supplier: "Ferme Exemple", reference: "FAC-1", invoiceDate: "2026-01-05", issuerValid: true, referenceValid: true, reconciliationFailures: [], extractionState: "embedded" },
  );
  const duplicateDocument: InvoiceDocument = {
    ...ledger.documents[0]!,
    id: "document-2",
    contentHash: "hash-2",
    filename: "duplicata.pdf",
    status: "review",
    lineIds: ["line-2"],
    duplicateOf: "document-1",
    duplicateKind: "business",
    duplicateExcluded: true,
    reviewReason: "Doublon métier conservé et exclu des totaux.",
    error: "Doublon métier conservé et exclu des totaux.",
    importedAt: "2026-01-02T00:00:00.000Z",
  };
  const secondDuplicate: InvoiceDocument = {
    ...duplicateDocument,
    id: "document-3",
    contentHash: "hash-3",
    filename: "duplicata-2.pdf",
    lineIds: ["line-3"],
    importedAt: "2026-01-03T00:00:00.000Z",
  };
  const duplicateLine: InvoiceLine = {
    ...ledger.lines[0]!,
    id: "line-2",
    documentId: "document-2",
    status: "review",
    excludedFromValuation: true,
    reviewReason: "Duplicata ou doublon métier lié, exclu des totaux.",
  };
  ledger.documents.push(duplicateDocument, secondDuplicate);
  ledger.lines.push(duplicateLine, { ...duplicateLine, id: "line-3", documentId: "document-3" });
  return ledger;
}

describe("résolution des exceptions", () => {
  test.each(["line", "document"] as const)("refuse la correction quand la provenance %s est shadow", async (target) => {
    const initial = ledgerWithLine(
      { ...(target === "line" ? { pipeline: "shadow-v1" as const } : {}), productId: "product-farine" },
      target === "document" ? { pipeline: "shadow-v1" } : {},
    );
    await setup(initial);
    await expect(applyLedgerAction({ type: "approve-line", lineId: "line-1", unitPriceHT: 2, packSizeValue: 1, packSizeUnit: "kg" })).rejects.toThrow("ombre");
    expect((await readLedger()).lines).toEqual(initial.lines);
  });

  test("ne confirme pas un document shadow", async () => {
    const initial = ledgerWithLine({}, { pipeline: "shadow-v1" });
    await setup(initial);
    await expect(applyLedgerAction({ type: "approve-document", documentId: "document-1" })).rejects.toThrow("ombre");
    expect((await readLedger()).documents).toEqual(initial.documents);
  });

  test("corrige et approuve une ligne sans produit avant son rattachement autonome", async () => {
    await setup(ledgerWithLine());
    const ledger = await applyLedgerAction({ type: "approve-line", lineId: "line-1", unitPriceHT: 20, packSizeValue: 12, packSizeUnit: "piece" });
    const line = ledger.lines[0]!;

    expect(line).toMatchObject({ status: "confirmed", normalizedUnit: "piece", excludedFromValuation: false });
    expect(line.normalizedUnitPriceHT).toBeCloseTo(100 / 60, 4);
    expect(line.reviewReason).toBeUndefined();
    expect(line.productId).toBeUndefined();
    expect((await matchEstablishmentLedger()).created).toBe(1);
    const matched = await readLedger();
    const productId = matched.lines[0]!.productId!;
    expect(matched.products.find((product) => product.id === productId)?.name).toBe("Serviette papier");
    expect(matched.lines[0]!.status).toBe("confirmed");
    expect(latestValidatedPrice(matched, productId)).toBeNull();
    const approved = await applyLedgerAction({ type: "approve-document", documentId: "document-1" });
    expect(latestValidatedPrice(approved, productId)?.line.id).toBe("line-1");
    expect(approved.stocks).toEqual([]);
  });

  test("corrige les preuves et confirme une ligne rattachée au catalogue", async () => {
    await setup(
      ledgerWithLine({
        originalDescription: "Farine T65 | 5 | carton | kg | 20,00 | 100,00",
        packSizeValue: undefined,
        packSizeUnit: undefined,
        normalizedUnit: undefined,
        normalizedUnitPriceHT: undefined,
      })
    );
    const ledger = await applyLedgerAction({ type: "approve-line", lineId: "line-1", unitPriceHT: 20, packSizeValue: 10, packSizeUnit: "kg" });
    const line = ledger.lines[0]!;

    expect(line).toMatchObject({ status: "confirmed", productId: "product-farine", normalizedUnit: "kg", normalizedQuantity: 50, excludedFromValuation: false });
    expect(line.reviewReason).toBeUndefined();
    expect(latestValidatedPrice(ledger, "product-farine")).toBeNull();
    const approved = await applyLedgerAction({ type: "approve-document", documentId: "document-1" });
    const price = latestValidatedPrice(approved, "product-farine", { asOf: new Date("2026-06-01T00:00:00.000Z") });
    expect(price?.line.normalizedUnitPriceHT).toBe(2);
  });

  test("rend le prix unitaire corrigé autoritaire", async () => {
    await setup(ledgerWithLine({ packSizeValue: 10, packSizeUnit: "kg", totalHT: 100, netUnitPrice: 18, discountPercent: 10 }));
    const ledger = await applyLedgerAction({ type: "approve-line", lineId: "line-1", unitPriceHT: 10 });
    const line = ledger.lines[0]!;

    expect(line).toMatchObject({ unitPriceHT: 10, normalizedUnitPriceHT: 1 });
    expect(line.totalHT).toBeUndefined();
    expect(line.netUnitPrice).toBeUndefined();
    expect(line.discountPercent).toBeUndefined();
  });

  test("conserve le montant net recalculé après correction du prix", async () => {
    await setup(ledgerWithLine(
      { quantity: 10, printedUnit: "kg", productId: "product-farine", invoiceDate: "2026-01-05", status: "review" },
      { status: "confirmed", invoiceDate: "2026-01-05", totals: undefined },
    ));

    const ledger = await applyLedgerAction({ type: "approve-line", lineId: "line-1", unitPriceHT: 2 });

    expect(ledger.lines[0]).toMatchObject({ status: "confirmed", lineNet: 20 });
    expect(netPurchasesHT(ledger, new Date("2026-01-01"), new Date("2026-01-31"))).toMatchObject({ amount: 20 });
  });

  test("efface explicitement un conditionnement incorrect", async () => {
    await setup(ledgerWithLine({ packSizeValue: 12, packSizeUnit: "piece", normalizedUnit: "piece", normalizedUnitPriceHT: 100 / 60, normalizedQuantity: 60 }));
    const ledger = await applyLedgerAction({ type: "approve-line", lineId: "line-1", unitPriceHT: 20, packSizeValue: null, packSizeUnit: null });
    const line = ledger.lines[0]!;

    expect(line.packSizeValue).toBeUndefined();
    expect(line.packSizeUnit).toBeUndefined();
    expect(line.normalizedUnit).toBeUndefined();
    expect(line.normalizedUnitPriceHT).toBeUndefined();
    expect(line.status).toBe("review");
  });

  test("conserve les preuves monétaires lors d'une correction de conditionnement", async () => {
    await setup(ledgerWithLine({ quantity: 3, unitPriceHT: 3.33, totalHT: 10, discountPercent: 5 }));
    const ledger = await applyLedgerAction({ type: "approve-line", lineId: "line-1", packSizeValue: 2, packSizeUnit: "kg" });
    const line = ledger.lines[0]!;

    expect(line).toMatchObject({ unitPriceHT: 3.33, totalHT: 10, discountPercent: 5 });
    expect(line.normalizedUnitPriceHT).toBeCloseTo(10 / 6, 4);
  });

  test("maintient hors valorisation les lignes de frais et les doublons", async () => {
    await setup(ledgerWithLine({ productId: "product-farine", normalizedUnit: "kg", normalizedUnitPriceHT: 2, feeKind: "transport" }));
    const feeLedger = await applyLedgerAction({ type: "approve-line", lineId: "line-1" });
    expect(feeLedger.lines[0]).toMatchObject({ excludedFromValuation: true, status: "review" });

    await setup(ledgerWithLine({ productId: "product-farine", normalizedUnit: "kg", normalizedUnitPriceHT: 2 }, { duplicateExcluded: true }));
    const duplicateLedger = await applyLedgerAction({ type: "approve-line", lineId: "line-1" });
    expect(duplicateLedger.lines[0]).toMatchObject({ excludedFromValuation: true, status: "review" });
  });

  test("maintient hors valorisation les lignes des documents non factures", async () => {
    await setup(ledgerWithLine(
      { productId: "product-farine", normalizedUnit: "kg", normalizedUnitPriceHT: 2 },
      { kind: "delivery_note" },
    ));
    const ledger = await applyLedgerAction({ type: "approve-line", lineId: "line-1" });

    expect(ledger.lines[0]).toMatchObject({ excludedFromValuation: true, status: "review" });
    expect(latestValidatedPrice(ledger, "product-farine")).toBeNull();
  });

  test("maintient hors valorisation les lignes d'un document rejeté", async () => {
    await setup(ledgerWithLine(
      { productId: "product-farine", normalizedUnit: "kg", normalizedUnitPriceHT: 2, status: "rejected" },
      { status: "rejected" },
    ));
    const ledger = await applyLedgerAction({ type: "approve-line", lineId: "line-1" });

    expect(ledger.lines[0]).toMatchObject({ excludedFromValuation: true, status: "review" });
    expect(latestValidatedPrice(ledger, "product-farine")).toBeNull();
  });

  test("rejette une ligne et la retire de la valorisation", async () => {
    await setup(ledgerWithLine({ productId: "product-farine", normalizedUnit: "kg", normalizedUnitPriceHT: 2, status: "confirmed", excludedFromValuation: false }));
    const ledger = await applyLedgerAction({ type: "reject-line", lineId: "line-1" });
    expect(ledger.lines[0]).toMatchObject({ status: "rejected", excludedFromValuation: true });
  });

  test("confirme un document signalé et efface son motif", async () => {
    await setup(ledgerWithLine({}, { status: "review", reviewReason: "1 ligne conservée hors mercuriale.", error: "1 ligne conservée hors mercuriale." }));
    const ledger = await applyLedgerAction({ type: "approve-document", documentId: "document-1" });
    expect(ledger.documents[0]).toMatchObject({ status: "confirmed" });
    expect(ledger.documents[0]?.reviewReason).toBeUndefined();
    expect(ledger.documents[0]?.error).toBeUndefined();
  });

  test("refuse de confirmer un document dont l'extraction a échoué et le laisse réessayable", async () => {
    await setup(ledgerWithLine({}, {
      status: "failed",
      lineIds: [],
      totals: undefined,
      kind: "unknown",
      reviewReason: "Extraction de texte impossible.",
      error: "Extraction de texte impossible.",
    }));

    await expect(applyLedgerAction({ type: "approve-document", documentId: "document-1" })).rejects.toThrow("réessayez l'extraction");

    const ledger = await readLedger();
    expect(ledger.documents[0]).toMatchObject({ status: "failed", error: "Extraction de texte impossible." });
    const retryable = await mutateRetryableDocument("document-1", (current) => {
      current.documents[0]!.status = "review";
      return true;
    });
    expect(retryable.applied).toBe(true);
  });

  test("refuse de confirmer un document sans ligne ni total", async () => {
    await setup(ledgerWithLine({}, { status: "review", lineIds: [], totals: undefined, reviewReason: "Aucune ligne exploitable." }));

    await expect(applyLedgerAction({ type: "approve-document", documentId: "document-1" })).rejects.toThrow("sans ligne ni total");

    const ledger = await readLedger();
    expect(ledger.documents[0]).toMatchObject({ status: "review" });
  });

  test("refuse de confirmer un document de nature inconnue malgré son total HT", async () => {
    const reason = "Nature du document à vérifier.";
    const initial = ledgerWithLine({}, {
      kind: "unknown", status: "review", lineIds: [], totals: { ht: 12 }, reviewReason: reason, error: reason,
    });
    initial.lines = [];
    await setup(initial);

    await expect(applyLedgerAction({ type: "approve-document", documentId: "document-1" })).rejects.toThrow("Nature du document indéterminée");

    expect((await readLedger()).documents[0]).toMatchObject({ kind: "unknown", status: "review", reviewReason: reason, error: reason });
  });

  test("refuse de confirmer un document aux totaux non réconciliés et garde ses prix exclus", async () => {
    await setup(ledgerWithLine(
      { productId: "product-farine", normalizedUnit: "kg", normalizedUnitPriceHT: 2, status: "confirmed", excludedFromValuation: false, reviewReason: undefined },
      { status: "review", reconciliationFailures: ["line_reconciliation_failed"], reviewReason: "line_reconciliation_failed", error: "line_reconciliation_failed" },
    ));

    await expect(applyLedgerAction({ type: "approve-document", documentId: "document-1" })).rejects.toThrow("réconciliés");

    const ledger = await readLedger();
    expect(ledger.documents[0]).toMatchObject({ status: "review", reviewReason: "line_reconciliation_failed", error: "line_reconciliation_failed" });
    expect(latestValidatedPrice(ledger, "product-farine")).toBeNull();
  });

  test("refuse de confirmer un doublon exclu des totaux", async () => {
    await setup(ledgerWithLine({}, {
      status: "review",
      duplicateOf: "document-canonique",
      duplicateKind: "business",
      duplicateExcluded: true,
      reviewReason: "Doublon métier conservé et exclu des totaux.",
      error: "Doublon métier conservé et exclu des totaux.",
    }));

    await expect(applyLedgerAction({ type: "approve-document", documentId: "document-1" })).rejects.toThrow("Doublon exclu des totaux");

    const ledger = await readLedger();
    expect(ledger.documents[0]).toMatchObject({ status: "review", duplicateExcluded: true });
  });

  test("confirme un avoir dont les lignes restent hors mercuriale", async () => {
    await setup(ledgerWithLine(
      { excludedFromValuation: true },
      { kind: "credit_note", status: "review", duplicateExcluded: true, invoiceDate: "2026-01-05", totals: { ht: 12 } },
    ));

    const ledger = await applyLedgerAction({ type: "approve-document", documentId: "document-1" });

    expect(ledger.documents[0]).toMatchObject({ status: "confirmed" });
    expect(netPurchasesHT(ledger, new Date("2026-01-01"), new Date("2026-01-31"))).toMatchObject({ amount: -12, creditNotes: 1 });
  });

  test("rejette un document et écarte toutes ses lignes", async () => {
    await setup(ledgerWithLine({ status: "confirmed", excludedFromValuation: false }));
    const ledger = await applyLedgerAction({ type: "reject-document", documentId: "document-1" });
    expect(ledger.documents[0]?.status).toBe("rejected");
    expect(ledger.lines[0]).toMatchObject({ status: "rejected", excludedFromValuation: true });
  });

  test("promeut un doublon existant quand le canonique est rejeté", async () => {
    const initial = ledgerWithBusinessDuplicates();
    await setup(initial);

    const ledger = await applyLedgerAction({ type: "reject-document", documentId: "document-1" });

    expect(ledger.documents.find((document) => document.id === "document-2")).toMatchObject({ status: "confirmed", duplicateExcluded: false });
    expect(ledger.documents.find((document) => document.id === "document-2")?.duplicateOf).toBeUndefined();
    expect(ledger.lines.find((line) => line.id === "line-2")).toMatchObject({ status: "confirmed", excludedFromValuation: false });
    expect(ledger.documents.find((document) => document.id === "document-3")).toMatchObject({ status: "review", duplicateOf: "document-2", duplicateExcluded: true });
    expect(ledger.lines.find((line) => line.id === "line-3")).toMatchObject({ status: "review", excludedFromValuation: true });
    expect(latestValidatedPrice(ledger, "product-farine", { asOf: new Date("2026-06-01T00:00:00.000Z") })?.line.id).toBe("line-2");
  });

  test("garde une ligne rejetée quand son doublon devient canonique", async () => {
    const initial = ledgerWithBusinessDuplicates();
    initial.documents = initial.documents.filter((document) => document.id !== "document-3");
    initial.lines = initial.lines.filter((line) => line.id !== "line-3");
    await setup(initial);

    await applyLedgerAction({ type: "reject-line", lineId: "line-2" });
    const ledger = await applyLedgerAction({ type: "reject-document", documentId: "document-1" });

    expect(ledger.documents.find((document) => document.id === "document-2")).toMatchObject({ status: "review", duplicateExcluded: false });
    expect(ledger.lines.find((line) => line.id === "line-2")).toMatchObject({ status: "rejected", reviewReason: "Rejetée par l'utilisateur.", excludedFromValuation: true });
    expect(latestValidatedPrice(ledger, "product-farine", { asOf: new Date("2026-06-01T00:00:00.000Z") })).toBeNull();
  });

  test("garde une ligne rejetée quand un autre doublon devient canonique", async () => {
    await setup(ledgerWithBusinessDuplicates());

    await applyLedgerAction({ type: "reject-line", lineId: "line-3" });
    const ledger = await applyLedgerAction({ type: "reject-document", documentId: "document-1" });

    expect(ledger.documents.find((document) => document.id === "document-3")).toMatchObject({ duplicateOf: "document-2", duplicateExcluded: true });
    expect(ledger.lines.find((line) => line.id === "line-3")).toMatchObject({ status: "rejected", reviewReason: "Rejetée par l'utilisateur.", excludedFromValuation: true });
    expect(latestValidatedPrice(ledger, "product-farine", { asOf: new Date("2026-06-01T00:00:00.000Z") })?.line.id).toBe("line-2");
  });

  test("conserve le canonique quand un doublon est rejeté", async () => {
    await setup(ledgerWithBusinessDuplicates());

    const ledger = await applyLedgerAction({ type: "reject-document", documentId: "document-2" });

    expect(ledger.documents.find((document) => document.id === "document-1")?.status).toBe("confirmed");
    expect(ledger.documents.find((document) => document.id === "document-1")?.duplicateExcluded).not.toBe(true);
    expect(ledger.documents.find((document) => document.id === "document-3")).toMatchObject({ status: "review", duplicateOf: "document-1", duplicateExcluded: true });
    expect(ledger.lines.find((line) => line.id === "line-3")).toMatchObject({ status: "review", excludedFromValuation: true });
    expect(latestValidatedPrice(ledger, "product-farine", { asOf: new Date("2026-06-01T00:00:00.000Z") })?.line.id).toBe("line-1");
  });

  test("promeut le doublon qui conserve des lignes de prix utilisables", async () => {
    const initial = ledgerWithBusinessDuplicates();
    Object.assign(initial.documents.find((document) => document.id === "document-2")!, { status: "failed" });
    Object.assign(initial.lines.find((line) => line.id === "line-2")!, { status: "failed", reviewReason: "Échec isolé de traitement de ligne : ligne illisible. Duplicata ou doublon métier lié, exclu des totaux." });
    Object.assign(initial.documents.find((document) => document.id === "document-3")!, { extractionState: "ocr" });
    await setup(initial);

    const ledger = await applyLedgerAction({ type: "reject-document", documentId: "document-1" });

    expect(ledger.documents.find((document) => document.id === "document-3")).toMatchObject({ status: "review", duplicateExcluded: false });
    expect(ledger.documents.find((document) => document.id === "document-3")?.duplicateOf).toBeUndefined();
    expect(ledger.lines.find((line) => line.id === "line-3")).toMatchObject({ status: "confirmed", excludedFromValuation: false });
    expect(ledger.documents.find((document) => document.id === "document-2")).toMatchObject({ duplicateOf: "document-3", duplicateExcluded: true });
    expect(latestValidatedPrice(ledger, "product-farine")).toBeNull();
    const approved = await applyLedgerAction({ type: "approve-document", documentId: "document-3" });
    expect(latestValidatedPrice(approved, "product-farine", { asOf: new Date("2026-06-01T00:00:00.000Z") })?.line.id).toBe("line-3");
  });

  test("conserve deux décisions de revue concurrentes", async () => {
    const initial = ledgerWithLine();
    initial.documents[0]!.lineIds.push("line-2");
    initial.lines.push({ ...initial.lines[0]!, id: "line-2", originalDescription: "Autre ligne ambiguë" });
    await setup(initial);

    await Promise.all([
      applyLedgerAction({ type: "reject-line", lineId: "line-1" }),
      applyLedgerAction({ type: "reject-line", lineId: "line-2" }),
    ]);

    const ledger = await readLedger();
    expect(ledger.lines.filter((line) => line.status === "rejected").map((line) => line.id).sort()).toEqual(["line-1", "line-2"]);
  });

  test("conserve une décision de revue avec une action non revue concurrente", async () => {
    await setup(ledgerWithLine());

    await Promise.all([
      applyLedgerAction({ type: "reject-document", documentId: "document-1" }),
      applyLedgerAction({ type: "set-stock", productId: "product-farine", quantity: 4 }),
    ]);

    const ledger = await readLedger();
    expect(ledger.documents[0]?.status).toBe("rejected");
    expect(ledger.stocks).toContainEqual(expect.objectContaining({ productId: "product-farine", quantity: 4 }));
  });

  test("refuse une action sur un identifiant inconnu", async () => {
    await setup(ledgerWithLine());
    await expect(applyLedgerAction({ type: "approve-line", lineId: "missing" })).rejects.toThrow("Ligne introuvable");
    await expect(applyLedgerAction({ type: "reject-document", documentId: "missing" })).rejects.toThrow("Document introuvable");
  });
});
