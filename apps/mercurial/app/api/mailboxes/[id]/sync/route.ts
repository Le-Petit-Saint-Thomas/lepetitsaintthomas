import { withRouteLog } from "@/lib/server-log";
import { authenticatedMercurial, MercurialHttpError } from "@/lib/mercurial/http";
import { listCodexMailboxes } from '@/lib/codex/public';
import { listMercurialGmailConnections } from "@/lib/imports/gmail";
export const runtime = "nodejs";
export const POST = withRouteLog(
  "gmail.sync",
  async function POST(
    request: Request,
    route: { params: Promise<{ id: string }> },
  ) {
    return authenticatedMercurial(request, async (context) => {
      const { id } = await route.params;
      const managed = await listCodexMailboxes(context);
      const connections = await listMercurialGmailConnections(context);
      const source = managed.find(connection => connection.id === id);
      if (source) return Response.json({ summary: { state: 'deferred', processed: 0, pendingMessages: source.progress.totalMessages-source.progress.processedMessages, suspended: source.status === 'reauth_required' }, connections: [...connections,...managed] }, { status: 202 });
      if (!connections.some(connection => connection.id === id)) throw new MercurialHttpError(404, 'Connexion Gmail introuvable.', 'not_found');
      throw new MercurialHttpError(409, 'La synchronisation est gérée par le traitement quotidien.', 'schedule_managed');
    });
  },
);
