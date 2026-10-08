import { createHash } from "node:crypto";
import { CLEF_LIMITS, validateScreeningInput, type ScreeningInput } from "../../../../services/mercurial/invoice-screening/index.mjs";
import { readClefConfig, type ClefConfig, type ClefDocument } from "./clef";
import { SCREENING_POLICY, SCREENING_QUESTIONS } from "./screening-policy";
import { invoiceScreeningResultSchema, type InvoiceScreeningResult } from "./screening-receipt";

export type DecisionsRegion = "global" | "eu";
export interface DecisionsConfig { provider: "openai-decisions"; key: string; region: DecisionsRegion; }
export type ScreeningConfig = DecisionsConfig | ({ provider: "clef" } & ClefConfig);
type ScreeningEnvironment = Partial<Record<"MERCURIAL_SCREENING_PROVIDER" | "OPENAI_API_KEY" | "OPENAI_API_REGION" | "MERCURIAL_CLEF_URL" | "MERCURIAL_CLEF_KEY", string>>;
type ScreeningFailure = "configuration" | "invalid_request" | "limit" | "network" | "timeout" | "invalid_response" | "suspended";

export class DecisionsScreeningError extends Error {
  constructor(readonly code: ScreeningFailure) {
    super(`Invoice screening failed: ${code}`); this.name = "DecisionsScreeningError";
  }
}
export function readScreeningConfig(environment: ScreeningEnvironment = {
  MERCURIAL_SCREENING_PROVIDER: process.env.MERCURIAL_SCREENING_PROVIDER,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY, OPENAI_API_REGION: process.env.OPENAI_API_REGION,
  MERCURIAL_CLEF_URL: process.env.MERCURIAL_CLEF_URL, MERCURIAL_CLEF_KEY: process.env.MERCURIAL_CLEF_KEY,
}): ScreeningConfig | undefined {
  if (environment.MERCURIAL_SCREENING_PROVIDER === undefined) {
    // Credentials and region alone never select screening. They may belong to
    // the independently configured financial provider.
    const legacy = readClefConfig(environment);
    return legacy ? { provider: "clef", ...legacy } : undefined;
  }
  if (environment.MERCURIAL_SCREENING_PROVIDER !== "openai-decisions"
    || environment.MERCURIAL_CLEF_URL !== undefined || environment.MERCURIAL_CLEF_KEY !== undefined
    || typeof environment.OPENAI_API_KEY !== "string" || !/^[A-Za-z0-9_-]{32,4096}$/u.test(environment.OPENAI_API_KEY)
    || (environment.OPENAI_API_REGION !== undefined && environment.OPENAI_API_REGION !== "global" && environment.OPENAI_API_REGION !== "eu"))
    throw new DecisionsScreeningError("configuration");
  return { provider: "openai-decisions", key: environment.OPENAI_API_KEY, region: environment.OPENAI_API_REGION ?? "global" };
}

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
function invalidResponse(): never { throw new DecisionsScreeningError("invalid_response"); }
function requestInput(source: ClefDocument): ScreeningInput {
  try {
    return validateScreeningInput({ version: 1, pageCount: source.pageCount,
      pages: source.pages.map(page => ({ page: page.page, image: page.image })),
      identity: { buyerNames: [...source.trustedIdentity.buyerNames], buyerTaxIds: [...source.trustedIdentity.buyerTaxIds ?? []] } });
  } catch (error) {
    const limit = object(error) && error.code === "screening_limit";
    throw new DecisionsScreeningError(limit ? "limit" : "invalid_request");
  }
}

/** Converts only the three configured named choices; provider fields never become proof. */
export function normalizeDecisionsResponse(raw: unknown, pages: readonly number[]): InvoiceScreeningResult {
  if (!object(raw) || raw.model !== "gpt-6-luna" || !Array.isArray(raw.answers) || raw.answers.length !== 3 || !object(raw.usage)) invalidResponse();
  const answers = new Map<string, Record<string, unknown>>();
  const expected = ["document_type", "restaurant_role", "readability"];
  for (const answer of raw.answers) {
    if (!object(answer) || typeof answer.name !== "string" || !expected.includes(answer.name) || answers.has(answer.name)) invalidResponse();
    answers.set(answer.name, answer);
  }
  if (answers.size !== expected.length) invalidResponse();
  if ([...answers.values()].some(answer => answer.type === "refusal")) throw new DecisionsScreeningError("suspended");
  const choice = (name: string) => {
    const answer = answers.get(name)!;
    if (answer.type !== "choice" || !Array.isArray(answer.probabilities)) invalidResponse();
    const probabilities: Record<string, unknown> = Object.create(null);
    for (const entry of answer.probabilities) {
      if (!object(entry) || typeof entry.value !== "string" || Object.hasOwn(probabilities, entry.value)) invalidResponse();
      probabilities[entry.value] = entry.probability;
    }
    return { choice: answer.choice, confidence: answer.confidence, probabilities };
  };
  const inputDetails = raw.usage.input_tokens_details; const outputDetails = raw.usage.output_tokens_details;
  if (!object(inputDetails) || !object(outputDetails)) invalidResponse();
  const parsed = invoiceScreeningResultSchema.safeParse({ version: 1, model: raw.model, pages: [...pages],
    documentType: choice("document_type"), buyerRole: choice("restaurant_role"), readability: choice("readability"),
    usage: { inputTokens: raw.usage.input_tokens, outputTokens: raw.usage.output_tokens, totalTokens: raw.usage.total_tokens,
      cachedInputTokens: inputDetails.cached_tokens, cacheWriteInputTokens: inputDetails.cache_write_tokens,
      reasoningOutputTokens: outputDetails.reasoning_tokens } });
  if (!parsed.success) invalidResponse();
  return parsed.data;
}

/** Server transport: one complete document, one request, no redirects or retry. */
export async function screenInvoiceWithDecisions(source: ClefDocument, options: {
  config: DecisionsConfig; fetch?: typeof fetch; signal?: AbortSignal;
}): Promise<{ result: InvoiceScreeningResult; identityPolicyHash: string }> {
  const config = readScreeningConfig({ MERCURIAL_SCREENING_PROVIDER: options.config.provider,
    OPENAI_API_KEY: options.config.key, OPENAI_API_REGION: options.config.region });
  if (!config || config.provider !== "openai-decisions") throw new DecisionsScreeningError("configuration");
  if (options.signal?.aborted) throw new DecisionsScreeningError("timeout");
  const input = requestInput(source);
  const policy = { version: 1, instructions: SCREENING_POLICY, questions: SCREENING_QUESTIONS, identity: input.identity };
  const identityPolicyHash = createHash("sha256").update(JSON.stringify(policy)).digest("hex");
  const content = [{ type: "input_text", text: `${SCREENING_POLICY}\nTrusted application identity: ${JSON.stringify(input.identity)}\nComplete document page count: ${input.pageCount}.` },
    ...input.pages.flatMap(page => [{ type: "input_text", text: `Document page ${page.page} of ${input.pageCount}.` }, { type: "input_image", image_url: page.image }])];
  const body = JSON.stringify({ model: "gpt-6-luna", input: [{ role: "user", content }], questions: SCREENING_QUESTIONS });
  if (Buffer.byteLength(body, "utf8") > CLEF_LIMITS.bodyBytes) throw new DecisionsScreeningError("limit");
  const url = config.region === "eu" ? "https://eu.api.openai.com/v1/decisions" : "https://api.openai.com/v1/decisions";
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let responseBody: ReadableStream<Uint8Array> | null | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: () => void = () => {};
  const cancelled = new Promise<never>((_resolve, reject) => {
    cancel = () => { controller.abort(); void reader?.cancel().catch(() => {}); reject(new DecisionsScreeningError("timeout")); };
    timer = setTimeout(cancel, 15_000);
  });
  options.signal?.addEventListener("abort", cancel, { once: true });
  try {
    return await Promise.race([cancelled, (async () => {
      const response = await (options.fetch ?? fetch)(url, { method: "POST",
        headers: { authorization: `Bearer ${config.key}`, "content-type": "application/json", accept: "application/json" },
        body, redirect: "error", cache: "no-store", signal: controller.signal });
      responseBody = response.body;
      if (controller.signal.aborted) throw new DecisionsScreeningError("timeout");
      if (response.redirected) throw new DecisionsScreeningError("network");
      if ([401, 402, 403, 429].includes(response.status)) throw new DecisionsScreeningError("suspended");
      if (response.status !== 200)
        throw new DecisionsScreeningError(response.status === 413 ? "limit" : response.status === 400 ? "invalid_request" : "network");
      if (response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json" || !response.body) invalidResponse();
      const declared = response.headers.get("content-length");
      if (declared !== null && (!/^\d+$/u.test(declared) || Number(declared) > CLEF_LIMITS.responseBytes)) invalidResponse();
      reader = response.body.getReader();
      const chunks: Uint8Array[] = []; let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) throw new DecisionsScreeningError("timeout");
        if (done) break;
        size += value.byteLength;
        if (size > CLEF_LIMITS.responseBytes) { await reader.cancel(); invalidResponse(); }
        chunks.push(value);
      }
      let raw: unknown;
      try { raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))); }
      catch { invalidResponse(); }
      return { result: normalizeDecisionsResponse(raw, input.pages.map(page => page.page)), identityPolicyHash };
    })()]);
  } catch (error) {
    if (error instanceof DecisionsScreeningError) throw error;
    throw new DecisionsScreeningError(controller.signal.aborted ? "timeout" : "network");
  } finally {
    clearTimeout(timer); options.signal?.removeEventListener("abort", cancel); controller.abort();
    if (reader) void reader.cancel().catch(() => {}); else void responseBody?.cancel().catch(() => {});
    reader?.releaseLock();
  }
}
