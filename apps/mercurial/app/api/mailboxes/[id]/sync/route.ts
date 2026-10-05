import { withRouteLog } from "@/lib/server-log";
import { authenticatedV2 } from "@/lib/v2/http";
import {
  listV2GmailConnections,
  synchronizeMailboxV2,
} from "@/lib/imports-v2/gmail";
export const runtime = "nodejs";
export const maxDuration = 300;
export const POST = withRouteLog(
  "gmail.sync",
  async function POST(
    request: Request,
    route: { params: Promise<{ id: string }> },
  ) {
    return authenticatedV2(request, async (context) => {
      const { id } = await route.params;
      const summary = await synchronizeMailboxV2(id, context.userId, {
        resumeSuspended: true,
      });
      return Response.json(
        { summary, connections: await listV2GmailConnections(context) },
        { status: summary.state === "busy" ? 409 : 200 },
      );
    });
  },
);
