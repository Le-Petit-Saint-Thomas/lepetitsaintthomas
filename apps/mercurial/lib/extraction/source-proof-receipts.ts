import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { extractedInvoiceSchema, type ExtractedInvoice, type AssessmentIdentity, type PdfSource, type NativePartyCatalog } from "../contracts";
import { createPrivateReceiptObject, readPrivateReceiptObject, type PrivateReceiptScope } from "../private-storage";
import { buildNativeSourceV3Registry, verifyNativeSourceV3, type NativeSourceV3Registry } from "./native-source-v3";
import { parseProviderEnvelope } from "./provider-protocol";
import { resolveModelProfile } from "./model-profile";
import { PDF_LIMITS, type PdfPage } from "./pdf";
import { nativeSourceV3Sessions as sessions, type SourceProofReceipt as Receipt } from "./source-proof-context";

export const NATIVE_V3_VERIFIER = "native-source-v3-verifier-2";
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
const returnedReceipts = new WeakMap<object, string>();
export function recordNativeSourceV3Selection(result: unknown): void {
  const session = sessions.getStore();
  if (!session || !result || typeof result !== "object") return;
  const attempt = returnedReceipts.get(result);
  if (attempt && !session.selected.includes(attempt)) session.selected.push(attempt);
}
export function runNativeSourceV3Session<T>(source: PdfSource, identity: AssessmentIdentity, scope: PrivateReceiptScope, work: () => Promise<T>): Promise<T> {
  return sessions.run({ source, identity: structuredClone(identity), scope: { ...scope }, receipts: [], selected: [], dispatched: 0 }, work);
}
/** Called by adapters immediately before their actual HTTP dispatch. Completion
 * receives their exact copied chunks, never diagnostic observer output. */
export function captureNativeSourceV3Dispatch(stage: Receipt["stage"], request: string, images: (string | null | undefined)[], profile: Receipt["profile"]): (response: Uint8Array, parsed?: unknown) => void {
  const session = sessions.getStore(); if (!session) return () => {};
  if (++session.dispatched > 4 || Buffer.byteLength(request) > 30_000_000) throw new Error("v3_dispatch_limit");
  const attempt = randomUUID(); const body = Buffer.from(request, "utf8");
  const imageBytes = images.filter((value): value is string => !!value).map(value => {
    const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (!match) throw new Error("v3_image_encoding");
    const bytes = Buffer.from(match[1]!, "base64");
    if (!bytes.length || bytes.toString("base64") !== match[1] || bytes.length > PDF_LIMITS.imageBytes) throw new Error("v3_image_limit");
    return bytes;
  });
  let completed = false;
  return (response, parsed) => {
    if (completed || !response.length || response.length > (stage === "role" ? 48_000 : 350_000)) throw new Error("v3_receipt_limit");
    completed = true;
    if (parsed && typeof parsed === "object") returnedReceipts.set(parsed, attempt);
    session.receipts.push({ attempt, stage, request: body, response: Buffer.from(response), images: imageBytes, profile });
  };
}
const capabilities = new WeakMap<object, { digest: string; amounts: readonly string[]; scope: PrivateReceiptScope }>();
export type NativeSourceV3Capability = object;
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
  const parsed = receipts.map(r => ({ stage: r.stage, value: JSON.parse(parseProviderEnvelope(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(r.response)), r.profile).text) }));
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
export async function prepareNativeSourceV3Context(invoice: ExtractedInvoice, registry: NativeSourceV3Registry,
  page: PdfPage, signal?: AbortSignal): Promise<{ manifestRef: string; capability: object } | null> {
  const session = sessions.getStore(); if (!session || !invoice.nativeSourceV3 || !invoice.nativePartySource || !page.image) return null;
  try {
    const { scope, identity, receipts, selected } = session;
    const amounts = verifyNativeSourceV3(invoice.nativePartySource, registry, invoice.nativeSourceV3.response, invoice, identity);
    if (!amounts || !await replay(receipts, selected, invoice.nativePartySource, registry, invoice, identity)) return null;
    const dedup = new Map<string, z.infer<typeof object>>(); let total = 0;
    const save = async (bytes: Buffer) => {
      signal?.throwIfAborted(); const sha256 = hash(bytes); const prior = dedup.get(sha256); if (prior) return prior;
      total += bytes.length; if (total > AGGREGATE_LIMIT) throw new Error("v3_bundle_limit");
      const locator = await createPrivateReceiptObject(scope, randomUUID(), bytes, signal);
      const result = { locator, length: bytes.length, sha256 }; dedup.set(sha256, result); return result;
    };
    const catalog = await save(Buffer.from(canonical(invoice.nativePartySource)));
    const savedRegistry = await save(Buffer.from(canonical(registry)));
    const image = await save(Buffer.from(page.image.split(",")[1]!, "base64"));
    if (image.sha256 !== invoice.nativeSourceV3.imageHash) return null;
    const recorded = [];
    for (const receipt of receipts) recorded.push({ attempt: receipt.attempt, stage: receipt.stage, request: await save(receipt.request), response: await save(receipt.response),
      images: await Promise.all(receipt.images.map(save)), provider: receipt.profile.provider, model: receipt.profile.model, effort: receipt.profile.effort });
    const manifest = manifestSchema.parse({ version: 3, replay: NATIVE_V3_REPLAY, verifier: NATIVE_V3_VERIFIER, ...scope, sourceHash: session.source.hash,
      identityHash: hash(canonical(identity)), observedDigest: digest(invoice, identity), catalog, registry: savedRegistry, image, selected, receipts: recorded });
    const bytes = Buffer.from(canonical(manifest)); if (bytes.length > 300_000) return null;
    const manifestRef = await createPrivateReceiptObject(scope, randomUUID(), bytes, signal);
    return { manifestRef, capability: capability(invoice, identity, scope, amounts) };
  } catch { return null; }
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
      images: await Promise.all(r.images.map(read)), profile: resolveModelProfile(r.model, r.provider, r.effort) });
    const sourceReceipt = receipts.find(r => r.stage === "native-v3");
    if (!sourceReceipt || sourceReceipt.images.length !== 1 || !sourceReceipt.images[0]!.equals(image)) return null;
    const amounts = verifyNativeSourceV3(catalog, registry, invoice.nativeSourceV3.response, invoice, identity);
    if (!amounts || !await replay(receipts, manifest.selected, catalog, registry, invoice, identity)) return null;
    return capability(invoice, identity, scope, amounts);
  } catch { return null; }
}
