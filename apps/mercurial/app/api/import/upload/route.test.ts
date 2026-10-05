import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), importPdf: vi.fn() }));
vi.mock("@lpst/mercurial-auth/server", () => ({ getSession: mocks.session }));
vi.mock("@/lib/importer/service", () => ({ importPdf: mocks.importPdf }));
import { POST, maxDuration } from "./route";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-contract";

function upload(files: Array<{ content: string | Uint8Array; name: string }> = [{ content: "%PDF-1.4 synthetic", name: "private-name.pdf" }], headers = {}): Request {
  const form = new FormData();
  for (const file of files) form.append("files", new File([file.content as BlobPart], file.name));
  return new Request("https://example.test/api/import/upload", { method: "POST", body: form, headers });
}
beforeEach(() => {
  mocks.session.mockResolvedValue({ user: { id: "operator-1" } });
  mocks.importPdf.mockResolvedValue({ status: "imported", document: { id: "doc-1", status: "review", storagePath: "r2:private", extractedTextPreview: "PRIVATE-INVOICE", sourceFrom: "private@example.test" } });
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("authenticated bounded PDF upload", () => {
  test("uses the production importer, deadline and safe result projection", async () => {
    const response = await POST(upload());
    expect(response.status).toBe(200);
    expect(maxDuration).toBeGreaterThanOrEqual(300);
    const body = await response.json();
    expect(body).toMatchObject({ results: [{ status: "imported", documentId: "doc-1", needsReview: true }] });
    expect(mocks.importPdf).toHaveBeenCalledWith(expect.objectContaining({ source: "upload", userId: "operator-1", signal: expect.any(AbortSignal) }));
    expect(mocks.importPdf.mock.calls[0][0].useExternalAi).not.toBe(false);
    expect(JSON.stringify(body)).not.toMatch(/PRIVATE-INVOICE|r2:private|private@example|private-name/);
    expect(response.headers.get("X-Request-Id")).toBe(body.requestId);
  });
  test("rejects unauthenticated and cross-origin requests before reading/importing", async () => {
    mocks.session.mockResolvedValueOnce(null);
    expect((await POST(upload())).status).toBe(401);
    expect((await POST(upload(undefined, { origin: "https://hostile.test" }))).status).toBe(403);
    expect(mocks.importPdf).not.toHaveBeenCalled();
  });
  test("rejects mislabeled PDFs, multiple files and oversize streamed bodies", async () => {
    expect((await POST(upload([{ content: "not a pdf", name: "a.pdf" }]))).status).toBe(400);
    expect((await POST(upload([{ content: "%PDF-", name: "a.txt" }]))).status).toBe(400);
    expect((await POST(upload([{ content: "%PDF-", name: "a.pdf" }, { content: "%PDF-", name: "b.pdf" }]))).status).toBe(400);
    const oversized = new Request("https://example.test/api/import/upload", { method: "POST", headers: { "Content-Type": "multipart/form-data; boundary=synthetic" }, body: new Uint8Array(MAX_UPLOAD_BYTES + 100_000) });
    expect(oversized.headers.has("content-length")).toBe(false);
    expect((await POST(oversized)).status).toBe(413);
    expect(mocks.importPdf).not.toHaveBeenCalled();
  });
  test("preserves the saved failed document but never returns raw extraction errors", async () => {
    mocks.importPdf.mockResolvedValueOnce({ status: "imported", document: { id: "doc-2", status: "failed" }, error: "PRIVATE-CREDENTIAL" });
    const response = await POST(upload());
    const body = await response.json();
    expect(body.results[0]).toMatchObject({ status: "failed", documentId: "doc-2", needsReview: true });
    expect(JSON.stringify(body)).not.toContain("PRIVATE-CREDENTIAL");
  });
  test("unexpected provider failures have a safe response and a reference", async () => {
    mocks.importPdf.mockRejectedValueOnce(new Error("PRIVATE-PROVIDER-BODY"));
    const response = await POST(upload());
    const body = await response.json();
    expect(response.status).toBe(503);
    expect(body.requestId).toBe(response.headers.get("X-Request-Id"));
    expect(JSON.stringify(body)).not.toContain("PRIVATE-PROVIDER-BODY");
  });
});
