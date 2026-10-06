import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, afterAll, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../../../libs/mercurial/database/client";
import { streamMbox, importMbox } from "./mbox";
import { listImportIssues } from "./index";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(
    dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })),
  );
});
const boundary = "From synthetic@example.test Mon Sep 28 10:00:00 2026\n";
const message = (n: number) =>
  boundary +
  'MIME-Version: 1.0\nContent-Type: application/pdf\nContent-Disposition: attachment; filename="test.pdf"\nContent-Transfer-Encoding: base64\n\n' +
  Buffer.from(`%PDF-1.7 synthetic${n}`).toString("base64") +
  "\n";
async function file(content: string) {
  const dir = await mkdtemp(join(tmpdir(), "mercurial-mbox-"));
  dirs.push(dir);
  const path = join(dir, "synthetic.mbox");
  await writeFile(path, content);
  return path;
}
it("streams byte-accurate message offsets and resumes without skipping a message", async () => {
  const first = message(1);
  const path = await file(first + message(2));
  const values = [];
  for await (const row of streamMbox(path)) values.push(row);
  expect(values.map((v) => v.offset)).toEqual([0, Buffer.byteLength(first)]);
  const resumed = [];
  for await (const row of streamMbox(path, { offset: values[0].nextOffset }))
    resumed.push(row);
  expect(resumed).toEqual([values[1]]);
});
it("discards an oversized unbroken line with bounded memory and continues at the next message", async () => {
  const path = await file(boundary + "X".repeat(10000) + "\n" + message(2));
  const values = [];
  for await (const row of streamMbox(path, { maxMessageBytes: 512 }))
    values.push(row);
  expect(values).toHaveLength(2);
  expect(values[0]).toMatchObject({ bytes: null, error: "message_limit" });
  expect(values[1].bytes?.toString()).toContain("application/pdf");
});
const db = process.env.MERCURIAL_TEST_DATABASE_URL
  ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL)
  : undefined;
(db ? describe : describe.skip)("durable archive checkpoints", () => {
  afterAll(async () => db!.$disconnect());
  it("resumes after failure between attachments and checkpoint commit without omissions or duplicates", async () => {
    const id = randomUUID();
    const context = { userId: id, establishmentId: id };
    await db!.user.create({
      data: { id, name: "Test", email: `${id}@example.test` },
    });
    await db!.establishment.create({ data: { id, name: "Test" } });
    await db!.establishmentMember.create({
      data: { id, userId: id, establishmentId: id },
    });
    const path = await file(message(1) + message(2));
    let calls = 0;
    await expect(
      importMbox(context, path, {
        db,
        store: async () => {
          calls++;
          if (calls === 2) throw new Error("interrupted");
          return "r2:synthetic";
        },
      }),
    ).rejects.toThrow("interrupted");
    const first = await db!.mercurialArchiveCheckpoint.findFirstOrThrow({
      where: { establishmentId: id },
    });
    expect(Number(first.byteOffset)).toBe(Buffer.byteLength(message(1)));
    await importMbox(context, path, { db, store: async () => "r2:synthetic" });
    await importMbox(context, path, { db, store: async () => "r2:synthetic" });
    expect(await db!.mercurialDocument.count({ where: { establishmentId: id } })).toBe(
      2,
    );
    expect(
      (
        await db!.mercurialArchiveCheckpoint.findFirstOrThrow({
          where: { establishmentId: id },
        })
      ).complete,
    ).toBe(true);
  });
  it("durably records malformed and empty attachments while progressing", async () => {
    const id = randomUUID();
    const context = { userId: id, establishmentId: id };
    await db!.user.create({
      data: { id, name: "Test", email: `${id}@example.test` },
    });
    await db!.establishment.create({ data: { id, name: "Test" } });
    await db!.establishmentMember.create({
      data: { id, userId: id, establishmentId: id },
    });
    const path = await file(
      boundary +
        "invalid\n\n" +
        boundary +
        'Content-Type: application/pdf\nContent-Disposition: attachment; filename="empty.pdf"\n\n',
    );
    await importMbox(context, path, { db, store: async () => "r2:synthetic" });
    const cp = await db!.mercurialArchiveCheckpoint.findFirstOrThrow({
      where: { establishmentId: id },
    });
    expect(cp.complete).toBe(true);
    const summary = await listImportIssues(context, { db });
    expect(summary.total).toBe(2);
    expect(summary.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "archive",
          code: "attachment_missing",
          sourceId: cp.id,
        }),
      ]),
    );
    expect(JSON.stringify(summary)).not.toContain(path);
    expect(cp.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "message_invalid" }),
        expect.objectContaining({ code: "attachment_missing" }),
      ]),
    );
  });
});
