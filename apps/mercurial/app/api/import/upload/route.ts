import { requireApiSession } from "@/lib/auth-api";
import { importPdf } from "@/lib/importer/service";
import { MAX_UPLOAD_BYTES, type PdfUploadResult } from "@/lib/upload-contract";
import { logEvent, observe, requestId, withRouteLog } from "@/lib/server-log";

export const runtime = "nodejs";
export const maxDuration = 300;
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;

export const POST = withRouteLog("pdf.upload", async function POST(request: Request): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    logEvent("authorization.denied", { outcome: "denied", reason: "forbidden", status: 403 });
    return Response.json({ error: "Origine non autorisée." }, { status: 403 });
  }
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data;")) return Response.json({ error: "Un formulaire PDF est requis." }, { status: 415 });
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) return tooLarge();
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(240_000)]);
  let form: FormData;
  try {
    // Count streamed bytes too: Content-Length alone is not a memory bound.
    const reader = request.body?.getReader();
    if (!reader) return Response.json({ error: "Aucun PDF reçu." }, { status: 400 });
    const chunks: Uint8Array[] = [];
    let size = 0;
    const bodySignal = AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
    const cancel = () => { void reader.cancel().catch(() => undefined); };
    bodySignal.addEventListener("abort", cancel, { once: true });
    try {
      while (true) {
        bodySignal.throwIfAborted();
        const next = await reader.read();
        if (next.done) break;
        size += next.value.length;
        if (size > MAX_REQUEST_BYTES) return tooLarge();
        chunks.push(next.value);
      }
      bodySignal.throwIfAborted();
    } finally {
      bodySignal.removeEventListener("abort", cancel);
      await reader.cancel().catch(() => undefined);
    }
    form = await new Response(Buffer.concat(chunks), { headers: { "Content-Type": type } }).formData();
  } catch (error) {
    logEvent("pdf.upload", { outcome: "failed", reason: "invalid_input", error });
    return Response.json({ error: "Envoi interrompu ou formulaire illisible. Sélectionnez à nouveau le PDF.", requestId: requestId() }, { status: 400 });
  }
  const files = form.getAll("files");
  if (files.length !== 1 || !(files[0] instanceof File)) return Response.json({ error: "Envoyez un seul PDF à la fois." }, { status: 400 });
  const file = files[0];
  if (file.size > MAX_UPLOAD_BYTES) return tooLarge();
  const content = Buffer.from(await file.arrayBuffer());
  if (!file.name.toLowerCase().endsWith(".pdf") || !content.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    logEvent("pdf.upload", { outcome: "denied", reason: "invalid_input" });
    return Response.json({ error: "Le fichier doit être un PDF valide." }, { status: 400 });
  }
  const result = await observe("pdf.upload", { counts: { files: 1, bytes: file.size } }, () =>
    importPdf({ content, filename: file.name, source: "upload", userId: authorization.session.user.id, signal }),
    (result) => ({ outcome: result.error ? "failed" : result.status === "duplicate" ? "duplicate" : result.document?.status === "confirmed" ? "success" : "review" }));
  // Never return the internal document (storage locator, source or extracted text).
  const summary: PdfUploadResult = {
    status: result.error ? "failed" : result.status,
    documentId: result.document?.id,
    needsReview: result.document?.status === "review" || result.document?.status === "failed",
    error: result.error ? "L’original est conservé. Le motif de l’échec figure dans Factures." : undefined,
  };
  return Response.json({ results: [summary], requestId: requestId() });
});

function tooLarge(): Response {
  logEvent("pdf.upload", { outcome: "denied", reason: "too_large", status: 413 });
  return Response.json({ error: "PDF trop volumineux : 4 Mo maximum par fichier." }, { status: 413 });
}
