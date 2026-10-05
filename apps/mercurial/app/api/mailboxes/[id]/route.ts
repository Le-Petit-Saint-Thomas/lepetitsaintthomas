import { logEvent, logRef, setLogContext, withRouteLog } from "@/lib/server-log";
import { requireApiSession } from "@/lib/auth-api";
import { disconnectGmailConnection, listGmailConnections } from "@/lib/gmail/service";

export const runtime = "nodejs";

export const DELETE = withRouteLog("gmail.disconnect", async function DELETE(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;
  const { id } = await context.params;
  setLogContext({ connectionRef: logRef(id) });
  const removed = await disconnectGmailConnection(authorization.session.user.id, id);
  logEvent("gmail.disconnect", { outcome: removed ? "success" : "denied", stage: "connection", reason: removed ? undefined : "not_found" });
  if (!removed) return Response.json({ error: "Connexion Gmail introuvable." }, { status: 404 });
  return Response.json({ connections: await listGmailConnections(authorization.session.user.id) }, { headers: { "Cache-Control": "no-store" } });
});
