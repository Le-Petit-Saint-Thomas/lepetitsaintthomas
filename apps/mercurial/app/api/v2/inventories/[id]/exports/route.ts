import { z } from "zod";
import { exportInventory } from "@/lib/inventory-v2";
import { authenticatedV2 } from "@/lib/v2/http";
export const runtime = "nodejs";
export function POST(
  request: Request,
  route: { params: Promise<{ id: string }> },
): Promise<Response> {
  return authenticatedV2(request, async (context) => {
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
