import { z } from "zod";
import { businessDateSchema } from "@/lib/contracts";
import { getMercurialeHistory } from "@/lib/inventory";
import { authenticatedMercurial } from "@/lib/mercurial/http";
export const runtime = "nodejs";
export function GET(request: Request): Promise<Response> {
  return authenticatedMercurial(request, async (context) => {
    const params = new URL(request.url).searchParams;
    const variantKey = z
      .string()
      .min(1)
      .max(200)
      .parse(params.get("variantKey"));
    const date = params.has("date")
      ? businessDateSchema.parse(params.get("date"))
      : undefined;
    return Response.json({
      rows: await getMercurialeHistory(context, variantKey, date),
    });
  });
}
