import { logEvent, logRef, setLogContext, withRouteLog } from "@/lib/server-log";
import { authenticatedMercurial, MercurialHttpError } from "@/lib/mercurial/http";
import { disconnectGmailConnection } from "@/lib/gmail/connections";
import { listMercurialGmailConnections } from "@/lib/imports/gmail";

export const runtime = "nodejs";

export const DELETE = withRouteLog("gmail.disconnect", async function DELETE(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return authenticatedMercurial(request, async owner => {
    const { id } = await context.params;
    setLogContext({ connectionRef: logRef(id) });
    const removed = await disconnectGmailConnection(owner, id);
    logEvent("gmail.disconnect", { outcome: removed ? "success" : "denied", stage: "connection", reason: removed ? undefined : "not_found" });
    if (!removed) throw new MercurialHttpError(404, "Connexion Gmail introuvable.", "not_found");
    return Response.json({ connections: await listMercurialGmailConnections(owner) });
  });
});
