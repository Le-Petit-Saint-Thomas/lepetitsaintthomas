import { requireApiSession } from "@/lib/auth-api";
import { retryDocumentFromOriginal } from "@/lib/importer/service";
import { publicLedger } from "@/lib/public-ledger";
import { readLedger } from "@/lib/store";
import { logEvent, logRef, observe, setLogContext, withRouteLog } from "@/lib/server-log";

export const runtime = "nodejs";
export const maxDuration = 300;

export const POST = withRouteLog("pdf.retry", async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;

  const { id } = await context.params;
  setLogContext({ documentRef: logRef(id) });
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(240_000)]);
    const result = await observe("pdf.retry", { stage: "extraction" },
      () => retryDocumentFromOriginal(id, authorization.session.user.id, { signal }),
      (result) => ({
        outcome: result.status !== "retried" ? "skipped" : result.document?.status === "failed" ? "failed" : result.document?.status === "review" ? "review" : "success",
        counts: { lines: result.document?.lineIds?.length ?? 0 },
      }));
    if (result.status === "not_found") {
      return Response.json({ error: "Document introuvable." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    if (result.status === "not_retryable") {
      return Response.json(
        { error: "La relance est réservée aux documents en échec ou à vérifier." },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }
    let ledger;
    try {
      ledger = await readLedger(authorization.session.user.id);
    } catch (error) {
      logEvent("pdf.retry", { outcome: "failed", stage: "storage", error });
      throw error;
    }
    return Response.json(publicLedger(ledger), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(
      { error: "Relance impossible." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
});
