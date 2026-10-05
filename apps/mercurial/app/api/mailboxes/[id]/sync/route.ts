import { withRouteLog } from "@/lib/server-log";
import { authenticatedMercurial } from "@/lib/mercurial/http";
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
      const summary = await synchronizeMailboxMercurial(id, context.userId, {
        resumeSuspended: true,
      });
      return Response.json(
        { summary, connections: await listMercurialGmailConnections(context) },
        { status: summary.state === "busy" ? 409 : 200 },
      );
    });
  },
);
