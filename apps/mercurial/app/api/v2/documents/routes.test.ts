import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  context: vi.fn(),
  enqueue: vi.fn(),
  list: vi.fn(),
  issues: vi.fn(),
  read: vi.fn(),
  retry: vi.fn(),
  drain: vi.fn(),
  after: vi.fn(),
}));
vi.mock("@/lib/auth-api", () => ({ requireApiSession: mocks.auth }));
vi.mock("@/lib/v2/data", async (original) => ({
  ...(await original<typeof import("@/lib/v2/data")>()),
  accessContextForUser: mocks.context,
}));
vi.mock("@/lib/imports-v2", () => ({
  enqueuePdf: mocks.enqueue,
  listDocumentPage: mocks.list,
  listImportIssues: mocks.issues,
  readOriginal: mocks.read,
  retryDocument: mocks.retry,
  drainImports: mocks.drain,
}));
vi.mock("next/server", () => ({ after: mocks.after }));
import { GET, POST } from "./route";
import { GET as original } from "./[id]/original/route";
import { POST as retry } from "./[id]/retry/route";
const context = { userId: "session", establishmentId: "tenant" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ session: { user: { id: "session" } } });
  mocks.context.mockResolvedValue(context);
  mocks.enqueue.mockResolvedValue({
    documentId: "d",
    taskId: "t",
    status: "queued",
  });
  mocks.list.mockResolvedValue({
    documents: [],
    total: 0,
    start: 0,
    nextCursor: null,
  });
  mocks.issues.mockResolvedValue({
    items: [],
    total: 0,
    start: 0,
    nextCursor: null,
  });
  mocks.read.mockResolvedValue({
    bytes: Buffer.from("%PDF-1.7"),
    filename: "safe.pdf",
  });
  mocks.retry.mockResolvedValue({
    documentId: "d",
    taskId: "t",
    status: "queued",
  });
});
it("accepts one bounded PDF and schedules the durable worker after persistence", async () => {
  const form = new FormData();
  form.append(
    "files",
    new File(["%PDF-1.7"], "synthetic.pdf", { type: "application/pdf" }),
  );
  form.append("establishmentId", "evil");
  const result = await POST(
    new Request("https://test/api/v2/documents", {
      method: "POST",
      body: form,
    }),
  );
  expect(result.status).toBe(202);
  expect(mocks.enqueue.mock.calls[0][0].context).toEqual(context);
  expect(mocks.after).toHaveBeenCalledOnce();
});
it("rejects multiple files and over-limit request bodies before creating a task", async () => {
  const form = new FormData();
  form.append("files", new File(["%PDF-"], "a.pdf"));
  form.append("files", new File(["%PDF-"], "b.pdf"));
  expect(
    (
      await POST(
        new Request("https://test/api/v2/documents", {
          method: "POST",
          body: form,
        }),
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await POST(
        new Request("https://test/api/v2/documents", {
          method: "POST",
          headers: { "content-length": String(6 * 1024 * 1024) },
          body: "x",
        }),
      )
    ).status,
  ).toBe(413);
  expect(mocks.enqueue).not.toHaveBeenCalled();
});
it("requires a session and same-origin mutations", async () => {
  expect(
    (
      await retry(
        new Request("https://test/api/v2/documents/d/retry", {
          method: "POST",
          headers: { origin: "https://foreign" },
        }),
        { params: Promise.resolve({ id: "d" }) },
      )
    ).status,
  ).toBe(403);
  mocks.auth.mockResolvedValue({ response: new Response("", { status: 401 }) });
  expect((await GET(new Request("https://test/api/v2/documents"))).status).toBe(
    401,
  );
  expect(mocks.list).not.toHaveBeenCalled();
});
it("downloads only tenant-scoped original bytes with private PDF headers", async () => {
  const result = await original(
    new Request("https://test/api/v2/documents/d/original"),
    { params: Promise.resolve({ id: "d" }) },
  );
  expect(mocks.read).toHaveBeenCalledWith(context, "d");
  expect(result.headers.get("cache-control")).toBe("private, no-store");
  expect(result.headers.get("content-type")).toBe("application/pdf");
  expect(await result.text()).toBe("%PDF-1.7");
});

it("passes independent cursors within the authenticated context and returns page metadata", async () => {
  const result = await GET(
    new Request(
      "https://test/api/v2/documents?cursor=doc-page&issueCursor=issue-page&establishmentId=foreign",
    ),
  );
  expect(mocks.list).toHaveBeenCalledWith(context, { cursor: "doc-page" });
  expect(mocks.issues).toHaveBeenCalledWith(
    context,
    {},
    { cursor: "issue-page" },
  );
  expect(await result.json()).toEqual({
    documents: [],
    pagination: { total: 0, start: 0, nextCursor: null },
    importIssues: { items: [], total: 0, start: 0, nextCursor: null },
  });
});
