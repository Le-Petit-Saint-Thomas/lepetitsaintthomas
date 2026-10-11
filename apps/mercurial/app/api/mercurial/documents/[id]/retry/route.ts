import { authenticatedMercurial } from "@/lib/mercurial/http";
import { retryDocument } from "@/lib/imports";
import { importProcessingMode } from "@/lib/imports/route-budget";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(
  request: Request,
  route: { params: Promise<{ id: string }> },
) {
  return authenticatedMercurial(request, async (context) => {
    importProcessingMode(request);
    const { id } = await route.params;
    const receipt = await retryDocument(context, id);
    return Response.json(receipt, { status: 202 });
  });
}
