import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import type { ParsedMail } from "mailparser";
import { simpleParser } from "mailparser";

export type SniffedAttachmentType = "pdf" | "png" | "jpeg" | "zip" | "ole" | "gif" | "gzip" | "json" | "text" | "other";
export type NonPdfFormat = "xlsx" | "xls" | "ods" | "docx" | "doc" | "odt" | "zip" | "png" | "jpeg" | "gif" | "ics" | "json" | "other";

export interface MailboxAttachment {
  content: Buffer;
  filename: string;
  contentType: string;
  sniffedType: SniffedAttachmentType;
  partPath?: string;
}

export interface MailboxNonPdfAttachment {
  /** Private-process bytes; never returned in the public import status or ledger. */
  content?: Buffer;
  filename: string;
  contentType: string;
  sniffedType: SniffedAttachmentType;
  format: NonPdfFormat;
  bytes: number;
  sha256: string;
  partPath?: string;
}

export interface MailboxMessage {
  ordinal: number;
  byteOffset: number;
  messageId: string;
  subject?: string;
  date?: string;
  from?: string;
  bodyText?: string;
  bodyHash?: string;
  hasPlain: boolean;
  hasHtml: boolean;
  tableCount: number;
  pricedRowCount: number;
  attachments: MailboxAttachment[];
  nonPdfAttachments: MailboxNonPdfAttachment[];
  emptyAttachmentCount: number;
  parseError?: string;
}

interface RawMailboxMessage {
  raw: string;
  ordinal: number;
  byteOffset: number;
}

function isMboxBoundary(line: string): boolean {
  return /^From\s+\S+\s+(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{2}:\d{2}(?::\d{2})?\s+\d{4}(?:\s|$)/i.test(line);
}

export function sniffAttachment(content: Buffer): SniffedAttachmentType {
  if (content.subarray(0, 5).toString("ascii") === "%PDF-") return "pdf";
  if (content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpeg";
  if (content.subarray(0, 3).toString("ascii") === "GIF") return "gif";
  if (content.subarray(0, 2).toString("ascii") === "PK") return "zip";
  if (content.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) return "ole";
  if (content.subarray(0, 2).equals(Buffer.from([0x1f, 0x8b]))) return "gzip";
  const text = content.subarray(0, 512).toString("utf8").trim();
  if (text.startsWith("{") || text.startsWith("[")) return "json";
  if (text.length > 0 && !text.includes("\u0000") && /^[\x09\x0a\x0d\x20-\x7e\u00a0-\uffff]*$/u.test(text)) return "text";
  return "other";
}

function contentHash(content: Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

function attachmentFormat(filename: string, sniffedType: SniffedAttachmentType): NonPdfFormat {
  const extension = filename.toLocaleLowerCase("fr-FR").split(".").at(-1);
  if (extension === "xlsx" || extension === "xls" || extension === "ods" || extension === "docx" || extension === "doc" || extension === "odt" || extension === "zip" || extension === "ics" || extension === "json") return extension;
  if (sniffedType === "png" || sniffedType === "jpeg" || sniffedType === "gif" || sniffedType === "json" || sniffedType === "zip") return sniffedType;
  return "other";
}

function bodyHash(text: string): string {
  const normalized = text.toLocaleLowerCase("fr-FR").replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
  return contentHash(Buffer.from(normalized, "utf8"));
}

function decodeHtmlEntities(value: string): string {
  const named: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "€" };
  return value.replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (full, entity: string) => {
    if (entity.startsWith("#x")) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : full;
    }
    if (entity.startsWith("#")) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : full;
    }
    return named[entity.toLocaleLowerCase("en-US")] ?? full;
  });
}

/** Conservative, non-rendering HTML-to-text conversion for mailbox evidence. */
export function htmlToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<!--([\s\S]*?)-->/g, " ")
      .replace(/<\s*(?:script|style|noscript)[^>]*>[\s\S]*?<\s*\/\s*(?:script|style|noscript)\s*>/gi, " ")
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\s*\/\s*(?:p|div|tr|li|h[1-6]|table)\s*>/gi, "\n")
      .replace(/<[^>]*>/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  );
}

function bodyFeatures(html: string, text: string): { tableCount: number; pricedRowCount: number } {
  const tableCount = (html.match(/<\s*table\b/gi) ?? []).length;
  const pricedRowCount = [...html.matchAll(/<\s*tr\b[^>]*>([\s\S]*?)<\s*\/\s*tr\s*>/gi)].filter((match) => {
    const row = htmlToText(match[1]);
    return row.length >= 3 && /(?:€|eur|\d+[,.]\d{2})/i.test(row) && /[a-zà-ÿ]{2,}/i.test(row);
  }).length || (tableCount > 0 ? text.split(/\r?\n/).filter((line) => /(?:€|eur|\d+[,.]\d{2})/i.test(line) && /[a-zà-ÿ]{2,}/i.test(line)).length : 0);
  return { tableCount, pricedRowCount };
}

async function* rawMboxMessages(filePath: string): AsyncGenerator<RawMailboxMessage> {
  const input = createReadStream(filePath);
  let current: string[] = [];
  let ordinal = 0;
  let byteOffset = 0;
  let currentOffset = 0;
  let pending: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  for await (const chunk of input) {
    const data = pending.length ? Buffer.concat([pending, chunk as Buffer]) : chunk as Buffer;
    let cursor = 0;
    while (true) {
      const newline = data.indexOf(0x0a, cursor);
      if (newline < 0) break;
      const rawLine = data.subarray(cursor, newline);
      const contentLine = rawLine[rawLine.length - 1] === 0x0d ? rawLine.subarray(0, rawLine.length - 1) : rawLine;
      const line = contentLine.toString("utf8");
      const lineStart = byteOffset;
      const lineBytes = newline - cursor + 1;
      if (isMboxBoundary(line) && current.length > 0) {
        yield { raw: current.join("\n"), ordinal, byteOffset: currentOffset };
        ordinal += 1;
        current = [line];
        currentOffset = lineStart;
      } else {
        if (current.length === 0) currentOffset = lineStart;
        current.push(line);
      }
      byteOffset += lineBytes;
      cursor = newline + 1;
    }
    pending = data.subarray(cursor);
  }
  if (pending.length > 0) {
    const lineStart = byteOffset;
    const line = pending.toString("utf8");
    if (isMboxBoundary(line) && current.length > 0) {
      yield { raw: current.join("\n"), ordinal, byteOffset: currentOffset };
      ordinal += 1;
      current = [line];
      currentOffset = lineStart;
    } else {
      if (current.length === 0) currentOffset = lineStart;
      current.push(line);
    }
  }
  if (current.length > 0) yield { raw: current.join("\n"), ordinal, byteOffset: currentOffset };
}

function mailboxAddress(parsed: ParsedMail): string | undefined {
  return parsed.from?.value?.map((entry) => entry.address).filter(Boolean).join(", ") || parsed.from?.text;
}

function emptyMessage(message: RawMailboxMessage, error?: string): MailboxMessage {
  return {
    ordinal: message.ordinal,
    byteOffset: message.byteOffset,
    messageId: `mbox-message-${message.ordinal}`,
    hasPlain: false,
    hasHtml: false,
    tableCount: 0,
    pricedRowCount: 0,
    attachments: [],
    nonPdfAttachments: [],
    emptyAttachmentCount: 0,
    parseError: error,
  };
}

function hasParsableHeaders(raw: string): boolean {
  const firstNewline = raw.indexOf("\n");
  const headerStart = firstNewline >= 0 && raw.startsWith("From ") ? firstNewline + 1 : 0;
  const headerEnd = raw.indexOf("\n\n", headerStart);
  if (headerEnd < 0) return false;
  let previousHeader = false;
  for (const line of raw.slice(headerStart, headerEnd).split("\n")) {
    if (!line.trim()) continue;
    if (/^[ \t]/.test(line)) {
      if (!previousHeader) return false;
      continue;
    }
    if (!/^[^:\s][^:]*:\s*/.test(line)) return false;
    previousHeader = true;
  }
  return previousHeader;
}

export async function* parseMbox(filePath: string): AsyncGenerator<MailboxMessage> {
  for await (const message of rawMboxMessages(filePath)) {
    if (!hasParsableHeaders(message.raw)) {
      yield emptyMessage(message, "En-têtes MIME absentes ou mal formées");
      continue;
    }
    let parsed: ParsedMail;
    try {
      parsed = await simpleParser(message.raw, { skipHtmlToText: false });
    } catch (error) {
      yield emptyMessage(message, error instanceof Error ? error.message : "Message MIME illisible");
      continue;
    }

    const html = typeof parsed.html === "string" ? parsed.html : "";
    const text = (parsed.text?.trim() || htmlToText(html)).trim();
    const features = bodyFeatures(html, text);
    const attachments: MailboxAttachment[] = [];
    const nonPdfAttachments: MailboxNonPdfAttachment[] = [];
    let emptyAttachmentCount = 0;
    for (const [attachmentIndex, attachment] of parsed.attachments.entries()) {
      const content = attachment.content;
      if (content.length === 0) {
        emptyAttachmentCount += 1;
        continue;
      }
      const sniffedType = sniffAttachment(content);
      const filename = attachment.filename || `message-${message.ordinal}-attachment`;
      const isPdf = sniffedType === "pdf" || filename.toLocaleLowerCase("fr-FR").endsWith(".pdf");
      if (isPdf) {
        attachments.push({ content, filename, contentType: attachment.contentType || "application/octet-stream", sniffedType, partPath: attachment.cid ?? String(attachmentIndex) });
      } else {
        nonPdfAttachments.push({ content, filename, contentType: attachment.contentType || "application/octet-stream", sniffedType, format: attachmentFormat(filename, sniffedType), bytes: content.length, sha256: contentHash(content), partPath: attachment.cid ?? String(attachmentIndex) });
      }
    }
    yield {
      ordinal: message.ordinal,
      byteOffset: message.byteOffset,
      messageId: parsed.messageId || `mbox-message-${message.ordinal}`,
      subject: parsed.subject,
      date: parsed.date && !Number.isNaN(parsed.date.getTime()) ? parsed.date.toISOString() : undefined,
      from: mailboxAddress(parsed),
      bodyText: text || undefined,
      bodyHash: text ? bodyHash(text) : undefined,
      hasPlain: Boolean(parsed.text?.trim()),
      hasHtml: Boolean(html),
      tableCount: features.tableCount,
      pricedRowCount: features.pricedRowCount,
      attachments,
      nonPdfAttachments,
      emptyAttachmentCount,
    };
  }
}
