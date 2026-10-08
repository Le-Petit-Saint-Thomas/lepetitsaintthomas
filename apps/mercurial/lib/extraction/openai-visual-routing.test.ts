import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";

describe("ordinary OpenAI visual guidance routing", () => {
  it.each(["ordinary-openai", "v3-openai", "deepseek"] as const)("limits literal guidance to the selected ordinary profile: %s", async mode => {
    vi.stubEnv("OPENAI_API_KEY", "synthetic-key"); vi.stubEnv("DEEPSEEK_API_KEY", "synthetic-key");
    for (const key of ["MERCURIAL_SCREENING_PROVIDER", "CLEF_ENDPOINT", "CLEF_SHARED_KEY"]) vi.stubEnv(key, undefined);
    const bytes = new Uint8Array([37, 80, 68, 70]); const bodies: any[] = [];
    const source = { id: "document-synthetic", hash: createHash("sha256").update(bytes).digest("hex"),
      origin: { kind: "upload" as const, externalId: null, connectionId: null }, readBytes: async () => bytes };
    const value = { complete: true, processedPages: [1, 2], invoices: [syntheticInvoice({ pages: [1, 2], nonBilledAmounts: [],
      lines: [syntheticLine({ nonContentMeasurements: [] })] })] };
    try {
      const work = extractInvoices(source, { provider: mode === "deepseek" ? "deepseek" : "openai",
        model: mode === "deepseek" ? "deepseek-v4.1-flash" : "gpt-6-luna", reasoningEffort: mode === "deepseek" ? "high" : "medium", apiRegion: "global",
        partyReviewMode: "visual", nativeSourceVersion: mode === "v3-openai" ? "native-source-v3" : undefined,
        trustedIdentity: { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [], buyerPostalIdentities: [{
          version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant synthétique"],
          addressLines: ["12 rue Synthétique", "44000 Exemple"], countryNames: ["France"], legalIds: [{ kind: "siren", value: "123456789" }],
        }] },
        readPdf: async () => [1, 2].map(page => ({ page, text: "Facture SYN-2026-001", image: null })),
        renderPage: async () => "data:image/png;base64,AA==", providerFetch: async (_url, init) => {
          const body = JSON.parse(init!.body as string); bodies.push(body);
          if ((body.max_tokens ?? body.max_output_tokens) === 24000) return new Response("", { status: 403 });
          return Response.json(mode === "deepseek" ? { model: "deepseek-flash", choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }] }
            : { object: "response", id: "resp-synthetic", model: "gpt-6-luna", status: "completed", output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(value) }] }] });
        },
      });
      if (mode === "v3-openai") await work;
      else await expect(work).rejects.toMatchObject({ code: "suspended" });
      const visuals = bodies.filter(body => (body.max_tokens ?? body.max_output_tokens) === 24000);
      if (mode === "v3-openai") {
        expect(visuals).toHaveLength(0); // Unsupported two-page V3 has no visual admission path.
        expect(bodies.every(body => body.text.format.type === "json_object")).toBe(true);
        return;
      }
      expect(visuals).toHaveLength(1);
      const system = mode === "deepseek" ? visuals[0].messages[0].content : visuals[0].input[0].content[0].text;
      expect(system.includes("postcode and town printed on the same physical line")).toBe(mode === "ordinary-openai");
    } finally { vi.unstubAllEnvs(); }
  });
});
