import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), readPdf: vi.fn() }));
vi.mock("@/lib/v2/http", () => ({ authenticatedV2: mocks.auth }));
vi.mock("@/lib/extraction-v2/pdf", () => ({ readPdf: mocks.readPdf }));
import { POST } from "./route";
import { ExtractionError } from "@/lib/extraction-v2/errors";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("MERCURIAL_VERIFY_RUNTIME", "1");
  mocks.auth.mockImplementation(async (_request, handler) => handler({ userId: "test", establishmentId: "test" }));
  mocks.readPdf.mockResolvedValue([{ page: 1, text: "", image: "data:image/png;base64,iVBORw0KGgo=" }]);
});
afterEach(() => vi.unstubAllEnvs());

describe("preview renderer qualification", () => {
  it.each(["production", "development", ""])('cannot run outside preview (%s)', async (environment) => {
    vi.stubEnv("VERCEL_ENV", environment);
    const result = await POST(new Request("https://preview.example/api/v2/diagnostics/pdf", { method: "POST" }));
    expect(result.status).toBe(404);
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.readPdf).not.toHaveBeenCalled();
  });

  it("is off unless the preview operator explicitly enables it", async () => {
    vi.stubEnv("MERCURIAL_VERIFY_RUNTIME", "");
    expect((await POST(new Request("https://preview.example", { method: "POST" }))).status).toBe(404);
    expect(mocks.readPdf).not.toHaveBeenCalled();
  });

  it("does not render before authenticating the member", async () => {
    mocks.auth.mockResolvedValue(Response.json({ error: "Authentification requise." }, { status: 401 }));
    expect((await POST(new Request("https://preview.example", { method: "POST" }))).status).toBe(401);
    expect(mocks.readPdf).not.toHaveBeenCalled();
  });

  it("renders an in-memory scan through the real worker entrypoint without provider input", async () => {
    const result = await POST(new Request("https://preview.example", { method: "POST" }));
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ pageCount: 1, scanRendered: true });
    const bytes = mocks.readPdf.mock.calls[0]![0] as Uint8Array;
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    expect(Buffer.from(bytes).toString()).toContain("/Subtype /Image");
  });

  it("fails the diagnostic if no PNG was produced", async () => {
    mocks.readPdf.mockResolvedValue([{ page: 1, text: "", image: null }]);
    expect((await POST(new Request("https://preview.example", { method: "POST" }))).status).toBe(500);
  });

  it("returns a safe worker failure code without exposing its private message", async () => {
    mocks.readPdf.mockRejectedValue(new ExtractionError("network", "PRIVATE package path"));
    const result = await POST(new Request("https://preview.example", { method: "POST" }));
    expect(result.status).toBe(500);
    const body = await result.text();
    expect(body).toContain("pdf_network");
    expect(body).not.toContain("PRIVATE");
  });

  it("reports the fixed worker stage for deployment diagnosis", async () => {
    mocks.readPdf.mockRejectedValue(Object.assign(new ExtractionError("network", "PRIVATE package path"), { stage: "dependency_resolution" }));
    const result = await POST(new Request("https://preview.example", { method: "POST" }));
    expect(await result.json()).toMatchObject({ code: "pdf_network", stage: "dependency_resolution" });
  });
});
