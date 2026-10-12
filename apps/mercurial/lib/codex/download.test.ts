import { createHash } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import type { CodexMailboxBinding, CodexToolEvent } from './contracts';
import { downloadCodexOriginal } from './download';
vi.mock('../auth-api', () => ({ requireApiSession: vi.fn() }));
const binding: CodexMailboxBinding = { mailboxId: 'box', establishmentId: 'tenant', ownerUserId: 'owner', googleAccountId: 'google', emailAddress: 'admin@lepetitsaintthomas.com', linkId: 'link_selected' };
const bytes = Buffer.from('%PDF-synthetic');
const event = (data: Record<string, unknown> = {}): CodexToolEvent => ({ tool: 'gmail.read_attachment', arguments: { link_id: binding.linkId, message_id: 'message', attachment_id: 'attachment' }, result: { structured_content: { message_id: 'message', attachment_id: 'attachment', filename: 'one.pdf', mime_type: 'application/pdf', size_bytes: bytes.length, file_uri: { download_url: 'https://files.oaiusercontent.com/files/one/raw?sig=synthetic' }, ...data } } });
afterEach(() => vi.unstubAllGlobals());
it('keeps the complete prefixed original bytes and their hash after a bound attachment download', async () => {
  const original = Buffer.concat([Buffer.from('<br />Synthetic server notice<br />\n'), bytes]);
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(original)));
  const result = await downloadCodexOriginal(event({ size_bytes: original.length }), binding);
  expect(Buffer.from(result.bytes)).toEqual(original);
  expect(result.hash).toBe(createHash('sha256').update(original).digest('hex'));
});
it.each([
  Buffer.concat([Buffer.alloc(1020, 0x20), bytes]),
  Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), bytes]),
  Buffer.concat([Buffer.from([0xa5, 0x50, 0x44, 0x46, 0x2d]), Buffer.from('not an ASCII PDF header')]),
])('rejects a late, binary-enveloped or high-bit-aliased PDF header', async original => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(original)));
  await expect(downloadCodexOriginal(event({ size_bytes: original.length }), binding)).rejects.toMatchObject({ code: 'corrupt_pdf' });
});
it('only_attachment_file_uri_can_download', async () => {
  const fetcher = vi.fn<typeof fetch>(async (_input, _init) => new Response(bytes)); vi.stubGlobal('fetch', fetcher);
  await expect(downloadCodexOriginal(event({ file_uri: null, content: 'https://files.oaiusercontent.com/files/one/raw', extraction_file_uri: { download_url: 'https://files.oaiusercontent.com/files/one/raw' } }), binding)).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  const result = await downloadCodexOriginal(event(), binding);
  expect(Buffer.from(result.bytes)).toEqual(bytes); expect(result.hash).toBe(createHash('sha256').update(bytes).digest('hex'));
  expect(fetcher.mock.calls[0]![1]).toMatchObject({ redirect: 'error', credentials: 'omit' });
});
it.each(['http://files.oaiusercontent.com/files/one/raw','https://oaiusercontent.com/files/one/raw','https://evil.test/files/one/raw','https://files.oaiusercontent.com.evil.test/files/one/raw','https://user:pass@files.oaiusercontent.com/files/one/raw','https://127.0.0.1/files/one/raw','https://files.oaiusercontent.com/preview'])('rejects unreviewed destination %s before fetch', async download_url => {
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  await expect(downloadCodexOriginal(event({ file_uri: { download_url } }), binding)).rejects.toThrow(); expect(fetcher).not.toHaveBeenCalled();
});
it('redirect_size_magic_or_hash_mismatch_rejected', async () => {
  for (const response of [new Response(bytes, { status: 302, headers: { location: 'https://evil.test' } }),new Response('not pdf'),new Response(bytes, { headers: { 'content-length': '999' } })]) {
    vi.stubGlobal('fetch', vi.fn(async () => response)); await expect(downloadCodexOriginal(event(), binding)).rejects.toThrow();
  }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(bytes)));
  await expect(downloadCodexOriginal(event({ sha256: '0'.repeat(64) }), binding)).rejects.toThrow();
  await expect(downloadCodexOriginal(event({ size_bytes: 21 * 1024 * 1024 }), binding)).rejects.toThrow();
  await expect(downloadCodexOriginal({ ...event(), arguments: { ...event().arguments, link_id: 'link_foreign' } }, binding)).rejects.toThrow();
});
