import type { Ledger, PhysicalStock } from "./types";

export function stockQuantities(ledger: Ledger): Record<string, number | null> {
  const quantities: Record<string, number | null> = {};
  for (const product of ledger.products) quantities[product.id] = null;
  for (const stock of ledger.stocks ?? []) quantities[stock.productId] = stock.quantity;
  return quantities;
}

export function setPhysicalStock(ledger: Ledger, productId: string, quantity: number | null, now = new Date()): PhysicalStock {
  if (!ledger.products.some((product) => product.id === productId)) {
    throw new Error("Produit introuvable dans l'établissement courant.");
  }
  const existing = (ledger.stocks ??= []).find((stock) => stock.productId === productId);
  if (existing) {
    if (existing.quantity === quantity) return existing;
    existing.quantity = quantity;
    existing.version += 1;
    existing.updatedAt = now.toISOString();
    return existing;
  }
  const created: PhysicalStock = { productId, quantity, version: 1, updatedAt: now.toISOString() };
  ledger.stocks.push(created);
  return created;
}

export function applyCountedQuantities(ledger: Ledger, quantities: Record<string, number | null | undefined>, now = new Date()): void {
  for (const [productId, quantity] of Object.entries(quantities)) {
    if (quantity === undefined) continue;
    setPhysicalStock(ledger, productId, quantity, now);
  }
}
