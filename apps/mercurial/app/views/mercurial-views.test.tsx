import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import type { Inventory, MercurialeRow } from "@/lib/contracts";
import { InventoryController } from "@/lib/ui/inventory-controller";
import { ExportIncomplete, exportInventory } from "@/lib/ui/export-inventory";
import { InventoryMercurialView, filterInventoryLines, lineReasons } from "./inventory-view";
import { MercurialeMercurialView } from "./mercuriale-mercurial-view";
import { DocumentsMercurialView } from "./documents-mercurial-view";

const inventory: Inventory = {
  id: "i1", date: "2026-09-28", revision: 0, incompleteCount: 1,
  createdAt: "2026-09-28T00:00:00Z", updatedAt: "2026-09-28T00:00:00Z",
  lines: [
    { id: "a", sourceLineId: "sa", variantKey: "va", supplierName: "Maison", supplierReference: "REF", description: "Thé", unit: "kg", unitPrice: "0.12345678", quantity: null, position: 0 },
    { id: "b", sourceLineId: null, variantKey: null, supplierName: null, supplierReference: null, description: "Farine", unit: "kg", unitPrice: null, quantity: "0", position: 1 },
    { id: "c", sourceLineId: null, variantKey: null, supplierName: null, supplierReference: null, description: "Sel", unit: "kg", unitPrice: null, quantity: "1", position: 2 },
  ],
};
const row: MercurialeRow = {
  id: "m1", variantKey: "va", supplierKey: "maison", supplierName: "Maison", supplierReference: "REF", description: "Thé", unit: "kg", unitPrice: "0.12345678", invoiceDate: "2026-09-20", invoiceId: "f1", documentId: "d1", lineId: "sa", position: 1, status: "ready", reasons: [],
};

describe("Mercurial views", () => {
  test("completion count and highlights follow unresolved export blockers after saved corrections", async () => {
    let saved = inventory;
    const controller = new InventoryController(inventory, async (patch) => {
      if (patch.operation !== "update") throw new Error("Unexpected operation");
      saved = { ...saved, revision: saved.revision + 1, lines: saved.lines.map((line) => line.id === patch.lineId ? { ...line, ...patch.changes } : line) };
      return new Response(JSON.stringify(saved));
    });
    await expect(exportInventory(controller, async () => new Response(JSON.stringify({ lineIds: ["a", "b", "c"] }), { status: 422 }))).rejects.toBeInstanceOf(ExportIncomplete);
    const render = () => renderToStaticMarkup(createElement(InventoryMercurialView, {
      controller, inventories: [inventory], mercurialeRows: [], onCreate: async () => undefined,
      onSelect: async () => undefined, onExport: async () => undefined, onReapply: async () => undefined,
    }));
    expect(render()).toMatch(/À compléter \(3\)/);

    controller.update("a", { quantity: "1" });
    controller.update("b", { quantity: "1", unitPrice: "0.5" });
    controller.update("c", { unitPrice: "0.5" });
    await controller.settled();
    const html = render();
    expect(html).toMatch(/À compléter \(0\)/);
    expect(html).not.toContain("mercurial-blocked");
    expect(html).not.toContain("À compléter avant export");
    expect(filterInventoryLines(controller.draft.lines, "complete", controller.blockedLineIds)).toEqual([]);
  });

  test("completion filter keeps a server-blocked line visible even when local checks pass", () => {
    expect(filterInventoryLines(inventory.lines, "complete", ["b"]).map((line) => line.id)).toEqual(["a", "b", "c"]);
    expect(lineReasons(inventory.lines[1]!)).toEqual([]);
    expect(lineReasons(inventory.lines[2]!)).toEqual(["Prix manquant"]);
  });
  test("inventory shows blank count separately from counted zero and direct completion reason", () => {
    const controller = new InventoryController(inventory, async () => new Response());
    const html = renderToStaticMarkup(createElement(InventoryMercurialView, {
      controller, inventories: [inventory], mercurialeRows: [row], onCreate: async () => undefined,
      onSelect: async () => undefined, onExport: async () => undefined, onReapply: async () => undefined,
    }));
    expect(html).toContain("À compter");
    expect(html).toContain("À compléter");
    expect(html).toContain("Quantité non comptée");
    expect(html).toContain("Prix manquant");
    expect(html).toContain('value="0"');
    expect(html).toMatch(/aria-label="Prix HT de Farine"[^>]*><\/td><td class="mercurial-value">0,00/);
    expect(html).toContain("Exporter");
  });

  test("inventory total sums values rounded per line", () => {
    const controller = new InventoryController({ ...inventory, lines: ["a", "b"].map((id, position) => ({ ...inventory.lines[0]!, id, position, quantity: "1", unitPrice: "0.005" })) }, async () => new Response());
    const html = renderToStaticMarkup(createElement(InventoryMercurialView, { controller, inventories: [inventory], mercurialeRows: [], onCreate: async () => undefined, onSelect: async () => undefined, onExport: async () => undefined, onReapply: async () => undefined }));
    expect(html).toMatch(/Total stock HT<\/th><td class="mercurial-value">0,02/);
  });

  test("pending additions cannot be edited and uncommitted decimal text blocks export", () => {
    const controller = new InventoryController(inventory, async () => new Promise<Response>(() => undefined));
    controller.addManual({ description: "Sucre", supplierName: null, supplierReference: null, unit: "kg", quantity: null, unitPrice: "1.00000000" });
    controller.setCellDraft("a:quantity", "1,123456789");
    const html = renderToStaticMarkup(createElement(InventoryMercurialView, { controller, inventories: [inventory], mercurialeRows: [], onCreate: async () => undefined, onSelect: async () => undefined, onExport: async () => undefined, onReapply: async () => undefined }));
    expect(html).toContain("Saisie en cours : validez ou corrigez");
    expect(html).toMatch(/<button class="button primary" type="button">Exporter/);
    expect(html).toContain('value="1,123456789"');
    expect(html).toContain('id="a:quantity"');
    expect(html).toMatch(/aria-label="Quantité de Sucre"[^>]*disabled=""/);
  });

  test("mercuriale exposes the source and readonly price history without edit fields", () => {
    const html = renderToStaticMarkup(createElement(MercurialeMercurialView, {
      rows: [row], date: "2026-09-28", onDateChange: () => undefined,
      loadHistory: async () => [row],
    }));
    expect(html).toContain("Rechercher");
    expect(html).toContain("Fournisseur");
    expect(html).toContain("Unité");
    expect(html).toContain("/api/mercurial/documents/d1/original");
    expect(html).toContain("Historique");
    expect(html).not.toContain("Modifier le prix");
  });

  test("mercuriale explains missing quantity or packaging without exposing reason codes", () => {
    const html = renderToStaticMarkup(createElement(MercurialeMercurialView, {
      rows: [{ ...row, id: "missing", unitPrice: null, reasons: ["base_quantity_unestablished", "unknown_pack", "future_internal_code"] }],
      date: "2026-09-28", onDateChange: () => undefined, loadHistory: async () => [],
    }));
    expect(html).toContain("Quantité ou conditionnement à préciser");
    expect(html).toContain("Conditionnement à préciser");
    expect(html).toContain("Prix à vérifier");
    expect(html).not.toContain("base_quantity_unestablished");
    expect(html).not.toContain("unknown_pack");
    expect(html).not.toContain("future_internal_code");
  });

  test("documents surface task progress, retry and private original", () => {
    const html = renderToStaticMarkup(createElement(DocumentsMercurialView, {
      documents: [{ id: "d1", filename: "facture.pdf", status: "failed", issues: ["Prix illisible"], createdAt: "2026-09-28T00:00:00Z", task: { status: "failed", attempts: 2, lastErrorCode: "extraction_failed" }, invoices: [] }],
      onUpload: async () => undefined, onRetry: async () => undefined,
    }));
    expect(html).toContain("facture.pdf");
    expect(html).toContain("Prix illisible");
    expect(html).toContain("Réessayer");
    expect(html).toContain("/api/mercurial/documents/d1/original");
  });

  test("documents show failures that have no PDF document", () => {
    const html = renderToStaticMarkup(createElement(DocumentsMercurialView, {
      documents: [], importIssues: { total: 2, items: [{ kind: "gmail", sourceId: "message-1", code: "attachment_missing" }, { kind: "archive", sourceId: "archive-1", code: "message_invalid", offset: 42 }] },
      onUpload: async () => undefined, onRetry: async () => undefined,
    }));
    expect(html).toContain("2 éléments à vérifier");
    expect(html).toContain("Pièce jointe manquante");
    expect(html).toContain("Message d’archive illisible");
  });

  test("documents expose honest current ranges and independent navigation", () => {
    const html = renderToStaticMarkup(createElement(DocumentsMercurialView, {
      documents: [{ id:"old", filename:"older.pdf", status:"failed", issues:[], createdAt:"2026-01-01T00:00:00Z",task:null,invoices:[] }],
      pagination: {total:1371,start:1001,nextCursor:"next"},
      documentNavigation: {canPrevious:true,onPrevious:()=>undefined,onNext:()=>undefined,onFirst:()=>undefined},
      importIssues: {total:123,start:51,nextCursor:"more",items:[{kind:"archive",sourceId:"archive",code:"attachment_missing"}]},
      issueNavigation: {canPrevious:true,onPrevious:()=>undefined,onNext:()=>undefined,onFirst:()=>undefined},
      onUpload: async () => undefined, onRetry: async () => undefined,
    }));
    expect(html).toContain("Documents 1001–1001 sur 1371");
    expect(html).toContain("Éléments à vérifier 51–51 sur 123");
    expect(html).toContain('aria-label="Pages des documents"');
    expect(html).toContain('aria-label="Pages des éléments à vérifier"');
    expect(html).toContain("Précédente");expect(html).toContain("Suivante");
  });
  test("empty continuation is distinguished from an empty establishment", () => {
    const html = renderToStaticMarkup(createElement(DocumentsMercurialView, {
      documents: [], pagination:{total:2,start:0,nextCursor:null}, importIssues:{total:2,start:0,nextCursor:null,items:[]},
      onUpload: async () => undefined, onRetry: async () => undefined,
    }));
    expect(html).toContain("Aucun document sur cette page.");
    expect(html).toContain("Aucun élément sur cette page.");
    expect(html).not.toContain("Aucun document pour le moment.");
    expect(html).not.toContain("0–");
  });

  test("documents explain an indeterminate invoice even when processing completed", () => {
    const html = renderToStaticMarkup(createElement(DocumentsMercurialView, {
      documents: [{ id: "d3", filename: "achat.pdf", status: "completed", issues: [], createdAt: "2026-09-28T00:00:00Z", task: { status: "completed", attempts: 1, lastErrorCode: null }, invoices: [{ id: "f3", status: "indeterminate", reasons: ["buyer_identity_unestablished"] }] }],
      onUpload: async () => undefined, onRetry: async () => undefined,
    }));
    expect(html).toContain("Facture à vérifier");
    expect(html).toContain("Destinataire de la facture non établi");
  });

  test("queued document communicates ongoing processing", () => {
    const html = renderToStaticMarkup(createElement(DocumentsMercurialView, {
      documents: [{ id: "d2", filename: "achat.pdf", status: "queued", issues: [], createdAt: "2026-09-28T00:00:00Z", task: { status: "processing", attempts: 1, lastErrorCode: null }, invoices: [] }],
      onUpload: async () => undefined, onRetry: async () => undefined,
    }));
    expect(html).toContain("En cours");
    expect(html).toContain("<progress");
  });
});
