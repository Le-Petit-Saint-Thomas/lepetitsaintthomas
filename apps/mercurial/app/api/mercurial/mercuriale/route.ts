import { businessDateSchema } from "@/lib/contracts";
import { getMercuriale } from "@/lib/inventory";
import { authenticatedMercurial } from "@/lib/mercurial/http";
export const runtime = "nodejs";
export function GET(request: Request): Promise<Response> {
  return authenticatedMercurial(request, async (context) => {
    const date = businessDateSchema.parse(
      new URL(request.url).searchParams.get("date"),
    );
    return Response.json({ rows: await getMercuriale(context, date) });
  });
}
