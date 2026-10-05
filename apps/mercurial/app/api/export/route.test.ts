import * as XLSX from "xlsx";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createSeedLedger } from "@/lib/fixtures";
import { createPriceHistoryLedger, PRICE_HISTORY_AS_OF } from "@/lib/price-history.test-fixtures";
import type { InventorySnapshot } from "@/lib/types";

const getSession = vi.hoisted(() => vi.fn());
const readLedger = vi.hoisted(() => vi.fn());

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("@/lib/store", () => ({ readLedger }));

import { GET } from "./route";

afterEach(() => {
  vi.useRealTimers();
  getSession.mockReset();
  readLedger.mockReset();
});

function quantities(values: Record<string, number | null>): string {
  return encodeURIComponent(JSON.stringify(values));
}

async function inventorySheet(response: Response): Promise<XLSX.WorkSheet> {
  const workbook = XLSX.read(Buffer.from(await response.arrayBuffer()), { type: "buffer", cellStyles: true });
  return workbook.Sheets.Inventaire;
}

const closedSnapshot: InventorySnapshot = {
  id: "snapshot-selected",
  createdAt: "2026-09-20T10:00:00.000Z",
  countedAt: "2026-09-20T10:00:00.000Z",
  closed: true,
  closedAt: "2026-09-20T10:00:00.000Z",
  totalHT: 87.5,
  coverage: { counted: 2, uncounted: 1, missingPrice: 0 },
  lines: [
    { productId: "product-farine-t65", productName: "Farine T65", unit: "kg", quantity: null },
    { productId: "product-huile-olive", productName: "Huile d'olive", unit: "L", quantity: 0, unitPriceHT: 9.5, valueHT: 0 },
    { productId: "product-serviette", productName: "Serviette papier", unit: "piece", quantity: 7, unitPriceHT: 12.5, valueHT: 87.5 },
  ],
};

describe("GET /api/export inventaire", () => {
  test.each(["inventory", "mercuriale"])("exige une session pour %s", async (kind) => {
    getSession.mockResolvedValue(null);
    const response = await GET(new Request(`http://localhost:3000/api/export?kind=${kind}`));
    expect(response.status).toBe(401);
    expect(readLedger).not.toHaveBeenCalled();
  });

  test("garde une quantité non comptée en cellule vide au lieu de zéro", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue(createSeedLedger());

    const response = await GET(
      new Request(`http://localhost:3000/api/export?kind=inventory&quantities=${quantities({ "product-farine-t65": null, "product-huile-olive": 0 })}`)
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const sheet = await inventorySheet(response);
    expect(sheet.C2?.v ?? "").toBe("");
    expect(sheet.E2?.v ?? "").toBe("");
    expect(sheet.C3?.v).toBe(0);
    expect(sheet.E3?.v).toBe(0);
    expect(readLedger).toHaveBeenCalledWith("user-1");
  });

  test("exporte zéro et quantité positive sans les confondre", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue(createSeedLedger());

    const response = await GET(
      new Request(`http://localhost:3000/api/export?kind=inventory&quantities=${quantities({ "product-farine-t65": 0, "product-serviette": 4 })}`)
    );
    const sheet = await inventorySheet(response);

    expect(sheet.C2?.v).toBe(0);
    expect(sheet.C4?.v).toBe(4);
    expect(sheet.C3?.v ?? "").toBe("");
  });

  test("reprend le stock du ledger quand aucune quantité n'est fournie", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue(createSeedLedger());

    const response = await GET(new Request("http://localhost:3000/api/export?kind=inventory"));
    const sheet = await inventorySheet(response);

    expect(sheet.C2?.v).toBe(7);
  });

  test("refuse une charge de quantités illisible, non numérique ou négative", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue(createSeedLedger());

    const unreadable = await GET(new Request("http://localhost:3000/api/export?kind=inventory&quantities=pas-du-json"));
    const notNumeric = await GET(
      new Request(`http://localhost:3000/api/export?kind=inventory&quantities=${quantities({ "product-farine-t65": "7" as unknown as number })}`)
    );
    const negative = await GET(
      new Request(`http://localhost:3000/api/export?kind=inventory&quantities=${quantities({ "product-farine-t65": -1 })}`)
    );

    expect(unreadable.status).toBe(400);
    expect(notNumeric.status).toBe(400);
    expect(negative.status).toBe(400);
  });

  test("exporte un instantané historique sélectionné avec ses valeurs figées", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    const ledger = { ...createSeedLedger(), snapshots: [structuredClone(closedSnapshot)] };
    ledger.documents[0]!.pipeline = "shadow-v1";
    ledger.documents[0]!.status = "rejected";
    ledger.lines[0]!.normalizedUnitPriceHT = 999;
    readLedger.mockResolvedValue(ledger);

    const response = await GET(new Request("http://localhost:3000/api/export?kind=inventory&snapshot=snapshot-selected"));
    const sheet = await inventorySheet(response);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain("inventaire-2026-09-20.xlsx");
    expect(sheet.C2?.v ?? "").toBe("");
    expect(sheet.C3?.v).toBe(0);
    expect(sheet.C4?.v).toBe(7);
    expect(sheet.E5?.v).toBe(87.5);
    expect(sheet.D4?.v).toBe(12.5);
    expect(sheet.E4?.f).toBeUndefined();
    expect(ledger.snapshots[0]).toEqual(closedSnapshot);
  });

  test("renvoie 404 pour un instantané inconnu", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue(createSeedLedger());

    const response = await GET(new Request("http://localhost:3000/api/export?kind=inventory&snapshot=absent"));
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Instantané introuvable." });
  });

  test("refuse l'export d'un brouillon historique", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue({ ...createSeedLedger(), snapshots: [{ ...closedSnapshot, id: "snapshot-draft", closed: false, closedAt: undefined }] });

    const response = await GET(new Request("http://localhost:3000/api/export?kind=inventory&snapshot=snapshot-draft"));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Instantané introuvable." });
  });
});

describe("GET /api/export mercuriale", () => {
  test("applique les gardes de prix aux deux feuilles du ledger de la session", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(PRICE_HISTORY_AS_OF);
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue(createPriceHistoryLedger({ name: "review", document: { status: "review" } }));

    const response = await GET(new Request("http://localhost:3000/api/export?kind=mercuriale&months=12"));
    const workbook = XLSX.read(Buffer.from(await response.arrayBuffer()), { type: "buffer" });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain("mercuriale.xlsx");
    expect(readLedger).toHaveBeenCalledExactlyOnceWith("user-1");
    expect(XLSX.utils.sheet_to_json(workbook.Sheets["Historique des prix"])).toEqual([
      expect.objectContaining({ Document: "before", "Prix HT / unité": 10 }),
      expect.objectContaining({ Document: "latest", "Prix HT / unité": 12 }),
    ]);
    expect(XLSX.utils.sheet_to_json(workbook.Sheets.Mercuriale)).toEqual([
      expect.objectContaining({ "Prix HT / unité": 12 }),
      expect.objectContaining({ "Prix HT / unité": 10 }),
    ]);
  });
});
