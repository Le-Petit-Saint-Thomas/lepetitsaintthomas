import { afterEach, describe, expect, test, vi } from "vitest";
import { createInitialLedger } from "@/lib/fixtures";

const getSession = vi.hoisted(() => vi.fn());
const readLedger = vi.hoisted(() => vi.fn());
const readPrivateOriginal = vi.hoisted(() => vi.fn());

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("@/lib/store", () => ({ readLedger }));
vi.mock("@/lib/private-storage", () => ({ readPrivateOriginal }));

import { GET } from "./route";

afterEach(() => {
  getSession.mockReset();
  readLedger.mockReset();
  readPrivateOriginal.mockReset();
});

describe("GET /api/documents/[id]/original", () => {
  test("refuse sans session", async () => {
    getSession.mockResolvedValue(null);
    const response = await GET(new Request("http://localhost:3000/api/documents/doc-1/original"), {
      params: Promise.resolve({ id: "doc-1" }),
    });
    expect(response.status).toBe(401);
    expect(readLedger).not.toHaveBeenCalled();
    expect(readPrivateOriginal).not.toHaveBeenCalled();
  });

  test.each(["r2:invoice-docs/abc123.pdf", "blob:invoice-docs/abc123.bin", "invoice-docs/abc123.bin"])("sert le PDF privé authentifié depuis %s sans exposer le chemin", async (storagePath) => {
    const pdf = Buffer.from("%PDF-1.4 secret");
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue({
      ...createInitialLedger(),
      documents: [{
        id: "doc-r2",
        contentHash: "abc123",
        filename: "Facture Fournisseur.pdf",
        storagePath,
        source: "mailbox",
        kind: "invoice",
        status: "confirmed",
        lineIds: [],
        importedAt: "2026-01-01T00:00:00.000Z",
      }],
    });
    readPrivateOriginal.mockResolvedValue(pdf);

    const response = await GET(new Request("http://localhost:3000/api/documents/doc-r2/original"), {
      params: Promise.resolve({ id: "doc-r2" }),
    });
    const body = Buffer.from(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Disposition")).toContain("document-doc-r2.pdf");
    expect(body.equals(pdf)).toBe(true);
    expect(readLedger).toHaveBeenCalledWith("user-1");
    expect(readPrivateOriginal).toHaveBeenCalledWith(storagePath);
    expect(response.headers.get("Content-Disposition")).not.toContain(storagePath);
    expect(response.headers.get("Content-Disposition")).not.toContain("r2:");
    expect(response.headers.get("Content-Disposition")).not.toContain("Facture");
  });

  test("répond 404 si le document n'appartient pas au ledger", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue({ ...createInitialLedger(), documents: [] });

    const response = await GET(new Request("http://localhost:3000/api/documents/missing/original"), {
      params: Promise.resolve({ id: "missing" }),
    });
    expect(response.status).toBe(404);
    expect(readPrivateOriginal).not.toHaveBeenCalled();
  });

  test("masque les détails du backend si la lecture de l'original échoue", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    readLedger.mockResolvedValue({ ...createInitialLedger(), documents: [{ id: "doc-blob", storagePath: "blob:invoice-docs/abc123.bin" }] });
    readPrivateOriginal.mockRejectedValue(new Error("synthetic private provider detail"));
    const response = await GET(new Request("http://localhost:3000/api/documents/doc-blob/original"), {
      params: Promise.resolve({ id: "doc-blob" }),
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "Original indisponible." });
  });
});
