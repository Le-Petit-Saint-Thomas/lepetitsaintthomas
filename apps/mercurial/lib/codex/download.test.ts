import { createHash } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import type { CodexMailboxBinding, CodexToolEvent } from './contracts';
import { downloadCodexOriginal } from './download';
vi.mock('../auth-api', () => ({ requireApiSession: vi.fn() }));
const binding: CodexMailboxBinding = { mailboxId: 'box', establishmentId: 'tenant', ownerUserId: 'owner', googleAccountId: 'google', emailAddress: 'admin@lepetitsaintthomas.com', linkId: 'link_selected' };
const bytes = Buffer.from('%PDF-synthetic');
const event = (data: Record<string, unknown> = {}): CodexToolEvent => ({ tool: 'gmail.read_attachment', arguments: { link_id: binding.linkId, message_id: 'message', attachment_id: 'attachment' }, result: { structured_content: { message_id: 'message', attachment_id: 'attachment', filename: 'one.pdf', mime_type: 'application/pdf', size_bytes: bytes.length, file_uri: { download_url: 'https://files.oaiusercontent.com/files/one/raw?sig=synthetic' }, ...data } } });
afterEach(() => vi.unstubAllGlobals());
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
