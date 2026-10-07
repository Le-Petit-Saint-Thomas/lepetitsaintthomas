import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@lpst/mercurial-database";
import {
  businessDateSchema,
  inventoryPatchSchema,
  inventorySchema,
  exportSnapshotSchema,
  mercurialeRowSchema,
  type AccessContext,
  type Inventory,
  type InventoryLine,
  type InventoryPatch,
  type ExportSnapshot,
  type MercurialeRow,
} from "../contracts";
import {
  getMercurialeHistory as selectHistory,
  selectMercuriale,
} from "../pricing/selection";
import {
  claimInventoryRevision,
  MercurialConflictError,
  withMercurialTransaction,
  type MercurialTransaction,
} from "../mercurial/data";
import { MercurialHttpError } from "../mercurial/http";
import {
  buildInventoryWorkbook,
  incompleteLine,
  snapshotLines,
} from "./workbook";

const dateValue = (date: string) =>
  new Date(`${businessDateSchema.parse(date)}T00:00:00.000Z`);
const notFound = () =>
  new MercurialHttpError(404, "Ressource introuvable.", "not_found");

/** A single joined statement sees a committed import, including accepted siblings of conflicts.
 * Never fall back to legacy ledger prices or omit an incomplete latest observation. */
async function observations(
  tx: MercurialTransaction,
  context: AccessContext,
  date: string,
): Promise<MercurialeRow[]> {
  const until = dateValue(date);
  const rows = await tx.$queryRaw<MercurialeRow[]>`
    SELECT l.id, l."variantKey", i."supplierKey", i."supplierName", l."supplierReference",
      l.description, l.unit, l."unitPrice"::text AS "unitPrice",
      to_char(i."invoiceDate", 'YYYY-MM-DD') AS "invoiceDate", i.id AS "invoiceId",
      i."documentId", l.id AS "lineId", l.position, l.status, l.reasons
    FROM invoice_line l
    JOIN invoice i ON i.id=l."invoiceId" AND i."establishmentId"=l."establishmentId"
    JOIN document d ON d.id=i."documentId" AND d."establishmentId"=i."establishmentId"
    JOIN import_task t ON t."documentId"=d.id AND t."establishmentId"=d."establishmentId"
    WHERE l."establishmentId"=${context.establishmentId}
      AND i.status='accepted'
      AND ((t.status='completed' AND d.status IN ('completed','conflict')) OR (
        -- A requested recovery keeps the original accepted incomplete hold
        -- visible. Only the exact privately audited rows can use this branch.
        t.status IN ('queued','processing','failed','suspended') AND d.status=t.status
        AND l.status='incomplete' AND l."unitPrice" IS NULL
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.issues)='array' THEN d.issues ELSE '[]'::jsonb END) AS entry(audit)
          WHERE audit->>'kind'='operator_reextraction' AND audit->'version'='1'::jsonb AND audit->'pending'='true'::jsonb
            AND audit->>'establishmentId'=d."establishmentId" AND audit->>'documentId'=d.id
            AND audit->>'contentHash'=d."contentHash" AND audit->>'storageLocator'=d."storageLocator" AND audit->'byteSize'=to_jsonb(d."byteSize")
            AND (SELECT COUNT(*) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.issues)='array' THEN d.issues ELSE '[]'::jsonb END) other WHERE other->>'kind'='operator_reextraction')<=2
            AND (SELECT COUNT(*) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.issues)='array' THEN d.issues ELSE '[]'::jsonb END) other WHERE other->>'kind'='operator_reextraction' AND other->'pending'='true'::jsonb)=1
            AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(audit->'invoices')='array' THEN audit->'invoices' ELSE '[]'::jsonb END) saved
              WHERE saved->>'id'=i.id AND saved->>'establishmentId'=i."establishmentId" AND saved->>'documentId'=d.id AND saved->>'status'='accepted'
            ) AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(audit->'lines')='array' THEN audit->'lines' ELSE '[]'::jsonb END) saved
              WHERE saved->>'id'=l.id AND saved->>'establishmentId'=l."establishmentId" AND saved->>'invoiceId'=i.id
                AND saved->>'status'='incomplete' AND saved->'unitPrice'='null'::jsonb
                AND saved->>'variantKey'=l."variantKey" AND saved->'position'=to_jsonb(l.position)
            )
        )
      ))
      AND i."invoiceDate" <= ${until} AND i."supplierKey" IS NOT NULL AND i."supplierName" IS NOT NULL
      AND l.status IN ('ready','incomplete')`;
  return rows.map((row) =>
    mercurialeRowSchema.parse({
      ...row,
      unitPrice:
        row.unitPrice === null ? null : canonicalDecimal(row.unitPrice),
    }),
  );
}
function canonicalDecimal(value: {
  toString(): string;
  toFixed?: () => string;
}): string {
  // Prisma decimal strings already canonical; SQL numeric casts retain scale.
  const text = value.toFixed ? value.toFixed() : value.toString();
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}
export function getMercuriale(
  context: AccessContext,
  date: string,
  db?: PrismaClient,
): Promise<MercurialeRow[]> {
  businessDateSchema.parse(date);
  return withMercurialTransaction(
    context,
    async (tx) => selectMercuriale(await observations(tx, context, date), date),
    db,
  );
}
export function getMercurialeHistory(
  context: AccessContext,
  variantKey: string,
  date = "9999-12-31",
  db?: PrismaClient,
): Promise<MercurialeRow[]> {
  businessDateSchema.parse(date);
  return withMercurialTransaction(
    context,
    async (tx) =>
      selectHistory(await observations(tx, context, date), variantKey, date),
    db,
  );
}
function copiedLine(row: MercurialeRow, position: number): InventoryLine {
  return {
    id: randomUUID(),
    sourceLineId: row.lineId,
    variantKey: row.variantKey,
    supplierName: row.supplierName,
    supplierReference: row.supplierReference,
    description: row.description,
    unit: row.unit,
    unitPrice: row.unitPrice,
    quantity: null,
    position,
  };
}
async function readInventory(
  tx: MercurialTransaction,
  context: AccessContext,
  id: string,
): Promise<Inventory> {
  // Hold a row lock through both reads: a concurrent patch cannot mix old metadata with new lines.
  const lock = await tx.$queryRaw<
    Array<{ id: string }>
  >`SELECT id FROM inventory WHERE id=${id} AND "establishmentId"=${context.establishmentId} FOR SHARE`;
  if (!lock.length) throw notFound();
  const header = await tx.mercurialInventory.findFirstOrThrow({
    where: { id, establishmentId: context.establishmentId },
  });
  const stored = await tx.mercurialInventoryLine.findMany({
    where: { inventoryId: id, establishmentId: context.establishmentId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
  const lines = stored.map(({ establishmentId, inventoryId, ...line }) => ({
    ...line,
    unitPrice:
      line.unitPrice === null ? null : canonicalDecimal(line.unitPrice),
    quantity: line.quantity === null ? null : canonicalDecimal(line.quantity),
  }));
  const inventory = inventorySchema.parse({
    id: header.id,
    date: header.date.toISOString().slice(0, 10),
    revision: header.revision,
    createdAt: header.createdAt.toISOString(),
    updatedAt: header.updatedAt.toISOString(),
    lines,
    incompleteCount: 0,
  });
  inventory.incompleteCount = inventory.lines.filter(incompleteLine).length;
  return inventory;
}
export function getInventory(
  context: AccessContext,
  id: string,
  db?: PrismaClient,
): Promise<Inventory> {
  return withMercurialTransaction(context, (tx) => readInventory(tx, context, id), db);
}
export function listInventories(
  context: AccessContext,
  db?: PrismaClient,
): Promise<Inventory[]> {
  return withMercurialTransaction(
    context,
    async (tx) => {
      const headers = await tx.mercurialInventory.findMany({
        where: { establishmentId: context.establishmentId },
        orderBy: { id: "asc" },
        select: { id: true },
      });
      const inventories: Inventory[] = [];
      for (const header of headers)
        inventories.push(await readInventory(tx, context, header.id));
      return inventories.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.createdAt.localeCompare(a.createdAt) ||
          a.id.localeCompare(b.id),
      );
    },
    db,
  );
}
export function createInventory(
  context: AccessContext,
  date: string,
  db?: PrismaClient,
): Promise<Inventory> {
  const parsed = dateValue(date);
  return withMercurialTransaction(
    context,
    async (tx) => {
      const rows = selectMercuriale(
        await observations(tx, context, date),
        date,
      );
      const id = randomUUID();
      await tx.mercurialInventory.create({
        data: { id, establishmentId: context.establishmentId, date: parsed },
      });
      if (rows.length)
        await tx.mercurialInventoryLine.createMany({
          data: rows.map((row, index) => ({
            ...copiedLine(row, index),
            inventoryId: id,
            establishmentId: context.establishmentId,
          })),
        });
      return readInventory(tx, context, id);
    },
    db,
  );
}
export function patchInventory(
  context: AccessContext,
  input: InventoryPatch,
  db?: PrismaClient,
): Promise<Inventory> {
  const patch = inventoryPatchSchema.parse(input);
  return withMercurialTransaction(
    context,
    async (tx) => {
      await claimInventoryRevision(
        tx,
        context,
        patch.inventoryId,
        patch.expectedRevision,
      );
      const inventory = await readInventory(tx, context, patch.inventoryId);
      const scope = {
        establishmentId: context.establishmentId,
        inventoryId: patch.inventoryId,
      };
      const position =
        Math.max(-1, ...inventory.lines.map((line) => line.position)) + 1;
      if (patch.operation === "add-manual") {
        await tx.mercurialInventoryLine.create({
          data: { id: randomUUID(), ...scope, ...patch.line, position },
        });
      } else if (patch.operation === "add-from-mercuriale") {
        const row = selectMercuriale(
          await observations(tx, context, inventory.date),
          inventory.date,
        ).find((row) => row.lineId === patch.sourceLineId);
        if (!row) throw notFound();
        if (inventory.lines.some((line) => line.sourceLineId === row.lineId))
          throw new MercurialHttpError(
            409,
            "Cette ligne figure déjà dans cet inventaire.",
            "duplicate_line",
          );
        await tx.mercurialInventoryLine.create({
          data: { ...copiedLine(row, position), ...scope },
        });
      } else {
        if (!inventory.lines.some((line) => line.id === patch.lineId))
          throw notFound();
        const where = { id: patch.lineId, ...scope };
        if (patch.operation === "remove")
          await tx.mercurialInventoryLine.deleteMany({ where });
        else
          await tx.mercurialInventoryLine.updateMany({ where, data: patch.changes });
      }
      return readInventory(tx, context, inventory.id);
    },
    db,
  );
}
function publicSnapshot(stored: {
  id: string;
  inventoryId: string;
  revision: number;
  date: Date;
  lines: unknown;
  total: { toFixed(n: number): string };
  createdAt: Date;
}): ExportSnapshot {
  return exportSnapshotSchema.parse({
    id: stored.id,
    inventoryId: stored.inventoryId,
    revision: stored.revision,
    date: stored.date.toISOString().slice(0, 10),
    lines: stored.lines,
    total: stored.total.toFixed(2),
    createdAt: stored.createdAt.toISOString(),
  });
}
export function exportInventory(
  context: AccessContext,
  id: string,
  revision: number,
  db?: PrismaClient,
): Promise<ExportSnapshot> {
  if (!Number.isSafeInteger(revision) || revision < 0)
    throw new MercurialConflictError();
  return withMercurialTransaction(
    context,
    async (tx) => {
      // Serialize against edits AND other exports before examining the requested revision.
      const locked = await tx.$queryRaw<
        Array<{ revision: number }>
      >`SELECT revision FROM inventory WHERE id=${id} AND "establishmentId"=${context.establishmentId} FOR UPDATE`;
      if (!locked.length) throw notFound();
      if (locked[0].revision !== revision) throw new MercurialConflictError();
      const existing = await tx.mercurialExportSnapshot.findFirst({
        where: {
          establishmentId: context.establishmentId,
          inventoryId: id,
          revision,
        },
      });
      if (existing) return publicSnapshot(existing);
      const inventory = await readInventory(tx, context, id);
      const values = snapshotLines(inventory);
      const snapshot = await tx.mercurialExportSnapshot.create({
        data: {
          id: randomUUID(),
          establishmentId: context.establishmentId,
          inventoryId: id,
          revision,
          date: dateValue(inventory.date),
          lines: values.lines as Prisma.InputJsonValue,
          total: values.total,
        },
      });
      return publicSnapshot(snapshot);
    },
    db,
  );
}
export function getExportSnapshot(
  context: AccessContext,
  id: string,
  db?: PrismaClient,
): Promise<ExportSnapshot> {
  return withMercurialTransaction(
    context,
    async (tx) => {
      const stored = await tx.mercurialExportSnapshot.findFirst({
        where: { id, establishmentId: context.establishmentId },
      });
      if (!stored) throw notFound();
      return publicSnapshot(stored);
    },
    db,
  );
}
export async function downloadExport(
  context: AccessContext,
  id: string,
  db?: PrismaClient,
): Promise<Buffer> {
  return buildInventoryWorkbook(await getExportSnapshot(context, id, db));
}
