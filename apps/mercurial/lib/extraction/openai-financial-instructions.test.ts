import { describe, expect, it } from "vitest";
import { renderCodexFinancialSystem, renderOpenAiFinancialSystem } from "./openai-financial-instructions";

const legacy = `Before\n<OUTPUT_JSON_SCHEMA>\n{"old":true}\n</OUTPUT_JSON_SCHEMA>\nThe optional nonContentMeasurements array records source-supported object attributes separately from product contents. Keep other measurement rules. Omit nonBilledAmounts or use [] when absent. After`;

describe("ordinary OpenAI financial instructions", () => {
  it("embeds the exact strict schema and requires empty observation arrays", () => {
    const schema = Object.freeze({ type: "object", properties: { invoices: { type: "array" } } });
    const result = renderOpenAiFinancialSystem(legacy, schema);
    expect(JSON.parse(result.split("<OUTPUT_JSON_SCHEMA>\n")[1]!.split("\n</OUTPUT_JSON_SCHEMA>")[0]!)).toEqual(schema);
    expect(result).not.toContain('"old":true');
    expect(result).not.toContain("optional nonContentMeasurements");
    expect(result).not.toContain("Omit nonBilledAmounts");
    expect(result).toContain("required nonContentMeasurements");
    expect(result).toContain("Always include nonBilledAmounts; use [] when absent");
    expect(result).toContain("Keep other measurement rules.");
    expect(schema).toEqual({ type: "object", properties: { invoices: { type: "array" } } });
  });
  it.each([
    legacy.replace("<OUTPUT_JSON_SCHEMA>", ""),
    legacy.replace("</OUTPUT_JSON_SCHEMA>", ""),
    legacy + "\n<OUTPUT_JSON_SCHEMA>{}</OUTPUT_JSON_SCHEMA>",
    legacy.replace("The optional nonContentMeasurements array", "Another array"),
    legacy.replace("Omit nonBilledAmounts or use [] when absent.", "Changed array rule."),
    legacy + " Omit nonBilledAmounts or use [] when absent.",
  ])("rejects template drift before producing a request", (template) => {
    expect(() => renderOpenAiFinancialSystem(template, {})).toThrow("OpenAI financial instruction template changed");
  });
  it("requires complete literal headed own-row evidence with source blanks", () => {
    const result = renderOpenAiFinancialSystem(legacy, {});
    expect(result).toContain("complete literal table heading, then a newline, then only the complete own row");
    expect(result).toContain("every cell, including trailing blank cells");
    expect(result).toContain("Never flatten the heading and row into one line");
    expect(result).toContain("borrow a neighboring row");
    expect(result).toContain("invent HT or unit context");
  });
  it("requires full source coverage during repair with stable distinct IDs", () => {
    const result = renderOpenAiFinancialSystem(legacy, {});
    expect(result).toContain("rentals, services, labor and genuinely zero-priced rows");
    expect(result).toContain("Repeated billed rows retain distinct stable IDs");
    expect(result).toContain("reread the full supplied source and re-enumerate every billed row");
    expect(result).toContain("Do not return only rows represented in the previous invalid JSON");
    expect(result).toContain("Keep prior row IDs unchanged");
    expect(result).toContain("Null quantity or quantityUnit alone never deletes a billed row");
  });
  it("keeps actual original PDF-page ownership and unresolved holds", () => {
    const result = renderOpenAiFinancialSystem(legacy, {});
    expect(result).toContain("actual original PDF page within its own invoice.pages");
    expect(result).toContain("Never renumber pages or reassign a quote to another page");
    expect(result).toContain("Retain ambiguity and existing source-ownership holds");
  });
  it("scopes Codex table quotations to the observation being supported", () => {
    const result = renderCodexFinancialSystem(legacy, {});
    expect(result).toContain("For netAmount table evidence, quote the complete literal table heading");
    expect(result).not.toContain("For table evidence, quote the complete literal table heading");
    expect(result).toContain("For quantity.evidence, quote its complete aligned quantity heading and own quantity cell");
    expect(result).toContain("For quantityUnit.evidence, quote the complete printed unit or container expression");
    expect(result).toContain("For nonBilledAmounts with reason free_transport, copy only the complete literal native transport row");
    expect(result).toContain("Do not prepend a table heading to either non-billed evidence list");
    expect(result).toContain("Do not infer a missing billed unit");
    expect(result).toContain("all actual before-tax amount columns and source blanks");
  });
  it("preserves the ordinary OpenAI request while refining the subscription quote scopes", () => {
    const ordinary = renderOpenAiFinancialSystem(legacy, {});
    expect(ordinary).toContain("For table evidence, quote the complete literal table heading");
    expect(ordinary).not.toContain("For quantity.evidence,");
    expect(ordinary).not.toContain("Do not prepend a table heading to either non-billed evidence list");
    expect(renderCodexFinancialSystem(legacy, {})).toContain("Keep other measurement rules.");
  });
  it("keeps separate issuer name fields literal without shortening the billing recipient", () => {
    const result = renderCodexFinancialSystem(legacy, {});
    expect(result).toContain("Observe seller.name from one complete printed issuer name field");
    expect(result).toContain("Do not splice nonadjacent trading-name and registered-company fields into a synthetic name");
    expect(result).toContain("Preserve every separate issuer name, intervening capital clause and legal identifier in complete invoice.evidence");
    expect(result).toContain("This field rule does not shorten buyer.name");
    expect(result).toContain("keep the whole printed billing identity with every recipient name and unmarked co-addressee");
    expect(result).toContain("retain an unresolved role and issue");
    expect(renderOpenAiFinancialSystem(legacy, {})).not.toContain("Observe seller.name from one complete printed issuer name field");
  });
});
