import { getExportSnapshot } from "@/lib/inventory";
import { buildInventoryWorkbook } from "@/lib/inventory/workbook";
import { authenticatedMercurial } from "@/lib/mercurial/http";
export const runtime = "nodejs";
export function GET(
  request: Request,
  route: { params: Promise<{ id: string }> },
): Promise<Response> {
  return authenticatedMercurial(request, async (context) => {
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
