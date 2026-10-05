import { after } from "next/server";
import { authenticatedV2, V2HttpError } from "@/lib/v2/http";
import {
  enqueuePdf,
  listDocumentPage,
  listImportIssues,
} from "@/lib/imports-v2";
import { drainImportsBefore, importProcessingMode, importRequestDeadline } from "@/lib/imports-v2/route-budget";
export const runtime = "nodejs";
export const maxDuration = 300;
const UPLOAD_LIMIT = 4 * 1024 * 1024;
export async function GET(request: Request) {
  return authenticatedV2(request, async (context) => {
    const params = new URL(request.url).searchParams;
    const { documents, ...pagination } = await listDocumentPage(context, {
      cursor: params.get("cursor"),
    });
    const importIssues = await listImportIssues(
      context,
      {},
      { cursor: params.get("issueCursor") },
    );
    return Response.json(
      { documents, pagination, importIssues },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}
export async function POST(request: Request) {
  const deadline = importRequestDeadline(maxDuration);
  return authenticatedV2(request, async (context) => {
    const processing = importProcessingMode(request);
    const maxBody = UPLOAD_LIMIT + 64 * 1024;
    const tooLarge = () =>
      new V2HttpError(413, "Le PDF doit faire moins de 4 Mo.", "pdf_too_large");
    if (Number(request.headers.get("content-length") ?? 0) > maxBody)
      throw tooLarge();
    if (!request.body)
      throw new V2HttpError(400, "Un fichier PDF est requis.", "invalid_pdf");
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBody) {
          await reader.cancel();
          throw tooLarge();
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    let form: FormData;
    try {
      form = await new Response(Buffer.concat(chunks), {
        headers: { "content-type": request.headers.get("content-type") ?? "" },
      }).formData();
    } catch {
      throw new V2HttpError(400, "Un fichier PDF est requis.", "invalid_pdf");
    }
    const files = form.getAll("files");
    if (files.length !== 1 || !(files[0] instanceof File))
      throw new V2HttpError(
        400,
        "Sélectionnez un seul fichier PDF.",
        "invalid_pdf",
      );
    const file = files[0];
    if (file.size > UPLOAD_LIMIT) throw tooLarge();
    const receipt = await enqueuePdf({
      context,
      bytes: new Uint8Array(await file.arrayBuffer()),
      filename: file.name,
      origin: { kind: "upload", externalId: null, connectionId: null },
    });
    if (processing === "auto")
      after(() => drainImportsBefore(context, deadline, { documentIds: [receipt.documentId] }));
    return Response.json(receipt, { status: 202 });
  });
}
