import type { PdfPage } from "./pdf";
import { ExtractionError } from "./errors";
import { roleResponseJsonSchema } from "./role-recovery";

const ENDPOINT = "https://opencode.ai/zen/go/v1/chat/completions";
const SYSTEM = `Inspect the supplied invoice page images only for printed party roles. Return one JSON object, no prose, with exactly the specified keys. Do not include products, quantities, prices, totals or a document-kind decision. Quote source text with page numbers; do not invent or correct words. An issuer is the business that issued the invoice, not automatically an account holder or the most prominent name. A billed recipient is the complete customer billing block, not a delivery address, contact or attention person. State issuer_established only when independent non-payment source evidence establishes the issuer; roles_established also requires a complete billed-recipient block. Otherwise return unresolved with null uncertain parties and concise reasons. Report the full transfer instruction, holder and attached qualifications in paymentContext, and any competing party evidence in contradictions. Never infer a role from an account holder alone.
Shape: ${JSON.stringify(roleResponseJsonSchema)}
For each party use exactly {name,taxId,address}; each is null or {value,evidence:[{page,text}]}. issuerSupport, recipientSupport, contradictions and paymentContext.evidence are arrays of {page,text}. paymentContext has exactly {role,evidence}, where role is issuer_receives, third_party_collection, buyer_debit, refund, absent or unresolved. All evidence must quote the printed page, including the complete relevant block. No extra keys.`;

export interface RoleProviderOptions { apiKey?: string; fetch?: typeof globalThis.fetch; signal?: AbortSignal; timeoutMs: number; documentId: string; invoices: Array<{ id: string; pages: number[] }> }

/** Compact image-only request. Source text and trusted identities never enter the payload. */
export async function inferRolesWithDeepSeek(pages: PdfPage[], sourceHash: string, options: RoleProviderOptions): Promise<unknown> {
  const apiKey = options.apiKey ?? process.env.OPENCODE_GO_API_KEY;
  if (!apiKey) throw new ExtractionError("suspended", "OpenCode Go key is not configured");
  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) throw new ExtractionError("timeout", "Role recovery time budget exhausted");
  if (pages.some((page) => !page.image)) throw new ExtractionError("invalid_response", "Role recovery requires page images");
  const content: Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> = [
    { type: "text", text: `Document ID: ${JSON.stringify(options.documentId)}. Invoice locators: ${JSON.stringify(options.invoices)}. Inspect only these pages. Return every locator exactly once.` },
  ];
  for (const page of pages) {
    content.push({ type: "text", text: `PAGE ${page.page}` });
    content.push({ type: "image_url", image_url: { url: page.image! } });
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener("abort", onAbort, { once: true });
  const timeout = setTimeout(() => controller.abort(), Math.min(options.timeoutMs, 60_000));
  try {
    if (controller.signal.aborted) throw new ExtractionError("timeout", "Role recovery timed out");
    const result = await (options.fetch ?? fetch)(ENDPOINT, { method: "POST", signal: controller.signal,
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "user-agent": "mercurial-invoice-app/2.0-development", "x-opencode-session": `mercurial-${sourceHash}` },
      body: JSON.stringify({ model: "deepseek-v4.1-flash", thinking: { type: "disabled" }, temperature: 0,
        response_format: { type: "json_object" }, max_tokens: 8000,
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content }] }),
    });
    if ([401, 402, 403, 429].includes(result.status)) throw new ExtractionError("suspended", `OpenCode Go HTTP ${result.status}`);
    if (!result.ok) throw new ExtractionError("network", `OpenCode Go HTTP ${result.status}`);
    if (!result.body) throw new ExtractionError("invalid_response", "Role response has no body");
    const reader = result.body.getReader();
    const decoder = new TextDecoder();
    let body = "";
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 48_000) { await reader.cancel().catch(() => {}); throw new ExtractionError("limit", "Role response exceeds limit"); }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    let envelope: unknown;
    try { envelope = JSON.parse(body); } catch { throw new ExtractionError("invalid_response", "Role envelope is not JSON"); }
    if (!envelope || typeof envelope !== "object" || !("choices" in envelope) || !Array.isArray(envelope.choices))
      throw new ExtractionError("invalid_response", "Role envelope is malformed");
    const choice = envelope.choices[0] as { finish_reason?: unknown; message?: { content?: unknown } } | undefined;
    if (choice?.finish_reason === "length" || choice?.finish_reason === "content_filter") throw new ExtractionError("incomplete", "Role completion is truncated");
    if (choice?.finish_reason !== "stop" || typeof choice.message?.content !== "string") throw new ExtractionError("invalid_response", "Role completion is malformed");
    if (choice.message.content.length > 32_000) throw new ExtractionError("limit", "Role JSON exceeds limit");
    try { return JSON.parse(choice.message.content); } catch { throw new ExtractionError("invalid_response", "Role content is not JSON"); }
  } catch (error) {
    if (error instanceof ExtractionError) throw error;
    if (controller.signal.aborted) throw new ExtractionError("timeout", "Role recovery timed out");
    throw new ExtractionError("network", "Role request failed");
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", onAbort);
  }
}
