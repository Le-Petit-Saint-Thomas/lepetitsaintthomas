import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { extractInvoices } from "./index";
import { openaiFinancialFormat } from "./openai-financial-schema";

describe("ordinary OpenAI financial routing", () => {
  it.each([
    { v3: false, repair: false }, { v3: false, repair: true },
    { v3: true, repair: false }, { v3: true, repair: true },
  ])("entry-frozen v3=$v3 repair=$repair preserves its financial format", async ({ v3, repair }) => {
    vi.stubEnv("OPENAI_API_KEY", "synthetic-key");
    for (const key of ["MERCURIAL_SCREENING_PROVIDER", "CLEF_ENDPOINT", "CLEF_SHARED_KEY"]) vi.stubEnv(key, undefined);
    const requests: Record<string, any>[] = [];
    const bytes = new Uint8Array([37, 80, 68, 70]);
    const source = { id: "document-routing", hash: createHash("sha256").update(bytes).digest("hex"),
      origin: { kind: "upload" as const, externalId: null, connectionId: null }, readBytes: async () => bytes };
    try {
      await expect(extractInvoices(source, { provider: "openai", model: "gpt-6-luna", reasoningEffort: "medium", apiRegion: "global",
        nativeSourceVersion: v3 ? "native-source-v3" : undefined,
        readPdf: async () => [{ page: 1, text: "Synthetic source page one", image: null }, { page: 2, text: "Synthetic source page two", image: null }],
        providerFetch: async (_url, init) => {
          requests.push(JSON.parse(init!.body as string));
          if (!repair || requests.length > 1) return new Response("synthetic refusal", { status: 403 });
          return Response.json({ object: "response", id: "resp-routing", model: "gpt-6-luna", status: "completed",
            output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text",
              text: JSON.stringify({ complete: true, processedPages: [1, 2], invoices: [{}] }) }] }] });
        },
      })).rejects.toMatchObject({ code: "suspended" });
      expect(requests).toHaveLength(repair ? 2 : 1);
      for (const body of requests) {
        expect(body.max_output_tokens).toBe(48000);
        expect(body.text.format).toEqual(v3 ? { type: "json_object" } : openaiFinancialFormat);
      }
      if (repair) expect(requests[1]!.input[1].content[0].text).not.toEqual(requests[0]!.input[1].content[0].text);
    } finally { vi.unstubAllEnvs(); }
  });
});
