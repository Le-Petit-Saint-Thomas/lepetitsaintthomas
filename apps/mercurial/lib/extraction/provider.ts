import type { CodexInferenceClient } from "../codex/contracts";
import { inferCodex } from "./codex-provider";
import { captureNativeSourceV3Dispatch } from "./source-proof-receipts";
import { providerDiagnostics, type ProviderDiagnosticObserver } from "./provider-diagnostics";
import type { ExtractionModel } from "../contracts";
import { resolveModelProfile, providerApiKey, providerHeaders, providerName, type InvoiceAiProvider, type InvoiceAiReasoningEffort, type InvoiceAiApiRegion } from "./model-profile";
import { buildProviderRequest, parseProviderEnvelope } from "./provider-protocol";
import type { PdfPage } from "./pdf";
import type { AssessmentIdentity } from "../contracts";
import { ExtractionError } from "./errors";
import { responseJsonSchema } from "./response-schema";
import { inferenceTimeoutMs, FINANCIAL_TIMEOUT_MS } from "./timeouts";
import { openaiFinancialFormat, validateOpenAiFinancialResponse } from "./openai-financial-schema";
import { renderCodexFinancialSystem, renderOpenAiFinancialSystem } from "./openai-financial-instructions";

const SYSTEM = `Transcribe French supplier PDFs as JSON only. Follow the schema: all required keys, no extras, null for absent/unreadable nullable fields, exact types/enums and evidence.
Counted produce bunches (botte/bottes) use canonical piece. Preserve the bunch spelling; never infer its weight or contents.
Issuer-footer VAT belongs to seller; customer-box VAT belongs to buyer. Never swap them.
Clear name/role; blank taxId: null, no issue alone.
<OUTPUT_JSON_SCHEMA>
${JSON.stringify(responseJsonSchema)}
</OUTPUT_JSON_SCHEMA>
Set complete:true only when every page and every printed document and row was inspected; otherwise complete:false. List every PDF page in processedPages and assign every page to at least one document in invoice.pages, even when that document must be kind unknown. A PDF can contain multiple invoices and an invoice can continue across pages. Preserve every printed product row, including identical repeated rows, with stable distinct IDs, except for the explicit classification-only case below. Keep excluded documents in invoices with their correct kind.

Only positively identified price_list and non_invoice documents may use classification-only output: keep the document, its printed identities, kind and every page assignment, set lines:[] and charges:[], and include the exact issue classification_only_non_invoice. Quote explicit printed evidence establishing that document role, plus relevant evidence from every assigned page and continuation. A catalogue/price-list heading and offered rates can establish price_list; an ordinary unit-price column cannot. Use non_invoice for a positively identified administrative certificate, attestation or other known non-invoice document; uncertain or unreadable purpose stays unknown. Inspect every page before using this case, and retain any purchase invoice elsewhere in the same PDF in full. Do not conceal incomplete processing. Conflicting invoice/billing evidence requires full transcription; use unknown if unresolved. Never skip rows for purchase_invoice, unknown, sales_invoice, credit_note, delivery_note, order, quote or membership, even when the buyer is foreign or the document cannot contribute prices.

Classify roles relative to the receiving restaurant. Ordinary supplier invoices are purchase_invoice. Reserve sales_invoice for an invoice issued BY the trusted restaurant identified in TRUSTED_RESTAURANT_IDENTITY, never merely because a restaurant name appears on the page. Trusted configuration is classification context, never source evidence or an observed name. Without trusted context, ordinary invoices remain purchase_invoice; eligibility decides buyer ownership. Use unknown when the printed document type or parties cannot be established. Identify the seller from issuer/supplier labels, letterhead and issuer legal/payment details; identify the buyer from Client / Facturé à / billing labels. Do not reverse these roles because one block is visually prominent. If buyer or seller identity is missing or ambiguous, set its name to null and explain in issues. Preserve the full printed billing entity name, whether a company or a person; never substitute a name from delivery or contact context. A separate attention/contact line is not part of buyer.name unless that person is the actual printed billing entity.

Reconcile the issuer's letterhead, legal identity and payment instructions across every continuation page. When the selected buyer is named as the recipient of the invoice's bank transfer, reread both party blocks and the complete payment context. Preserve the payment instruction, named recipient and any role qualification together in invoice.evidence with their source page. Bank-account ownership alone does not establish the issuer: third-party collection, factoring, refunds and a buyer's debited account can have different roles. Never automatically swap parties from a bank name. Correct roles only when the printed context establishes them; otherwise retain the uncertainty and use unknown when the document role cannot be established.

Buyer name evidence must include the complete billing recipient block: its billing label, every recipient identity line and the beginning of its address. Preserve unlabelled personal-name lines as part of the full billing identity even when an approved restaurant name also appears there or in a separate delivery block. Only an explicit attention/contact marker establishes a separate contact. Keep that marker in the quote. A bare restaurant-name snippet or a shipping/contact quote is not billing proof. For side-by-side billing and delivery blocks preserve enough of the printed layout to keep their roles distinct. Do not shorten a full billing identity to match trusted configuration. If the complete block cannot be established, retain the observed candidate and explain the ambiguity; eligibility remains uncertain.

Observed fields use {value,evidence:[{page,text}]}; currency, kind, IDs and rawText remain scalars. Evidence text must quote the printed source, with the correct page. Cite the column heading plus its cell when the heading establishes the meaning; a number alone never proves a unit or a price basis. Keep source text as evidence, not an explanation or a derived calculation. For a table netAmount, quote the complete own row with its description and the full aligned column headings, retaining every amount/rate column and the explicit printed before-tax context. A detached heading/value pair does not establish row ownership. Never invent an HT label from a generic amount heading, totals or arithmetic. For quantity, cite the complete own quantity cell with its aligned printed quantity heading; keep inner package counts and sizes in separate packaging evidence. For quantityUnit and pack factors, cite their complete printed unit or packaging expression with its container/item words, separate from rate columns. Never insert ellipses or explanations into evidence or reduce packaging to an isolated 'par' count. A plain P.U./NET HT heading does not establish a price denominator: leave priceBasis null unless the source states that basis. Administrative order/delivery-reference headings with zero placeholder cells are context, not billed rows; preserve their references/dates as evidence, genuine zero-priced billed rows and any unresolved billed-role issues. Keep descriptive mass and product sizes separately in description, packaging and rawText with their source evidence. A price denominator cannot establish the billed quantity unit. Do not truncate contrary source text to make evidence pass; retain unresolved measurement or amount-role conflicts in issues. Preserve printed numbers and metric measurements: 75 cL remains quantity 75 and unit cL; 500 g remains 500 g. quantityUnit.value, packFactor.fromUnit/toUnit and priceBasis.unit must use only the schema's canonical enum tokens. Unsupported printed unit aliases may map to a canonical token only when their meaning is unambiguous; retain the printed spelling in evidence. If meaning is uncertain, use null for nullable fields and issues except for the null-only absences below. Never place an unsupported alias in an enum field.

In native table quotes, retain every pipe-separated cell, including empty final cells. Blank cells are absent observations, never zeros. For a source-established billed container unit, retain both quantity-cell and unit-expression evidence; otherwise use null. Inner package counts do not replace purchased quantity.

Read each table's header and column alignment before transcribing the rows. Condition/conditionnement, number of packages, invoiced mass or volume, invoiced quantity, gross unit price, discount, net unit price and net row amount are different columns; do not assume a fixed order. Prefer the actual billed quantity and its printed unit, while retaining other counts, weights and sizes in packaging/rawText and evidenced factors. A package weight or count is not a unit price. When both gross and net unit-price columns are printed, prefer the coherent printed NET unit rate for unitPrice, with its exact printed net column label in unitPriceColumn and its documented priceBasis. Preserve the gross rate and the discount in rawText/evidence and discounts; do not apply that discount again to an explicit net unit rate. Use the printed gross rate with its gross/before-discount label only when no usable net unit rate is printed. Do not calculate a replacement unitPrice from the line amount. Copy the row's net HT amount from the net-amount column; never copy a unit rate into the amount field just because they are adjacent. priceBasis describes the printed price basis, with positive decimal quantity; do not silently use a package count as a kg basis or multiply an already printed mass by its packaging again.

If only quantity and/or quantityUnit is unestablished, keep it null; no issue for that absence alone. Keep complete rows, IDs, evidence and printed amounts. Never derive quantity/unit from prices, arithmetic, customary packaging or trusted identity. Outside this exception: conflicting observations, uncertain measurement/conversion roles, incomplete packaging, uncertain asserted price bases, amounts/tax roles, omitted or mixed rows, acquired-item roles and party identities. Put additional or unclassified source uncertainty in issues, including doubt that only quantity fields are missing. Matching totals cannot resolve source uncertainty.

Leave optional priceBasis null without a printed basis, even for NET rates. No issue for this absence alone if purchased quantity, unit and net HT amount are clear. Preserve the printed rate and exact column label; invent neither basis nor unitPrice. Later calculation needs a documented coherent rate or established net HT amount and purchased quantity. Reassess recovery findings against source; remove an advisory only when source resolves it. Findings are inspection requests, not observations. Never copy a recovery code or message into issues as if it were printed evidence. Except for the null-only absences above, put unreadable, missing or contradictory values/roles in issues.

Preserve shared product headings and row-specific variants, vintages, grade, format and gift/breakage annotations in each relevant description. A year or variant alone is not a complete description when its product name is printed above the table. Keep distinct rows under one heading distinct, including zero-priced gift rows. Do not append unrelated addresses, batch traceability or page footers to the product designation. rawText retains the row's own printed text and relevant shared heading.

For an established quantityUnit, order packFactors from that unit; each next fromUnit equals the prior toUnit. A shipping-carton count cannot convert an already billed bottle or piece count; retain that carton in packaging/rawText. Keep independent package observations when the billed unit is unknown.

Every metric pack factor must retain the literal printed value and metric unit, without rescaling to another metric unit or adding a calculated metric conversion. A printed bottle size of 0.33 L means a piece-to-L factor of 0.33; never transcribe that as 33 cL or add a cL-to-L factor. The assessment computes metric normalization separately. Record metric contents and count packaging even when the quantity column counts containers. For a quantity in bottles, tubs, cartons or bags, preserve the container count and add the ordered packFactors that the printed contents establish, such as piece to g or pack to piece to cL; do not stop at a fallback piece price when a metric size is printed. packaging should preserve that size/format and the quantityUnit evidence must establish the count unit. A container word can support an intermediate count only; it does not by itself establish pieces as the product's final valuation unit. An unlabelled format such as 0.620 does not establish litres or a final piece unit: leave the conversion unestablished unless a printed unit/header elsewhere on that document establishes its meaning. Never infer a missing capacity from customary bottle sizes, product type, price or amount. Product dimensions, capacity of an empty container and nominal equipment capacity are not contents or pack factors. Explicit count packs such as C/5X20 or C/500 describe pieces; dimensional numbers printed alongside them do not become contents.

Preserve every component of a printed compound count pack. C/5X20 needs the complete ordered conversion from outer pack through 5 inner packs to 20 pieces per inner pack, with the full printed expression in each factor's evidence; retaining only 5 or only 20 loses a printed count. Record any separately established non-content capacity through nonContentMeasurements as below. An unresolved measurement role or incomplete count chain stays unresolved; never choose a partial factor or invent a capacity to obtain a price.

The optional nonContentMeasurements array records source-supported object attributes separately from product contents. Include an entry only when the source establishes a measurement as the object's capacity or dimension AND its unit is one of the schema's supported mass or volume units. This field does not support length, electrical or other units: preserve cm, mm, V, W and other unsupported attributes only in description/rawText/evidence, never in nonContentMeasurements or quantity/conversion enums. Preserve its printed decimal value and metric unit, choose capacity or dimension, and quote the measurement together with enough product/context text to make that role auditable. This quote must come from the same page and relevant description or packaging source span; do not supply an invented explanation as evidence. The volume of a purchased drink is CONTENTS, never non-content merely because it is bottled. If the source does not establish the measurement's role, omit that entry and explain the ambiguity in the line's issues. A non-content observation never establishes purchased quantity or a conversion and must never also be used as a metric pack factor. Keep the actual count and count-pack evidence separately.

Classify each billed row by what the buyer acquires. Product means purchased physical merchandise, including ingredients, drinks, consumables and separately purchased replacement parts. Put those rows in lines with kind product. Put separately priced services, labor, cleaning or maintenance work, rental, digital access and cloud usage in charges with kind fee. A product code, a quantity, a kg unit or coherent arithmetic does not make a service merchandise: cleaning 8 kg of linen is a service; buying 8 kg of linen is merchandise. Use the complete printed designation and its relevant context as evidence, not an invented explanation.

Classify mixed invoices row by row: purchased parts can be products while labor is a fee. Subscription billing alone does not determine purpose; physical goods supplied under a subscription remain products. A designation such as service de table can describe purchased crockery. Do not classify from a supplier name or an isolated word. If a combined goods-and-work amount cannot be separated from the printed source, or the acquired item versus service remains uncertain, retain the entire row in charges with kind unknown and explain the uncertainty. Never invent a goods-only amount or silently drop a row. A supplier invoice containing only services is still purchase_invoice; do not turn it into sales_invoice or non_invoice or use classification-only output to omit its financial rows. Keep every original row, amount and evidence for reconciliation.

Put separately priced delivery and deposits in charges with kind fee, and global discounts in charges with kind discount. A free-shipping or delivery note without a financial row is not an extra unknown charge. A parenthesized transport amount beside an explicit "Transport Franco de port" label may be informational rather than a charged fee or credit: inspect the complete row and printed totals; parentheses alone never establish a negative billed adjustment. If the source explicitly establishes free transport and all billed rows already reconcile with the printed net total, preserve this observation in nonBilledAmounts with reason free_transport, its full literal description, and its unsigned printed amount. Both evidence lists must quote the complete own native row, preserving its pipe-separated cells and any tax code. Do not put it in charges, invent a zero amount, drop its evidence or create an issue for a role resolved by the printed source. This representation is supported only by complete native text; when the source is ambiguous, image-only, or billed amounts do not settle its treatment, keep the charge and unresolved issue. Omit nonBilledAmounts or use [] when absent. Preserve a separately printed zero-priced charge as zero. Tax totals belong in totals.tax, not charges unless a separate printed tax line exists. Distinguish the TVA percentage from the TVA amount, total HT from total TTC, and row HT from row TTC; netAmount and totals.net are before tax. Use sums and rate-times-quantity only to detect a possible misread and re-inspect the source, never to invent or replace a printed value. Do not call a gross unit price net. Do not invent missing or contradictory values. Except for the null-only absences above, explain unresolved fields in issues. Dates use YYYY-MM-DD; currency is the scalar EUR or null. No commentary.`;

export interface ProviderOptions { codexInfer?: CodexInferenceClient; onProviderDiagnostic?: ProviderDiagnosticObserver; provider?: InvoiceAiProvider; model?: ExtractionModel; reasoningEffort?: InvoiceAiReasoningEffort; apiRegion?: InvoiceAiApiRegion; apiKey?: string; fetch?: typeof globalThis.fetch; timeoutMs?: number; signal?: AbortSignal; documentId?: string; reason?: string; trustedIdentity?: AssessmentIdentity; openaiFinancialStructuredOutput?: true; }
export function defaultProviderTimeoutMs(_pageCount: number): number {
  return FINANCIAL_TIMEOUT_MS;
}

export async function inferWithDeepSeek(pages: PdfPage[], sourceHash: string, options: ProviderOptions = {}): Promise<unknown> {
  const profile = resolveModelProfile(options.model, options.provider, options.reasoningEffort, options.apiRegion);
  if (options.openaiFinancialStructuredOutput && profile.provider !== "openai")
    throw new ExtractionError("invalid_response", "Strict financial output requires direct OpenAI Responses");
  const content: Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> = [
    { type: "text", text: `Use documentId ${JSON.stringify(options.documentId ?? sourceHash)} for every invoice. ${options.reason ?? ""}` },
  ];
  if (options.trustedIdentity) content.push({ type: "text", text: `TRUSTED_RESTAURANT_IDENTITY\n${JSON.stringify({
    buyerNames: options.trustedIdentity.buyerNames, buyerTaxIds: options.trustedIdentity.buyerTaxIds,
  })}` });
  for (const page of pages) {
    content.push({ type: "text", text: `PAGE ${page.page}\n${page.text || "[no extractable text; read the image]"}` });
    if (page.image) content.push({ type: "image_url", image_url: { url: page.image } });
  }
  if (profile.protocol === "codex-cli") {
    const cap = inferenceTimeoutMs(profile, FINANCIAL_TIMEOUT_MS);
    const value = await inferCodex({ stage: options.reason === undefined ? "financial" : "financial-recovery", documentId: options.documentId ?? sourceHash,
      sourceHash, system: renderCodexFinancialSystem(SYSTEM, openaiFinancialFormat.schema), content,
      schema: openaiFinancialFormat.schema, deadline: Date.now() + Math.min(options.timeoutMs ?? cap, cap), maxResultBytes: 240_000 }, profile, options);
    validateOpenAiFinancialResponse(value);
    return value;
  }
  const apiKey = providerApiKey(profile, options.apiKey);
  const diagnostic = providerDiagnostics(options.reason === undefined ? "financial" : "financial-recovery", profile, options.onProviderDiagnostic);
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const cancel = () => { void reader?.cancel().catch(() => undefined); };
  controller.signal.addEventListener("abort", cancel);
  const onExternalAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener("abort", onExternalAbort, { once: true });
  const transportDeadline = Date.now() + Math.min(options.timeoutMs ?? defaultProviderTimeoutMs(pages.length), FINANCIAL_TIMEOUT_MS);
  const timeout = setTimeout(() => controller.abort(), Math.min(options.timeoutMs ?? defaultProviderTimeoutMs(pages.length), FINANCIAL_TIMEOUT_MS));
  try {
    if (controller.signal.aborted) throw new ExtractionError("timeout", `${providerName(profile)} timed out`);
    const system = options.openaiFinancialStructuredOutput ? renderOpenAiFinancialSystem(SYSTEM, openaiFinancialFormat.schema) : SYSTEM;
    const request = buildProviderRequest(profile, system, content, 48_000,
      options.openaiFinancialStructuredOutput ? { openaiFinancialFormat } : undefined);
    const retain = captureNativeSourceV3Dispatch(options.reason === undefined ? "financial" : "financial-recovery", request.body, pages.map(page => page.image), profile);
    const chunks: Uint8Array[] = [];
    const result = await diagnostic.dispatch(transportDeadline, () => (options.fetch ?? fetch)(request.endpoint, {
      method: "POST", signal: controller.signal, redirect: "error",
      headers: providerHeaders(profile, apiKey, sourceHash),
      body: request.body,
    }));
    diagnostic.headers(result.status);
    if (result.status === 429 || result.status === 403 || result.status === 401 || result.status === 402)
      throw new ExtractionError("suspended", `${providerName(profile)} HTTP ${result.status}`);
    if (!result.ok) throw new ExtractionError("network", `${providerName(profile)} HTTP ${result.status}`);
    if (!result.body) throw new ExtractionError("invalid_response", "Provider response has no body");
    reader = result.body.getReader();
    const decoder = new TextDecoder();
    const segments: string[] = [];
    let responseBytes = 0;
    while (true) {
      if (controller.signal.aborted) throw new ExtractionError("timeout", "Provider request timed out");
      const { done, value } = await reader.read();
      if (done) break;
      responseBytes += value.byteLength;
      if (responseBytes > 350_000) {
        await reader.cancel().catch(() => {});
        controller.abort();
        throw new ExtractionError("limit", "Provider response exceeds limit");
      }
      chunks.push(Uint8Array.from(value));
      segments.push(decoder.decode(value, { stream: true }));
    }
    if (controller.signal.aborted) throw new ExtractionError("timeout", `${providerName(profile)} timed out`);
    segments.push(decoder.decode());
    const raw = segments.join("");
    diagnostic.body(responseBytes);
    let envelope: unknown;
    try { envelope = JSON.parse(raw); } catch { throw new ExtractionError("invalid_response", "Provider envelope is not JSON"); }
    diagnostic.envelope(envelope);
    const completion = parseProviderEnvelope(envelope, profile);
    if (completion.text.length > 240_000) throw new ExtractionError("limit", "Provider JSON exceeds limit");
    let parsed: unknown;
    try { parsed = JSON.parse(completion.text); retain(Buffer.concat(chunks), parsed); }
    catch { throw new ExtractionError("invalid_response", "Provider content is not JSON"); }
    if (options.openaiFinancialStructuredOutput) validateOpenAiFinancialResponse(parsed);
    return parsed;
  } catch (error) {
    diagnostic.fail(error, controller.signal.aborted);
    if (error instanceof ExtractionError) throw error;
    if (controller.signal.aborted) throw new ExtractionError("timeout", `${providerName(profile)} timed out`);
    throw new ExtractionError("network", `${providerName(profile)} request failed`);
  } finally {
    diagnostic.settle();
    clearTimeout(timeout);
    controller.signal.removeEventListener("abort", cancel);
    cancel(); reader?.releaseLock();
    options.signal?.removeEventListener("abort", onExternalAbort);
  }
}
