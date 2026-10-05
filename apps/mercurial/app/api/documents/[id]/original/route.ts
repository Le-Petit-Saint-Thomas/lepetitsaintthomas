import { logEvent, logRef, setLogContext, withRouteLog } from "@/lib/server-log";
import { requireApiSession } from "@/lib/auth-api";
import { readPrivateOriginal } from "@/lib/private-storage";
import { readLedger } from "@/lib/store";

export const runtime = "nodejs";

export const GET = withRouteLog("document.original", async function GET(_request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;

  const { id } = await context.params;
  const ledger = await readLedger(authorization.session.user.id);
  const document = ledger.documents.find((candidate) => candidate.id === id);
  if (!document) {
    logEvent("authorization.denied", { outcome: "denied", stage: "authorization", reason: "not_found", status: 404 });
    return Response.json({ error: "Document introuvable." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  setLogContext({ documentRef: logRef(document.id) });
  try {
    const data = await readPrivateOriginal(document.storagePath);
    logEvent("document.original", { outcome: "success", stage: "storage", counts: { bytes: data.length } });
    return new Response(Uint8Array.from(data), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "no-store",
        "Content-Disposition": `attachment; filename="document-${document.id}.pdf"`,
      },
    });
  } catch (error) {
    logEvent("document.original", { outcome: "failed", stage: "storage", error });
    return Response.json({ error: "Original indisponible." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
});
