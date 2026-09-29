import { after } from "next/server";
import { authenticatedV2 } from "@/lib/v2/http";
import { drainImports, retryDocument } from "@/lib/imports-v2";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(
  request: Request,
  route: { params: Promise<{ id: string }> },
) {
  return authenticatedV2(request, async (context) => {
    const { id } = await route.params;
    const receipt = await retryDocument(context, id);
    after(() => drainImports(context).then(() => undefined));
    return Response.json(receipt, { status: 202 });
  });
}
