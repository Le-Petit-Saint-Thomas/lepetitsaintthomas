import { reassessDocument } from "@/lib/imports";
import { authenticatedMercurial } from "@/lib/mercurial/http";

export const runtime = "nodejs";

export async function POST(request: Request, route: { params: Promise<{ id: string }> }) {
  return authenticatedMercurial(request, async context => {
    const { id } = await route.params;
    return Response.json(await reassessDocument(context, id));
  });
}
