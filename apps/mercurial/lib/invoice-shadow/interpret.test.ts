import { describe, expect, test, vi } from "vitest";
import { assembleRows, interpret, invoiceDate, normalize, numbers, validateJudgment, type ProposedLine } from "./interpret";
import { boundedJson, digest, LIMITS, parseEvidence } from "./evidence";
import { syntheticAnswer, syntheticEvidence, syntheticJudge } from "./test-fixtures";

const hash = digest("synthetic");
const signal = () => new AbortController().signal;
const line: ProposedLine = { id: "r0", evidenceIds: ["synthetic"], description: "Synthetic item", role: "product", quantity: "2", unitPriceHT: "6", lineHT: "12", priceBase: "1", billedUnit: "kg", packUnit: "none", blockers: [] };

describe("canonical evidence and scoped interpretation", () => {
  test("keeps large amounts and zero as occurrence-addressed candidates", () => {
    const e = { id: "a", page: 1, source: "docling" as const, text: "1026.00 12370.59 1 234,56 0" };
    expect(numbers(e).map((x) => x.value)).toEqual(["1026", "12370.59", "1234.56", "0"]);
    for (const v of numbers(e)) expect(e.text.slice(v.start, v.end)).toBe(v.raw);
  });
  test.each([["2025-02-21", "2025-02-21"], ["21/02/2025", "2025-02-21"], ["2025-02-29", undefined], ["29/02/2024", "2024-02-29"], ["invoice 21/02/2025", undefined], ["21/02/25", undefined]])("validates date %s in code", (raw, expected) => {
    expect(invoiceDate(raw!)).toBe(expected);
  });
  test("interprets synthetic cells, retains geometry IDs and never admits prices", async () => {
    const evidence = syntheticEvidence(hash);
    const judge = vi.fn(syntheticJudge);
    const draft = await interpret(evidence, "Example Restaurant", judge, signal(), "2026-09-22");
    expect(draft).toMatchObject({ pipeline: "shadow-v1", admission: "blocked", invoiceDate: "2026-09-01", totalHT: "12", blockers: ["shadow_only"] });
    expect(draft.lines).toHaveLength(1);
    expect(draft.lines[0]).toMatchObject({ evidenceIds: ["c0", "c1", "c2", "c3", "c4"], normalized: { unit: "kg", quantity: "2", unitPriceHT: "6" } });
    for (const [request] of judge.mock.calls) expect(Buffer.byteLength(JSON.stringify(request))).toBeLessThan(LIMITS.requestBytes);
    expect(evidence.elements).toHaveLength(10);
  });
  test("uses only the preferred evidence channel, never doubles OCR/native rows", () => {
    const e = syntheticEvidence(hash);
    e.elements.push(...e.elements.map((s) => ({ ...s, id: `ocr-${s.id}`, source: "tesseract" as const })));
    const native = assembleRows(e).rows;
    e.pages[0]!.preferred = "tesseract";
    const ocr = assembleRows(e).rows;
    expect(ocr).toHaveLength(native.length);
    expect(ocr.every((r) => r.cells.every((c) => c.source === "tesseract"))).toBe(true);
  });
  test("unknown buyer, date and missing required model answers do not qualify", async () => {
    const e = syntheticEvidence(hash);
    const result = await interpret(e, "", async (r) => syntheticAnswer(r, r.questions.kind ? { date: "none" } : {}), signal(), "2026-09-22");
    expect(result.blockers).toEqual(expect.arrayContaining(["shadow_only", "buyer_unverified", "invoice_date_unverified"]));
    await expect(interpret(e, "", async () => ({ model: "jev-1.13.0", answers: {} }), signal(), "2026-09-22")).rejects.toThrow();
  });
  test("rejects out-of-domain choices and unpinned models", async () => {
    await interpret(syntheticEvidence(hash), "", async (r) => {
      const a = syntheticAnswer(r);
      expect(() => validateJudgment({ ...a, model: "jev-latest" }, r)).toThrow("model_version");
      expect(() => validateJudgment({ ...a, answers: { ...a.answers, [Object.keys(a.answers)[0]!]: { choice: "invented", confidence: 1, probabilities: {} } } }, r)).toThrow();
      return a;
    }, signal(), "2026-09-22");
  });
  test("validates hashes, revision, pages, duplicate ids and bounded response streams", async () => {
    const e = syntheticEvidence(hash);
    expect(parseEvidence(e, hash, "test-engine")).toEqual(e);
    expect(() => parseEvidence(e, digest("other"), "test-engine")).toThrow("identity");
    expect(() => parseEvidence(e, hash, "other-engine")).toThrow("identity");
    expect(() => parseEvidence({ ...e, elements: [e.elements[0], e.elements[0]] }, hash, "test-engine")).toThrow("element");
    expect(() => parseEvidence({ ...e, pages: Array(11).fill(e.pages[0]) }, hash, "test-engine")).toThrow("pages");
    await expect(boundedJson(new Response("x".repeat(100)), 10, signal())).rejects.toThrow("response_limit");
    const aborted = new AbortController(); aborted.abort();
    await expect(boundedJson(new Response("{}"), 10, aborted.signal)).rejects.toThrow();
  });
});
describe("economic normalization is deterministic, not a model calculation", () => {
  test("price base 100 and kg-billed descriptive packs", () => {
    expect(normalize({ ...line, quantity: "200", priceBase: "100", packCount: "6", packContent: "0.75", packUnit: "L" }).normalized).toEqual({ unit: "kg", quantity: "200", unitPriceHT: "0.06" });
  });
  test("two cases of six 75-cl bottles", () => {
    expect(normalize({ ...line, billedUnit: "carton", packCount: "6", packContent: "75", packUnit: "cl" }).normalized).toEqual({ unit: "L", quantity: "9", unitPriceHT: "1.33333333" });
  });
  test("bottles already billed individually do not multiply the carton count again", () => {
    expect(normalize({ ...line, billedUnit: "bottle", packCount: "6", packContent: "75", packUnit: "cl" }).normalized?.quantity).toBe("1.5");
  });
  test.each([{ priceBase: "0" }, { lineHT: "11" }, { quantity: "-1" }, { billedUnit: "carton" }, { unitPriceHT: undefined }, { quantity: "0.0000001", unitPriceHT: "1", lineHT: "0.0000001" }])("abstains on incomplete, conflicting and unsupported economics %j", (change) => {
    const result = normalize({ ...line, ...change }); expect(result.normalized).toBeUndefined(); expect(result.blockers.length).toBeGreaterThan(0);
  });
});
