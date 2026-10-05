import { observe } from "./server-log";
import { mutateLedger } from "./store";
import { assertNotShadow } from "./acceptance";
import { reconcileBusinessDuplicatesAfterRejection } from "./business-duplicates";
import { documentConfirmationBlocker } from "./document-review";
import { applyNormalizedPrice, latestValidatedPrice, valueInventory } from "./pricing";
import { matchProductDeterministically } from "./matching";
import { applyCountedQuantities, setPhysicalStock, stockQuantities as countedStock } from "./stock";
import type { InventorySnapshot, Ledger, NormalizedUnit } from "./types";

export type LedgerAction =
  | { type: "approve-line"; lineId: string; productId?: string; unitPriceHT?: number; packSizeValue?: number | null; packSizeUnit?: NormalizedUnit | null; normalizedUnit?: NormalizedUnit; normalizedUnitPriceHT?: number }
  | { type: "reject-line"; lineId: string }
  | { type: "approve-document"; documentId: string }
  | { type: "reject-document"; documentId: string }
  | { type: "set-stock"; productId: string; quantity: number | null }
  | { type: "create-product"; name: string; unit: NormalizedUnit; aliases?: string[] }
  | { type: "update-product"; productId: string; name: string; unit: NormalizedUnit; aliases?: string[] }
  | { type: "save-snapshot"; quantities: Record<string, number | null>; close?: boolean }
  | { type: "reopen-snapshot"; snapshotId: string };

function id(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function applyLedgerMutation(ledger: Ledger, action: LedgerAction): void {
  switch (action.type) {
    case "approve-line": {
      const line = ledger.lines.find((candidate) => candidate.id === action.lineId);
      if (!line) throw new Error("Ligne introuvable");
      assertNotShadow(line, ledger.documents.find((document) => document.id === line.documentId));
      if (typeof action.unitPriceHT === "number" && Number.isFinite(action.unitPriceHT) && action.unitPriceHT >= 0) {
        line.unitPriceHT = action.unitPriceHT;
        line.totalHT = undefined;
        line.netUnitPrice = undefined;
        line.discountAmount = undefined;
        line.discountPercent = undefined;
        line.lineNet = undefined;
      }
      if (action.packSizeValue === null || action.packSizeUnit === null) {
        line.packSizeValue = undefined;
        line.packSizeUnit = undefined;
      }
      if (typeof action.packSizeValue === "number" && Number.isFinite(action.packSizeValue) && action.packSizeValue > 0) line.packSizeValue = action.packSizeValue;
      if (action.packSizeUnit) line.packSizeUnit = action.packSizeUnit;
      if (action.unitPriceHT !== undefined || action.packSizeValue !== undefined || action.packSizeUnit !== undefined) {
        line.normalizedUnit = undefined;
        line.normalizedUnitPriceHT = undefined;
        line.normalizedQuantity = undefined;
      }
      if (action.normalizedUnit) line.normalizedUnit = action.normalizedUnit;
      if (typeof action.normalizedUnitPriceHT === "number") line.normalizedUnitPriceHT = action.normalizedUnitPriceHT;
      if (action.productId) line.productId = action.productId;
      Object.assign(line, applyNormalizedPrice(line));
      if (!line.productId) {
        const matched = matchProductDeterministically(line, ledger.products);
        if (matched) line.productId = matched.id;
      }
      const document = ledger.documents.find((candidate) => candidate.id === line.documentId);
      const feeLine = Boolean(line.feeKind && line.feeKind !== "product");
      line.excludedFromValuation = document?.kind !== "invoice" || document?.status === "rejected" || Boolean(document?.duplicateExcluded) || feeLine;
      const product = line.productId ? ledger.products.find((candidate) => candidate.id === line.productId) : undefined;
      // The operator approves the evidence; catalogue creation can follow
      // autonomously without asking the matcher to approve extraction.
      const priced = Boolean(line.normalizedUnit && typeof line.normalizedUnitPriceHT === "number" && Number.isFinite(line.normalizedUnitPriceHT) && !line.excludedFromValuation && (product ? product.unit === line.normalizedUnit : !line.productId));
      if (priced) {
        line.status = "confirmed";
        line.reviewReason = undefined;
      } else {
        line.status = "review";
        line.reviewReason = product && line.normalizedUnit && product.unit !== line.normalizedUnit
          ? "Unité normalisée incompatible avec le produit du catalogue."
          : "Preuves à corriger : prix ou unité normalisée indisponible.";
      }
      break;
    }
    case "reject-line": {
      const line = ledger.lines.find((candidate) => candidate.id === action.lineId);
      if (!line) throw new Error("Ligne introuvable");
      line.status = "rejected";
      line.excludedFromValuation = true;
      line.reviewReason = "Rejetée par l'utilisateur.";
      break;
    }
    case "approve-document": {
      const document = ledger.documents.find((candidate) => candidate.id === action.documentId);
      if (!document) throw new Error("Document introuvable");
      const blocker = documentConfirmationBlocker(document);
      if (blocker) throw new Error(blocker);
      document.status = "confirmed";
      document.reviewReason = undefined;
      document.error = undefined;
      break;
    }
    case "reject-document": {
      const document = ledger.documents.find((candidate) => candidate.id === action.documentId);
      if (!document) throw new Error("Document introuvable");
      document.status = "rejected";
      document.reviewReason = "Document rejeté par l'utilisateur.";
      document.error = "Document rejeté par l'utilisateur.";
      for (const line of ledger.lines) {
        if (line.documentId !== document.id) continue;
        line.status = "rejected";
        line.excludedFromValuation = true;
        line.reviewReason = "Document rejeté par l'utilisateur.";
      }
      reconcileBusinessDuplicatesAfterRejection(ledger, document.id);
      break;
    }
    case "set-stock": {
      setPhysicalStock(ledger, action.productId, action.quantity);
      break;
    }
    case "create-product": {
      const name = action.name.trim();
      if (!name) throw new Error("Le nom du produit est obligatoire");
      ledger.products.push({ id: id("product"), name, unit: action.unit, aliases: action.aliases ?? [], category: "a-classer", createdAt: new Date().toISOString() });
      break;
    }
    case "update-product": {
      const product = ledger.products.find((candidate) => candidate.id === action.productId);
      const name = action.name.trim();
      if (!product) throw new Error("Produit introuvable");
      if (ledger.snapshots.some((snapshot) => snapshot.closed && snapshot.lines.some((line) => line.productId === product.id))) {
        // Closed snapshots keep the historical label; current catalogue may still be renamed.
      }
      if (!name) throw new Error("Le nom du produit est obligatoire");
      product.name = name;
      product.unit = action.unit;
      product.aliases = action.aliases ?? [];
      break;
    }
    case "save-snapshot": {
      const now = new Date();
      applyCountedQuantities(ledger, action.quantities, now);
      ledger.snapshots.unshift(createSnapshot(ledger, action.quantities, { closed: action.close, now }));
      break;
    }
    case "reopen-snapshot": {
      const closed = ledger.snapshots.find((snapshot) => snapshot.id === action.snapshotId);
      if (!closed) throw new Error("Instantané introuvable");
      if (!closed.closed) throw new Error("Seul un instantané clôturé peut être rouvert.");
      const now = new Date();
      const quantities = Object.fromEntries(ledger.products.map((product) => [product.id, null])) as Record<string, number | null>;
      for (const line of closed.lines) quantities[line.productId] = line.quantity;
      applyCountedQuantities(ledger, quantities, now);
      ledger.snapshots.unshift(createSnapshot(ledger, quantities, { reopenedFrom: closed.id, now }));
      break;
    }
  }
}

export async function applyLedgerAction(action: LedgerAction, userId?: string): Promise<Ledger> {
  return observe("ledger.mutation", { stage: "mutation", action: action.type === "save-snapshot" && action.close ? "close-snapshot" : action.type },
    () => applyLedgerActionImpl(action, userId),
    (ledger) => ({ outcome: "success", counts: { counted: ledger.stocks.filter((s) => s.quantity !== null).length, zeroCounts: ledger.stocks.filter((s) => s.quantity === 0).length, uncounted: ledger.products.length - ledger.stocks.filter((s) => s.quantity !== null).length } }));
}

async function applyLedgerActionImpl(action: LedgerAction, userId?: string): Promise<Ledger> {
  const { ledger } = await mutateLedger(userId, (ledger) => {
    applyLedgerMutation(ledger, action);
    return { result: undefined };
  });
  return ledger;
}

function createSnapshot(
  ledger: Ledger,
  quantities: Record<string, number | null>,
  options: { closed?: boolean; reopenedFrom?: string; now: Date },
): InventorySnapshot {
  const valuation = valueInventory(ledger, quantities, options.now);
  const createdAt = options.now.toISOString();
  return {
    id: id("snapshot"),
    createdAt,
    countedAt: createdAt,
    closed: Boolean(options.closed),
    closedAt: options.closed ? createdAt : undefined,
    reopenedFrom: options.reopenedFrom,
    valuationMethod: "last-admissible-ht",
    coverage: { counted: valuation.lines.filter((line) => line.counted).length, uncounted: valuation.uncounted, missingPrice: valuation.missingPrice },
    totalHT: valuation.total,
    lines: valuation.lines.map((line) => ({
      productId: line.product.id,
      productName: line.product.name,
      unit: line.product.unit,
      quantity: line.quantity,
      unitPriceHT: line.price,
      valueHT: line.value,
    })),
  };
}

export function stockQuantities(ledger: Ledger): Record<string, number | null> {
  return countedStock(ledger);
}

export function latestPrices(ledger: Ledger): Record<string, number | undefined> {
  return Object.fromEntries(ledger.products.map((product) => [product.id, latestValidatedPrice(ledger, product.id)?.line.normalizedUnitPriceHT]));
}
