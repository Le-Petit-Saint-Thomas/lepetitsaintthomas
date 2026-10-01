import { afterEach, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import * as data from "../v2/data";
import { extractInvoices } from "../extraction-v2";
import { nativePartyPdf } from "../testing/native-party-pdf";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { printed, syntheticInvoice } from "../test-fixtures/v2";
import { processNextImport, type ImportDependencies } from "./index";
import type { ProviderCallDiagnostic } from "../extraction-v2/provider-diagnostics";
import { logRef, withRequestLogContext } from "../server-log";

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

it.each(["record", "throw", "mutate", "reject"] as const)("ordinary default worker correlates frozen financial/party diagnostics with a %s observer", async behavior => {
  const events: ProviderCallDiagnostic[] = [];
  const logLines: string[] = [];
  vi.spyOn(console, "info").mockImplementation(line => { logLines.push(line); });
  vi.spyOn(console, "error").mockImplementation(line => { logLines.push(line); });
  const replacedObserver = vi.fn();
  vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", "visual");
  vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-direct-key");
  const bytes = syntheticPdf([
    "Fournisseur synthetique", "8 avenue des Nuages", "69001 Ville Fictive", "TVA FR00000000000",
    "", "", "Facture SYN-2026-001", "Date facture : 01/09/2026", "", "",
    "Restaurant synthetique", "12 rue des Tests", "75001 Ville Exemple", "France", "", "",
    "Designation Quantite PU HT Montant HT", "Cafe synthetique 8 kg 30.52 195.36", "", "", "Total HT : 195.36",
  ]);
  let queries = 0; const requests: Request[] = [];
  const tx = {
    $queryRaw: async () => ++queries === 1 ? [] : [{ id: "task-synthetic", documentId: "document-synthetic", attempts: 1 }],
    $executeRaw: async () => 1,
    v2Document: {
      findFirstOrThrow: async () => ({ id: "document-synthetic", contentHash: createHash("sha256").update(bytes).digest("hex"), storageLocator: "synthetic-locator" }),
      update: async () => undefined,
    },
    v2DocumentOrigin: { findFirst: async () => null },
    v2ImportTask: { update: async () => undefined },
  };
  vi.spyOn(data, "withV2Transaction").mockImplementation(async (_context, operation) => operation(tx as never));
  const options: ImportDependencies = {
    onProviderDiagnostic: event => {
      events.push(structuredClone(event));
      if (behavior === "throw") throw new Error("private observer text");
      if (behavior === "mutate") Object.assign(event, { effort: "max", outcome: "success", privateText: "secret" });
      if (behavior === "reject") return Promise.reject(new Error("private rejected observer"));
    },
    provider: "deepseek", reasoningEffort: "high",
    identity: { buyerNames: ["Restaurant synthetique"], buyerTaxIds: [], buyerPostalIdentities: [{
      version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant synthetique"],
      addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"],
    }] },
    read: async () => {
      options.onProviderDiagnostic = replacedObserver;
      vi.stubEnv("INVOICE_AI_PARTY_REVIEW_MODE", "native");
      vi.stubEnv("INVOICE_AI_REASONING_EFFORT", "max");
      return bytes;
    },
    // No extract override: exercise the worker's production dynamic import.
    providerFetch: async (url, init) => {
      requests.push(new Request(url, init));
      if (requests.length > 1) return new Response("synthetic refusal", { status: 403 });
      return new Response(JSON.stringify({ model: "deepseek-flash", choices: [{ finish_reason: "stop", message: {
        content: JSON.stringify({ complete: true, processedPages: [1], invoices: [syntheticInvoice({
          seller: { name: printed("Fournisseur synthetique"), address: printed("8 avenue des Nuages, 69001 Ville Fictive, France"), taxId: printed("FR00000000000") },
          buyer: { name: printed("Restaurant synthetique"), address: null, taxId: null },
        })] }),
      } }] }));
    },
  };
  const receipt = await withRequestLogContext(() => processNextImport({ userId: "synthetic-user", establishmentId: "synthetic-tenant" }, options));
  expect(receipt?.status).toBe("suspended");
  expect(replacedObserver).not.toHaveBeenCalled();
  expect(events.map(event => [event.stage, event.phase, event.outcome])).toEqual([
    ["financial", "start", "dispatched"], ["financial", "settle", "success"],
    ["visual-party", "start", "dispatched"], ["visual-party", "settle", "suspended"],
  ]);
  expect(events.every(event => event.provider === "deepseek" && event.effort === "high")).toBe(true);
  const providerLogs = logLines.map(line => JSON.parse(line)).filter(line => line.event === "ai.provider");
  expect(providerLogs).toHaveLength(4);
  expect(new Set(providerLogs.map(line => line.jobId)).size).toBe(1);
  expect(new Set(providerLogs.map(line => line.requestId)).size).toBe(1);
  for (const line of providerLogs) expect(line).toMatchObject({
    documentRef: logRef("document-synthetic"), tenantRef: logRef("synthetic-tenant"), actorRef: logRef("synthetic-user"),
    providerCall: { provider: "deepseek", effort: "high" },
  });
  expect(JSON.stringify(providerLogs)).not.toMatch(/synthetic-tenant|synthetic-user|document-synthetic|synthetic-locator|private observer|private rejected|secret/);
  expect(requests).toHaveLength(2);
  const partyRequest = await requests[1]!.json();
  expect(partyRequest).toMatchObject({ model: "deepseek-flash", reasoning_effort: "high" });
  expect(partyRequest.messages[1].content[0].text).toContain("Document ID:");
  expect(partyRequest.messages[1].content[0].text).toContain("Invoice locators:");
});
