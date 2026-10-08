import { describe, expect, it } from "vitest";
import { renderOpenAiFinancialSystem } from "./openai-financial-instructions";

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
});
