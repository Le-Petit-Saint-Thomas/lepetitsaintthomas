import { withRouteLog } from "@/lib/server-log";
import { authenticatedMercurial } from "@/lib/mercurial/http";
import { listCodexMailboxes } from '@/lib/codex/public';
import {
  listMercurialGmailConnections,
  synchronizeMailboxMercurial,
} from "@/lib/imports/gmail";
export const runtime = "nodejs";
export const maxDuration = 300;
export const POST = withRouteLog(
  "gmail.sync",
  async function POST(
    request: Request,
    route: { params: Promise<{ id: string }> },
  ) {
    return authenticatedMercurial(request, async (context) => {
      const { id } = await route.params;
      const managed = await listCodexMailboxes(context);
      const source = managed.find(connection => connection.id === id);
      if (source) return Response.json({ summary: { state: 'deferred', processed: 0, pendingMessages: source.progress.totalMessages-source.progress.processedMessages, suspended: source.status === 'reauth_required' }, connections: [...await listMercurialGmailConnections(context),...managed] }, { status: 202 });
      const summary = await synchronizeMailboxMercurial(id, context.userId, {
        resumeSuspended: true,
      });
      return Response.json(
        { summary, connections: [...await listMercurialGmailConnections(context),...managed] },
        { status: summary.state === "busy" ? 409 : 200 },
      );
    });
  },
);
