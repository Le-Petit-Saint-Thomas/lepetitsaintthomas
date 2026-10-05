import { after } from "next/server";
import { authenticatedV2 } from "@/lib/v2/http";
import { retryDocument } from "@/lib/imports-v2";
import { drainImportsBefore, importProcessingMode, importRequestDeadline } from "@/lib/imports-v2/route-budget";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(
  request: Request,
  route: { params: Promise<{ id: string }> },
) {
  const deadline = importRequestDeadline(maxDuration);
  return authenticatedV2(request, async (context) => {
    const processing = importProcessingMode(request);
    const { id } = await route.params;
    const receipt = await retryDocument(context, id);
    if (processing === "auto")
      after(() => drainImportsBefore(context, deadline, { documentIds: [receipt.documentId] }));
    return Response.json(receipt, { status: 202 });
  });
}
