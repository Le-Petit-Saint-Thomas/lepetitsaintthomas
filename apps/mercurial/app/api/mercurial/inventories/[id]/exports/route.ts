import { z } from "zod";
import { exportInventory } from "@/lib/inventory";
import { authenticatedMercurial } from "@/lib/mercurial/http";
export const runtime = "nodejs";
export function POST(
  request: Request,
  route: { params: Promise<{ id: string }> },
): Promise<Response> {
  return authenticatedMercurial(request, async (context) => {
    const { revision } = z
      .strictObject({
        revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
      })
      .parse(await request.json());
    return Response.json(
      await exportInventory(context, (await route.params).id, revision),
      { status: 201 },
    );
  });
}
