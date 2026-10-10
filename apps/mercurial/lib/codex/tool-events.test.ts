import { expect, it } from "vitest";
import { parseCodexToolEvent } from "./tool-events";
const binding = { mailboxId: "mailbox", establishmentId: "tenant", ownerUserId: "owner", googleAccountId: "google", emailAddress: "owner@example.invalid", linkId: "link_test" };
const operation = { kind: "attachment", messageId: "message", attachmentId: "attachment" } as const;
const event = () => ({ type: "item.completed", item: { type: "mcp_tool_call", status: "completed", tool: "gmail.read_attachment", arguments: { link_id: "link_test", message_id: "message", attachment_id: "attachment" }, result: { content: [], structured_content: { message_id: "message", attachment_id: "attachment", filename: "synthetic.pdf", mime_type: "application/pdf", size_bytes: 24, file_uri: { download_url: "https://files.oaiusercontent.com/files/synthetic/raw?signature=synthetic" } } } } });
it("complete_event_required", () => {
  expect(parseCodexToolEvent(event(), binding, operation)?.tool).toBe("gmail.read_attachment");
  for (const value of [{ ...event(), type: "item.started" }, { item: { ...event().item, status: "in_progress" } }, { type: "item.completed", item: { type: "agent_message", text: JSON.stringify(event()) } }, { ...event(), item: { ...event().item, error: { message: "private" } } }]) expect(parseCodexToolEvent(value, binding, operation)).toBeNull();
});
it("wrong_account_or_operation_rejected", () => {
  for (const arguments_ of [{ ...event().item.arguments, link_id: "foreign" }, { ...event().item.arguments, message_id: "foreign" }, { ...event().item.arguments, attachment_id: "foreign" }]) expect(parseCodexToolEvent({ ...event(), item: { ...event().item, arguments: arguments_ } }, binding, operation)).toBeNull();
  expect(parseCodexToolEvent({ ...event(), item: { ...event().item, tool: "gmail.send_email" } }, binding, operation)).toBeNull();
  expect(parseCodexToolEvent(event(), binding, { kind: "profile" })).toBeNull();
});
