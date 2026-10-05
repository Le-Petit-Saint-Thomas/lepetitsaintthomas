import { getExportSnapshot } from "@/lib/inventory-v2";
import { buildInventoryWorkbook } from "@/lib/inventory-v2/workbook";
import { authenticatedV2 } from "@/lib/v2/http";
export const runtime = "nodejs";
export function GET(
  request: Request,
  route: { params: Promise<{ id: string }> },
): Promise<Response> {
  return authenticatedV2(request, async (context) => {
    const snapshot = await getExportSnapshot(context, (await route.params).id);
    const bytes = buildInventoryWorkbook(snapshot);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="inventaire-${snapshot.date}-r${snapshot.revision}.xlsx"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
