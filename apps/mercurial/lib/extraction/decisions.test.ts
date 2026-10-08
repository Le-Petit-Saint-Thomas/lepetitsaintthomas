import { describe, expect, it } from "vitest";
import { syntheticDecisionsResponse, syntheticScreeningJpeg as jpeg } from "../testing/synthetic-decisions";
import { normalizeDecisionsResponse, readScreeningConfig, screenInvoiceWithDecisions, type DecisionsConfig } from "./decisions";

const config: DecisionsConfig = { provider: "openai-decisions", key: "sk-synthetic-decisions-key-without-real-credentials", region: "global" };
const document = (count = 1, image = jpeg) => ({ pageCount: count, pages: Array.from({ length: count }, (_, index) => ({ page: index + 1, image })),
  trustedIdentity: { buyerNames: ["Synthetic Restaurant"], buyerTaxIds: [] } });
function sizedJpeg(size: number): string {
  const tiny = Buffer.from(jpeg.split(",")[1]!, "base64");
  return `data:image/jpeg;base64,${Buffer.concat([tiny.subarray(0, -2), Buffer.alloc(size - tiny.length, 1), tiny.subarray(-2)]).toString("base64")}`;
}

describe("bounded direct Decisions adapter", () => {
  it("loads Clef through legacy settings when the new selector is absent", () => {
    expect(readScreeningConfig({})).toBeUndefined();
    expect(readScreeningConfig({ MERCURIAL_CLEF_URL: "https://lpst-mercurial-invoice-screening.synthetic-account.workers.dev/screen",
      MERCURIAL_CLEF_KEY: "synthetic_clef_key_with_32_characters" })).toMatchObject({ provider: "clef" });
  });

  it.each([
    { legacy: {}, expected: undefined },
    { legacy: { MERCURIAL_CLEF_URL: "https://lpst-mercurial-invoice-screening.synthetic-account.workers.dev/screen",
      MERCURIAL_CLEF_KEY: "synthetic_clef_key_with_32_characters" }, expected: { provider: "clef",
        url: "https://lpst-mercurial-invoice-screening.synthetic-account.workers.dev/screen", key: "synthetic_clef_key_with_32_characters" } },
  ])("does not let unused OpenAI credentials alter legacy screening selection %#", ({ legacy, expected }) => {
    expect(readScreeningConfig({ ...legacy, OPENAI_API_KEY: "unused-synthetic-openai-key", OPENAI_API_REGION: "eu" }))
      .toEqual(expected);
  });

  it.each([1, 4])("sends all %i unchanged pages in input order", async count => {
    let sent: { input: { content: { type: string; text?: string; image_url?: string }[] }[] } | undefined;
    const screened = await screenInvoiceWithDecisions(document(count), { config, fetch: async (_input, init) => {
      sent = JSON.parse(String(init?.body)); return Response.json(syntheticDecisionsResponse());
    } });
    expect(screened.result.pages).toEqual(count === 1 ? [1] : [1, 2, 3, 4]);
    expect(sent?.input[0]?.content.slice(1)).toEqual(Array.from({ length: count }, (_, index) => [
      { type: "input_text", text: `Document page ${index + 1} of ${count}.` }, { type: "input_image", image_url: jpeg },
    ]).flat());
  });

  it.each([
    ["document prefix", () => ({ ...document(4), pageCount: 5 }), "limit"],
    ["missing page", () => ({ ...document(2), pages: document().pages }), "invalid_request"],
    ["reordered pages", () => ({ ...document(2), pages: document(2).pages.reverse() }), "invalid_request"],
    ["remote image", () => document(1, "https://private.example/source"), "invalid_request"],
    ["unknown buyer", () => ({ ...document(), trustedIdentity: { buyerNames: [], buyerTaxIds: [] } }), "invalid_request"],
    ["oversized image", () => document(1, sizedJpeg(4 * 1024 * 1024 + 1)), "limit"],
    ["oversized aggregate", () => document(3, sizedJpeg(3 * 1024 * 1024)), "limit"],
  ])("rejects %s before sending a request", async (_reason, input, code) => {
    let calls = 0;
    await expect(screenInvoiceWithDecisions(input(), { config, fetch: async () => { calls++; return Response.json(syntheticDecisionsResponse()); } }))
      .rejects.toMatchObject({ code });
    expect(calls).toBe(0);
  });

  it("accepts the existing per-image boundary without changing a byte", async () => {
    const image = sizedJpeg(4 * 1024 * 1024);
    let transmitted = "";
    await screenInvoiceWithDecisions(document(1, image), { config, fetch: async (_input, init) => {
      transmitted = JSON.parse(String(init?.body)).input[0].content[2].image_url; return Response.json(syntheticDecisionsResponse());
    } });
    expect(transmitted).toBe(image);
  });

  it("binds identity and policy separately from probability or answer ordering", async () => {
    const first = await screenInvoiceWithDecisions(document(), { config, fetch: async () => Response.json(syntheticDecisionsResponse()) });
    const reordered = syntheticDecisionsResponse(); reordered.answers.reverse();
    const same = await screenInvoiceWithDecisions(document(), { config, fetch: async () => Response.json(reordered) });
    const changed = await screenInvoiceWithDecisions({ ...document(), trustedIdentity: { buyerNames: ["Other Synthetic Restaurant"], buyerTaxIds: [] } },
      { config, fetch: async () => Response.json(syntheticDecisionsResponse()) });
    expect(same.identityPolicyHash).toBe(first.identityPolicyHash);
    expect(changed.identityPolicyHash).not.toBe(first.identityPolicyHash);
    expect(same.result.documentType.choice).toBe("invoice");
    expect(same.result.buyerRole.choice).toBe("buyer");
  });

  it("rejects an internally contradictory usage total", () => {
    const response = syntheticDecisionsResponse(); response.usage.total_tokens = 119;
    expect(() => normalizeDecisionsResponse(response, [1])).toThrow();
  });

  it("cancels before dispatch without calling the transport", async () => {
    const controller = new AbortController(); controller.abort(); let calls = 0;
    await expect(screenInvoiceWithDecisions(document(), { config, signal: controller.signal,
      fetch: async () => { calls++; return Response.json(syntheticDecisionsResponse()); } })).rejects.toMatchObject({ code: "timeout" });
    expect(calls).toBe(0);
  });
});
