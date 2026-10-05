import { afterEach, describe, expect, test, vi } from "vitest";
import { createHash } from "node:crypto";
import type { InvoiceLine, Product } from "../types";
import {
  classifyWithTypeSafe,
  matchProductWithTypeSafe,
  requireTypeSafeClient,
  setTypeSafeClientForTests,
  structureInvoiceWithTypeSafe,
  verifyLineWithTypeSafe,
  TYPESAFE_MISSING_KEY_ERROR,
  TYPESAFE_STRUCTURE_ERROR,
} from "./typesafe";
import { FLATTENED_OCR_INVOICE, flattenedInvoiceTypeSafeMock, mockTypeSafeClient } from "./test-fixtures";

const line = { id: "line-test", documentId: "doc-test", originalDescription: "Farine", supplier: "Example", evidence: { source: "ocr", text: "Farine 2 kg 6,00 12,00" } } as InvoiceLine;
const products = [{ id: "flour", name: "Farine", aliases: ["Farine T65"], unit: "kg" }] as Product[];

function classification(confidence = 0.99, purchase = 0.99) {
  return { model: "jev-1.13.0", answers: {
    document_kind: { type: "choice", choice: "invoice", confidence, probabilities: { invoice: 1 } },
    has_purchase_evidence: { type: "noul", noul: purchase },
  }, usage: { input_tokens: 1, output_tokens: 1 } };
}

afterEach(() => {
  setTypeSafeClientForTests(undefined);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("TypeSafe / Jev", () => {
  test("exige une clé TypeSafe en production", async () => {
    vi.stubEnv("TYPESAFE_API_KEY", "");
    await expect(requireTypeSafeClient()).rejects.toThrow(TYPESAFE_MISSING_KEY_ERROR);
  });

  test("reconstitue des lignes d'achat depuis un OCR aplati", async () => {
    setTypeSafeClientForTests(flattenedInvoiceTypeSafeMock());
    const recovered = await structureInvoiceWithTypeSafe(FLATTENED_OCR_INVOICE, { id: "doc-ocr", evidenceSource: "ocr" });
    expect(recovered.supplier).toMatch(/moulin du val/i);
    expect(recovered.invoiceDate).toBe("2026-03-12");
    expect(recovered.totals).toMatchObject({ ht: 58.5, vat: 7.51, ttc: 66.01 });
    expect(recovered.lines).toHaveLength(2);
    expect(recovered.lines.map((line) => line.quantity).sort()).toEqual([1, 4]);
    const farine = recovered.lines.find((line) => /farine t65/i.test(line.originalDescription));
    expect(farine).toMatchObject({ quantity: 4, unitPriceHT: 12.4, totalHT: 49.6, status: "confirmed" });
    expect(recovered.lines.every((line) => line.evidence.source === "ocr")).toBe(true);
  });

  test("missing SDK answers remain missing evidence, never invented amounts or products", async () => {
    setTypeSafeClientForTests(mockTypeSafeClient(() => ({ model: "jev-latest", answers: {} })));
    expect((await structureInvoiceWithTypeSafe(FLATTENED_OCR_INVOICE, { id: "doc-skip" })).lines).toEqual([]);
    expect((await classifyWithTypeSafe("synthetic")).kind).toBe("unknown");
    expect((await verifyLineWithTypeSafe(line, "synthetic"))?.questions).toEqual({ line_supported: 0, packaging_sufficient: 0 });
    expect((await matchProductWithTypeSafe(line, products)).productId).toBeUndefined();
  });

  test.each([[0.62, 0.72, "invoice"], [0.619, 0.99, "unknown"], [0.99, 0.719, "unknown"]])("keeps classification thresholds %s / %s", async (confidence, purchase, expected) => {
    setTypeSafeClientForTests(mockTypeSafeClient(() => classification(Number(confidence), Number(purchase))));
    const result = await classifyWithTypeSafe("synthetic");
    expect(result.kind).toBe(expected);
    expect(result.evidence).toMatchObject({ model: "jev-1.13.0", confidence, questions: { has_purchase_evidence: purchase } });
  });

  test.each([0.719, 0.72])("keeps product threshold %s and semantic evidence", async (confidence) => {
    setTypeSafeClientForTests(mockTypeSafeClient(() => ({ model: "jev-1.13.0", answers: {
      product_match: { type: "choice", choice: "flour", confidence, probabilities: { flour: 1, none: 0 } },
    } })));
    const result = await matchProductWithTypeSafe(line, products);
    expect(result.productId).toBe(confidence >= 0.72 ? "flour" : undefined);
    expect(result.evidence).toEqual({ provider: "typesafe", model: "jev-1.13.0", confidence, probabilities: { flour: 1, none: 0 } });
  });

  test("builders preserve all four pre-migration synthetic wire payloads", async () => {
    const hashes: string[] = [];
    setTypeSafeClientForTests(mockTypeSafeClient((request) => {
      hashes.push(createHash("sha256").update(JSON.stringify(request)).digest("hex"));
      return { model: "jev-latest", answers: {} };
    }));
    await classifyWithTypeSafe(FLATTENED_OCR_INVOICE);
    await verifyLineWithTypeSafe(line, FLATTENED_OCR_INVOICE);
    await matchProductWithTypeSafe(line, products);
    await structureInvoiceWithTypeSafe(FLATTENED_OCR_INVOICE, { id: "doc-test" });
    expect(hashes).toEqual([
      "92404ce645f709d5069fc4a77c67b956d052c8d7f414acfb795a1a9379e4cebc",
      "d93dbc346cec7f5a5a12c1166b20927e7d8bd69ee210c53062485c72ba86abab",
      "0464a9a42d69855a001b53a416aca4cdbafd3eef8f15325ae3d77622ae026a3f",
      "7256fc96e0e81d4c70d01eb72b4f22efb28705d7f690a4caadec85855ca7bf8a",
    ]);
  });

  test.each([408, 429, 503])("preserves legacy SDK retries for HTTP %s without private debug logs", async (status) => {
    vi.stubEnv("TYPESAFE_API_KEY", "synthetic-key");
    vi.stubEnv("TYPESAFE_DEFAULT_MODEL", "not-the-legacy-model");
    vi.stubEnv("TYPESAFE_LOG_LEVEL", "debug");
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    const fetch = vi.fn()
      .mockImplementationOnce(async () => new Response("synthetic private error", { status, headers: { "retry-after-ms": "0" } }))
      .mockImplementationOnce(async () => new Response("synthetic private error", { status, headers: { "retry-after-ms": "0" } }))
      .mockImplementationOnce(async () => Response.json(classification()));
    vi.stubGlobal("fetch", fetch);
    const client = await requireTypeSafeClient();
    expect(client).toMatchObject({ defaultModel: "jev-latest", timeout: 30_000, retry: { maxRetries: 2 }, logLevel: "off" });
    expect((await classifyWithTypeSafe("synthetic private source")).kind).toBe("invoice");
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).model).toBe("jev-latest");
    expect(new Headers(fetch.mock.calls[2]![1].headers).get("X-TypeSafe-Retry-Count")).toBe("2");
    expect(debug).not.toHaveBeenCalled();
  });

  test("keeps the legacy 30-second per-attempt deadline and two timeout retries", async () => {
    vi.useFakeTimers();
    vi.stubEnv("TYPESAFE_API_KEY", "synthetic-key");
    const signals: AbortSignal[] = [];
    const fetch = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      signals.push(init.signal!);
      init.signal!.addEventListener("abort", () => reject(init.signal!.reason), { once: true });
    }));
    vi.stubGlobal("fetch", fetch);
    const result = classifyWithTypeSafe("synthetic");
    await vi.advanceTimersByTimeAsync(29_999);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(signals[0]!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0]!.aborted).toBe(true);
    await vi.runAllTimersAsync();
    expect(await result).toEqual({});
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test("SDK failures retain the legacy fail-closed and sanitized error policy", async () => {
    setTypeSafeClientForTests(mockTypeSafeClient(() => { throw new Error("synthetic private provider failure"); }));
    expect(await classifyWithTypeSafe("synthetic")).toEqual({});
    expect(await verifyLineWithTypeSafe(line, "synthetic")).toBeUndefined();
    expect(await matchProductWithTypeSafe(line, products)).toEqual({});
    await expect(structureInvoiceWithTypeSafe(FLATTENED_OCR_INVOICE, {})).rejects.toThrow(TYPESAFE_STRUCTURE_ERROR);
  });
});
