import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import { syntheticInvoice } from "@/lib/testing/synthetic-pdf";
import type { PdfPage } from "@/lib/extraction/pdf";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), readPdf: vi.fn(), renderPdfPage: vi.fn() }));
vi.mock("@/lib/mercurial/http", () => ({ authenticatedMercurial: mocks.auth }));
vi.mock("@/lib/extraction/pdf", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/extraction/pdf")>(),
  readPdf: mocks.readPdf, renderPdfPage: mocks.renderPdfPage,
}));
import { POST } from "./route";
import { ExtractionError } from "@/lib/extraction/errors";

function image(withInk: boolean) {
  const canvas = createCanvas(40, 40);
  const context = canvas.getContext("2d");
  context.fillStyle = "white"; context.fillRect(0, 0, 40, 40);
  if (withInk) { context.fillStyle = "black"; context.fillRect(10, 10, 20, 20); }
  return canvas.toDataURL("image/png");
}

let nativePages: PdfPage[];
beforeAll(async () => {
  const { readPdf } = await vi.importActual<typeof import("@/lib/extraction/pdf")>("@/lib/extraction/pdf");
  nativePages = await readPdf(syntheticInvoice());
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("MERCURIAL_VERIFY_RUNTIME", "1");
  mocks.auth.mockImplementation(async (_request, handler) => handler({ userId: "test", establishmentId: "test" }));
  mocks.readPdf.mockImplementation(async (bytes: Uint8Array) => Buffer.from(bytes).equals(syntheticInvoice())
    ? structuredClone(nativePages)
    : [{ page: 1, text: "", image: "data:image/png;base64,iVBORw0KGgo=" }]);
  mocks.renderPdfPage.mockResolvedValue(image(true));
});
afterEach(() => vi.unstubAllEnvs());

describe("production renderer qualification", () => {
  it.each(["test", "development", ""])('cannot run outside production (%s)', async (environment) => {
    vi.stubEnv("NODE_ENV", environment);
    const result = await POST(new Request("https://production.example/api/mercurial/diagnostics/pdf", { method: "POST" }));
    expect(result.status).toBe(404);
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.readPdf).not.toHaveBeenCalled();
  });

  it("is off unless the production operator explicitly enables it", async () => {
    vi.stubEnv("MERCURIAL_VERIFY_RUNTIME", "");
    expect((await POST(new Request("https://production.example", { method: "POST" }))).status).toBe(404);
    expect(mocks.readPdf).not.toHaveBeenCalled();
  });

  it("does not render before authenticating the member", async () => {
    mocks.auth.mockResolvedValue(Response.json({ error: "Authentification requise." }, { status: 401 }));
    expect((await POST(new Request("https://production.example", { method: "POST" }))).status).toBe(401);
    expect(mocks.readPdf).not.toHaveBeenCalled();
  });

  it("qualifies generated scan, text rendering and native layout without caller PDF input", async () => {
    const result = await POST(new Request("https://production.example", { method: "POST" }));
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ pageCount: 1, scanRendered: true, textRendered: true, nativeLayoutVerified: true });
    const bytes = mocks.readPdf.mock.calls[0]![0] as Uint8Array;
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    expect(Buffer.from(bytes).toString()).toContain("/Subtype /Image");
    const textPdf = mocks.renderPdfPage.mock.calls[0]![0] as Uint8Array;
    expect(Buffer.from(textPdf).toString()).toContain("/BaseFont /Helvetica");
    expect(Buffer.from(textPdf).toString()).not.toContain("/Subtype /Image");
    expect(mocks.readPdf.mock.calls.some(([input]) => Buffer.from(input).equals(syntheticInvoice()))).toBe(true);
  });

  it.each(["missing layout", "wrong source hash", "unusable geometry"])("fails qualification for %s", async (fault) => {
    const pages = structuredClone(nativePages);
    if (fault === "missing layout") delete pages[0]!.nativeLayout;
    else if (fault === "wrong source hash") pages[0]!.nativeLayout!.sourceHash = "f".repeat(64);
    else for (const item of pages[0]!.nativeLayout!.items) item.width = 0;
    mocks.readPdf.mockImplementation(async (bytes: Uint8Array) => Buffer.from(bytes).equals(syntheticInvoice())
      ? pages : [{ page: 1, text: "", image: "data:image/png;base64,iVBORw0KGgo=" }]);
    const result = await POST(new Request("https://production.example", { method: "POST" }));
    expect(result.status).toBe(500);
    expect(await result.text()).not.toContain("nativeLayoutVerified");
  });

  it("fails when the text-only PDF renders as a valid but entirely white PNG", async () => {
    mocks.renderPdfPage.mockResolvedValue(image(false));
    expect((await POST(new Request("https://production.example", { method: "POST" }))).status).toBe(500);
  });

  it("fails the diagnostic if no PNG was produced", async () => {
    mocks.readPdf.mockResolvedValue([{ page: 1, text: "", image: null }]);
    expect((await POST(new Request("https://production.example", { method: "POST" }))).status).toBe(500);
  });

  it("returns a safe worker failure code without exposing its private message", async () => {
    mocks.readPdf.mockRejectedValue(new ExtractionError("network", "PRIVATE package path"));
    const result = await POST(new Request("https://production.example", { method: "POST" }));
    expect(result.status).toBe(500);
    const body = await result.text();
    expect(body).toContain("pdf_network");
    expect(body).not.toContain("PRIVATE");
  });

  it("reports the fixed worker stage for deployment diagnosis", async () => {
    mocks.readPdf.mockRejectedValue(Object.assign(new ExtractionError("network", "PRIVATE package path"), { stage: "dependency_resolution" }));
    const result = await POST(new Request("https://production.example", { method: "POST" }));
    expect(await result.json()).toMatchObject({ code: "pdf_network", stage: "dependency_resolution" });
  });
});
