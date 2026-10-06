import { InventoryController } from "./inventory-controller";

export class ExportIncomplete extends Error {
  constructor(public readonly lineIds: string[], message = "Des lignes sont à compléter.") { super(message); }
}

export async function exportInventory(controller: InventoryController, fetcher: (url: string, init?: RequestInit) => Promise<Response>): Promise<string> {
  await controller.settled();
  if (!controller.canExport) throw new Error("Les modifications doivent être enregistrées avant l’export.");
  const exported = controller.draft;
  const attempt = controller.beginExportAttempt();
  const response = await fetcher(`/api/mercurial/inventories/${encodeURIComponent(exported.id)}/exports`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision: controller.revision }),
  });
  const payload = await response.json().catch(() => ({})) as { id?: string; error?: string; lineIds?: string[] };
  if (response.status === 422) {
    controller.setExportBlockedLines(payload.lineIds ?? [], exported, attempt);
    throw new ExportIncomplete(payload.lineIds ?? [], payload.error);
  }
  if (!response.ok || !payload.id) throw new Error(payload.error ?? "Export impossible.");
  controller.setExportBlockedLines([], exported, attempt);
  return payload.id;
}
