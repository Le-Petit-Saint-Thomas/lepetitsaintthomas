import { createHash, randomUUID } from "node:crypto";
import { database } from "@lpst/mercurial-database";
import { assertEstablishmentScope } from "./establishment";
import { postgresLedgerEnabled } from "./ledger-backend";
import type { Ledger } from "./types";
import { logEvent } from "./server-log";

export { postgresLedgerEnabled };

/** Expected revision when the ledger row does not exist yet: the next write must create it. */
export const LEDGER_ROW_ABSENT = -1;

export type LedgerRecord = { ledger: Ledger; revision: number };

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/**
 * Deterministic per-user establishment id. Concurrent first accesses derive
 * the same id, so the loser of the create race adopts the winner's row
 * instead of creating a second establishment for the same user.
 */
export function establishmentIdForUser(userId: string): string {
  return `est_${createHash("sha256").update(userId).digest("hex").slice(0, 32)}`;
}

async function findMembership(userId: string): Promise<string | undefined> {
  const member = await database.establishmentMember.findFirst({
    where: { userId },
    select: { establishmentId: true },
    orderBy: { createdAt: "asc" },
  });
  return member?.establishmentId;
}

export async function ensureEstablishmentForUser(userId: string, name = "Établissement"): Promise<string> {
  const existing = await findMembership(userId);
  if (existing) return existing;
  const id = establishmentIdForUser(userId);
  try {
    await database.establishment.create({
      data: {
        id,
        name,
        members: { create: { id: randomUUID(), userId, role: "owner" } },
      },
    });
    return id;
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
  }
  // A concurrent first access won the create, or an earlier partial create left
  // the deterministic establishment without its membership: adopt and repair.
  const raced = await findMembership(userId);
  if (raced) return raced;
  try {
    await database.establishmentMember.create({
      data: { id: randomUUID(), establishmentId: id, userId, role: "owner" },
    });
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    const resolved = await findMembership(userId);
    if (!resolved) throw error;
    return resolved;
  }
  return id;
}

function scopedLedger(ledger: Ledger, establishmentId: string): Ledger {
  assertEstablishmentScope(ledger.establishmentId ?? establishmentId, establishmentId);
  return {
    ...ledger,
    establishmentId,
    demo: Boolean(ledger.demo),
    stockProjectionPending: (ledger.stocks?.length ?? 0) > 0 || undefined,
  };
}

export async function loadLedgerRecord(establishmentId: string): Promise<LedgerRecord | null> {
  const row = await database.establishmentLedger.findUnique({ where: { establishmentId } });
  if (!row?.payload || typeof row.payload !== "object") return null;
  const ledger = row.payload as unknown as Ledger;
  assertEstablishmentScope(ledger.establishmentId ?? establishmentId, establishmentId);
  return repairStockProjection({ ledger: { ...ledger, establishmentId }, revision: row.revision }, establishmentId);
}

/** Creates the ledger row only when no other writer created it first. */
export async function createLedgerRecord(ledger: Ledger, establishmentId: string): Promise<boolean> {
  const scoped = scopedLedger(ledger, establishmentId);
  try {
    await database.establishmentLedger.create({
      data: { id: randomUUID(), establishmentId, payload: scoped as object, revision: 0 },
    });
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    return false;
  }
  await repairStockProjection({ ledger: scoped, revision: 0 }, establishmentId);
  return true;
}

/**
 * Conditional whole-payload replacement. Returns false when another writer
 * advanced the revision first: the caller must re-read and re-apply its change
 * instead of overwriting the accepted payload.
 */
export async function persistLedgerIfRevision(ledger: Ledger, establishmentId: string, expectedRevision: number): Promise<boolean> {
  const scoped = scopedLedger(ledger, establishmentId);
  const written = await database.establishmentLedger.updateMany({
    where: { establishmentId, revision: expectedRevision },
    data: { payload: scoped as object, revision: expectedRevision + 1 },
  });
  if (written.count !== 1) return false;
  await repairStockProjection({ ledger: scoped, revision: expectedRevision + 1 }, establishmentId);
  return true;
}

/**
 * Unconditional replacement, reserved for the operator migration script and
 * tooling. Application mutations go through `mutateLedger` so concurrent work
 * is never discarded. Still bumps the revision so conditional writers retry.
 */
export async function persistLedger(ledger: Ledger, establishmentId: string): Promise<void> {
  const scoped = scopedLedger(ledger, establishmentId);
  const written = await database.establishmentLedger.upsert({
    where: { establishmentId },
    update: { payload: scoped as object, revision: { increment: 1 } },
    create: { id: randomUUID(), establishmentId, payload: scoped as object, revision: 0 },
    select: { revision: true },
  });
  await repairStockProjection({ ledger: scoped, revision: written.revision }, establishmentId);
}

async function persistPhysicalStocks(ledger: Ledger, establishmentId: string): Promise<void> {
  for (const stock of ledger.stocks ?? []) {
    const product = ledger.products.find((candidate) => candidate.id === stock.productId);
    if (!product) throw new Error("Produit de stock introuvable dans le ledger.");
    const existingProduct = await database.catalogProduct.findUnique({
      where: { id: product.id },
      select: { establishmentId: true },
    });
    if (existingProduct && existingProduct.establishmentId !== establishmentId) {
      throw new Error("Produit projeté dans un autre établissement.");
    }
    if (!existingProduct) {
      try {
        await database.catalogProduct.create({
          data: {
            id: product.id,
            establishmentId,
            name: product.name,
            unit: product.unit,
            aliases: product.aliases,
            category: product.category ?? "a-classer",
            archivedAt: product.archivedAt ? new Date(product.archivedAt) : null,
            createdAt: new Date(product.createdAt),
          },
        });
      } catch (error) {
        if (!isUniqueConstraintError(error)) throw error;
        const raced = await database.catalogProduct.findUnique({ where: { id: product.id }, select: { establishmentId: true } });
        if (raced?.establishmentId !== establishmentId) throw error;
      }
    }
    const updated = await database.physicalStock.updateMany({
      where: { establishmentId, productId: stock.productId, version: { lte: stock.version } },
      data: { quantity: stock.quantity, version: stock.version },
    });
    if (updated.count === 1) continue;
    try {
      await database.physicalStock.create({
        data: {
          id: randomUUID(),
          establishmentId,
          productId: stock.productId,
          quantity: stock.quantity,
          version: stock.version,
        },
      });
    } catch (error) {
      logEvent("ledger.projection", { outcome: "failed", stage: "projection", error });
      if (!isUniqueConstraintError(error)) throw error;
      const existing = await database.physicalStock.findUnique({
        where: { productId: stock.productId },
        select: { establishmentId: true, version: true },
      });
      if (existing?.establishmentId === establishmentId && existing.version >= stock.version) continue;
      throw error;
    }
  }
}

async function repairStockProjection(record: LedgerRecord, establishmentId: string): Promise<LedgerRecord> {
  if (!record.ledger.stockProjectionPending) return record;
  try {
    await persistPhysicalStocks(record.ledger, establishmentId);
  } catch (error) {
    logEvent("ledger.projection", { outcome: "failed", stage: "projection", error });
    return record;
  }
  const repaired = { ...record.ledger, stockProjectionPending: undefined };
  try {
    const result = await database.establishmentLedger.updateMany({
      where: { establishmentId, revision: record.revision },
      data: { payload: repaired as object, revision: record.revision + 1 },
    });
    if (result.count === 1) return { ledger: repaired, revision: record.revision + 1 };
  } catch (error) {
    logEvent("ledger.projection", { outcome: "failed", stage: "projection", error });
    return record;
  }
  return record;
}
