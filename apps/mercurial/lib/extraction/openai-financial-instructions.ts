import { ExtractionError } from "./errors";

const optionalMeasurements = "The optional nonContentMeasurements array records source-supported object attributes separately from product contents.";
const optionalNonBilled = "Omit nonBilledAmounts or use [] when absent.";
const sourceRules = `

Transcribe description and packaging values from their complete own source spans, preserving the printed words and letters, including apparent spelling errors, repeated letters, accents and punctuation. Evidence quotes retain that same literal source spelling and physical line boundaries. Do not proofread, translate, autocorrect or reconstruct a product designation from memory. During schema recovery, reread and copy the original source designation and quotations; correcting JSON shape or adding missing observations never authorizes correcting source spelling. Canonical unit tokens, decimal/date formats and relevant shared product headings still follow the schema and source rules.

For table evidence, quote the complete literal table heading, then a newline, then only the complete own row with every cell, including trailing blank cells. Preserve relevant shared product headings and source order. Keep quantity and unit meanings apart from price and amount columns. Never flatten the heading and row into one line, insert ellipses, borrow a neighboring row or invent HT or unit context. If the source does not establish the billed quantity unit, keep quantityUnit null.

Capture every complete printed package-count or product-contents expression in packaging. When the billed quantity unit is established, include only its source-supported ordered conversion chain in packFactors; an outer shipping carton stays in packaging/rawText when the billed quantity already counts its bottles or pieces. When quantityUnit is null, still retain independently source-supported package relations in packFactors. An unknown billed quantity unit does not erase those facts: a factor's fromUnit describes the printed package relation, not the billed quantity unit. Preserve each literal number and metric unit with the complete printed container/content expression and its actual page as evidence. An empty packFactors array means no supported relation for the established billed unit, or no independently supported relation when that unit is unknown. Never infer a billed unit or missing contents from prices, amounts, arithmetic, customary sizes or trusted identity. Product dimensions, empty-container capacity and nominal equipment capacity remain separate from contents. If a measurement's role is ambiguous, retain its text and an issue instead of asserting a conversion.

A fractional billed quantity or an unknown link between that quantity and a printed package does not make explicitly printed product contents ambiguous. Retain the independent container-to-contents factor with its literal metric value and unit, while quantityUnit can remain null. The missing billed-unit-to-package link alone is covered by the null-only quantity-unit absence rule: do not report it as an unresolved conversion issue or an invoice conflict. Preserve issues for actual conflicting observations, incomplete package relations or uncertain content roles.

Enumerate every billed source row across all sections and continuations, including rentals, services, labor and genuinely zero-priced rows. Repeated billed rows retain distinct stable IDs. Purchased physical merchandise belongs in lines with kind product; rental and service rows belong in charges with kind fee; an uncertain acquired-item role stays a charge with kind unknown and an issue. Null quantity or quantityUnit alone never deletes a billed row. During schema repair, reread the full supplied source and re-enumerate every billed row. Do not return only rows represented in the previous invalid JSON. Keep prior row IDs unchanged; add newly observed rows with distinct IDs. A shape-valid shortened list is not evidence that all billed rows were captured.

When a complete printed row describes an ancillary contribution or levy tied to another purchased item's weight or quantity, retain that row as a charge rather than a second physical product. Preserve its own literal quantity, rate, amount, labels and source order. Use tax or fee only when the printed context establishes that role; otherwise use unknown with the unresolved role as an issue. A contribution count or the goods weight used to calculate it does not establish separately acquired stock. An ordinary physical product priced by weight remains a product; the price unit alone does not establish a contribution.

Separate billed item rows from invoice summary fields. A zero-valued discount or freight field in the invoice summary alone does not establish a separate billed adjustment: retain its full printed context in invoice evidence instead of creating a charge. Preserve actual separately billed delivery, applied global discounts and zero-priced item or charge rows when the source establishes those roles. Never discard a billed row merely because its amount is zero.

For each invoice, include its complete printed monetary summary block in invoice.evidence, with its actual page, labels and values. This includes zero-valued summary discount and freight fields omitted from charges. Individual totals fields do not replace that complete summary quotation. Keep administrative reference cells separate from monetary summary fields; never invent zero fields absent from the source.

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
