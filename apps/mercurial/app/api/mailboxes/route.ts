import { withRouteLog } from "@/lib/server-log";
import { authenticatedMercurial } from "@/lib/mercurial/http";
import { listMercurialGmailConnections } from "@/lib/imports/gmail";
import { listCodexMailboxes } from '@/lib/codex/public';
export const runtime = "nodejs";
export const GET = withRouteLog(
  "gmail.list",
  async function GET(request: Request) {
    return authenticatedMercurial(request, async (context) =>
      Response.json({ connections: [...await listMercurialGmailConnections(context), ...await listCodexMailboxes(context)] }),
    );
  },
);
