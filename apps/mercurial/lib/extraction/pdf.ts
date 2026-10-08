import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { z } from "zod";
import { ExtractionError, type PdfFailureStage } from "./errors";
import { PDF_WORKER_SOURCE } from "./worker-source";
import { resolvePdfDependencies } from "./runtime-dependencies";
import { NATIVE_LAYOUT_LIMITS, nativeLayoutSchema, type NativeLayout } from "./native-source";

export interface PdfPage { page: number; text: string; image: string | null; nativeLayout?: NativeLayout; }
export const PDF_LIMITS = { bytes: 12 * 1024 * 1024, pages: 16, imageBytes: 4 * 1024 * 1024, totalImageBytes: 20 * 1024 * 1024, textChars: 120_000, timeoutMs: 30_000 } as const;
const pageSchema = z.strictObject({ page: z.number().int().positive(), text: z.string(), image: z.string().nullable(), nativeLayout: nativeLayoutSchema.optional() });
const responseSchema = z.union([z.strictObject({ pages: z.array(pageSchema) }), z.strictObject({ image: z.string() })]);

/** Group positioned text by baseline, preserving whitespace between printed columns. */
export function layoutText(items: { str: string; x: number; y: number; width: number; height: number }[]): string {
  type Cell = { str: string; left: number; right: number; height: number };
  type Table = { cells: Cell[]; baseline: number; height: number; row: number; lastBaseline: number;
    descriptionLeft?: number; quantityLeft?: number };
  const rows: typeof items[] = [];
  for (const item of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    if (!item.str.trim()) continue;
    const row = rows.find((candidate) => Math.abs(candidate[0]!.y - item.y) <= Math.max(2, item.height * 0.3));
    if (row) row.push(item);
    else rows.push([item]);
  }
  let table: Table | undefined;
  const label = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[\s.]/g, "");
  const scalar = /^[+-]?\d+(?:[.,]\d{1,6})?$/;
  const percent = /^[+-]?\d+(?:[.,]\d{1,6})?\s*%?$/;
  const center = (cell: Cell) => (cell.left + cell.right) / 2;
  return rows.map((row, rowIndex) => {
    row.sort((a, b) => a.x - b.x);
    const geometry = row.every((item, index) => [item.x, item.y, item.width, item.height].every(Number.isFinite)
      && item.width > 0 && item.height > 0 && !item.str.includes("|")
      && (index === 0 || item.x >= row[index - 1]!.x + row[index - 1]!.width - 0.1));
    const cells: Cell[] = [];
    let end = 0;
    let text = "";
    for (const item of row) {
      const gap = item.x - end;
      const separate = text.length > 0 && gap > Math.max(12, item.height * 1.3);
      const spacing = text && gap > 2 ? " " : "";
      if (text) text += separate ? " | " : spacing;
      text += item.str;
      if (!cells.length || separate) cells.push({ str: item.str, left: item.x, right: item.x + item.width, height: item.height });
      else {
        const cell = cells[cells.length - 1]!;
        cell.str += spacing + item.str;
        cell.right = Math.max(cell.right, item.x + item.width);
        cell.height = Math.max(cell.height, item.height);
      }
      end = Math.max(end, item.x + item.width);
    }
    const baseline = row[0]!.y, height = row.reduce((maximum, item) => Math.max(maximum, item.height), 0);
    const headings = cells.map(cell => label(cell.str));
    const knownHeader = geometry && (cells.length === 6 || cells.length === 7)
      && headings[0] === "code" && headings[1] === "description" && /^(?:qte|quantite)$/.test(headings[2]!)
      && headings[3] === "puht" && headings[4] === "montantht" && headings[5] === "tva"
      && (cells.length === 6 || /^(?:%rem|rem%|%remise|remise%)$/.test(headings[6]!));
    if (knownHeader) {
      table = { cells, baseline, height, row: rowIndex, lastBaseline: baseline };
      return text;
    }
    // Never carry a header across a paragraph, a large gap or an unbounded table.
    if (!table || !geometry || rowIndex - table.row > 64 || table.baseline - baseline > table.height * 48
      || table.lastBaseline - baseline > Math.max(table.height, height) * 4) {
      table = undefined;
      return text;
    }
    const active = table;
    const margin = Math.max(1, active.height * 0.2);
    const nearest = (cell: Cell, expected: number, numeric = false) => {
      const distance = Math.abs(center(cell) - center(active.cells[expected]!));
      const spacing = Math.min(...active.cells.filter((_, index) => index !== expected)
        .map(heading => Math.abs(center(heading) - center(active.cells[expected]!))));
      // Centred headers and right-aligned values can differ by several glyphs.
      // Keep the value strictly inside its independently printed heading's band.
      return (!numeric || distance <= spacing * 0.45)
        && active.cells.every((heading, index) => index === expected || Math.abs(center(cell) - center(heading)) > distance + margin);
    };
    const start = [0, 1].find(offset => {
      const description = cells[1 - offset], quantity = cells[2 - offset];
      return cells.length + offset >= 5
        && (cells.length + offset === active.cells.length || cells.length + offset === active.cells.length - 1)
        && (offset === 1 || nearest(cells[0]!, 0) && /^[\p{L}\p{N}][\p{L}\p{N}._/-]{0,39}$/u.test(cells[0]!.str.trim()))
        && !!description && !!quantity && !scalar.test(description.str.trim())
        // Description length cannot assign a column: bound it by code and its own quantity.
        && description.left > active.cells[0]!.right + margin && description.right < quantity.left - margin
        && cells.every((cell, index) => index + offset < 2
          || nearest(cell, index + offset, true) && (index + offset >= 5 ? percent : scalar).test(cell.str.trim()));
    });
    if (start !== undefined) {
      const description = cells[1 - start]!, quantity = cells[2 - start]!;
      active.descriptionLeft = description!.left;
      active.quantityLeft = quantity!.left;
      // Exactly one absent final tax/discount cell. Never insert an interior cell,
      // fill a missing code, invent zero, or use a rate to establish quantity.
      if (start === 0 && cells.length === active.cells.length - 1
        && cells[cells.length - 1]!.right < active.cells[active.cells.length - 1]!.left - margin) text += " | ";
    } else {
      const continuation = cells.length <= 2 && active.descriptionLeft !== undefined && active.quantityLeft !== undefined
        && cells.every(cell => !percent.test(cell.str.trim()) && cell.left >= active.descriptionLeft! - margin
          && cell.right < active.quantityLeft! - margin);
      if (!continuation) table = undefined;
    }
    if (table) table.lastBaseline = baseline;
    return text;
  }).join("\n");
}

async function runPdfWorker(bytes: Uint8Array, mode: "read" | "render" | "render-jpeg", page?: number, signal?: AbortSignal): Promise<unknown> {
  if (signal?.aborted) throw new ExtractionError("timeout", "PDF processing was cancelled");
  if (bytes.byteLength > PDF_LIMITS.bytes) throw new ExtractionError("limit", "PDF exceeds byte limit");
  if (bytes.byteLength < 5 || new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-")
    throw new ExtractionError("corrupt_pdf", "Invalid PDF signature");
  const paths = resolvePdfDependencies(typeof __filename === "string" ? __filename : import.meta.url);
  if (signal?.aborted) throw new ExtractionError("timeout", "PDF processing was cancelled");
  const child = spawn(process.execPath, ["--max-old-space-size=256", "--input-type=module", "-e", PDF_WORKER_SOURCE, mode, String(page ?? 0), ...paths], {
    stdio: ["pipe", "pipe", "ignore"], env: { ...process.env, NODE_OPTIONS: "", NODE_ENV: "production" },
  });
  const chunks: Buffer[] = [];
  let size = 0;
  let timedOut = false;
  let cancelled = false;
  let overflow = false;
  const onAbort = () => { cancelled = true; child.kill("SIGKILL"); };
  if (signal?.aborted) onAbort();
  else signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, PDF_LIMITS.timeoutMs);
  try {
    const exit = new Promise<number | null>((resolve, reject) => {
      child.on("error", reject);
      child.on("close", resolve);
      child.stdout.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 32 * 1024 * 1024) { overflow = true; child.kill("SIGKILL"); }
        else chunks.push(chunk);
      });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(Buffer.from(bytes));
    const status = await exit;
    if (cancelled || signal?.aborted) throw new ExtractionError("timeout", "PDF processing was cancelled");
    if (timedOut) throw new ExtractionError("timeout", "PDF processing timed out");
    if (overflow) throw new ExtractionError("limit", "PDF worker output exceeds limit");
    let payload: unknown;
    try { payload = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
    catch { throw new ExtractionError(status === 0 ? "invalid_response" : "network", "PDF worker failed", "worker_output"); }
    if (payload && typeof payload === "object" && "error" in payload) {
      const failure = payload.error as { code?: string; message?: string; stage?: string };
      const code = failure.code === "limit" || failure.code === "encrypted_pdf" ? failure.code : failure.code === "infrastructure" ? "network" : "corrupt_pdf";
      const bootstrapStage = ["import_unpdf", "import_canvas", "import_pdfjs", "setup_pdfjs"].includes(failure.stage ?? "") ? failure.stage as PdfFailureStage : "worker_bootstrap";
      throw new ExtractionError(code, failure.message ?? "PDF cannot be read", code === "network" ? bootstrapStage : undefined);
    }
    if (status !== 0) throw new ExtractionError("network", "PDF worker exited abnormally", "worker_exit");
    return payload;
  } catch (error) {
    if (error instanceof ExtractionError) throw error;
    throw new ExtractionError("network", "PDF worker could not start", "worker_spawn");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function readPdf(bytes: Uint8Array, signal?: AbortSignal): Promise<PdfPage[]> {
  const parsed = responseSchema.safeParse(await runPdfWorker(bytes, "read", undefined, signal));
  if (!parsed.success || !("pages" in parsed.data)) throw new ExtractionError("corrupt_pdf", "PDF worker returned invalid pages");
  const pages = parsed.data.pages;
  if (!pages.length || pages.length > PDF_LIMITS.pages || pages.some((page, index) => page.page !== index + 1))
    throw new ExtractionError("incomplete", "PDF page sequence is incomplete");
  const sourceHash = createHash("sha256").update(bytes).digest("hex");
  let layoutItems = 0;
  let layoutBytes = 0;
  for (const page of pages) if (page.nativeLayout) {
    const layout = page.nativeLayout;
    layoutItems += layout.items.length;
    layoutBytes += Buffer.byteLength(JSON.stringify(layout));
    const fontNames = new Set(layout.fonts.map(font => font.name));
    if (!page.text.trim() || layout.sourceHash !== sourceHash || layout.page !== page.page
      || layout.viewBox[2] <= layout.viewBox[0] || layout.viewBox[3] <= layout.viewBox[1]
      || layout.items.some((item, index) => item.id !== `${sourceHash}:${page.page}:${item.index}`
        || (index > 0 && item.index <= layout.items[index - 1]!.index) || !fontNames.has(item.fontName))
      || layoutText(layout.items.map(item => ({ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width, height: item.height }))) !== page.text
      || layoutItems > NATIVE_LAYOUT_LIMITS.itemsPerDocument || layoutBytes > NATIVE_LAYOUT_LIMITS.bytes)
      throw new ExtractionError("corrupt_pdf", "PDF worker returned inconsistent native layout");
  }
  return pages;
}

export async function renderPdfPage(bytes: Uint8Array, page: number, signal?: AbortSignal): Promise<string> {
  const parsed = responseSchema.safeParse(await runPdfWorker(bytes, "render", page, signal));
  if (!parsed.success || !("image" in parsed.data) || !parsed.data.image.startsWith("data:image/png;base64,"))
    throw new ExtractionError("corrupt_pdf", "PDF worker returned invalid image");
  return parsed.data.image;
}

export async function renderPdfPageJpeg(bytes: Uint8Array, page: number, signal?: AbortSignal): Promise<string> {
  const parsed = responseSchema.safeParse(await runPdfWorker(bytes, "render-jpeg", page, signal));
  if (!parsed.success || !("image" in parsed.data) || !parsed.data.image.startsWith("data:image/jpeg;base64,"))
    throw new ExtractionError("corrupt_pdf", "PDF worker returned invalid JPEG image");
  return parsed.data.image;
}
