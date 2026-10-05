import { createHash } from "node:crypto";
import { readPdf, renderPdfPage } from "@/lib/extraction/pdf";
import { ExtractionError } from "@/lib/extraction/errors";
import { buildNativePartyCatalog } from "@/lib/extraction/native-party-catalog";
import { syntheticInvoice, syntheticPdf } from "@/lib/testing/synthetic-pdf";
import { hasVisibleInk } from "@/lib/testing/rendered-text";
import { authenticatedMercurial } from "@/lib/mercurial/http";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Explicit production qualification only; no caller-supplied PDF or model request. */
export async function POST(request: Request): Promise<Response> {
  if (process.env.NODE_ENV !== "production" || process.env.MERCURIAL_VERIFY_RUNTIME !== "1") {
    return Response.json({ error: "Introuvable." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  return authenticatedMercurial(request, async () => {
    let pages;
    let textRendered = false;
    let nativeLayoutVerified = false;
    try {
      pages = await readPdf(syntheticPdf([], true));
      const nativeBytes = syntheticInvoice();
      const nativePages = await readPdf(nativeBytes);
      const catalog = nativePages.length === 1
        ? buildNativePartyCatalog(nativePages[0]!, createHash("sha256").update(nativeBytes).digest("hex")) : null;
      nativeLayoutVerified = !!catalog?.regions.some(region => region.positiveGeometry)
        && catalog.nativeText.includes("Facture: TEST-001");
      textRendered = await hasVisibleInk(await renderPdfPage(nativeBytes, 1));
    }
    catch (error) {
      if (!(error instanceof ExtractionError)) throw error;
      const stage = ["dependency_resolution", "worker_bootstrap", "worker_spawn", "worker_output", "worker_exit", "import_unpdf", "import_canvas", "import_pdfjs", "setup_pdfjs"].includes(error.stage ?? "") ? error.stage : undefined;
      return Response.json({ error: "Le rendu de qualification a échoué.", code: `pdf_${error.code}`, ...(stage ? { stage } : {}), platform: process.platform, architecture: process.arch }, { status: 500 });
    }
    const image = pages[0]?.image;
    const rendered = pages.length === 1 && !!image?.startsWith("data:image/png;base64,") &&
      Buffer.from(image.split(",")[1]!, "base64").subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
    if (!rendered || !textRendered || !nativeLayoutVerified) return Response.json({ error: "Le rendu de qualification a échoué." }, { status: 500 });
    return Response.json({ pageCount: pages.length, scanRendered: true, textRendered: true, nativeLayoutVerified: true, runtime: process.versions.node });
  });
}
