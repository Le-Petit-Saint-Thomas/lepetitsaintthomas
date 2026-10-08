import { createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import * as data from "../mercurial/data";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { drainImports, type ImportDependencies } from "./index";
import { withRequestLogContext } from "../server-log";

vi.mock("server-only", () => ({}));
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it.each([401, 402, 403, 429])("the ordinary worker persists screening HTTP %i suspension and stops later drains", async status => {
  vi.stubEnv("MERCURIAL_SCREENING_PROVIDER", "openai-decisions");
  vi.stubEnv("OPENAI_API_KEY", "sk-synthetic-screening-key-without-real-credentials");
  vi.stubEnv("OPENAI_API_REGION", "global");
  vi.stubEnv("MERCURIAL_CLEF_URL", undefined); vi.stubEnv("MERCURIAL_CLEF_KEY", undefined);
  vi.stubEnv("INVOICE_AI_PROVIDER", "opencode-go"); vi.stubEnv("INVOICE_AI_REASONING_EFFORT", "max");
  const bytes = syntheticPdf(["Facture synthétique"]);
  const taskWrites: unknown[] = []; const documentWrites: unknown[] = []; const logs: string[] = [];
  let suspended = false; let queries = 0; let screeningCalls = 0; let financialCalls = 0;
  const tx = {
    $queryRaw: async () => ++queries === 1 ? [] : [{ id: "task-synthetic", documentId: "document-synthetic", attempts: 1, revision: 1 }],
    $executeRaw: async () => 1,
    mercurialDocument: {
      findFirstOrThrow: async () => ({ id: "document-synthetic", contentHash: createHash("sha256").update(bytes).digest("hex"), storageLocator: "synthetic-locator", issues: [] }),
      update: async (args: unknown) => { documentWrites.push(args); },
    },
    mercurialDocumentOrigin: { findFirst: async () => null },
    mercurialImportTask: {
      update: async (args: { data: { status: string } }) => { taskWrites.push(args); suspended = args.data.status === "suspended"; },
      count: async (args: { where: { status: string | object; documentId?: { in: readonly string[] } } }) =>
        args.where.status === "suspended" ? suspended ? 1 : 0 : args.where.documentId?.in.length === 0 ? 0 : suspended ? 1 : 2,
    },
  };
  // The worker and extractor are real; only the transaction and external HTTP
  // boundaries are synthetic. A dropped fetch seam cannot call the real API.
  vi.spyOn(data, "withMercurialTransaction").mockImplementation(async (_context, operation) => operation(tx as never));
  vi.stubGlobal("fetch", async () => new Response("PRIVATE_UNEXPECTED_TRANSPORT", { status: 503 }));
  vi.spyOn(console, "info").mockImplementation(line => { logs.push(line); });
  vi.spyOn(console, "error").mockImplementation(line => { logs.push(line); });
  const options: ImportDependencies & { maxTasks: number } = {
    maxTasks: 1, identity: { buyerNames: ["Synthetic Restaurant"], buyerTaxIds: [] }, read: async () => bytes,
    // No extract override: use the production dynamic import and real PDF renderer.
    screeningFetch: async (input, init) => {
      screeningCalls++; expect(String(input)).toBe("https://api.openai.com/v1/decisions");
      expect(init?.redirect).toBe("error"); return new Response("PRIVATE_PROVIDER_SENTINEL", { status });
    },
    providerFetch: async () => { financialCalls++; return new Response("PRIVATE_FINANCIAL_SENTINEL", { status: 503 }); },
  };
  const context = { userId: "synthetic-user", establishmentId: "synthetic-tenant" };
  expect(await withRequestLogContext(() => drainImports(context, options))).toEqual({ processed: 1, pending: 1, suspended: true });
  expect(screeningCalls).toBe(1); expect(financialCalls).toBe(0);
  expect(taskWrites).toContainEqual(expect.objectContaining({ data: expect.objectContaining({ status: "suspended", lastErrorCode: "suspended", leaseToken: null, leaseUntil: null }) }));
  expect(documentWrites).toContainEqual(expect.objectContaining({ data: { status: "suspended", issues: ["suspended"] } }));
  expect(await drainImports(context, { ...options, documentIds: [] })).toEqual({ processed: 0, pending: 0, suspended: true });
  expect(screeningCalls).toBe(1);
  expect(logs.join("\n")).not.toMatch(/PRIVATE_|sk-synthetic|synthetic-locator/);
});
