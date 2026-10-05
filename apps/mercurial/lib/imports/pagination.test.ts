import { randomUUID, createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../../../libs/mercurial/database/client";
import { listDocumentPage, listImportIssues } from "./index";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
const db = process.env.MERCURIAL_TEST_DATABASE_URL
  ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL)
  : undefined;
const suite = db ? describe : describe.skip;
suite("tenant-scoped document and failure pagination", () => {
  const id = randomUUID();
  const a = { userId: id, establishmentId: id };
  const b = { userId: id, establishmentId: id + "-other" };
  beforeAll(async () => {
    await db!.user.create({
      data: { id, name: "Synthetic", email: `${id}@example.test` },
    });
    for (const context of [a, b]) {
      await db!.establishment.create({
        data: { id: context.establishmentId, name: "Synthetic" },
      });
      await db!.establishmentMember.create({
        data: { id: randomUUID(), ...context },
      });
    }
    await db!.mercurialDocument.createMany({
      data: Array.from({ length: 1371 }, (_, i) => ({
        id: `${id}-${String(i).padStart(4, "0")}`,
        establishmentId: id,
        contentHash: createHash("sha256").update(`${id}:${i}`).digest("hex"),
        filename: `synthetic-${i}.pdf`,
        storageLocator: "r2:synthetic",
        byteSize: 10,
        status: i === 0 ? "failed" : "completed",
        createdAt: new Date("2026-09-01T00:00:00.000Z"),
      })),
    });
    await db!.mercurialDocument.create({
      data: {
        id: b.establishmentId,
        establishmentId: b.establishmentId,
        contentHash: "b".repeat(64),
        filename: "foreign.pdf",
        storageLocator: "r2:foreign",
        byteSize: 10,
      },
    });
    await db!.mercurialArchiveCheckpoint.create({
      data: {
        id,
        establishmentId: id,
        archiveHash: "a".repeat(64),
        issues: Array.from({ length: 123 }, (_, i) => ({
          offset: i,
          code: "attachment_missing",
        })),
      },
    });
  });
  afterAll(() => db!.$disconnect());
  it("walks beyond the old cap with stable tie ordering and bounded pages", async () => {
    const ids: string[] = [];
    let oldestStatus = "";
    let cursor: string | null = null;
    do {
      const result = await listDocumentPage(a, { cursor }, { db });
      expect(result.documents.length).toBeLessThanOrEqual(50);
      expect(result.total).toBe(1371);
      expect(result.start).toBe(ids.length + 1);
      ids.push(...result.documents.map((d) => d.id));
      oldestStatus = result.documents.at(-1)!.status;
      cursor = result.nextCursor;
    } while (cursor);
    expect(ids).toHaveLength(1371);
    expect(new Set(ids).size).toBe(1371);
    expect(ids[0]).toBe(`${id}-1370`);
    expect(ids.at(-1)).toBe(`${id}-0000`);
    expect(oldestStatus).toBe("failed");
  });
  it("keeps later pages stable when newer documents arrive", async () => {
    const first = await listDocumentPage(a, {}, { db });
    await db!.mercurialDocument.create({
      data: {
        id: id + "-new",
        establishmentId: id,
        contentHash: "c".repeat(64),
        filename: "new.pdf",
        storageLocator: "r2:new",
        byteSize: 10,
      },
    });
    const next = await listDocumentPage(
      a,
      { cursor: first.nextCursor },
      { db },
    );
    expect(next.start).toBe(52);
    expect(next.total).toBe(1372);
    expect(next.documents[0].id).toBe(`${id}-1320`);
    expect(
      next.documents.some((d) => first.documents.some((p) => p.id === d.id)),
    ).toBe(false);
  });
  it("rejects malformed, altered and foreign cursors without returning tenant records", async () => {
    const first = await listDocumentPage(a, {}, { db });
    await expect(
      listDocumentPage(b, { cursor: first.nextCursor }, { db }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      listDocumentPage(a, { cursor: "not-a-cursor" }, { db }),
    ).rejects.toMatchObject({ status: 400 });
    const decoded = JSON.parse(
      Buffer.from(first.nextCursor!, "base64url").toString(),
    );
    decoded[2] = "1999-01-01T00:00:00.000Z";
    await expect(
      listDocumentPage(
        a,
        { cursor: Buffer.from(JSON.stringify(decoded)).toString("base64url") },
        { db },
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("makes every non-PDF issue reachable without duplicates or a hidden cap", async () => {
    let cursor: string | null = null;
    const offsets: number[] = [];
    do {
      const page = await listImportIssues(a, { db }, { cursor });
      expect(page.items.length).toBeLessThanOrEqual(50);
      expect(page.total).toBe(123);
      expect(page.start).toBe(offsets.length + 1);
      offsets.push(...page.items.map((i) => i.offset!));
      cursor = page.nextCursor ?? null;
    } while (cursor);
    expect(offsets).toEqual(Array.from({ length: 123 }, (_, i) => i));
  });
  it("rejects cross-tenant and malformed issue cursors", async () => {
    const page = await listImportIssues(a, { db });
    await expect(
      listImportIssues(b, { db }, { cursor: page.nextCursor }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      listImportIssues(a, { db }, { cursor: "malformed" }),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("returns an honest empty continuation after issues recover", async () => {
    const first = await listImportIssues(a, { db });
    const checkpoint = await db!.mercurialArchiveCheckpoint.findFirstOrThrow({
      where: { id, establishmentId: id },
    });
    try {
      await db!.mercurialArchiveCheckpoint.update({
        where: { id },
        data: { issues: [{ offset: 0, code: "attachment_missing" }] },
      });
      const page = await listImportIssues(
        a,
        { db },
        { cursor: first.nextCursor },
      );
      expect(page).toEqual({ items: [], total: 1, start: 0, nextCursor: null });
    } finally {
      await db!.mercurialArchiveCheckpoint.update({
        where: { id },
        data: { issues: checkpoint.issues! },
      });
    }
  });
});
