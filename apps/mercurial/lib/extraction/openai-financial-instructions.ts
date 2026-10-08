import { ExtractionError } from "./errors";

const optionalMeasurements = "The optional nonContentMeasurements array records source-supported object attributes separately from product contents.";
const optionalNonBilled = "Omit nonBilledAmounts or use [] when absent.";
const sourceRules = `

For table evidence, quote the complete literal table heading, then a newline, then only the complete own row with every cell, including trailing blank cells. Preserve relevant shared product headings and source order. Keep quantity and unit meanings apart from price and amount columns. Never flatten the heading and row into one line, insert ellipses, borrow a neighboring row or invent HT or unit context. An absent printed unit remains unestablished.

Enumerate every billed source row across all sections and continuations, including rentals, services, labor and genuinely zero-priced rows. Repeated billed rows retain distinct stable IDs. Purchased physical merchandise belongs in lines with kind product; rental and service rows belong in charges with kind fee; an uncertain acquired-item role stays a charge with kind unknown and an issue. Null quantity or quantityUnit alone never deletes a billed row. During schema repair, reread the full supplied source and re-enumerate every billed row. Do not return only rows represented in the previous invalid JSON. Keep prior row IDs unchanged; add newly observed rows with distinct IDs. A shape-valid shortened list is not evidence that all billed rows were captured.

Every observed quote must cite its actual original PDF page within its own invoice.pages. Establish continuation ownership from the printed source. Never renumber pages or reassign a quote to another page to pass validation. Retain ambiguity and existing source-ownership holds.`;

/** Target only the explicitly selected ordinary OpenAI financial request. */
export function renderOpenAiFinancialSystem(legacySystem: string, strictSchema: Readonly<Record<string, unknown>>): string {
  const count = (text: string) => legacySystem.split(text).length - 1;
  const block = /<OUTPUT_JSON_SCHEMA>[\s\S]*?<\/OUTPUT_JSON_SCHEMA>/g;
  if (count("<OUTPUT_JSON_SCHEMA>") !== 1 || count("</OUTPUT_JSON_SCHEMA>") !== 1
    || [...legacySystem.matchAll(block)].length !== 1 || count(optionalMeasurements) !== 1 || count(optionalNonBilled) !== 1)
    throw new ExtractionError("invalid_response", "OpenAI financial instruction template changed");
  return legacySystem
    .replace(block, () => `<OUTPUT_JSON_SCHEMA>\n${JSON.stringify(strictSchema)}\n</OUTPUT_JSON_SCHEMA>`)
    .replace(optionalMeasurements, "The required nonContentMeasurements array records source-supported object attributes separately from product contents. Use [] when no supported non-content measurement is established.")
    .replace(optionalNonBilled, "Always include nonBilledAmounts; use [] when absent.") + sourceRules;
}
