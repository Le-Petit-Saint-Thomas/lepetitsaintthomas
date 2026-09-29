import { describe, expect, it } from "vitest";
import { assessmentIdentitySchema } from "../contracts";
import { inferWithDeepSeek } from "./provider";

const postalIdentity = {
  version: "official-postal-2026-09-01",
  sourceUrl: "https://restaurant.example/legal",
  buyerNames: ["Restaurant synthétique"],
  addressLines: ["12 rue Exemple", "75001 Ville Exemple"],
  countryNames: ["France"],
};
const identity = { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [], buyerPostalIdentities: [postalIdentity] };

describe("independent buyer postal configuration", () => {
  it("retains a versioned official postal record separately from approved buyer aliases", () => {
    const result = assessmentIdentitySchema.safeParse(identity);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(identity);
  });

  it("keeps existing identity configurations compatible", () => {
    const prior = { buyerNames: identity.buyerNames, buyerTaxIds: [] };
    expect(assessmentIdentitySchema.parse(prior)).toEqual(prior);
  });

  it.each([
    { version: "" }, { sourceUrl: "not a URL" }, { buyerNames: [] },
    { addressLines: [] }, { addressLines: [" "] },
    { buyerNames: ["Another business"] },
    { addressLines: Array.from({ length: 9 }, () => "12 rue Exemple") },
  ])("rejects unversioned, incomplete or unapproved postal configuration: %j", (invalid) => {
    expect(assessmentIdentitySchema.safeParse({ ...identity,
      buyerPostalIdentities: [{ ...postalIdentity, ...invalid }],
    }).success).toBe(false);
  });

  it("does not disclose independent postal verification data to the financial model", async () => {
    let body: Record<string, unknown> | undefined;
    await inferWithDeepSeek([{ page: 1, text: "Synthetic invoice", image: null }], "source-hash", {
      apiKey: "synthetic-key", trustedIdentity: identity,
      fetch: async (_input, init) => {
        body = JSON.parse(String(init?.body));
        return new Response(JSON.stringify({ model: "deepseek-v4.1-flash", choices: [
          { finish_reason: "stop", message: { content: "{}" } },
        ] }), { status: 200 });
      },
    });
    const content = (body!.messages as Array<{ content: Array<{ text?: string }> }>)[1]!.content;
    const context = content.find(item => item.text?.startsWith("TRUSTED_RESTAURANT_IDENTITY\n"))!.text!;
    expect(JSON.parse(context.split("\n")[1]!)).toEqual({ buyerNames: identity.buyerNames, buyerTaxIds: [] });
    expect(JSON.stringify(body)).not.toContain(postalIdentity.sourceUrl);
    expect(JSON.stringify(body)).not.toContain(postalIdentity.addressLines[0]);
  });
});
