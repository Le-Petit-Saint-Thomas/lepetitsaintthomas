import { CODEX_GMAIL_TOOLS, decodeCodexRawMessage, type CodexGmailOperation, type CodexMailboxBinding, type CodexToolEvent } from "./contracts";
export const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
export function parseCodexToolEvent(value: unknown, binding: CodexMailboxBinding, operation: CodexGmailOperation): CodexToolEvent | null {
  if (!isRecord(value) || value.type !== "item.completed" || !isRecord(value.item)) return null;
  const item = value.item;
  if (item.type !== "mcp_tool_call" || item.status !== "completed" || item.error != null || item.tool !== `gmail.${CODEX_GMAIL_TOOLS[operation.kind]}`
    || !isRecord(item.arguments) || item.arguments.link_id !== binding.linkId || !isRecord(item.result) || item.result.isError === true
    || !isRecord(item.result.structured_content)) return null;
  const args = item.arguments, data = item.result.structured_content;
  if (operation.kind === "profile" && (data.id !== binding.googleAccountId || typeof data.email !== "string" || data.email.toLowerCase() !== binding.emailAddress.toLowerCase())) return null;
  if (operation.kind === "search" && (args.query !== operation.query || args.next_page_token !== operation.pageToken || args.max_results !== 100)) return null;
  if (operation.kind === "message" && (args.message_id !== operation.messageId || data.id !== operation.messageId)) return null;
  if (operation.kind === 'message' && operation.format === 'raw' && !decodeCodexRawMessage(data.raw)) return null;
  if (operation.kind === "attachment" && (args.message_id !== operation.messageId || args.attachment_id !== operation.attachmentId || data.message_id !== operation.messageId || data.attachment_id !== operation.attachmentId)) return null;
  const allowed = operation.kind === "profile" ? ["link_id"] : operation.kind === "search" ? ["link_id", "query", "next_page_token", "max_results"] : operation.kind === "message" ? ["link_id", "message_id", "format"] : ["link_id", "message_id", "attachment_id"];
  if (Object.keys(args).some(key => !allowed.includes(key)) || operation.kind === "message" && args.format !== (operation.format ?? "full")) return null;
  return { tool: item.tool as string, arguments: args, result: item.result };
}
