import { withRouteLog } from "@/lib/server-log";
import { authenticatedV2 } from "@/lib/v2/http";
import { listV2GmailConnections } from "@/lib/imports-v2/gmail";
export const runtime = "nodejs";
export const GET = withRouteLog(
  "gmail.list",
  async function GET(request: Request) {
    return authenticatedV2(request, async (context) =>
      Response.json({ connections: await listV2GmailConnections(context) }),
    );
  },
);
