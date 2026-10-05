import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createInitialLedger } from "@/lib/fixtures";
import type { Ledger } from "@/lib/types";
import { digest } from "@/lib/invoice-shadow/evidence";
import { MemoryJobStore, syntheticEvidence, syntheticJudge } from "@/lib/invoice-shadow/test-fixtures";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), ledger: vi.fn(), original: vi.fn(), extract: vi.fn(), judge: vi.fn(), get: vi.fn(), create: vi.fn(), swap: vi.fn() }));
vi.mock("@/lib/auth-api", () => ({ requireApiSession: mocks.auth }));
vi.mock("@/lib/ledger-backend", () => ({ postgresLedgerEnabled: () => true }));
vi.mock("@/lib/store", () => ({ readLedger: mocks.ledger, mutateLedger: () => { throw new Error("Shadow must never mutate a ledger"); } }));
vi.mock("@/lib/private-storage", () => ({ readPrivateOriginal: mocks.original }));
vi.mock("@/lib/invoice-shadow/evidence", async (original) => ({ ...await original<object>(), extractRemote: mocks.extract }));
vi.mock("@/lib/invoice-shadow/interpret", async (original) => ({ ...await original<object>(), judgeRemote: mocks.judge }));
vi.mock("@/lib/invoice-shadow/store", () => ({ shadowStore: { get: mocks.get, create: mocks.create, swap: mocks.swap } }));
import { DELETE, GET, POST } from "./route";

const bytes = Buffer.from("%PDF-synthetic-only");
const context = { params: Promise.resolve({ id: "doc-a" }) };
let ledger: Ledger;
const post = () => new Request("https://app.example/api/documents/doc-a/shadow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expectedBuyer: "Example Restaurant" }) });
beforeEach(() => {
  vi.clearAllMocks();
  for (const [key, value] of Object.entries({ INVOICE_SHADOW_ENABLED: "1", INVOICE_EVIDENCE_REVISION: "test-engine", INVOICE_EVIDENCE_URL: "https://private.example", INVOICE_EVIDENCE_KEY: "synthetic-key", TYPESAFE_API_KEY: "synthetic-key" })) vi.stubEnv(key, value);
  ledger = { ...createInitialLedger(), establishmentId: "tenant-a", documents: [{ id: "doc-a", contentHash: digest(bytes), filename: "synthetic.pdf", storagePath: "private/opaque.pdf", source: "upload", status: "review", kind: "invoice", lineIds: [], importedAt: "2026-09-01" }] };
  mocks.auth.mockResolvedValue({ session: { user: { id: "user-a" } } });
  mocks.ledger.mockImplementation(async () => structuredClone(ledger));
  mocks.original.mockResolvedValue(bytes); mocks.extract.mockResolvedValue(syntheticEvidence(digest(bytes))); mocks.judge.mockImplementation(syntheticJudge);
  const store = new MemoryJobStore();
  mocks.get.mockImplementation(store.get.bind(store)); mocks.create.mockImplementation(store.create.bind(store)); mocks.swap.mockImplementation(store.swap.bind(store));
});
afterEach(() => vi.unstubAllEnvs());

describe("authenticated opt-in shadow endpoint", () => {
  test("is disabled by default and unauthenticated callers never reach storage", async () => {
    mocks.auth.mockResolvedValue({ response: Response.json({}, { status: 401 }) });
    expect((await POST(post(), context)).status).toBe(401); expect(mocks.ledger).not.toHaveBeenCalled();
    mocks.auth.mockResolvedValue({ session: { user: { id: "user-a" } } }); vi.stubEnv("INVOICE_SHADOW_ENABLED", "");
    expect((await POST(post(), context)).status).toBe(503); expect(mocks.original).not.toHaveBeenCalled();
  });
  test("executes a full synthetic shadow pass without changing any authoritative data", async () => {
    const before = structuredClone(ledger);
    const response = await POST(post(), context); const result = await response.json();
    expect(response.status).toBe(200);
    expect(result).toMatchObject({ status: "succeeded", admission: "blocked", proposedLines: 1 });
    expect(ledger).toEqual(before);
    expect(mocks.ledger).toHaveBeenCalledWith("user-a");
    const exportResponse = await GET(new Request(`https://app.example/api/documents/doc-a/shadow?job=${result.id}`), context);
    expect(exportResponse.headers.get("Cache-Control")).toBe("no-store");
    expect(await exportResponse.json()).toMatchObject({ source: { tenantId: "tenant-a", documentId: "doc-a" }, draft: { admission: "blocked" } });
    const calls = mocks.judge.mock.calls.length;
    await POST(post(), context);
    expect(mocks.judge).toHaveBeenCalledTimes(calls);
  });
  test("cross-tenant job IDs and other documents cannot expose evidence or cancel work", async () => {
    const result = await (await POST(post(), context)).json();
    ledger.establishmentId = "tenant-b";
    const req = new Request(`https://app.example/api/documents/doc-a/shadow?job=${result.id}`);
    expect((await GET(req, context)).status).toBe(404);
    expect((await DELETE(req, context)).status).toBe(404);
    expect(mocks.get).toHaveBeenLastCalledWith("tenant-b", result.id);
    expect((await POST(post(), { params: Promise.resolve({ id: "somebody-elses-document" }) })).status).toBe(404);
  });
  test("late corrections make an archived successful draft visibly superseded", async () => {
    const result = await (await POST(post(), context)).json();
    ledger.documents[0]!.status = "rejected";
    const response = await GET(new Request(`https://app.example/api/documents/doc-a/shadow?job=${result.id}`), context);
    expect(await response.json()).toMatchObject({ status: "superseded", admission: "blocked" });
  });
  test("rejects cross-origin mutation requests before any work", async () => {
    const request = new Request(post(), { headers: { "Content-Type": "application/json", Origin: "https://other.example" } });
    expect((await POST(request, context)).status).toBe(403);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  test("caller cannot inject a tenant, hash, provider URL or acceptance switch", async () => {
    const request = new Request("https://app.example/api/documents/doc-a/shadow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId: "other", accepted: true }) });
    expect((await POST(request, context)).status).toBe(400); expect(mocks.extract).not.toHaveBeenCalled();
  });
});
