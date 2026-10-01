import { afterEach, expect, it, vi } from "vitest";
import * as data from "../v2/data";
import { extractInvoices } from "../extraction-v2";
import { nativePartyPdf } from "../testing/native-party-pdf";
import { processNextImport } from "./index";

vi.mock("server-only", () => ({}));
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

// Catches dropped explicit worker effort by observing the real extractor's wire body.
it.each(["high", "max"] as const)("carries explicit direct %s from the ordinary worker to the real transport", async reasoningEffort => {
  vi.stubEnv("INVOICE_AI_PROVIDER", "opencode-go");
  vi.stubEnv("INVOICE_AI_REASONING_EFFORT", reasoningEffort === "high" ? "max" : "high");
  vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-direct-key");
  const documentWrites: unknown[] = []; const taskWrites: unknown[] = [];
  let queries = 0; const requests: Request[] = [];
  const tx = {
    $queryRaw: async () => ++queries === 1 ? [] : [{ id: "task-synthetic", documentId: "document-synthetic", attempts: 1 }],
    $executeRaw: async () => 1,
    v2Document: {
      findFirstOrThrow: async () => ({ id: "document-synthetic", contentHash: "0".repeat(64), storageLocator: "synthetic-locator" }),
      update: async (args: unknown) => { documentWrites.push(args); },
    },
    v2DocumentOrigin: { findFirst: async () => null },
    v2ImportTask: { update: async (args: unknown) => { taskWrites.push(args); } },
  };
  // Mock only the transaction boundary: run real worker claims, fences and state updates.
  vi.spyOn(data, "withV2Transaction").mockImplementation(async (_context, operation) => operation(tx as never));
  const receipt = await processNextImport({ userId: "synthetic-user", establishmentId: "synthetic-tenant" }, {
    provider: "deepseek", model: "deepseek-v4.1-flash", reasoningEffort,
    identity: { buyerNames: ["Restaurant Exemple"], buyerTaxIds: [] },
    read: async () => nativePartyPdf(),
    extract: extractInvoices,
    providerFetch: async (url, init) => {
      requests.push(new Request(url, init));
      return new Response("synthetic refusal", { status: 403 });
    },
  });
  expect(receipt).toEqual({ documentId: "document-synthetic", taskId: "task-synthetic", status: "suspended" });
  expect(requests).toHaveLength(1);
  expect(requests[0]!.url).toBe("https://api.deepseek.com/chat/completions");
  expect(await requests[0]!.json()).toMatchObject({ model: "deepseek-flash", reasoning_effort: reasoningEffort });
  expect(taskWrites).toContainEqual(expect.objectContaining({ data: expect.objectContaining({ status: "suspended", lastErrorCode: "suspended" }) }));
  expect(documentWrites).toContainEqual(expect.objectContaining({ data: { status: "suspended", issues: ["suspended"] } }));
});
