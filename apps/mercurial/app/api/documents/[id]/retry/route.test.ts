import { afterEach, describe, expect, test, vi } from "vitest";
import { createInitialLedger } from "@/lib/fixtures";

const getSession = vi.hoisted(() => vi.fn());
const retryDocumentFromOriginal = vi.hoisted(() => vi.fn());
const readLedger = vi.hoisted(() => vi.fn());

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("@/lib/importer/service", () => ({ retryDocumentFromOriginal }));
vi.mock("@/lib/store", () => ({ readLedger }));

import { POST } from "./route";

afterEach(() => {
  getSession.mockReset();
  retryDocumentFromOriginal.mockReset();
  readLedger.mockReset();
});

function request(): Request {
  return new Request("http://localhost:3000/api/documents/doc-1/retry", { method: "POST" });
}

describe("POST /api/documents/[id]/retry", () => {
  test("refuse sans session", async () => {
    getSession.mockResolvedValue(null);
    const response = await POST(request(), { params: Promise.resolve({ id: "doc-1" }) });
    expect(response.status).toBe(401);
    expect(retryDocumentFromOriginal).not.toHaveBeenCalled();
  });

  test("relance le document de la session et renvoie le ledger public", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    retryDocumentFromOriginal.mockResolvedValue({ status: "retried", document: { id: "doc-1" } });
    readLedger.mockResolvedValue(createInitialLedger());

    const response = await POST(request(), { params: Promise.resolve({ id: "doc-1" }) });
    const body = (await response.json()) as { documents: unknown[] };

    expect(response.status).toBe(200);
    expect(body.documents).toEqual([]);
    expect(retryDocumentFromOriginal).toHaveBeenCalledWith("doc-1", "user-1", { signal: expect.any(AbortSignal) });
    expect(readLedger).toHaveBeenCalledWith("user-1");
  });

  test("répond 404 quand le document n'appartient pas au ledger de la session", async () => {
    getSession.mockResolvedValue({ user: { id: "user-2" } });
    retryDocumentFromOriginal.mockResolvedValue({ status: "not_found" });

    const response = await POST(request(), { params: Promise.resolve({ id: "doc-1" }) });
    expect(response.status).toBe(404);
    expect(readLedger).not.toHaveBeenCalled();
  });

  test("répond 409 pour un document déjà traité", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    retryDocumentFromOriginal.mockResolvedValue({ status: "not_retryable", document: { id: "doc-1" } });

    const response = await POST(request(), { params: Promise.resolve({ id: "doc-1" }) });
    expect(response.status).toBe(409);
  });

  test("répond 502 quand l'original privé est indisponible", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    retryDocumentFromOriginal.mockRejectedValue(new Error("ENOENT: /srv/private/documents/secret.pdf"));

    const response = await POST(request(), { params: Promise.resolve({ id: "doc-1" }) });
    const body = await response.json() as { error: string };
    expect(response.status).toBe(502);
    expect(body.error).toBe("Relance impossible.");
    expect(body.error).not.toContain("/srv/private");
  });

  test.each(["failed", "review"])("journalise l'état %s après relance", async (status) => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    retryDocumentFromOriginal.mockResolvedValue({ status: "retried", document: { id: "doc-1", status, lineIds: [] } });
    readLedger.mockResolvedValue(createInitialLedger());
    const logs: Record<string, unknown>[] = [];
    const logger = vi.spyOn(console, status === "failed" ? "error" : "warn").mockImplementation((line) => {
      logs.push(JSON.parse(line as string));
    });

    const response = await POST(request(), { params: Promise.resolve({ id: "doc-1" }) });

    expect(response.status).toBe(200);
    expect(logs).toContainEqual(expect.objectContaining({ event: "pdf.retry", outcome: status }));
    logger.mockRestore();
  });

  test("journalise un échec de lecture finale sans divulguer son message", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1" } });
    retryDocumentFromOriginal.mockResolvedValue({ status: "retried", document: { id: "doc-1", status: "confirmed", lineIds: [] } });
    readLedger.mockRejectedValue(Object.assign(new Error("PRIVATE_LEDGER_PAYLOAD"), { code: "P2024" }));
    const logs: Record<string, unknown>[] = [];
    const logger = vi.spyOn(console, "error").mockImplementation((line) => {
      logs.push(JSON.parse(line as string));
    });

    const response = await POST(request(), { params: Promise.resolve({ id: "doc-1" }) });
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(logs).toContainEqual(expect.objectContaining({
      event: "pdf.retry", outcome: "failed", stage: "storage",
      requestId: response.headers.get("X-Request-Id"), error: expect.objectContaining({ code: "P2024" }),
    }));
    expect(JSON.stringify([logs, body])).not.toContain("PRIVATE_LEDGER_PAYLOAD");
    logger.mockRestore();
  });
});
