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

it('binds Gmail continuation to the exact next_page_token and rejects the obsolete argument', () => {
  const search = { kind: 'search' as const, query: 'has:attachment filename:pdf', pageToken: 'opaque-next-page' };
  const args = { link_id: binding.linkId, query: search.query, max_results: 100, next_page_token: search.pageToken };
  const searchEvent = (arguments_: Record<string, unknown>) => ({ type: 'item.completed', item: { type: 'mcp_tool_call', status: 'completed', tool: 'gmail.search_emails', arguments: arguments_, result: { structured_content: { emails: [], next_page_token: 'following-page' } } } });
  expect(parseCodexToolEvent(searchEvent(args), binding, search)?.tool).toBe('gmail.search_emails');
  for (const invalidArgs of [
    { ...args, link_id: 'foreign' }, { ...args, query: 'foreign query' }, { ...args, max_results: 101 },
    { ...args, next_page_token: 'foreign-page' }, { ...args, next_page_token: undefined },
    { link_id: binding.linkId, query: search.query, max_results: 100, page_token: search.pageToken },
    { ...args, page_token: search.pageToken }, { ...args, label_ids: ['INBOX'] },
  ]) expect(parseCodexToolEvent(searchEvent(invalidArgs), binding, search)).toBeNull();
  const firstPage = { kind: 'search' as const, query: search.query };
  expect(parseCodexToolEvent(searchEvent({ link_id: binding.linkId, query: search.query, max_results: 100 }), binding, firstPage)).not.toBeNull();
  expect(parseCodexToolEvent(searchEvent(args), binding, firstPage)).toBeNull();
});

it('binds a raw original-email read to its exact account, message and representation', () => {
  const rawOperation = { kind: 'message', messageId: 'message', format: 'raw' } as const;
  const raw = Buffer.from('Message-ID: <synthetic@example.invalid>\r\n\r\ncomplete source').toString('base64url');
  const rawEvent = { type: 'item.completed', item: { type: 'mcp_tool_call', status: 'completed', tool: 'gmail.read_email', arguments: { link_id: binding.linkId, message_id: 'message', format: 'raw' }, result: { structured_content: { id: 'message', raw } } } };
  expect(parseCodexToolEvent(rawEvent, binding, rawOperation)?.tool).toBe('gmail.read_email');
  for (const arguments_ of [
    { ...rawEvent.item.arguments, format: 'full' }, { ...rawEvent.item.arguments, link_id: 'foreign' },
    { ...rawEvent.item.arguments, message_id: 'foreign' }, { ...rawEvent.item.arguments, query: 'another source' },
  ]) expect(parseCodexToolEvent({ ...rawEvent, item: { ...rawEvent.item, arguments: arguments_ } }, binding, rawOperation)).toBeNull();
  for (const data of [{ id: 'foreign', raw }, { id: 'message', raw: null }, { id: 'message', raw: '!invalid!' }, { id: 'message', raw: Buffer.alloc(750001).toString('base64url') }]) {
    expect(parseCodexToolEvent({ ...rawEvent, item: { ...rawEvent.item, result: { structured_content: data } } }, binding, rawOperation)).toBeNull();
  }
  expect(parseCodexToolEvent(rawEvent, binding, { kind: 'message', messageId: 'message' })).toBeNull();
  for (const size of [1,2,3]) {
    const bytes = Buffer.alloc(size, 65), canonical = bytes.toString('base64url');
    for (const value of [canonical, canonical+'='.repeat((4-canonical.length%4)%4)]) {
      expect(parseCodexToolEvent({ ...rawEvent, item: { ...rawEvent.item, result: { structured_content: { id: 'message', raw: value } } } }, binding, rawOperation)).not.toBeNull();
    }
  }
  for (const raw of ['AB==','AA=','AAA==','AAAA=','AA===']) {
    expect(parseCodexToolEvent({ ...rawEvent, item: { ...rawEvent.item, result: { structured_content: { id: 'message', raw } } } }, binding, rawOperation)).toBeNull();
  }
});
