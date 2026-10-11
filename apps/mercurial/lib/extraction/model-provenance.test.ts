import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { extractedInvoiceSchema } from "../contracts";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { responseSchema, responseJsonSchema } from "./response-schema";
import { extractInvoices } from "./index";
import { assessInvoice } from "../pricing/assessment";
import { persistedProviderModel } from "./model-profile";
describe("private model provenance", () => {
  it("strict provider parsing rejects injected provenance and generated schemas omit it", () => {
    for (const extra of [{ sourceContext: { providerModel: "gpt-6-luna", exclusivePages: [1], nativePages: [] } }, { providerModel: "gpt-6-luna" }]) expect(responseSchema.safeParse({ complete: true, processedPages: [1], invoices: [{ ...syntheticInvoice(), ...extra }] }).success).toBe(false);
    expect(JSON.stringify(responseJsonSchema)).not.toContain("providerModel");
    for (const providerModel of [null, "unknown"]) expect(extractedInvoiceSchema.safeParse({ ...syntheticInvoice(), sourceContext: { exclusivePages: [1], nativePages: [], providerModel } }).success).toBe(false);
  });
  it.each(["gpt-6.1-sol"] as const)("persists server %s provenance through recovery and JSON", async model => {
    const bytes = new TextEncoder().encode("%PDF synthetic"); let calls = 0;
    const invoice = syntheticInvoice(); invoice.lines[0]!.netAmount = null;
    const result = await extractInvoices({ id: invoice.documentId, hash: "a".repeat(64), origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes }, { model, trustedIdentity: { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] }, readPdf: async () => [{ page: 1, text: "Facture synthetic", image: null }], renderPage: async () => "data:image/png;base64,AA==", infer: async () => { calls++; return { complete: true, processedPages: [1], invoices: [calls === 1 ? invoice : syntheticInvoice()] }; } });
    expect(calls).toBe(2);
    const saved = extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(result.invoices[0])));
    expect(saved.sourceContext).toEqual({ providerModel: model, exclusivePages: [1], nativePages: [{ page: 1, text: "Facture synthetic" }] });
    expect(persistedProviderModel(saved)).toBe(model);
    const child = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
      import modelModule from './lib/extraction/model-profile.ts';
      const { persistedProviderModel } = modelModule;
      import assessmentModule from './lib/pricing/assessment.ts';
      const { assessInvoice } = assessmentModule;
      const invoice = JSON.parse(process.env.SYNTHETIC_EXTRACTION);
      const assessment = assessInvoice(invoice, { buyerNames: ['Restaurant synthétique'], buyerTaxIds: [] });
      process.stdout.write(JSON.stringify({ model: persistedProviderModel(assessment.extracted), status: assessment.status }));
    `], { cwd: process.cwd(), encoding: "utf8", env: { NODE_ENV: "test", NODE_OPTIONS: process.env.NODE_OPTIONS, PATH: process.env.PATH, OPENCODE_GO_MODEL: "deepseek-v4.1-flash", SYNTHETIC_EXTRACTION: JSON.stringify(saved) } });
    expect(child.status, child.stderr).toBe(0);
    expect(JSON.parse(child.stdout)).toMatchObject({ model });
  });
  it.each(["gpt-6-luna", "deepseek-v4.1-flash"] as const)("retains historical %s bindings through parsing and assessment", model => {
    const saved = extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(syntheticInvoice({ sourceContext: { providerModel: model, exclusivePages: [1], nativePages: [] } }))));
    const assessed = assessInvoice(saved, { buyerNames: ["Restaurant synthétique"], buyerTaxIds: [] });
    expect(persistedProviderModel(assessed.extracted)).toBe(model);
    expect(persistedProviderModel(extractedInvoiceSchema.parse(JSON.parse(JSON.stringify(saved))))).toBe(model);
  });
});
