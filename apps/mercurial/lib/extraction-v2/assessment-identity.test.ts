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

  it("retains independently configured typed legal identifiers separately from untyped IDs", () => {
    const legalIds = [{ kind: "siren", value: "123456789" }, { kind: "fr_vat", value: "FR00123456789" }];
    const configured = { ...identity, buyerPostalIdentities: [{ ...postalIdentity, legalIds }] };
    expect(assessmentIdentitySchema.parse(configured)).toEqual(configured);
  });
  it.each([
    [{ kind: "siren", value: "12345678900001" }],
    [{ kind: "siret", value: "123456789" }],
    [{ kind: "fr_vat", value: "ES00123456789" }],
    [{ kind: "siren", value: "123456789 Camille" }],
    [{ kind: "siren", value: "123456789" }, { kind: "siren", value: "987654321" }],
    [{ kind: "siren", value: "123456789" }, { kind: "siret", value: "98765432100001" }],
    [{ kind: "siret", value: "12345678900001" }, { kind: "siret", value: "12345678900002" }],
    [{ kind: "fr_vat", value: "FR00123456789" }, { kind: "fr_vat", value: "FR01123456789" }],
  ])("rejects malformed or contradictory independently configured legal identifiers %j", (...legalIds) => {
    expect(assessmentIdentitySchema.safeParse({ ...identity, buyerPostalIdentities: [{ ...postalIdentity, legalIds }] }).success).toBe(false);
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
      apiKey: "synthetic-key", trustedIdentity: { ...identity, buyerPostalIdentities: [{ ...postalIdentity,
        legalIds: [{ kind: "siren", value: "123456789" }] }] },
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
    expect(JSON.stringify(body)).not.toContain("123456789");
    expect(JSON.stringify(body)).not.toContain("legalIds");
  });
});
