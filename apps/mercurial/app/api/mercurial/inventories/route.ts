import { z } from "zod";
import { businessDateSchema } from "@/lib/contracts";
import { createInventory, listInventories } from "@/lib/inventory";
import { authenticatedMercurial } from "@/lib/mercurial/http";
export const runtime = "nodejs";
export function GET(request: Request): Promise<Response> {
  return authenticatedMercurial(request, async (context) =>
    Response.json({ inventories: await listInventories(context) }),
  );
}
export function POST(request: Request): Promise<Response> {
  return authenticatedMercurial(request, async (context) => {
    const { date } = z
      .strictObject({ date: businessDateSchema })
      .parse(await request.json());
    return Response.json(await createInventory(context, date), { status: 201 });
  });
}
