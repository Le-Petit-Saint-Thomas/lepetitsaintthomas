import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
import { createDatabase } from "../../../../libs/mercurial/database/client";
import type { AccessContext } from "../contracts";
import {
  createInventory,
  getInventory,
  listInventories,
  getMercuriale,
  getMercurialeHistory,
  patchInventory,
  exportInventory,
  getExportSnapshot,
  downloadExport,
} from "./index";
const db = process.env.MERCURIAL_TEST_DATABASE_URL
  ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL)
  : undefined;
const suite = db ? describe : describe.skip;
const prefix = randomUUID();
const a = { userId: `${prefix}-ua`, establishmentId: `${prefix}-a` };
const b = { userId: `${prefix}-ub`, establishmentId: `${prefix}-b` };
const ids: Record<string, string> = {};
async function purchase(
  context: AccessContext,
  key: string,
  date: string,
  price: string | null,
  options: {
    status?: string;
    task?: string;
    doc?: string;
    variant?: string;
    position?: number;
  } = {},
) {
  const doc = `${prefix}-${key}`,
    invoice = `${doc}-invoice`,
    line = `${doc}-line`;
  ids[key] = line;
  await db!.mercurialDocument.create({
    data: {
      id: doc,
      establishmentId: context.establishmentId,
      contentHash: doc,
      storageLocator: "synthetic",
      filename: "synthetic.pdf",
      byteSize: 1,
      status: options.doc ?? "completed",
    },
  });
  await db!.mercurialImportTask.create({
    data: {
      id: `${doc}-task`,
      establishmentId: context.establishmentId,
      documentId: doc,
      status: options.task ?? "completed",
    },
  });
  await db!.mercurialInvoice.create({
    data: {
      id: invoice,
      documentId: doc,
      establishmentId: context.establishmentId,
      ordinal: 0,
      supplierKey: "supplier",
      supplierName: "Synthetic supplier",
      invoiceDate: new Date(date),
      status: options.status ?? "accepted",
      reconciliation: "matched",
      reasons: [],
      extracted: {},
    },
  });
  await db!.mercurialInvoiceLine.create({
    data: {
      id: line,
      establishmentId: context.establishmentId,
      invoiceId: invoice,
      position: options.position ?? 1,
      variantKey: options.variant ?? "coffee",
      description: "Coffee",
      supplierReference: "001",
      unit: "kg",
      unitPrice: price,
      baseQuantity: "8",
      status: price ? "ready" : "incomplete",
      reasons: price ? [] : ["unknown_price"],
      printed: {},
    },
  });
  return line;
}
const manual = {
  description: "Manual coffee",
  supplierName: "Manual supplier",
  supplierReference: "002",
  unit: "kg" as const,
  unitPrice: "0.335",
  quantity: "3",
};
suite("Mercurial inventory services on PostgreSQL", () => {
  beforeAll(async () => {
    for (const ctx of [a, b]) {
      await db!.user.create({
        data: {
          id: ctx.userId,
          name: "Synthetic",
          email: `${ctx.userId}@example.test`,
        },
      });
      await db!.establishment.create({
        data: { id: ctx.establishmentId, name: "Synthetic" },
      });
      await db!.establishmentMember.create({
        data: { id: randomUUID(), ...ctx },
      });
    }
    await purchase(a, "old", "2026-01-01", "24.42");
    await purchase(a, "new", "2026-02-01", null);
    await purchase(a, "future", "2027-01-01", "90");
    await purchase(a, "failed", "2026-03-01", "99", {
      task: "failed",
      variant: "failed",
    });
    await purchase(a, "excluded", "2026-03-01", "99", {
      status: "excluded",
      variant: "excluded",
    });
    await purchase(a, "conflict", "2026-03-01", "99", {
      status: "conflict",
      variant: "conflict",
    });
    await purchase(a, "valid-sibling", "2026-03-01", "15", {
      doc: "conflict",
      variant: "sibling",
    });
    await purchase(b, "foreign", "2026-03-01", "999", { variant: "foreign" });
  });
  afterAll(async () => {
    await db!.$disconnect();
  });
  it("uses only committed accepted purchases and suppresses an older valid price behind a latest incomplete observation", async () => {
    const rows = await getMercuriale(a, "2026-09-28", db);
    expect(rows.map((r) => r.variantKey)).toEqual(["coffee", "sibling"]);
    expect(rows[0]).toMatchObject({
      lineId: ids.new,
      unitPrice: null,
      status: "incomplete",
    });
    expect((await getMercuriale(a, "2026-01-31", db))[0]).toMatchObject({
      lineId: ids.old,
      unitPrice: "24.42",
    });
    expect(
      (await getMercurialeHistory(a, "coffee", "2026-09-28", db)).map(
        (r) => r.lineId,
      ),
    ).toEqual([ids.new, ids.old]);
    expect(
      (await getMercuriale(b, "2026-09-28", db)).map((r) => r.lineId),
    ).toEqual([ids.foreign]);
    await expect(
      getMercuriale(
        { ...a, establishmentId: b.establishmentId },
        "2026-09-28",
        db,
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("creates frozen copies with null counts, never carrying purchased quantities or refreshing prices", async () => {
    const inventory = await createInventory(a, "2026-01-31", db);
    expect(inventory).toMatchObject({
      revision: 0,
      incompleteCount: 1,
      lines: [{ sourceLineId: ids.old, unitPrice: "24.42", quantity: null }],
    });
    await purchase(a, `later-${randomUUID()}`, "2026-01-20", "77");
    expect(await getInventory(a, inventory.id, db)).toEqual(inventory);
    expect(
      (await listInventories(a, db)).some((i) => i.id === inventory.id),
    ).toBe(true);
    await expect(getInventory(b, inventory.id, db)).rejects.toMatchObject({
      status: 404,
    });
  });
  it("adds, edits and removes manual/copied lines without touching mercuriale; rejects unavailable and foreign sources atomically", async () => {
    let inventory = await createInventory(a, "2026-01-01", db);
    const original = inventory.lines[0];
    inventory = await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 0,
        operation: "remove",
        lineId: original.id,
      },
      db,
    );
    for (const sourceLineId of [
      ids.foreign,
      ids.future,
      ids.new,
      ids.failed,
      ids.excluded,
    ])
      await expect(
        patchInventory(
          a,
          {
            inventoryId: inventory.id,
            expectedRevision: 1,
            operation: "add-from-mercuriale",
            sourceLineId,
          },
          db,
        ),
      ).rejects.toMatchObject({ status: 404 });
    expect((await getInventory(a, inventory.id, db)).revision).toBe(1);
    inventory = await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 1,
        operation: "add-from-mercuriale",
        sourceLineId: ids.old,
      },
      db,
    );
    expect(inventory.lines[0]).toMatchObject({
      sourceLineId: ids.old,
      unitPrice: "24.42",
      quantity: null,
    });
    await expect(
      patchInventory(
        a,
        {
          inventoryId: inventory.id,
          expectedRevision: 2,
          operation: "add-from-mercuriale",
          sourceLineId: ids.old,
        },
        db,
      ),
    ).rejects.toMatchObject({ status: 409 });
    inventory = await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 2,
        operation: "update",
        lineId: inventory.lines[0].id,
        changes: { unitPrice: "1", quantity: "0" },
      },
      db,
    );
    inventory = await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 3,
        operation: "add-manual",
        line: manual,
      },
      db,
    );
    expect(inventory).toMatchObject({ revision: 4, incompleteCount: 0 });
    expect(inventory.lines[1]).toMatchObject({ ...manual, sourceLineId: null });
    expect((await getMercuriale(a, "2026-01-01", db))[0].unitPrice).toBe(
      "24.42",
    );
    await expect(
      patchInventory(
        b,
        {
          inventoryId: inventory.id,
          expectedRevision: 4,
          operation: "remove",
          lineId: inventory.lines[0].id,
        },
        db,
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("preserves eight-place decimals through storage without scientific notation", async () => {
    const inventory = await createInventory(a, "2000-01-01", db);
    const edited = await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 0,
        operation: "add-manual",
        line: { ...manual, quantity: "0.00000001", unitPrice: "0.00000001" },
      },
      db,
    );
    expect(edited.lines[0]).toMatchObject({
      quantity: "0.00000001",
      unitPrice: "0.00000001",
    });
    expect(await exportInventory(a, inventory.id, 1, db)).toMatchObject({
      total: "0.00",
    });
  });
  it("allows exactly one concurrent expected-revision edit and rolls back a claim on invalid line", async () => {
    const inventory = await createInventory(a, "2000-01-01", db);
    const results = await Promise.allSettled(
      [1, 2].map(() =>
        patchInventory(
          a,
          {
            inventoryId: inventory.id,
            expectedRevision: 0,
            operation: "add-manual",
            line: manual,
          },
          db,
        ),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      (results.find((r) => r.status === "rejected") as PromiseRejectedResult)
        .reason,
    ).toMatchObject({ status: 409 });
    await expect(
      patchInventory(
        a,
        {
          inventoryId: inventory.id,
          expectedRevision: 1,
          operation: "update",
          lineId: "missing",
          changes: { quantity: "8" },
        },
        db,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(await getInventory(a, inventory.id, db)).toMatchObject({
      revision: 1,
      lines: [manual],
    });
  });
  it("persists one immutable export per revision and downloads identical workbook bytes after later draft edits", async () => {
    let inventory = await createInventory(a, "2000-01-01", db);
    inventory = await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 0,
        operation: "add-manual",
        line: manual,
      },
      db,
    );
    const [snapshot, repeated] = await Promise.all(
      [1, 2].map(() => exportInventory(a, inventory.id, 1, db)),
    );
    expect(repeated).toEqual(snapshot);
    expect(snapshot.total).toBe("1.01");
    const before = await downloadExport(a, snapshot.id, db);
    await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 1,
        operation: "update",
        lineId: inventory.lines[0].id,
        changes: { quantity: "90", unitPrice: "5" },
      },
      db,
    );
    expect(await getExportSnapshot(a, snapshot.id, db)).toEqual(snapshot);
    expect(await downloadExport(a, snapshot.id, db)).toEqual(before);
    const workbook = XLSX.read(before, { type: "buffer" });
    expect(workbook.Sheets.Inventaire.G2).toMatchObject({
      v: 1.01,
      f: "ROUND(E2*F2,2)",
    });
    await expect(downloadExport(b, snapshot.id, db)).rejects.toMatchObject({
      status: 404,
    });
    await expect(exportInventory(a, inventory.id, 1, db)).rejects.toMatchObject(
      { status: 409 },
    );
  });
  it("rejects incomplete exports without creating snapshot and allows zero without price", async () => {
    let inventory = await createInventory(a, "2000-01-01", db);
    inventory = await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 0,
        operation: "add-manual",
        line: { ...manual, quantity: null, unitPrice: null },
      },
      db,
    );
    await expect(exportInventory(a, inventory.id, 1, db)).rejects.toMatchObject(
      { status: 422, lineIds: [inventory.lines[0].id] },
    );
    expect(
      await db!.mercurialExportSnapshot.count({
        where: { inventoryId: inventory.id },
      }),
    ).toBe(0);
    inventory = await patchInventory(
      a,
      {
        inventoryId: inventory.id,
        expectedRevision: 1,
        operation: "update",
        lineId: inventory.lines[0].id,
        changes: { quantity: "0", unit: null, description: "" },
      },
      db,
    );
    expect(await exportInventory(a, inventory.id, 2, db)).toMatchObject({
      total: "0.00",
      lines: [{ quantity: "0", unitPrice: null, value: "0.00" }],
    });
  });
  it("serializes concurrent export and edit into a coherent old snapshot or explicit conflict", async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      let inventory = await createInventory(a, "2000-01-01", db);
      inventory = await patchInventory(
        a,
        {
          inventoryId: inventory.id,
          expectedRevision: 0,
          operation: "add-manual",
          line: manual,
        },
        db,
      );
      const [exported, edited] = await Promise.allSettled([
        exportInventory(a, inventory.id, 1, db),
        patchInventory(
          a,
          {
            inventoryId: inventory.id,
            expectedRevision: 1,
            operation: "update",
            lineId: inventory.lines[0].id,
            changes: { quantity: "100", unitPrice: "100" },
          },
          db,
        ),
      ]);
      expect(edited.status).toBe("fulfilled");
      if (exported.status === "fulfilled")
        expect(exported.value).toMatchObject({
          revision: 1,
          total: "1.01",
          lines: [{ quantity: "3", unitPrice: "0.335" }],
        });
      else expect(exported.reason).toMatchObject({ status: 409 });
    }
  });
});
