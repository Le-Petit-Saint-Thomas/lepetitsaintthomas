import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { TYPESAFE_PRODUCT_MATCH_MIN_CONFIDENCE, autoMatchLedger, matchEstablishmentLedger } from "./auto-match";
import { applyLedgerAction } from "./actions";
import { createInitialLedger } from "./fixtures";
import { readLedger, writeLedger } from "./store";
import type { InvoiceDocument, InvoiceLine, Ledger, Product, SemanticEvidence } from "./types";

const now = new Date("2026-09-21T10:00:00.000Z");
let storage: string | undefined;

afterEach(async () => {
  if (storage) await rm(storage, { recursive: true, force: true });
  storage = undefined;
  delete process.env.INVOICE_TRACKER_STORAGE;
});

function document(overrides: Partial<InvoiceDocument> = {}): InvoiceDocument {
  return {
    id: "doc-1",
    contentHash: "hash-1",
    filename: "facture.pdf",
    storagePath: "documents/hash-1.pdf",
    source: "mailbox",
    kind: "invoice",
    status: "review",
    lineIds: ["line-1"],
    importedAt: now.toISOString(),
    ...overrides,
  };
}

function line(overrides: Partial<InvoiceLine> = {}): InvoiceLine {
  return {
    id: "line-1",
    documentId: "doc-1",
    originalDescription: "POUILLY FUME | 6 | 0,75 L | L | 12,00 | 72,00",
    quantity: 6,
    printedUnit: "bouteille",
    unitPriceHT: 12,
    totalHT: 72,
    normalizedUnit: "L",
    normalizedUnitPriceHT: 12,
    normalizedQuantity: 4.5,
    invoiceDate: "2026-09-01",
    evidence: { text: "POUILLY FUME", source: "ocr" },
    status: "confirmed",
    ...overrides,
  };
}

function ledger(overrides: Partial<Ledger> = {}): Ledger {
  return {
    ...createInitialLedger(),
    establishmentId: "est_le_petit_saint_thomas",
    stocks: [{ productId: "product-tomate", quantity: 3, version: 2, updatedAt: now.toISOString() }],
    documents: [document()],
    lines: [line()],
    ...overrides,
  };
}

describe("rattachement autonome A+B", () => {
  test("documente le seuil TypeSafe 0,72 pour rattacher un produit", () => {
    expect(TYPESAFE_PRODUCT_MATCH_MIN_CONFIDENCE).toBe(0.72);
  });

  test("rattache un libellé déterministe sans prendre une nouvelle décision de confirmation", async () => {
    const products: Product[] = [{
      id: "product-pouilly",
      name: "Pouilly Fumé",
      unit: "L",
      aliases: ["pouilly fume"],
      createdAt: now.toISOString(),
    }];
    const next = ledger({ products, lines: [line({ originalDescription: "Pouilly Fumé 6 bouteilles" })] });
    const stocks = structuredClone(next.stocks);
    const result = await autoMatchLedger(next, { now });

    expect(result).toMatchObject({ processed: 1, matched: 1, created: 0, confirmed: 0, remaining: 0 });
    expect(next.lines[0]).toMatchObject({ productId: "product-pouilly", status: "confirmed" });
    expect(next.lines[0]?.reviewReason).toBeUndefined();
    expect(next.stocks).toEqual(stocks);
  });

  test("crée un produit uniquement depuis une ligne déjà confirmée", async () => {
    const next = ledger({ products: [], lines: [line({ originalDescription: "Courgette | 5 | 1 kg | kg | 2,40 | 12,00", normalizedUnit: "kg", normalizedUnitPriceHT: 2.4, normalizedQuantity: 5 })] });
    const result = await autoMatchLedger(next, { now });

    expect(result.created).toBe(1);
    expect(result.confirmed).toBe(0);
    expect(next.products).toHaveLength(1);
    expect(next.products[0]?.name).toBe("Courgette");
    expect(next.lines[0]?.productId).toBe(next.products[0]?.id);
    expect(next.lines[0]?.status).toBe("confirmed");
  });

  test("utilise TypeSafe après l'échec déterministe dès que la confiance atteint 0,72", async () => {
    const products: Product[] = [{
      id: "product-tomate",
      name: "tomate",
      unit: "kg",
      aliases: ["tomate"],
      createdAt: now.toISOString(),
    }];
    const matchProduct = vi.fn(async (candidate: InvoiceLine): Promise<{ productId?: string; evidence?: SemanticEvidence }> => {
      if (/coeur de boeuf/i.test(candidate.originalDescription)) {
        return { productId: "product-tomate", evidence: { provider: "typesafe", confidence: 0.81 } };
      }
      return { evidence: { provider: "typesafe", confidence: 0.4 } };
    });
    const next = ledger({
      products,
      lines: [
        line({ id: "line-match", originalDescription: "Coeur de boeuf | 2 | 1 kg | kg | 3,20 | 6,40", normalizedUnit: "kg", normalizedUnitPriceHT: 3.2, normalizedQuantity: 2 }),
        line({ id: "line-low", documentId: "doc-1", originalDescription: "Article divers | 1 | 1 kg | kg | 1,00 | 1,00", normalizedUnit: "kg", normalizedUnitPriceHT: 1, normalizedQuantity: 1 }),
      ],
      documents: [document({ lineIds: ["line-match", "line-low"] })],
    });

    const result = await autoMatchLedger(next, { now, matchProduct });

    expect(matchProduct).toHaveBeenCalled();
    expect(next.lines.find((item) => item.id === "line-match")).toMatchObject({ productId: "product-tomate", status: "confirmed" });
    expect(next.lines.find((item) => item.id === "line-low")?.productId).not.toBe("product-tomate");
    expect(result.matched).toBe(1);
    expect(result.created).toBe(1);
  });

  test("ignore un choix TypeSafe sous le seuil 0,72 puis auto-crée si la ligne est exploitable", async () => {
    const matchProduct = vi.fn(async () => ({ productId: "product-tomate", evidence: { provider: "typesafe" as const, confidence: 0.71 } }));
    const next = ledger({
      products: [{ id: "product-tomate", name: "tomate", unit: "kg", aliases: [], createdAt: now.toISOString() }],
      lines: [line({ originalDescription: "Courgette | 1 | 1 kg | kg | 2,00 | 2,00", normalizedUnit: "kg", normalizedUnitPriceHT: 2, normalizedQuantity: 1 })],
    });

    await autoMatchLedger(next, { now, matchProduct });

    expect(next.lines[0]?.productId).not.toBe("product-tomate");
    expect(next.products.some((product) => product.name === "Courgette")).toBe(true);
  });

  test("reste idempotent et ne touche pas au stock physique", async () => {
    const next = ledger({ products: [], lines: [line()] });
    const first = await autoMatchLedger(next, { now });
    const productId = next.lines[0]?.productId;
    const productCount = next.products.length;
    const stocks = structuredClone(next.stocks);
    const second = await autoMatchLedger(next, { now });

    expect(first.created).toBe(1);
    expect(second.created).toBe(0);
    expect(second.processed).toBe(0);
    expect(next.lines[0]?.productId).toBe(productId);
    expect(next.products).toHaveLength(productCount);
    expect(next.stocks).toEqual(stocks);
    expect(next.stocks[0]).toMatchObject({ productId: "product-tomate", quantity: 3, version: 2 });
  });

  test("saute les frais, avoirs et lignes exclues, et borne le lot", async () => {
    const next = ledger({
      products: [],
      documents: [
        document({ id: "doc-invoice", lineIds: ["line-ok", "line-fee", "line-failed"] }),
        document({ id: "doc-credit", kind: "credit_note", lineIds: ["line-credit"] }),
      ],
      lines: [
        line({ id: "line-ok", documentId: "doc-invoice", originalDescription: "Radis | 1 | 1 kg | kg | 1,50 | 1,50", normalizedUnit: "kg", normalizedUnitPriceHT: 1.5, normalizedQuantity: 1 }),
        line({ id: "line-fee", documentId: "doc-invoice", originalDescription: "Port | 1 | piece | piece | 8,00 | 8,00", feeKind: "transport", excludedFromValuation: true, normalizedUnit: "piece", normalizedUnitPriceHT: 8 }),
        line({ id: "line-failed", documentId: "doc-invoice", originalDescription: "???", status: "failed" }),
        line({ id: "line-credit", documentId: "doc-credit", originalDescription: "Radis | 1 | 1 kg | kg | 1,50 | 1,50", excludedFromValuation: true, normalizedUnit: "kg", normalizedUnitPriceHT: 1.5 }),
        line({ id: "line-later", documentId: "doc-invoice", originalDescription: "Persil | 1 | 1 kg | kg | 0,80 | 0,80", normalizedUnit: "kg", normalizedUnitPriceHT: 0.8, normalizedQuantity: 1 }),
      ],
    });

    const result = await autoMatchLedger(next, { now, limit: 1 });
    expect(result.processed).toBe(1);
    expect(result.remaining).toBeGreaterThan(0);
    expect(next.lines.find((item) => item.id === "line-ok")?.productId).toBeTruthy();
    expect(next.lines.find((item) => item.id === "line-fee")?.productId).toBeUndefined();
    expect(next.lines.find((item) => item.id === "line-credit")?.productId).toBeUndefined();
    expect(next.lines.find((item) => item.id === "line-later")?.productId).toBeUndefined();
  });

  test("ne confirme jamais une ligne déjà rattachée mais restée en revue OCR", async () => {
    const next = ledger({
      products: [{ id: "product-huile", name: "Huile d'olive", unit: "L", aliases: [], createdAt: now.toISOString() }],
      lines: [line({ productId: "product-huile", originalDescription: "Huile d'olive 6 bouteilles", status: "review", reviewReason: "Extraction OCR/texte partiel : validation manuelle requise." })],
    });

    const result = await autoMatchLedger(next, { now });
    expect(result.confirmed).toBe(0);
    expect(result.created).toBe(0);
    expect(next.lines[0]).toMatchObject({ productId: "product-huile", status: "review", reviewReason: "Extraction OCR/texte partiel : validation manuelle requise." });
  });

  test("ne remplace pas une décision opérateur pendant un rattachement autonome", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-auto-match-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const initial = ledger({
      products: [{ id: "product-tomate", name: "Tomate", unit: "kg", aliases: [], createdAt: now.toISOString() }],
      lines: [line({ originalDescription: "Coeur de boeuf", normalizedUnit: "kg", normalizedUnitPriceHT: 3.2 })],
    });
    await writeLedger(initial);
    let releaseMatch: (value: { productId: string; evidence: SemanticEvidence }) => void = () => undefined;
    const matchProduct = vi.fn(() => new Promise<{ productId: string; evidence: SemanticEvidence }>((resolve) => { releaseMatch = resolve; }));

    const matching = matchEstablishmentLedger(undefined, { matchProduct });
    await vi.waitFor(() => expect(matchProduct).toHaveBeenCalledOnce());
    await applyLedgerAction({ type: "reject-document", documentId: "doc-1" });
    releaseMatch({ productId: "product-tomate", evidence: { provider: "typesafe", confidence: 0.9 } });

    await expect(matching).resolves.toMatchObject({ processed: 0, matched: 0, confirmed: 0 });
    const persisted = await readLedger();
    expect(persisted.documents[0]?.status).toBe("rejected");
    expect(persisted.lines[0]).toMatchObject({ status: "rejected", excludedFromValuation: true });
  });
});
