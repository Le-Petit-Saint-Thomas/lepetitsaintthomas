import { inventoryPatchSchema } from "@/lib/contracts";
import { getInventory, patchInventory } from "@/lib/inventory";
import { authenticatedMercurial, MercurialHttpError } from "@/lib/mercurial/http";
export const runtime = "nodejs";
type RouteContext = { params: Promise<{ id: string }> };
export function GET(request: Request, route: RouteContext): Promise<Response> {
  return authenticatedMercurial(request, async (context) =>
    Response.json(await getInventory(context, (await route.params).id)),
  );
}
export function PATCH(
  request: Request,
  route: RouteContext,
): Promise<Response> {
  return authenticatedMercurial(request, async (context) => {
    const patch = inventoryPatchSchema.parse(await request.json());
    if (patch.inventoryId !== (await route.params).id)
      throw new MercurialHttpError(
        400,
        "Les identifiants ne correspondent pas.",
        "invalid_input",
      );
    return Response.json(await patchInventory(context, patch));
  });
}
