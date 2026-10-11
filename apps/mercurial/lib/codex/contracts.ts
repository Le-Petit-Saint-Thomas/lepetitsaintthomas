export type CodexContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export type CodexStage = "financial" | "financial-recovery" | "role" | "native-party-atom" | "visual-party";
export type CodexInferenceRequest = {
  stage: CodexStage; documentId: string; sourceHash: string; system: string;
  content: readonly CodexContentPart[]; schema: Readonly<Record<string, unknown>>;
  deadline: number; maxResultBytes: number;
};
export type CodexInferenceClient = (request: CodexInferenceRequest, signal?: AbortSignal) => Promise<unknown>;
export type CodexMailboxBinding = { mailboxId: string; establishmentId: string; ownerUserId: string; googleAccountId: string; emailAddress: string; linkId: string };
export type CodexGmailOperation = { kind: "profile" } | { kind: "search"; query: string; pageToken?: string } | { kind: "message"; messageId: string } | { kind: "attachment"; messageId: string; attachmentId: string };
export type CodexToolEvent = { tool: string; arguments: Record<string, unknown>; result: unknown };
export type CodexGmailClient = (binding: CodexMailboxBinding, operation: CodexGmailOperation, onEvent: (event: CodexToolEvent) => Promise<void>, signal?: AbortSignal) => Promise<void>;
export const CODEX_GMAIL_TOOLS = Object.freeze({ profile: "get_profile", search: "search_emails", message: "read_email", attachment: "read_attachment" });
export const CODEX_MAX_FRAME_BYTES = 1_500_000;
export const CODEX_MAX_INPUT_BYTES = 30_000_000;
// Gmail attachment IDs are opaque and longer than message/account identifiers.
export const isCodexAttachmentId = (id: unknown): id is string =>
  typeof id === "string" && id.length > 0 && id.length <= 4096 && !/[\x00-\x1f\x7f]/.test(id);
