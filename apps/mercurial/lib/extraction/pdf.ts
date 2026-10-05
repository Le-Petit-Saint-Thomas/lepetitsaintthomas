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
  const rows: typeof items[] = [];
  for (const item of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    if (!item.str.trim()) continue;
    const row = rows.find((candidate) => Math.abs(candidate[0]!.y - item.y) <= Math.max(2, item.height * 0.3));
    if (row) row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let end = 0;
    let text = "";
    for (const item of row) {
      const gap = item.x - end;
      if (text) text += gap > Math.max(12, item.height * 1.3) ? " | " : gap > 2 ? " " : "";
      text += item.str;
      end = Math.max(end, item.x + item.width);
    }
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
