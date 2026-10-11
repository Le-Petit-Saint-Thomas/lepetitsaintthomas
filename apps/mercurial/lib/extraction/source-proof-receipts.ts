import { createHash } from "node:crypto";
import { z } from "zod";
import { extractedInvoiceSchema, type ExtractedInvoice, type AssessmentIdentity, type NativePartyCatalog } from "../contracts";
import { readPrivateReceiptObject, type PrivateReceiptScope } from "../private-storage";
import { verifyNativeSourceV3, type NativeSourceV3Registry } from "./native-source-v3";
import { PDF_LIMITS } from "./pdf";

// Retired V3 manifests can be verified, but this module cannot create new receipts or dispatch inference.
type Receipt = { attempt: string; stage: "financial" | "financial-recovery" | "role" | "native-v3";
  request: Buffer; response: Buffer; images: Buffer[];
  profile: { provider: "opencode-go" | "deepseek"; model: "deepseek-v4.1-flash" | "gpt-6-luna"; effort: "high" | "max" } };
function parseHistoricalResponse(bytes: Uint8Array): unknown {
  const envelope = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (!envelope || envelope.model !== "deepseek-flash" || envelope.error != null || !Array.isArray(envelope.choices) || envelope.choices.length !== 1) throw new Error("v3_response_binding");
  const choice = envelope.choices[0];
  if (!choice || choice.finish_reason !== "stop" || !choice.message || typeof choice.message.content !== "string" || choice.message.refusal != null || choice.message.tool_calls != null || choice.message.function_call != null) throw new Error("v3_response_incomplete");
  return JSON.parse(choice.message.content);
}

export const NATIVE_V3_VERIFIER = "native-source-v3-verifier-3";
export const NATIVE_V3_REPLAY = "native-source-v3-replay-1";
const hash = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex");
function canonical(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
  throw new Error("v3_noncanonical_value");
}
function digest(invoice: ExtractedInvoice, identity: AssessmentIdentity): string {
  const parsed = extractedInvoiceSchema.parse(invoice);
  const { reviewFindings: _findings, nativeSourceV3, ...observed } = parsed;
  const { manifestRef: _manifest, ...binding } = nativeSourceV3 ?? {};
  return hash(canonical({ invoice: observed, binding, identity, replay: NATIVE_V3_REPLAY, verifier: NATIVE_V3_VERIFIER }));
}
const capabilities = new WeakMap<object, { digest: string; amounts: readonly string[]; scope: PrivateReceiptScope }>();
export function verifiedNativeSourceV3Amounts(invoice: ExtractedInvoice, identity: AssessmentIdentity | undefined, capability?: object): readonly string[] | null {
  if (!identity || !capability) return null;
  const bound = capabilities.get(capability);
  try {
    return bound && invoice.documentId === bound.scope.documentId && invoice.nativeSourceV3?.establishmentId === bound.scope.establishmentId
      && bound.digest === digest(invoice, identity) ? bound.amounts : null;
  } catch { return null; }
}
const object = z.strictObject({ locator: z.string().min(1).max(300), length: z.number().int().positive().max(30_000_000), sha256: z.string().regex(/^[a-f0-9]{64}$/) });
const manifestSchema = z.strictObject({ version: z.literal(3), replay: z.literal(NATIVE_V3_REPLAY), verifier: z.literal(NATIVE_V3_VERIFIER),
  establishmentId: z.string().min(1).max(200), documentId: z.string().min(1).max(200), sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  identityHash: z.string().regex(/^[a-f0-9]{64}$/), observedDigest: z.string().regex(/^[a-f0-9]{64}$/),
  catalog: object, registry: object, image: object,
  selected: z.array(z.uuid()).min(2).max(4),
  receipts: z.array(z.strictObject({ attempt: z.uuid(), stage: z.enum(["financial", "financial-recovery", "role", "native-v3"]),
    request: object, response: object, images: z.array(object).max(1),
    provider: z.enum(["opencode-go", "deepseek"]), model: z.enum(["deepseek-v4.1-flash", "gpt-6-luna"]), effort: z.enum(["high", "max"]) })).min(2).max(4),
});
const AGGREGATE_LIMIT = 4 * (30_000_000 + 350_000 + PDF_LIMITS.imageBytes) + 900_000 + PDF_LIMITS.imageBytes;
const requestSchema = z.strictObject({
  model: z.literal("deepseek-flash"), thinking: z.strictObject({ type: z.literal("enabled") }),
  reasoning_effort: z.literal("high"), response_format: z.strictObject({ type: z.literal("json_object") }), max_tokens: z.number().int(),
  messages: z.tuple([
    z.strictObject({ role: z.literal("system"), content: z.string().min(1) }),
    z.strictObject({ role: z.literal("user"), content: z.array(z.discriminatedUnion("type", [
      z.strictObject({ type: z.literal("text"), text: z.string() }),
      z.strictObject({ type: z.literal("image_url"), image_url: z.strictObject({ url: z.string() }) }),
    ])) }),
  ]),
});
function requestBound(receipt: Receipt, catalog: NativePartyCatalog, registry: NativeSourceV3Registry, invoice: ExtractedInvoice, identity: AssessmentIdentity): boolean {
  const request = requestSchema.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(receipt.request)));
  const parts = request.messages[1].content;
  const images = parts.filter(p => p.type === "image_url");
  if (images.length !== receipt.images.length || images.length > 1 || images.some((image, index) => image.image_url.url !== `data:image/png;base64,${receipt.images[index]!.toString("base64")}`
    || hash(receipt.images[index]!) !== invoice.nativeSourceV3?.imageHash) || (receipt.stage === "native-v3" || receipt.stage === "role") && images.length !== 1) return false;
  const texts = parts.filter(p => p.type === "text").map(p => p.text);
  if (receipt.stage === "native-v3") return request.max_tokens === 24_000 && texts.length === 1
    && canonical(JSON.parse(texts[0]!)) === canonical({ version: 3, documentId: invoice.documentId, invoiceId: invoice.id,
      sourceHash: catalog.sourceHash, page: catalog.page, catalog, registry });
  if (receipt.stage === "role") return request.max_tokens === 8000 && texts.length === 3
    && texts[0]!.startsWith(`Document ID: ${JSON.stringify(invoice.documentId)}. Invoice locators: `)
    && texts[1] === `PAGE ${catalog.page}` && texts[2] === `NATIVE_SOURCE ${JSON.stringify({ page: catalog.page, text: catalog.nativeText })}`;
  return request.max_tokens === 48_000 && texts.length === 3
    && texts[0]!.startsWith(`Use documentId ${JSON.stringify(invoice.documentId)} for every invoice. `)
    && texts[1] === `TRUSTED_RESTAURANT_IDENTITY\n${JSON.stringify({ buyerNames: identity.buyerNames, buyerTaxIds: identity.buyerTaxIds })}`
    && texts[2] === `PAGE ${catalog.page}\n${catalog.nativeText}`;
}
async function replay(receipts: Receipt[], selected: string[], catalog: NativePartyCatalog, registry: NativeSourceV3Registry, invoice: ExtractedInvoice, identity: AssessmentIdentity): Promise<boolean> {
  if (receipts.length > 4 || receipts.filter(r => r.stage === "native-v3").length !== 1 || receipts.some(r => r.profile.provider !== "deepseek" || r.profile.effort !== "high" || r.profile.model !== "deepseek-v4.1-flash")) return false;
  if (receipts.some(r => !requestBound(r, catalog, registry, invoice, identity))) return false;
  const parsed = receipts.map(r => ({ stage: r.stage, value: parseHistoricalResponse(r.response) }));
  const native = parsed.find(r => r.stage === "native-v3")!;
  if (canonical(native.value) !== canonical(invoice.nativeSourceV3?.response)) return false;
  const { replayNativeSourceV3Financial } = await import("./index");
  const financial = replayNativeSourceV3Financial(parsed.filter(r => r.stage !== "native-v3"), catalog, invoice.documentId, identity);
  if (!financial || financial.invoices.length !== 1) return false;
  const financialReceipts = receipts.filter(r => r.stage !== "native-v3");
  const actualSelection = [...financial.selected.map(index => financialReceipts[index]!.attempt), receipts.find(r => r.stage === "native-v3")!.attempt];
  if (canonical(actualSelection) !== canonical(selected)) return false;
  const actual = { ...financial.invoices[0]!, nativePartySource: invoice.nativePartySource, nativePartyReviewRequested: true as const, nativeSourceV3: invoice.nativeSourceV3 };
  return digest(actual, identity) === digest(invoice, identity);
}
function capability(invoice: ExtractedInvoice, identity: AssessmentIdentity, scope: PrivateReceiptScope, amounts: string[]): object {
  const result = Object.freeze({});
  capabilities.set(result, { digest: digest(invoice, identity), amounts: Object.freeze([...amounts]), scope: { ...scope } });
  return result;
}
export async function resolveNativeSourceV3Context(invoice: ExtractedInvoice, identity: AssessmentIdentity,
  scope: PrivateReceiptScope, signal?: AbortSignal): Promise<object | null> {
  if (!invoice.nativeSourceV3?.manifestRef || invoice.nativeSourceV3.establishmentId !== scope.establishmentId || invoice.documentId !== scope.documentId) return null;
  try {
    const manifest = manifestSchema.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await readPrivateReceiptObject(scope, invoice.nativeSourceV3.manifestRef, 300_000, signal))));
    if (manifest.establishmentId !== scope.establishmentId || manifest.documentId !== scope.documentId || manifest.identityHash !== hash(canonical(identity))
      || manifest.sourceHash !== invoice.nativeSourceV3.sourceHash || manifest.observedDigest !== digest(invoice, identity)
      || new Set(manifest.receipts.map(r => r.attempt)).size !== manifest.receipts.length) return null;
    if (manifest.catalog.length > 300_000 || manifest.registry.length > 300_000 || manifest.image.length > PDF_LIMITS.imageBytes
      || manifest.receipts.some(r => r.response.length > (r.stage === "role" ? 48_000 : 350_000) || r.images.some(i => i.length > PDF_LIMITS.imageBytes))) return null;
    let total = 0; const cache = new Map<string, Buffer>();
    const read = async (ref: z.infer<typeof object>) => {
      total += ref.length; if (total > AGGREGATE_LIMIT) throw new Error("v3_bundle_limit");
      const bytes = cache.get(ref.locator) ?? await readPrivateReceiptObject(scope, ref.locator, ref.length, signal);
      if (bytes.length !== ref.length || hash(bytes) !== ref.sha256) throw new Error("v3_receipt_tamper");
      cache.set(ref.locator, bytes); return bytes;
    };
    const catalog = JSON.parse((await read(manifest.catalog)).toString("utf8")) as NativePartyCatalog;
    const registry = JSON.parse((await read(manifest.registry)).toString("utf8")) as NativeSourceV3Registry;
    const image = await read(manifest.image);
    if (hash(image) !== invoice.nativeSourceV3.imageHash || catalog.sourceHash !== manifest.sourceHash || catalog.catalogHash !== invoice.nativeSourceV3.catalogHash
      || registry.registryHash !== invoice.nativeSourceV3.registryHash) return null;
    const receipts: Receipt[] = [];
    for (const r of manifest.receipts) receipts.push({ attempt: r.attempt, stage: r.stage, request: await read(r.request), response: await read(r.response),
      images: await Promise.all(r.images.map(read)), profile: { provider: r.provider, model: r.model, effort: r.effort } });
    const sourceReceipt = receipts.find(r => r.stage === "native-v3");
    if (!sourceReceipt || sourceReceipt.images.length !== 1 || !sourceReceipt.images[0]!.equals(image)) return null;
    const amounts = verifyNativeSourceV3(catalog, registry, invoice.nativeSourceV3.response, invoice, identity);
    if (!amounts || !await replay(receipts, manifest.selected, catalog, registry, invoice, identity)) return null;
    return capability(invoice, identity, scope, amounts);
  } catch { return null; }
}
