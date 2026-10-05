import { reassessDocument } from "@/lib/imports-v2";
import { authenticatedV2 } from "@/lib/v2/http";

export const runtime = "nodejs";

export async function POST(request: Request, route: { params: Promise<{ id: string }> }) {
  return authenticatedV2(request, async context => {
    const { id } = await route.params;
    return Response.json(await reassessDocument(context, id));
  });
}
