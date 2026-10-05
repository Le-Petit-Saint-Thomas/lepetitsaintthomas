import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  context: vi.fn(),
  enqueue: vi.fn(),
  list: vi.fn(),
  issues: vi.fn(),
  read: vi.fn(),
  retry: vi.fn(),
  reassess: vi.fn(),
  drain: vi.fn(),
  after: vi.fn(),
}));
vi.mock("@/lib/auth-api", () => ({ requireApiSession: mocks.auth }));
vi.mock("@/lib/mercurial/data", async (original) => ({
  ...(await original<typeof import("@/lib/mercurial/data")>()),
  accessContextForUser: mocks.context,
}));
vi.mock("@/lib/imports", async (original) => ({
  ...(await original<typeof import("@/lib/imports")>()),
  enqueuePdf: mocks.enqueue,
  listDocumentPage: mocks.list,
  listImportIssues: mocks.issues,
  readOriginal: mocks.read,
  retryDocument: mocks.retry,
  reassessDocument: mocks.reassess,
  drainImports: mocks.drain,
}));
vi.mock("next/server", () => ({ after: mocks.after }));
import { GET, POST } from "./route";
import { GET as original } from "./[id]/original/route";
import { POST as retry } from "./[id]/retry/route";
import { POST as reassess } from "./[id]/reassess/route";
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
  mocks.drain.mockResolvedValue({ processed: 0, pending: 1, suspended: false });
  mocks.reassess.mockResolvedValue({ documentId: "d", readyPrices: 2 });
});
it("reassesses only the authenticated tenant's document without queueing provider work", async () => {
  const response = await reassess(new Request("https://test/api/mercurial/documents/d/reassess", { method: "POST" }), { params: Promise.resolve({ id: "d" }) });
  expect(response.status).toBe(200);
  expect(mocks.reassess).toHaveBeenCalledWith(context, "d");
  expect(mocks.after).not.toHaveBeenCalled();
  expect(mocks.drain).not.toHaveBeenCalled();
});
it("rejects cross-origin reassessment before mutation", async () => {
  const response = await reassess(new Request("https://test/api/mercurial/documents/d/reassess", { method: "POST", headers: { origin: "https://foreign.test" } }), { params: Promise.resolve({ id: "d" }) });
  expect(response.status).toBe(403);
  expect(mocks.reassess).not.toHaveBeenCalled();
});
it("accepts one bounded PDF and schedules the durable worker after persistence", async () => {
  const form = new FormData();
  form.append(
    "files",
    new File(["%PDF-1.7"], "synthetic.pdf", { type: "application/pdf" }),
  );
  form.append("establishmentId", "evil");
  const result = await POST(
    new Request("https://test/api/mercurial/documents", {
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
        new Request("https://test/api/mercurial/documents", {
          method: "POST",
          body: form,
        }),
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await POST(
        new Request("https://test/api/mercurial/documents", {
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
        new Request("https://test/api/mercurial/documents/d/retry", {
          method: "POST",
          headers: { origin: "https://foreign" },
        }),
        { params: Promise.resolve({ id: "d" }) },
      )
    ).status,
  ).toBe(403);
  mocks.auth.mockResolvedValue({ response: new Response("", { status: 401 }) });
  expect((await GET(new Request("https://test/api/mercurial/documents"))).status).toBe(
    401,
  );
  expect(mocks.list).not.toHaveBeenCalled();
});
it("downloads only tenant-scoped original bytes with private PDF headers", async () => {
  const result = await original(
    new Request("https://test/api/mercurial/documents/d/original"),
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
      "https://test/api/mercurial/documents?cursor=doc-page&issueCursor=issue-page&establishmentId=foreign",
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

describe.each(["upload", "retry"] as const)("%s request drain budget", (route) => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-01T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  function submit(query = "", headers: Record<string, string> = {}) {
    if (route === "retry") return retry(
      new Request(`https://test/api/mercurial/documents/d/retry${query}`, { method: "POST", headers }),
      { params: Promise.resolve({ id: "d" }) },
    );
    const form = new FormData();
    form.append("files", new File(["%PDF-1.7"], "synthetic.pdf", { type: "application/pdf" }));
    form.append("model", "gpt-6-luna");
    form.append("providerFetch", "evil");
    form.append("documentIds", "foreign");
    return POST(new Request(`https://test/api/mercurial/documents${query}`, { method: "POST", headers, body: form }));
  }

  it.each(["", "?processing=auto"])("scopes auto processing to the server receipt for %s", async query => {
    const receipt = { documentId: "existing-document", taskId: "existing-task", status: route === "upload" ? "duplicate" : "queued" };
    (route === "upload" ? mocks.enqueue : mocks.retry).mockResolvedValue(receipt);
    const response = await submit(`${query}${query ? "&" : "?"}model=gpt-6-luna&documentIds=foreign&providerFetch=evil`);
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual(receipt);
    expect(mocks.after).toHaveBeenCalledOnce();
    await mocks.after.mock.calls[0]![0]();
    expect(mocks.drain).toHaveBeenCalledExactlyOnceWith(context, { budgetMs: 280_000, documentIds: ["existing-document"] });
    if (route === "upload") {
      expect(mocks.enqueue.mock.calls[0]).toHaveLength(1);
      expect(Object.keys(mocks.enqueue.mock.calls[0]![0]).sort()).toEqual(["bytes", "context", "filename", "origin"]);
    } else expect(mocks.retry).toHaveBeenCalledExactlyOnceWith(context, "d");
  });

  it("returns the ordinary deferred receipt without scheduling extraction", async () => {
    const response = await submit("?processing=deferred");
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ documentId: "d", taskId: "t", status: "queued" });
    expect(route === "upload" ? mocks.enqueue : mocks.retry).toHaveBeenCalledOnce();
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.drain).not.toHaveBeenCalled();
  });

  it.each(["?processing=", "?processing=bad", "?processing=AUTO", "?processing=auto&processing=auto", "?processing=deferred&processing=auto"])("rejects authenticated invalid processing before mutations: %s", async query => {
    const response = await submit(query);
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: "invalid_processing_mode" });
    expect(mocks.context).toHaveBeenCalledExactlyOnceWith("session");
    expect(mocks.enqueue).not.toHaveBeenCalled();
    expect(mocks.retry).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.drain).not.toHaveBeenCalled();
  });

  it("retains origin and session protection for deferred mutations", async () => {
    expect((await submit("?processing=deferred", { origin: "https://foreign" })).status).toBe(403);
    mocks.auth.mockResolvedValue({ response: new Response("", { status: 401 }) });
    expect((await submit("?processing=deferred")).status).toBe(401);
    expect(mocks.enqueue).not.toHaveBeenCalled();
    expect(mocks.retry).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.drain).not.toHaveBeenCalled();
  });

  it.each([
    { callbackDelay: 0, remaining: 247_000 },
    { callbackDelay: 10_000, remaining: 237_000 },
  ])("deducts authentication, persistence and $callbackDelay ms callback delay", async ({ callbackDelay, remaining }) => {
    mocks.auth.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 7_000);
      return { session: { user: { id: "session" } } };
    });
    (route === "upload" ? mocks.enqueue : mocks.retry).mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 26_000);
      return { documentId: "d", taskId: "t", status: "queued" };
    });
    expect((await submit()).status).toBe(202);
    expect(mocks.after).toHaveBeenCalledOnce();
    expect(mocks.drain).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + callbackDelay);
    await mocks.after.mock.calls[0]![0]();
    expect(mocks.drain).toHaveBeenCalledExactlyOnceWith(context, { budgetMs: remaining, documentIds: ["d"] });
  });

  it("starts draining just before the persistence reserve is all that remains", async () => {
    expect((await submit()).status).toBe(202);
    vi.setSystemTime(Date.now() + 244_999);
    await mocks.after.mock.calls[0]![0]();
    expect(mocks.drain).toHaveBeenCalledExactlyOnceWith(context, { budgetMs: 35_001, documentIds: ["d"] });
  });

  it.each([245_000, 260_000, 300_000])("leaves the persisted task queued without starting drain at %i ms", async (callbackDelay) => {
    const response = await submit();
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ documentId: "d", taskId: "t", status: "queued" });
    expect(mocks.after).toHaveBeenCalledOnce();
    vi.setSystemTime(Date.now() + callbackDelay);
    await mocks.after.mock.calls[0]![0]();
    // drainImports starts with a database queue read, so even calling it with
    // an exhausted budget would start unnecessary work after the response.
    expect(mocks.drain).not.toHaveBeenCalled();
  });
});
