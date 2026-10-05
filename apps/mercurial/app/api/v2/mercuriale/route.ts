import { businessDateSchema } from "@/lib/contracts";
import { getMercuriale } from "@/lib/inventory-v2";
import { authenticatedV2 } from "@/lib/v2/http";
export const runtime = "nodejs";
export function GET(request: Request): Promise<Response> {
  return authenticatedV2(request, async (context) => {
    const date = businessDateSchema.parse(
      new URL(request.url).searchParams.get("date"),
    );
    return Response.json({ rows: await getMercuriale(context, date) });
  });
}
