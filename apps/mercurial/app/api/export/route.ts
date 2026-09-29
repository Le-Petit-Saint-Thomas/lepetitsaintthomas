import { logEvent, withRouteLog } from "@/lib/server-log";
import { requireApiSession } from "@/lib/auth-api";
import { buildInventorySnapshotWorkbook, buildInventoryWorkbook, buildMercurialeWorkbook, inventoryQuantitiesFromLedger } from "@/lib/export";
import { readLedger } from "@/lib/store";
import type { InventorySnapshot } from "@/lib/types";

export const runtime = "nodejs";

const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const GET = withRouteLog("inventory.export", async function GET(request: Request): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;

  const ledger = await readLedger(authorization.session.user.id);
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") ?? "inventory";

  if (kind === "mercuriale") {
    return workbookResponse(buildMercurialeWorkbook(ledger, Number(url.searchParams.get("months") ?? 12)), "mercuriale.xlsx");
  }

  const snapshotId = url.searchParams.get("snapshot");
  if (snapshotId !== null) {
    const snapshot = ledger.snapshots.find((candidate) => candidate.id === snapshotId && candidate.closed);
    if (!snapshot) return Response.json({ error: "Instantané introuvable." }, { status: 404 });
    return workbookResponse(buildInventorySnapshotWorkbook(snapshot), snapshotFilename(snapshot));
  }

  const parsed = parseQuantities(url.searchParams.get("quantities"));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const quantities = parsed.quantities ?? inventoryQuantitiesFromLedger(ledger);
  return workbookResponse(buildInventoryWorkbook(ledger, quantities), "inventaire.xlsx");
});

function workbookResponse(workbook: Buffer, filename: string): Response {
  logEvent("inventory.export", { outcome: "success", stage: "export", counts: { bytes: workbook.length } });
  return new Response(new Uint8Array(workbook), {
    headers: {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

function snapshotFilename(snapshot: InventorySnapshot): string {
  const recorded = (snapshot.closedAt ?? snapshot.createdAt).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(recorded) ? `inventaire-${recorded}.xlsx` : "inventaire.xlsx";
}

type ParsedQuantities =
  | { ok: true; quantities: Record<string, number | null> | undefined }
  | { ok: false; error: string };

/**
 * Preserve the counted state sent by the UI: `null` is "not counted" and must
 * stay blank, while `0` is a counted empty stock. Absent payloads fall back to
 * the ledger stock; malformed payloads are rejected instead of becoming 0.
 */
function parseQuantities(raw: string | null): ParsedQuantities {
  if (raw === null || raw.trim() === "") return { ok: true, quantities: undefined };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Quantités d'inventaire illisibles." };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, error: "Quantités d'inventaire invalides." };
  }
  const quantities: Record<string, number | null> = {};
  for (const [productId, quantity] of Object.entries(value)) {
    if (quantity === null) {
      quantities[productId] = null;
      continue;
    }
    if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity < 0) {
      return { ok: false, error: `Quantité comptée invalide pour ${productId}.` };
    }
    quantities[productId] = quantity;
  }
  return { ok: true, quantities };
}
