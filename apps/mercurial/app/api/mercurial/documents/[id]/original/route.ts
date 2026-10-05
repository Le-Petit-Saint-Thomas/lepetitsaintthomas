import { authenticatedMercurial } from "@/lib/mercurial/http";
import { readOriginal } from "@/lib/imports";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  route: { params: Promise<{ id: string }> },
) {
  return authenticatedMercurial(request, async (context) => {
    const { id } = await route.params;
    const original = await readOriginal(context, id);
    return new Response(Buffer.from(original.bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="document.pdf"; filename*=UTF-8''${encodeURIComponent(original.filename)}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
