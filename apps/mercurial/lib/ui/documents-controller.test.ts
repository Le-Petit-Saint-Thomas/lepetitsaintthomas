import { expect, it, vi } from "vitest";
import {
  DocumentsController,
  type DocumentsResponse,
} from "./documents-controller";
const page = (
  id: string,
  nextCursor: string | null = null,
): DocumentsResponse => ({
  documents: [
    {
      id,
      filename: id + ".pdf",
      createdAt: "2026-09-01T00:00:00Z",
      status: "failed",
      issues: [],
      task: null,
      invoices: [],
    },
  ],
  pagination: { total: 1371, start: 1, nextCursor },
  importIssues: { items: [], total: 123, start: 0, nextCursor: "issues-2" },
});
it("navigates independently, refreshes current cursors, and goes back to the same page", async () => {
  const fetch = vi.fn().mockResolvedValue(page("first", "docs-2"));
  const c = new DocumentsController(fetch);
  await c.refresh();
  await c.next("documents");
  expect(fetch).toHaveBeenLastCalledWith("/api/mercurial/documents?cursor=docs-2");
  await c.next("issues");
  expect(fetch).toHaveBeenLastCalledWith(
    "/api/mercurial/documents?cursor=docs-2&issueCursor=issues-2",
  );
  await c.refresh();
  expect(fetch).toHaveBeenLastCalledWith(
    "/api/mercurial/documents?cursor=docs-2&issueCursor=issues-2",
  );
  await c.previous("documents");
  expect(fetch).toHaveBeenLastCalledWith(
    "/api/mercurial/documents?issueCursor=issues-2",
  );
  expect(c.canPrevious("issues")).toBe(true);
  await c.first("issues");
  expect(fetch).toHaveBeenLastCalledWith("/api/mercurial/documents");
  expect(c.canPrevious("issues")).toBe(false);
});
it("does not let an older poll replace a later navigation result", async () => {
  let resolve!: (value: DocumentsResponse) => void;
  const fetch = vi.fn().mockResolvedValue(page("first", "docs-2"));
  const c = new DocumentsController(fetch);
  await c.refresh();
  fetch.mockImplementationOnce(
    () =>
      new Promise<DocumentsResponse>((r) => {
        resolve = r;
      }),
  );
  const poll = c.refresh();
  fetch.mockResolvedValue(page("older"));
  await c.next("documents");
  resolve(page("stale"));
  await poll;
  expect(c.result.documents[0].id).toBe("older");
  expect(c.canPrevious("documents")).toBe(true);
});
it("keeps rows and history on navigation failure, exposes safe error, and can retry", async () => {
  const fetch = vi.fn().mockResolvedValue(page("first", "docs-2"));
  const c = new DocumentsController(fetch);
  await c.refresh();
  fetch.mockRejectedValueOnce(new Error("Page indisponible"));
  await expect(c.next("documents")).rejects.toThrow();
  expect(c.result.documents[0].id).toBe("first");
  expect(c.canPrevious("documents")).toBe(false);
  expect(c.error).toBe("Page indisponible");
  expect(c.loading).toBe(false);
  await c.next("documents");
  expect(c.error).toBe("");
  expect(c.canPrevious("documents")).toBe(true);
});

it("resets both cursor histories after a failed refresh without discarding rows early", async () => {
  const fetch = vi.fn().mockResolvedValue(page("first", "docs-2"));
  const c = new DocumentsController(fetch);
  await c.refresh();
  await c.next("documents");
  await c.next("issues");
  fetch.mockRejectedValueOnce(new Error("Cette page est indisponible."));
  await expect(c.refresh()).rejects.toThrow();
  expect(c.result.documents[0].id).toBe("first");
  expect(c.canPrevious("documents")).toBe(true);
  await c.reset();
  expect(fetch).toHaveBeenLastCalledWith("/api/mercurial/documents");
  expect(c.canPrevious("documents")).toBe(false);
  expect(c.canPrevious("issues")).toBe(false);
  expect(c.error).toBe("");
});
