import { after } from "next/server";
import { authenticatedMercurial } from "@/lib/mercurial/http";
import { retryDocument } from "@/lib/imports";
import { drainImportsBefore, importProcessingMode, importRequestDeadline } from "@/lib/imports/route-budget";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(
  request: Request,
  route: { params: Promise<{ id: string }> },
) {
  const deadline = importRequestDeadline(maxDuration);
  return authenticatedMercurial(request, async (context) => {
    const processing = importProcessingMode(request);
    const { id } = await route.params;
    const receipt = await retryDocument(context, id);
    if (processing === "auto")
      after(() => drainImportsBefore(context, deadline, { documentIds: [receipt.documentId] }));
    return Response.json(receipt, { status: 202 });
  });
}
