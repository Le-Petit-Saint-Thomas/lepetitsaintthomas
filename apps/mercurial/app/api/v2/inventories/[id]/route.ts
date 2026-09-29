import { inventoryPatchSchema } from "@/lib/contracts";
import { getInventory, patchInventory } from "@/lib/inventory-v2";
import { authenticatedV2, V2HttpError } from "@/lib/v2/http";
export const runtime = "nodejs";
type RouteContext = { params: Promise<{ id: string }> };
export function GET(request: Request, route: RouteContext): Promise<Response> {
  return authenticatedV2(request, async (context) =>
    Response.json(await getInventory(context, (await route.params).id)),
  );
}
export function PATCH(
  request: Request,
  route: RouteContext,
): Promise<Response> {
  return authenticatedV2(request, async (context) => {
    const patch = inventoryPatchSchema.parse(await request.json());
    if (patch.inventoryId !== (await route.params).id)
      throw new V2HttpError(
        400,
        "Les identifiants ne correspondent pas.",
        "invalid_input",
      );
    return Response.json(await patchInventory(context, patch));
  });
}
