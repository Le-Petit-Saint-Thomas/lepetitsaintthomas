export type CodexContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export type CodexStage = "financial" | "financial-recovery" | "role" | "native-party-atom" | "visual-party";
export type CodexInferenceRequest = {
  stage: CodexStage; documentId: string; sourceHash: string; system: string;
  content: readonly CodexContentPart[]; schema: Readonly<Record<string, unknown>>;
  deadline: number; maxResultBytes: number;
};
export type CodexInferenceClient = (request: CodexInferenceRequest, signal?: AbortSignal) => Promise<unknown>;
export type CodexMailboxBinding = { mailboxId: string; establishmentId: string; ownerUserId: string; googleAccountId: string; emailAddress: string; linkId: string };
export type CodexGmailOperation = { kind: "profile" } | { kind: "search"; query: string; pageToken?: string } | { kind: "message"; messageId: string; format?: 'raw' } | { kind: "attachment"; messageId: string; attachmentId: string };
export type CodexToolEvent = { tool: string; arguments: Record<string, unknown>; result: unknown };
export type CodexGmailClient = (binding: CodexMailboxBinding, operation: CodexGmailOperation, onEvent: (event: CodexToolEvent) => Promise<void>, signal?: AbortSignal) => Promise<void>;
export const CODEX_GMAIL_TOOLS = Object.freeze({ profile: "get_profile", search: "search_emails", message: "read_email", attachment: "read_attachment" });
export const CODEX_MAX_FRAME_BYTES = 1_500_000;
export const CODEX_MAX_INPUT_BYTES = 30_000_000;
// Complete raw emails stay below the existing frame/capture bounds. Never raise
// those bounds to recover an oversized or ambiguous attachment.
export const CODEX_MAX_RAW_MESSAGE_BYTES = 750_000;
export function decodeCodexRawMessage(value: unknown): Buffer | null {
  if (typeof value !== 'string' || !value.length || value.length > Math.ceil(CODEX_MAX_RAW_MESSAGE_BYTES * 4 / 3)
    || !/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return null;
  const raw = Buffer.from(value, 'base64url');
  const canonical = raw.toString('base64url'), padded = canonical+'='.repeat((4-canonical.length%4)%4);
  return raw.length > 0 && raw.length <= CODEX_MAX_RAW_MESSAGE_BYTES && (canonical === value || padded === value) ? raw : null;
}
// Gmail attachment IDs are opaque and longer than message/account identifiers.
export const isCodexAttachmentId = (id: unknown): id is string =>
  typeof id === "string" && id.length > 0 && id.length <= 4096 && !/[\x00-\x1f\x7f]/.test(id);
