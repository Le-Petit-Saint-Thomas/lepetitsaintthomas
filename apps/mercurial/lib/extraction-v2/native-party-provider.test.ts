import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { nativePartySelectionSchema, type NativePartyCatalog, type NativePartySelection } from "../contracts";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { inferNativePartySelection } from "./native-party-provider";
import { readPdf, type PdfPage } from "./pdf";

const bytes = syntheticPdf(["Fournisseur synthese", "8 rue Exemple", "", "", "Restaurant exemple", "9 rue Exemple",
  "", "", "Facture TEST-001", "Date facture : 01/09/2026"]);
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
const sourceHash = hash(bytes);
const png = Buffer.from("synthetic page image");
const image = `data:image/png;base64,${png.toString("base64")}`;
let page: PdfPage;
let catalog: NativePartyCatalog;
const options = { apiKey: "synthetic-key", documentId: "document-a", invoiceId: "invoice-a", observedNumber: "TEST-001" };

function choice(): NativePartySelection {
  const [issuer, buyer, frame] = catalog.regions.map(region => region.id);
  return { assignments: [{ regionId: issuer!, role: "legal_issuer" }, { regionId: buyer!, role: "billing" },
    { regionId: frame!, role: "invoice_metadata" }], billingRegionId: buyer!, issuerLegalRegionIds: [issuer!],
    invoiceAnchorRegionIds: [frame!], judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer",
      nativeRemainder: "accounted", imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" },
    conflicts: [], issues: [] };
}
const envelope = (value: unknown = { complete: true, selection: choice() }, finish = "stop", model = "deepseek-v4.1-flash") =>
  JSON.stringify({ model, choices: [{ finish_reason: finish, message: { content: typeof value === "string" ? value : JSON.stringify(value) } }] });
beforeAll(async () => {
  page = { ...(await readPdf(bytes))[0]!, image };
  catalog = buildNativePartyCatalog(page, sourceHash)!;
});

async function sentResponseContract() {
  let body = "";
  await inferNativePartySelection(page, catalog, { ...options, fetch: async (_input, init) => {
    body = String(init?.body);
    return new Response(envelope());
  } });
  const system = JSON.parse(body).messages[0].content as string;
  const contract = system.match(/<OUTPUT_JSON_SCHEMA>([^]*?)<\/OUTPUT_JSON_SCHEMA>/);
  expect(contract).not.toBeNull();
  return JSON.parse(contract![1]!);
}

describe("native party provider", () => {
  it("defines the issuer-relation referent in the emitted contract without changing accepted JSON shape", async () => {
    const contract = await sentResponseContract();
    const relation = contract.properties.selection.properties.judgments.properties.legalIssuerRelation;
    expect(relation.enum).toEqual(["same_issuer", "different_party", "unknown", "conflicting"]);
    expect(relation.description).toEqual(expect.stringMatching(/same invoice seller/i));
    expect(relation.description).toMatch(/not.*seller.*billed buyer/i);
    expect(relation.description).toMatch(/sole unambiguous complete legal footer.*same_issuer/i);
    const withoutDescriptions = JSON.parse(JSON.stringify(contract, (key, value) => key === "description" ? undefined : value));
    expect(withoutDescriptions).toEqual(z.toJSONSchema(z.strictObject({ complete: z.boolean(), selection: nativePartySelectionSchema }), { target: "draft-7" }));
  });

  it("defines unresolved role problems and the labelled-contact exception on the emitted conflict and issue fields", async () => {
    const fields = (await sentResponseContract()).properties.selection.properties;
    for (const field of [fields.conflicts, fields.issues]) {
      expect(field.description).toEqual(expect.stringMatching(/unresolved actual role\/source/i));
      expect(field.description).toMatch(/explicitly labelled attention\/contact line is allowed/i);
      expect(field.description).toMatch(/unmarked coaddressees.*competing recipients/i);
    }
    expect(fields.conflicts.description).toMatch(/presence alone is not a conflict/i);
    expect(fields.issues.description).toMatch(/not by itself an issue/i);
    expect(fields.issues.description).toMatch(/empty array when no unresolved problem remains/i);
  });

  it("sends the entire compact catalog and full image with Max thinking, then binds server hashes", async () => {
    let body = ""; let url = "";
    const raw = envelope();
    const fetch: typeof globalThis.fetch = async (input, init) => { url = String(input); body = String(init?.body); return new Response(raw); };
    const observed = await inferNativePartySelection(page, catalog, { ...options, fetch,
      trustedIdentity: { buyerNames: ["DO_NOT_LEAK"] }, previousParties: "DO_NOT_LEAK" } as typeof options);
    const request = JSON.parse(body);
    expect(url).toBe("https://opencode.ai/zen/go/v1/chat/completions");
    expect(request).toMatchObject({ model: "deepseek-v4.1-flash", thinking: { type: "enabled" }, reasoning_effort: "max",
      max_tokens: 24_000, response_format: { type: "json_object" } });
    expect(request).not.toHaveProperty("temperature");
    expect(body).not.toContain("DO_NOT_LEAK");
    expect(request.messages[1].content[1]).toEqual({ type: "image_url", image_url: { url: image } });
    expect(request.messages[0].content).toContain("Decorative raster branding that adds no new party, legal identity or invoice-role information");
    expect(request.messages[0].content).toContain("relevant_text or unknown");
    const projection = JSON.parse(request.messages[1].content[0].text).catalog;
    expect(projection.regions.map((region: { id: string }) => region.id)).toEqual(catalog.regions.map(region => region.id));
    expect(projection.baselineRows).toHaveLength(catalog.baselineRows.length);
    expect(projection).not.toHaveProperty("nativeLayout");
    expect(projection.catalogHash).toBe(catalog.catalogHash);
    expect(observed).toMatchObject({ sourceHash, catalogHash: catalog.catalogHash, imageHash: hash(png),
      requestHash: hash(body), responseHash: hash(raw), documentId: "document-a", invoiceId: "invoice-a", page: 1,
      selection: choice() });
  });

  it("accepts canonical font ordering while binding the unchanged source page", async () => {
    const reordered = structuredClone(page);
    reordered.nativeLayout!.fonts.push({ name: "Unused-F0", ascent: 0.8, descent: -0.2, vertical: false });
    const rebuilt = buildNativePartyCatalog(reordered, sourceHash)!;
    const observed = await inferNativePartySelection(reordered, rebuilt, { ...options,
      fetch: async () => new Response(envelope()) });
    expect(observed.catalogHash).toBe(rebuilt.catalogHash);
  });

  const invalidCases: Array<[string, () => unknown, string, string?, string?]> = [
    ["unknown schema key", () => ({ complete: true, selection: { ...choice(), seller: "forged" } }), "invalid_response"],
    ["missing region", () => ({ complete: true, selection: { ...choice(), assignments: choice().assignments.slice(1) } }), "invalid_response"],
    ["foreign region", () => ({ complete: true, selection: { ...choice(), billingRegionId: "foreign" } }), "invalid_response"],
    ["truncated completion", () => ({ complete: true, selection: choice() }), "incomplete", "length"],
    ["malformed content", () => "{not-json", "invalid_response"],
    ["wrong model", () => ({ complete: true, selection: choice() }), "invalid_response", "stop", "different-model"],
  ];
  it.each(invalidCases)("rejects %s without repairing the response", async (_name, value, code, finish = "stop", model = "deepseek-v4.1-flash") => {
    await expect(inferNativePartySelection(page, catalog, { ...options, fetch: async () => new Response(envelope(value(), finish, model)) }))
      .rejects.toMatchObject({ code });
  });

  it.each([[401, "suspended"], [429, "suspended"], [500, "network"]] as const)("classifies HTTP %i as %s", async (status, code) => {
    await expect(inferNativePartySelection(page, catalog, { ...options,
      fetch: async () => new Response("", { status }) })).rejects.toMatchObject({ code });
  });

  it("rejects a stale source layout and an exhausted deadline before transport", async () => {
    const fetch = vi.fn(async () => new Response(envelope()));
    await expect(inferNativePartySelection({ ...page, text: "changed" }, catalog, { ...options, fetch }))
      .rejects.toMatchObject({ code: "invalid_response" });
    await expect(inferNativePartySelection(page, catalog, { ...options, fetch, timeoutMs: 0 }))
      .rejects.toMatchObject({ code: "timeout" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("bounds streamed provider bytes and aborts on caller cancellation", async () => {
    await expect(inferNativePartySelection(page, catalog, { ...options,
      fetch: async () => new Response("x".repeat(350_001)) })).rejects.toMatchObject({ code: "limit" });
    const controller = new AbortController();
    const pending = inferNativePartySelection(page, catalog, { ...options, signal: controller.signal,
      fetch: async (_input, init) => new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true })) });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "timeout" });
  });
});
