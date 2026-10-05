import { logEvent, observe } from "../server-log";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { localFileForPrivateOriginal } from "../private-storage";
import { LINE_PARSE_MAX_PAGES } from "./parser";

const execFileAsync = promisify(execFile);
const SPARSE_TEXT_THRESHOLD = 100;

export class PdfExtractionError extends Error {
  constructor(readonly code: "OCR_UNAVAILABLE", message: string) {
    super(message);
    this.name = "PdfExtractionError";
  }
}
const UNPDF_CHILD_SCRIPT = String.raw`
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const [parentUrl, pdfPath, maxPagesValue] = process.argv.slice(1);
const require = createRequire(parentUrl);
try {
const { extractText, getDocumentProxy } = await import(pathToFileURL(require.resolve("unpdf")).href);
const bytes = new Uint8Array(await readFile(pdfPath));
const pdf = await getDocumentProxy(bytes, { verbosity: 0 });
const extracted = await extractText(pdf, { mergePages: false });
const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text ?? "")];
const capped = pages.slice(0, Number(maxPagesValue));
process.stdout.write(JSON.stringify({ text: capped.join("\f\n").trim(), pages: extracted.totalPages ?? pages.length }));
} catch (error) {
  // Classify inside the process: Node stderr may echo an entire minified PDF.js
  // source line containing names of unrelated errors (and private diagnostics).
  const state = error?.name === "PasswordException" ? "encrypted" : error?.name === "InvalidPDFException" ? "corrupt" : undefined;
  const code = ["MODULE_NOT_FOUND", "ERR_MODULE_NOT_FOUND"].includes(error?.code) ? error.code : undefined;
  process.stdout.write(JSON.stringify({ text: "", pages: 0, state, code, error: true }));
}
`;

export type PdfExtractionState = "embedded" | "ocr" | "ocr_rotated" | "sparse_text" | "encrypted" | "corrupt" | "empty";

export interface PdfTextResult {
  text: string;
  method: "embedded-text" | "ocr";
  state: PdfExtractionState;
  rotation?: 0 | 90 | 180 | 270;
  error?: string;
}

async function commandExists(command: string, signal?: AbortSignal): Promise<boolean> {
  try {
    await execFileAsync("sh", ["-c", `command -v ${command.replace(/[^a-zA-Z0-9_.-]/g, "")}`], { signal });
    return true;
  } catch {
    signal?.throwIfAborted();
    return false;
  }
}

function commandErrorMessage(error: unknown): string {
  if (!error || typeof error !== "object") return "Commande PDF échouée";
  const candidate = error as { message?: string; stderr?: string; stdout?: string };
  return [candidate.stderr, candidate.stdout, candidate.message].filter(Boolean).join("\n");
}

function terminalState(message: string): "encrypted" | "corrupt" | undefined {
  if (/incorrect password|password required|no password given|passwordexception|encrypted|security handler/i.test(message)) return "encrypted";
  if (/invalid xref|invalid pdf|invalidpdfexception|missing .*trailer|couldn't find trailer|syntax error|damaged|corrupt|not a pdf/i.test(message)) return "corrupt";
  return undefined;
}

async function embeddedText(pdfPath: string, signal?: AbortSignal): Promise<{ text: string; error?: string; state?: "encrypted" | "corrupt" }> {
  if (!(await commandExists("pdftotext", signal))) return { text: "", error: "pdftotext indisponible" };
  try {
    const result = await execFileAsync("pdftotext", ["-layout", pdfPath, "-"], { maxBuffer: 8 * 1024 * 1024, signal });
    return { text: result.stdout.trim() };
  } catch (error) {
    signal?.throwIfAborted();
    logEvent("pdf.extract", { outcome: "failed", stage: "embedded", error });
    const state = terminalState(commandErrorMessage(error));
    return { text: "", error: state === "encrypted" ? "Document chiffré : mot de passe requis." : "Lecture du texte PDF impossible.", state };
  }
}

/** Pure-JS text layer for hosts without pdftotext (Vercel). Layout is weaker than Poppler. */
export async function javascriptPdfText(pdfPath: string, signal?: AbortSignal): Promise<{ text: string; pages: number; error?: string; state?: "encrypted" | "corrupt" }> {
  signal?.throwIfAborted();
  try {
    const result = await execFileAsync(process.execPath, ["--input-type=module", "-e", UNPDF_CHILD_SCRIPT, import.meta.url, pdfPath, String(LINE_PARSE_MAX_PAGES)], {
      maxBuffer: 8 * 1024 * 1024,
      signal,
    });
    signal?.throwIfAborted();
    const extracted = JSON.parse(result.stdout) as { text?: unknown; pages?: unknown; state?: unknown; code?: unknown; error?: unknown };
    if (typeof extracted.text !== "string" || typeof extracted.pages !== "number") throw new Error("Réponse du lecteur PDF JS invalide");
    const state = extracted.state === "encrypted" || extracted.state === "corrupt" ? extracted.state : undefined;
    if (extracted.error) logEvent("pdf.extract", { outcome: "failed", stage: "javascript", reason: state ?? "unknown", error: { name: "Error", code: extracted.code } });
    return { text: extracted.text, pages: extracted.pages, state, error: extracted.error ? state === "encrypted" ? "Document chiffré : mot de passe requis." : "Lecture PDF JS impossible" : undefined };
  } catch (error) {
    signal?.throwIfAborted();
    logEvent("pdf.extract", { outcome: "failed", stage: "javascript", error });
    return { text: "", pages: 0, error: "Lecture PDF JS impossible" };
  }
}

async function rotateImage(page: string, rotation: number, output: string, signal?: AbortSignal): Promise<boolean> {
  if (await commandExists("magick", signal)) {
    try {
      await execFileAsync("magick", [page, "-rotate", String(rotation), output], { maxBuffer: 2 * 1024 * 1024, signal });
      return true;
    } catch {
      signal?.throwIfAborted();
      return false;
    }
  }
  if (await commandExists("convert", signal)) {
    try {
      await execFileAsync("convert", [page, "-rotate", String(rotation), output], { maxBuffer: 2 * 1024 * 1024, signal });
      return true;
    } catch {
      signal?.throwIfAborted();
      return false;
    }
  }
  return false;
}

async function detectRotation(binary: string, page: string, signal?: AbortSignal): Promise<0 | 90 | 180 | 270> {
  try {
    const result = await execFileAsync(binary, [page, "stdout", "--psm", "0", "-l", "osd"], { maxBuffer: 2 * 1024 * 1024, signal });
    const match = result.stdout.match(/rotate\s*:\s*(0|90|180|270)/i);
    return (Number(match?.[1] ?? 0) as 0 | 90 | 180 | 270);
  } catch {
    signal?.throwIfAborted();
    return 0;
  }
}

async function ocrText(pdfPath: string, signal?: AbortSignal): Promise<{ text: string; rotation: 0 | 90 | 180 | 270 }> {
  const binary = process.env.OCR_BINARY?.trim() || "tesseract";
  if (!(await commandExists(binary, signal)) || !(await commandExists("pdftoppm", signal))) {
    throw new PdfExtractionError("OCR_UNAVAILABLE", "Scan sans texte : OCR indisponible sur ce serveur. Importez une copie PDF avec reconnaissance de texte.");
  }

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "invoice-ocr-"));
  const prefix = path.join(tempDir, "page");
  try {
    await execFileAsync("pdftoppm", ["-r", "180", "-png", pdfPath, prefix], { maxBuffer: 2 * 1024 * 1024, signal });
    const pages = (await readdir(tempDir)).filter((filename) => filename.endsWith(".png")).sort().map((filename) => path.join(tempDir, filename));
    const rotation = pages[0] ? await detectRotation(binary, pages[0], signal) : 0;
    const chunks: string[] = [];
    for (const page of pages) {
      let input = page;
      if (rotation !== 0) {
        const rotated = path.join(tempDir, `rotated-${path.basename(page)}`);
        if (await rotateImage(page, rotation, rotated, signal)) input = rotated;
      }
      try {
        const result = await execFileAsync(binary, [input, "stdout", "-l", "fra+eng", "--psm", "6"], { maxBuffer: 8 * 1024 * 1024, signal });
        if (result.stdout.trim()) chunks.push(result.stdout.trim());
      } catch {
        signal?.throwIfAborted();
        // One unreadable page must not discard text from the remaining pages.
      }
    }
    return { text: chunks.join("\n\n").trim(), rotation };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function extractPdfText(relativeStoragePath: string, signal?: AbortSignal): Promise<PdfTextResult> {
  return observe("pdf.extract", { stage: "extraction" }, () => extractPdfTextImpl(relativeStoragePath, signal),
    (result) => ({ outcome: ["encrypted", "corrupt", "empty"].includes(result.state) ? "failed" : result.state === "embedded" ? "success" : "review", stage: result.method === "ocr" ? "ocr" : "embedded" }));
}

async function extractPdfTextImpl(relativeStoragePath: string, signal?: AbortSignal): Promise<PdfTextResult> {
  const { filePath: pdfPath, cleanup } = await localFileForPrivateOriginal(relativeStoragePath, signal);
  try {
    const embedded = await embeddedText(pdfPath, signal);
    if (embedded.state === "encrypted" || embedded.state === "corrupt") {
      return { text: "", method: "embedded-text", state: embedded.state, error: embedded.error };
    }
    let text = embedded.text;
    let extractionError = embedded.error;
    if (text.length < SPARSE_TEXT_THRESHOLD) {
      const javascript = await javascriptPdfText(pdfPath, signal);
      if (!text && javascript.state) return { text: "", method: "embedded-text", state: javascript.state, error: javascript.error };
      if (javascript.text.length > text.length) {
        text = javascript.text;
        extractionError = javascript.error;
      }
    }
    if (text.length >= SPARSE_TEXT_THRESHOLD) return { text, method: "embedded-text", state: "embedded" };

    let ocr: { text: string; rotation: 0 | 90 | 180 | 270 };
    try {
      ocr = await ocrText(pdfPath, signal);
    } catch (error) {
      signal?.throwIfAborted();
      logEvent("pdf.extract", { outcome: "partial", stage: "ocr", reason: error instanceof PdfExtractionError ? "ocr_unavailable" : "unknown", error });
      if (text.length > 0) return { text, method: "embedded-text", state: "sparse_text", error: "Texte partiel ; OCR indisponible." };
      throw error;
    }
    if (!ocr.text) {
      return { text, method: text ? "embedded-text" : "ocr", state: "empty", rotation: ocr.rotation || undefined, error: extractionError };
    }
    return {
      text: ocr.text,
      method: "ocr",
      state: ocr.rotation !== 0 ? "ocr_rotated" : text.length > 0 ? "sparse_text" : "ocr",
      rotation: ocr.rotation || undefined,
    };
  } finally {
    await cleanup();
  }
}
