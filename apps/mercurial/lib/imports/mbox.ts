import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { simpleParser } from "mailparser";
import type { AccessContext } from "../contracts";
import { withMercurialTransaction } from "../mercurial/data";
import { MercurialHttpError } from "../mercurial/http";
import { enqueuePdf, type ImportDependencies } from "./index";
export interface MboxRecord {
  offset: number;
  nextOffset: number;
  bytes: Buffer | null;
  error?: string;
}
const boundary = (line: Buffer) =>
  /^From\s+\S+\s+(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{2}:\d{2}(?::\d{2})?\s+\d{4}(?:\s|$)/i.test(
    line.subarray(0, 256).toString("ascii"),
  );
/** Backpressure is native to the generator; even a line without newlines is capped. */
export async function* streamMbox(
  path: string,
  options: { offset?: number; maxMessageBytes?: number } = {},
): AsyncGenerator<MboxRecord> {
  const limit = options.maxMessageBytes ?? 32 * 1024 * 1024;
  let position = options.offset ?? 0,
    start = position,
    lineStart = position;
  let line = Buffer.alloc(0);
  let parts: Buffer[] = [];
  let size = 0;
  let overflow = false;
  let lineOverflow = false;
  const record = (nextOffset: number): MboxRecord => ({
    offset: start,
    nextOffset,
    bytes: overflow ? null : Buffer.concat(parts),
    ...(overflow ? { error: "message_limit" } : {}),
  });
  const input = createReadStream(path, {
    start: position,
    highWaterMark: 64 * 1024,
  });
  for await (const chunk of input) {
    const data = chunk as Buffer;
    let cursor = 0;
    while (cursor < data.length) {
      const newline = data.indexOf(10, cursor);
      const end = newline < 0 ? data.length : newline + 1;
      const segment = data.subarray(cursor, end);
      position += segment.length;
      if (!lineOverflow) {
        if (line.length + segment.length > limit) {
          lineOverflow = true;
          line = Buffer.from(line.subarray(0, 256));
        } else line = Buffer.concat([line, segment]);
      }
      if (newline >= 0) {
        if (boundary(line) && lineStart > start) {
          yield record(lineStart);
          start = lineStart;
          parts = [];
          size = 0;
          overflow = false;
        }
        size += position - lineStart;
        overflow ||= lineOverflow || size > limit;
        if (!overflow) parts.push(line);
        else parts = [];
        line = Buffer.alloc(0);
        lineOverflow = false;
        lineStart = position;
      }
      cursor = end;
    }
  }
  if (position > lineStart) {
    if (boundary(line) && lineStart > start) {
      yield record(lineStart);
      start = lineStart;
      parts = [];
      size = 0;
      overflow = false;
    }
    size += position - lineStart;
    overflow ||= lineOverflow || size > limit;
    if (!overflow) parts.push(line);
  }
  if (position > start) yield record(position);
}
async function archiveHash(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}
class ArchiveBusy extends MercurialHttpError {
  constructor() {
    super(
      409,
      "Cette archive est déjà en cours de traitement.",
      "archive_busy",
    );
  }
}
export async function importMbox(
  context: AccessContext,
  path: string,
  deps: ImportDependencies & {
    maxMessages?: number;
    maxMessageBytes?: number;
  } = {},
) {
  await withMercurialTransaction(context, async () => undefined, deps.db);
  const initial = await stat(path);
  const hash = await archiveHash(path);
  const token = randomUUID();
  const checkpoint = await withMercurialTransaction(
    context,
    async (tx) => {
      const cp = await tx.mercurialArchiveCheckpoint.upsert({
        where: {
          establishmentId_archiveHash: {
            establishmentId: context.establishmentId,
            archiveHash: hash,
          },
        },
        create: {
          id: randomUUID(),
          establishmentId: context.establishmentId,
          archiveHash: hash,
        },
        update: {},
        select: { id: true, byteOffset: true, complete: true },
      });
      if (cp.complete) return cp;
      if (
        (await tx.$executeRaw`UPDATE v2_archive_checkpoint SET "leaseToken"=${token},"leaseUntil"=NOW()+INTERVAL '90 seconds',revision=revision+1,"updatedAt"=NOW() WHERE id=${cp.id} AND "establishmentId"=${context.establishmentId} AND ("leaseUntil" IS NULL OR "leaseUntil"<=NOW())`) !==
        1
      )
        throw new ArchiveBusy();
      return cp;
    },
    deps.db,
  );
  if (checkpoint.complete) return { complete: true, messages: 0 };
  let messages = 0;
  try {
    for await (const record of streamMbox(path, {
      offset: Number(checkpoint.byteOffset),
      maxMessageBytes: deps.maxMessageBytes,
    })) {
      const issues: Array<{ offset: number; code: string }> = [];
      if (record.error)
        issues.push({ offset: record.offset, code: record.error });
      else if (record.bytes) {
        const raw = record.bytes.toString("utf8");
        const body = raw.replace(/^From[^\n]*\n/, "");
        const headers = body.split(/\r?\n\r?\n/, 1)[0];
        if (
          !headers ||
          !headers
            .split(/\r?\n/)
            .every((line) => /^(?:[\w-]+:|[ \t])/.test(line))
        )
          issues.push({ offset: record.offset, code: "message_invalid" });
        else {
          let parsed;
          try {
            parsed = await simpleParser(body, { skipHtmlToText: true });
          } catch {
            issues.push({ offset: record.offset, code: "message_invalid" });
          }
          if (parsed)
            for (const [index, attachment] of parsed.attachments.entries()) {
              if (
                attachment.contentType !== "application/pdf" &&
                !/\.pdf$/i.test(attachment.filename ?? "")
              )
                continue;
              if (!attachment.content.length) {
                issues.push({
                  offset: record.offset,
                  code: "attachment_missing",
                });
                continue;
              }
              try {
                await enqueuePdf(
                  {
                    context,
                    bytes: attachment.content,
                    filename: attachment.filename ?? "document.pdf",
                    origin: {
                      kind: "archive",
                      connectionId: null,
                      externalId: `${hash}:${record.offset}:${index}`,
                    },
                  },
                  {
                    ...deps,
                    beforeEnqueueCommit: async (tx) => {
                      if (
                        (await tx.$executeRaw`UPDATE v2_archive_checkpoint SET "leaseUntil"=NOW()+INTERVAL '90 seconds',revision=revision+1 WHERE id=${checkpoint.id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${token} AND "leaseUntil">NOW()`) !==
                        1
                      )
                        throw new ArchiveBusy();
                    },
                  },
                );
              } catch (error) {
                if (
                  error instanceof MercurialHttpError &&
                  [400, 413].includes(error.status)
                )
                  issues.push({
                    offset: record.offset,
                    code: error.code ?? "attachment_invalid",
                  });
                else throw error;
              }
            }
        }
      }
      await withMercurialTransaction(
        context,
        async (tx) => {
          const n =
            await tx.$executeRaw`UPDATE v2_archive_checkpoint SET "byteOffset"=${BigInt(record.nextOffset)},"messageCount"="messageCount"+1,issues=issues || ${JSON.stringify(issues)}::jsonb,"leaseUntil"=NOW()+INTERVAL '90 seconds',revision=revision+1,"updatedAt"=NOW() WHERE id=${checkpoint.id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${token} AND "leaseUntil">NOW()`;
          if (n !== 1) throw new ArchiveBusy();
        },
        deps.db,
      );
      messages++;
      if (messages >= (deps.maxMessages ?? Infinity))
        return { complete: false, messages };
    }
    const final = await stat(path);
    if (final.size !== initial.size || final.mtimeMs !== initial.mtimeMs)
      throw new MercurialHttpError(
        409,
        "Cette archive a changé pendant son import.",
        "archive_changed",
      );
    await withMercurialTransaction(
      context,
      async (tx) => {
        if (
          (await tx.$executeRaw`UPDATE v2_archive_checkpoint SET complete=TRUE,revision=revision+1,"updatedAt"=NOW() WHERE id=${checkpoint.id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${token} AND "leaseUntil">NOW()`) !==
          1
        )
          throw new ArchiveBusy();
      },
      deps.db,
    );
    return { complete: true, messages };
  } finally {
    await withMercurialTransaction(
      context,
      (tx) =>
        tx.$executeRaw`UPDATE v2_archive_checkpoint SET "leaseToken"=NULL,"leaseUntil"=NULL,"updatedAt"=NOW() WHERE id=${checkpoint.id} AND "establishmentId"=${context.establishmentId} AND "leaseToken"=${token}`,
      deps.db,
    );
  }
}
