import { createHash } from "node:crypto";

export const SHADOW_VERSION = "shadow-v1.0.0";
export const JEV_MODEL = "jev-1.13.0";
export const LIMITS = { bytes: 12 * 1024 * 1024, pages: 10, elements: 1500, text: 60_000, rows: 40, responseBytes: 4 * 1024 * 1024, requestBytes: 24_000 } as const;
export type EvidenceElement = {
  id: string;
  page: number;
  text: string;
  source: "docling" | "tesseract";
  bbox?: { l: number; t: number; r: number; b: number; origin: "top-left" | "bottom-left"; unit: "pt" | "px"; pageWidth?: number; pageHeight?: number };
  table?: string;
  row?: number;
  column?: number;
};
export type Evidence = {
  schema: "invoice-evidence-v1";
  contentHash: string;
  engineRevision: string;
  engines: Record<string, string>;
  pages: Array<{ page: number; preferred: "docling" | "tesseract"; warnings: string[] }>;
  elements: EvidenceElement[];
  warnings: string[];
};
export function digest(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_object");
  return value as Record<string, unknown>;
}
function text(value: unknown, max: number): value is string { return typeof value === "string" && value.length <= max; }
function warnings(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 100 && value.every((x) => text(x, 200));
}
export function parseEvidence(value: unknown, contentHash: string, engineRevision: string): Evidence {
  const e = object(value);
  if (e.schema !== "invoice-evidence-v1" || e.contentHash !== contentHash || e.engineRevision !== engineRevision) throw new Error("evidence_identity_mismatch");
  const engines = object(e.engines);
  if (Object.keys(engines).length > 20 || !Object.values(engines).every((x) => text(x, 200))) throw new Error("invalid_engines");
  if (!Array.isArray(e.pages) || !e.pages.length || e.pages.length > LIMITS.pages || !warnings(e.warnings)) throw new Error("invalid_pages");
  const pages = new Set<number>();
  for (const value of e.pages) {
    const p = object(value);
    if (!Number.isInteger(p.page) || Number(p.page) < 1 || Number(p.page) > e.pages.length || pages.has(Number(p.page))
      || !["docling", "tesseract"].includes(String(p.preferred)) || !warnings(p.warnings)) throw new Error("invalid_page");
    pages.add(Number(p.page));
  }
  if (!Array.isArray(e.elements) || e.elements.length > LIMITS.elements) throw new Error("element_limit");
  const ids = new Set<string>(); let length = 0;
  for (const value of e.elements) {
    const s = object(value);
    if (!text(s.id, 150) || !/^[a-zA-Z0-9_:.-]+$/.test(s.id) || ids.has(s.id) || !text(s.text, 4000)
      || !Number.isInteger(s.page) || !pages.has(Number(s.page)) || !["docling", "tesseract"].includes(String(s.source))) throw new Error("invalid_element");
    if (s.table !== undefined && !text(s.table, 150)) throw new Error("invalid_table");
    for (const key of ["row", "column"]) if (s[key] !== undefined && (!Number.isInteger(s[key]) || Number(s[key]) < 0)) throw new Error("invalid_cell");
    if (s.bbox !== undefined) {
      const b = object(s.bbox);
      if (!["l", "t", "r", "b"].every((k) => typeof b[k] === "number" && Number.isFinite(b[k]))
        || !["top-left", "bottom-left"].includes(String(b.origin)) || !["pt", "px"].includes(String(b.unit))
        || ["pageWidth", "pageHeight"].some((k) => b[k] !== undefined && (typeof b[k] !== "number" || !Number.isFinite(b[k]) || Number(b[k]) <= 0))) throw new Error("invalid_bbox");
    }
    length += s.text.length; ids.add(s.id);
  }
  if (length > LIMITS.text) throw new Error("text_limit");
  return e as unknown as Evidence;
}

/** Read streams with an actual byte limit, not merely a trusted Content-Length header. */
export async function boundedJson(response: Response, maxBytes: number, signal: AbortSignal): Promise<unknown> {
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`upstream_${response.status}`);
  }
  if (!response.body) throw new Error("empty_response");
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      const next = await reader.read();
      if (next.done) break;
      size += next.value.length;
      if (size > maxBytes) throw new Error("response_limit");
      chunks.push(next.value);
    }
    signal.throwIfAborted();
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    signal.removeEventListener("abort", cancel);
    await reader.cancel().catch(() => undefined);
  }
}

export type Extract = (content: Buffer, hash: string, engineRevision: string, signal: AbortSignal) => Promise<Evidence>;
export const extractRemote: Extract = async (content, hash, engineRevision, signal) => {
  if (content.length > LIMITS.bytes || !content.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("unsupported_or_oversize_original");
  const url = new URL(process.env.INVOICE_EVIDENCE_URL ?? "");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && process.env.NODE_ENV !== "production";
  if (url.username || url.password || (url.protocol !== "https:" && !(local && url.protocol === "http:"))) throw new Error("evidence_https_required");
  const key = process.env.INVOICE_EVIDENCE_KEY;
  if (!key || key.length < 32) throw new Error("evidence_not_configured");
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(75_000)]);
  const response = await fetch(new URL("/v1/extract", url), {
    method: "POST", redirect: "error", signal: bounded,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/pdf", "X-Content-SHA256": hash },
    body: Uint8Array.from(content),
  });
  return parseEvidence(await boundedJson(response, LIMITS.responseBytes, bounded), hash, engineRevision);
};
