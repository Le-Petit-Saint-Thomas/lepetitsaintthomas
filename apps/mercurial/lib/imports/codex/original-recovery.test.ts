import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../../../../libs/mercurial/database/client';
import { registerCodexMailbox, disconnectCodexMailbox } from '../../codex/bindings';
import type { CodexGmailClient, CodexGmailOperation, CodexMailboxBinding, CodexToolEvent } from '../../codex/contracts';
import type { AccessContext } from '../../contracts';
import { syntheticInvoice } from '../../testing/synthetic-pdf';
import { retryCodexSourceMetadata } from './source-recovery';
import { runCodexDaily } from './daily';
import { enqueuePdf } from '../index';
import { codexExternalId } from './source-authorization';
import { codexPdfAttachments } from './attachment-metadata';
vi.mock('../../auth-api', () => ({ requireApiSession: vi.fn() }));

const db = process.env.MERCURIAL_TEST_DATABASE_URL ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL) : undefined;
(db ? describe : describe.skip)('selected original recovery (real PostgreSQL)', () => {
  let context: AccessContext, binding: CodexMailboxBinding;
  const bytes = Buffer.concat([Buffer.from('<br />Synthetic producer notice<br />\n'), syntheticInvoice()]);
  const hash = createHash('sha256').update(bytes).digest('hex');
  beforeEach(async () => {
    const id = randomUUID(); context = { userId: id, establishmentId: id };
    await db!.user.create({ data: { id, name: 'Owner', email: `${id}@example.test` } });
    await db!.establishment.create({ data: { id, name: 'Synthetic' } });
    await db!.establishmentMember.create({ data: { id, userId: id, establishmentId: id, role: 'owner' } });
    binding = { mailboxId: randomUUID(), ownerUserId: id, establishmentId: id, googleAccountId: randomUUID(), emailAddress: 'admin@lepetitsaintthomas.com', linkId: 'link_synthetic' };
    await registerCodexMailbox(context, binding, db);
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(bytes)));
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => db!.$disconnect());
  const source = (data: Record<string, unknown> = {}) => db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'rejected-original', status: 'failed', attempts: 1, expectedAttachments: ['gmail-part:1'], lastErrorCode: 'source_failed', ...data } });
  function gmail(options: { alter?: (operation: CodexGmailOperation, data: Record<string, unknown>) => void; before?: (operation: CodexGmailOperation) => Promise<void>; after?: (operation: CodexGmailOperation) => Promise<void> } = {}): CodexGmailClient {
    return async (selected, operation, consume) => {
      const args: Record<string, unknown> = { link_id: selected.linkId };
      let tool: string, data: Record<string, unknown>;
      if (operation.kind === 'profile') { tool = 'get_profile'; data = { id: selected.googleAccountId, email: selected.emailAddress }; }
      else if (operation.kind === 'message') { tool = 'read_email'; Object.assign(args, { message_id: operation.messageId, format: 'full' }); data = { id: operation.messageId, payload: { part_id: '1', mime_type: 'application/pdf', filename: 'synthetic.pdf', read_attachment_supported: true, body: { attachment_id: 'fresh-locator', size: bytes.length }, parts: null } }; }
      else if (operation.kind === 'attachment') { tool = 'read_attachment'; Object.assign(args, { message_id: operation.messageId, attachment_id: operation.attachmentId }); data = { message_id: operation.messageId, attachment_id: operation.attachmentId, filename: 'synthetic.pdf', mime_type: 'application/pdf', size_bytes: bytes.length, file_uri: { download_url: 'https://files.oaiusercontent.com/files/synthetic/raw' } }; }
      else throw new Error('Completed cutoff recovery must not search a new window');
      const event = { tool: `gmail.${tool}`, arguments: args, result: { structured_content: data } } satisfies CodexToolEvent;
      options.alter?.(operation, data); await options.before?.(operation); await consume(event); await options.after?.(operation);
    };
  }
  function twoPartGmail(options: { after?: (operation: CodexGmailOperation) => Promise<void> } = {}): CodexGmailClient {
    return gmail({ alter: (operation, data) => {
      if (operation.kind === 'message') data.payload = { part_id: 'root', mime_type: 'multipart/mixed', parts: [0, 1].map(i => ({ part_id: String(i), mime_type: 'application/pdf', filename: `${i}.pdf`, read_attachment_supported: true, body: { attachment_id: `locator-${i}`, size: bytes.length } })) };
      if (operation.kind === 'attachment') data.file_uri = { download_url: `https://files.oaiusercontent.com/files/synthetic/${operation.attachmentId}/raw` };
    }, after: options.after });
  }
  it.each(['valid','hash-mismatch','revoked'] as const)('selected refused MIME recovery preserves progress and prior failure (%s)', async scenario => {
    const headerId = '<raw-recovery@example.invalid>';
    const payload = { part_id: '', mime_type: 'multipart/mixed', headers: [{ name: 'Message-ID', value: headerId }], parts: [{ part_id: '0', mime_type: 'text/plain', filename: '', body: { size: 4 } }, { part_id: '1', filename: 'synthetic.pdf', mime_type: 'file', read_attachment_supported: false, body: { size: bytes.length, attachment_id: 'refused-locator' } }] };
    const priorId = codexPdfAttachments(payload)[0]!.id;
    const ack = { attachmentId: priorId, externalId: codexExternalId(binding, 'rejected-original', priorId), documentId: null, status: 'failed', errorCode: 'invalid_response' };
    const first = await source({ expectedAttachments: [priorId], acknowledgments: [ack], attempts: 0 });
    const expected = await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { windowStart: new Date(0), windowEnd: new Date('2026-10-12T03:00:00Z'), pageToken: 'frozen-cursor' } });
    const raw = Buffer.from(`Message-ID: ${headerId}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="raw"\r\n\r\n--raw\r\nContent-Type: text/plain\r\n\r\nBody\r\n--raw\r\nContent-Type: text/plain; name="synthetic.pdf"\r\nContent-Disposition: attachment; filename="synthetic.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n${bytes.toString('base64')}\r\n--raw--\r\n`).toString('base64url');
    const calls: CodexGmailOperation[] = [];
    const client: CodexGmailClient = async (selected, op, consume) => {
      calls.push(op);
      if (op.kind !== 'message') return gmail()(selected, op, consume);
      await consume({ tool: 'gmail.read_email', arguments: { link_id: selected.linkId, message_id: op.messageId, format: op.format ?? 'full' }, result: { structured_content: op.format === 'raw' ? { id: op.messageId, raw } : { id: op.messageId, payload } } });
      if (op.format === 'raw' && scenario === 'revoked') await disconnectCodexMailbox(context, binding.mailboxId, db);
    };
    const action = retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHash: scenario === 'hash-mismatch' ? 'a'.repeat(64) : hash });
    if (scenario !== 'valid') {
      await expect(action).rejects.toThrow();
      expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
      expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
      if (scenario === 'hash-mismatch') expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } })).toEqual(expected);
      return;
    }
    expect(await action).toBe(1);
    const after = await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } });
    expect(after).toMatchObject({ status: 'queued', attempts: 0, revision: first.revision+1, expectedAttachments: ['gmail-part:1'], acknowledgments: [], recoveryHistory: [{ reason: 'original_pdf_retry', originals: [{ attachmentId: 'gmail-part:1', hash, byteSize: bytes.length, pages: 1 }], previous: { status: 'failed', expectedAttachments: [priorId], acknowledgments: [ack], attempts: 0 } }] });
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } })).toMatchObject({ windowStart: expected.windowStart, windowEnd: expected.windowEnd, completedUntil: expected.completedUntil, pageToken: expected.pageToken, bindingRevision: expected.bindingRevision, attempts: expected.attempts });
    expect(calls.map(c => c.kind)).toEqual(['profile','message','message']);
    expect(calls[2]).toEqual({ kind: 'message', messageId: first.gmailMessageId, format: 'raw' });
    expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
  });
  it('retries and collects a historical original at an already completed cutoff without reopening the search', async () => {
    const cutoff = new Date('2026-10-12T03:00:00Z');
    const previous = [{ version: 1, reason: 'attachment_metadata_retry' }, { version: 1, reason: 'attachment_identity_upgrade' }];
    const first = await source({ attempts: 2, recoveryHistory: previous });
    const expected = await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { completedUntil: cutoff } });
    const client = gmail({ alter: (operation, data) => { if (operation.kind === 'profile') data.email = 'Admin@lepetitsaintthomas.com'; } });
    expect(await retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHash: hash })).toBe(1);
    const audited = await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } });
    expect(audited.recoveryHistory).toEqual([...previous, expect.objectContaining({ reason: 'original_pdf_retry' })]);
    const objects = new Map<string, Uint8Array>();
    const result = await runCodexDaily(context, { db, mode: 'collect', collectionUntil: cutoff, gmail: client, infer: async () => { throw new Error('No financial inference during collection'); }, maxDownloads: 50, maxAttempts: 0, deadline: Date.now() + 100000, store: async (original, originalHash) => { objects.set(originalHash, original); return `r2:${originalHash}`; } });
    expect(result).toEqual({ downloaded: 1, attempted: 0, pending: 1, failures: 0, suspended: false });
    expect(objects.get(hash)).toEqual(bytes);
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: 'completed', attempts: 2, expectedAttachments: ['gmail-part:1'], recoveryHistory: audited.recoveryHistory, acknowledgments: [{ attachmentId: 'gmail-part:1', status: 'queued' }] });
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: expected.id } })).toMatchObject({ completedUntil: cutoff, windowStart: null, windowEnd: null, pageToken: null, bindingRevision: expected.bindingRevision, leaseToken: null });
    expect(await db!.mercurialDocument.findFirstOrThrow({ where: { establishmentId: context.establishmentId } })).toMatchObject({ contentHash: hash, byteSize: bytes.length });
    expect(await db!.mercurialInvoiceLine.count({ where: { establishmentId: context.establishmentId, status: 'ready' } })).toBe(0);
  });
  it.each(['hash', 'manifest'] as const)('recovers an empty root MIME part with %s selection', async mode => {
    const first = await source({ expectedAttachments: ['gmail-part:'] });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    const client = gmail({ alter: (operation, data) => {
      if (operation.kind === 'message') (data.payload as Record<string, unknown>).part_id = '';
    } });
    const selection = mode === 'hash' ? { originalHash: hash } : { originalHashes: [{ attachmentId: 'gmail-part:', hash }] };
    expect(await retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, ...selection })).toBe(1);
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: 'queued', attempts: 1, recoveryHistory: [{ originals: [{ attachmentId: 'gmail-part:', hash }] }] });
  });
  it('rejects publication when a retained accepted origin disappears during download', async () => {
    const accepted = await enqueuePdf({ context, bytes, filename: 'accepted.pdf', origin: { kind: 'gmail', externalId: codexExternalId(binding, 'rejected-original', 'gmail-part:0'), connectionId: null } }, { db, store: async (_value, valueHash) => `r2:${valueHash}` });
    const acknowledgment = { attachmentId: 'gmail-part:0', externalId: codexExternalId(binding, 'rejected-original', 'gmail-part:0'), documentId: accepted.documentId, status: 'queued' };
    const first = await source({ expectedAttachments: ['gmail-part:0', 'gmail-part:1'], acknowledgments: [acknowledgment] });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    const client = gmail({ alter: (operation, data) => {
      if (operation.kind === 'message') data.payload = { part_id: 'root', mime_type: 'multipart/mixed', parts: [0, 1].map(i => ({ part_id: String(i), mime_type: 'application/pdf', filename: `${i}.pdf`, read_attachment_supported: true, body: { attachment_id: i ? 'fresh-locator' : 'accepted-locator', size: bytes.length } })) };
    }, after: async operation => {
      if (operation.kind === 'attachment') await db!.mercurialDocumentOrigin.deleteMany({ where: { establishmentId: context.establishmentId, externalId: acknowledgment.externalId } });
    } });
    await expect(retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHashes: [{ attachmentId: 'gmail-part:1', hash }] })).rejects.toThrow();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: expected.id } })).toEqual(expected);
  });
  it.each(['later-download', 'corrupt-later', 'source-race', 'owner-race'] as const)('keeps a two-part failed source unchanged after %s', async scenario => {
    const first = await source({ expectedAttachments: ['gmail-part:0', 'gmail-part:1'] });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    if (scenario === 'corrupt-later') vi.stubGlobal('fetch', vi.fn<typeof fetch>(async url => new Response(String(url).includes('locator-1') ? Buffer.from('not a PDF') : bytes)));
    const client = twoPartGmail({ after: async operation => {
      if (operation.kind !== 'attachment' || operation.attachmentId !== 'locator-1') return;
      if (scenario === 'later-download') throw new Error('second attachment failed');
      if (scenario === 'source-race') await db!.codexMessage.update({ where: { id: first.id }, data: { revision: { increment: 1 } } });
      if (scenario === 'owner-race') await db!.establishmentMember.update({ where: { id: context.userId }, data: { role: 'member' } });
    } });
    await expect(retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHashes: [0, 1].map(i => ({ attachmentId: `gmail-part:${i}`, hash })) })).rejects.toThrow();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: 'failed', attempts: 1, recoveryHistory: [], acknowledgments: [] });
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: expected.id } })).toEqual(expected);
  });
  it('continues a partially collected recovery from its full hash audit', async () => {
    const cutoff = new Date('2026-10-12T03:00:00Z');
    const first = await source({ expectedAttachments: ['gmail-part:0', 'gmail-part:1'] });
    const expected = await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { completedUntil: cutoff } });
    const client = twoPartGmail();
    expect(await retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHashes: [0, 1].map(i => ({ attachmentId: `gmail-part:${i}`, hash })) })).toBe(1);
    const audited = await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } });
    const options = { db, mode: 'collect' as const, collectionUntil: cutoff, gmail: client, infer: async () => { throw new Error('No inference'); }, maxDownloads: 1, maxAttempts: 0, deadline: Date.now() + 100000, store: async (_value: Uint8Array, valueHash: string) => `r2:${valueHash}` };
    expect((await runCodexDaily(context, options)).downloaded).toBe(1);
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: 'queued', attempts: 1, recoveryHistory: audited.recoveryHistory, acknowledgments: [{ attachmentId: 'gmail-part:0' }] });
    expect((await runCodexDaily(context, options)).downloaded).toBe(1);
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: 'completed', attempts: 1, recoveryHistory: audited.recoveryHistory, acknowledgments: [{ attachmentId: 'gmail-part:0' }, { attachmentId: 'gmail-part:1' }] });
    expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(1);
    expect(await db!.mercurialDocumentOrigin.count({ where: { establishmentId: context.establishmentId } })).toBe(2);
  });
  it.each([
    { name: 'six pending parts', count: 7, repeated: false },
    { name: 'one pending part', count: 2, repeated: false },
    { name: 'repeated raw hash at distinct parts', count: 3, repeated: true },
  ])('recovers $name while retaining an accepted part and its task', async ({ count, repeated }) => {
    const cutoff = new Date('2026-10-12T03:00:00Z');
    const originals = Array.from({ length: count }, (_, i) => Buffer.concat([Buffer.from(`<br />Synthetic notice ${repeated && i === 2 ? 1 : i}<br />\n`), syntheticInvoice()]));
    const hashes = originals.map(value => createHash('sha256').update(value).digest('hex'));
    const stored = new Map<string, Uint8Array>();
    const accepted = await enqueuePdf({ context, bytes: originals[0]!, filename: 'accepted.pdf', origin: { kind: 'gmail', externalId: codexExternalId(binding, 'rejected-original', 'gmail-part:0'), connectionId: null } }, { db, store: async (value, valueHash) => { stored.set(valueHash, value); return `r2:${valueHash}`; } });
    const acknowledgment = { attachmentId: 'gmail-part:0', externalId: codexExternalId(binding, 'rejected-original', 'gmail-part:0'), documentId: accepted.documentId, status: 'queued' };
    const first = await source({ expectedAttachments: originals.map((_, i) => `gmail-part:${i}`), acknowledgments: [acknowledgment] });
    const expected = await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { completedUntil: cutoff } });
    const client: CodexGmailClient = async (selected, operation, consume) => {
      const args: Record<string, unknown> = { link_id: selected.linkId };
      let tool: string, data: Record<string, unknown>;
      if (operation.kind === 'profile') { tool = 'get_profile'; data = { id: selected.googleAccountId, email: selected.emailAddress }; }
      else if (operation.kind === 'message') {
        tool = 'read_email'; Object.assign(args, { message_id: operation.messageId, format: 'full' });
        data = { id: operation.messageId, payload: { part_id: 'root', mime_type: 'multipart/mixed', parts: originals.map((value, i) => ({ part_id: String(i), mime_type: 'application/pdf', filename: `${i}.pdf`, read_attachment_supported: true, body: { attachment_id: `locator-${i}`, size: value.length } })) } };
      } else if (operation.kind === 'attachment') {
        if (operation.attachmentId === 'locator-0') throw new Error('Accepted part was downloaded again');
        const i = Number(operation.attachmentId.slice('locator-'.length));
        tool = 'read_attachment'; Object.assign(args, { message_id: operation.messageId, attachment_id: operation.attachmentId });
        data = { message_id: operation.messageId, attachment_id: operation.attachmentId, filename: `${i}.pdf`, mime_type: 'application/pdf', size_bytes: originals[i]!.length, file_uri: { download_url: `https://files.oaiusercontent.com/files/synthetic/${i}/raw` } };
      } else throw new Error('Recovery must not search');
      await consume({ tool: `gmail.${tool}`, arguments: args, result: { structured_content: data } });
    };
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async url => new Response(originals[Number(String(url).split('/').at(-2))])));
    expect(await retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHashes: hashes.slice(1).map((value, i) => ({ attachmentId: `gmail-part:${i + 1}`, hash: value })) })).toBe(1);
    const audited = await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } });
    expect(audited).toMatchObject({ status: 'queued', attempts: 1, acknowledgments: [acknowledgment], recoveryHistory: [{ reason: 'original_pdf_retry', originals: hashes.slice(1).map((value, i) => ({ attachmentId: `gmail-part:${i + 1}`, hash: value })) }] });
    const result = await runCodexDaily(context, { db, mode: 'collect', collectionUntil: cutoff, gmail: client, infer: async () => { throw new Error('No inference'); }, maxDownloads: 50, maxAttempts: 0, deadline: Date.now() + 100000, store: async (value, valueHash) => { stored.set(valueHash, value); return `r2:${valueHash}`; } });
    expect(result.downloaded).toBe(count - 1);
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: 'completed', attempts: 1, acknowledgments: expect.arrayContaining([acknowledgment]) });
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: accepted.taskId } })).toMatchObject({ documentId: accepted.documentId });
    expect(await db!.mercurialDocumentOrigin.count({ where: { establishmentId: context.establishmentId } })).toBe(count);
    expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(repeated ? count - 1 : count);
    expect(await db!.mercurialImportTask.count({ where: { establishmentId: context.establishmentId } })).toBe(repeated ? count - 1 : count);
    for (let i = 1; i < count; i++) expect(stored.get(hashes[i]!)).toEqual(originals[i]);
  });
  it.each(['missing', 'duplicate', 'extra', 'accepted', 'singleton'] as const)('rejects %s selected parts before contacting Gmail', async scenario => {
    const receipt = { attachmentId: 'gmail-part:0', externalId: codexExternalId(binding, 'rejected-original', 'gmail-part:0'), documentId: 'existing-document', status: 'queued' };
    const first = await source({ expectedAttachments: ['gmail-part:0', 'gmail-part:1', 'gmail-part:2'], acknowledgments: [receipt] });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    const selected = [{ attachmentId: 'gmail-part:1', hash }, { attachmentId: 'gmail-part:2', hash: 'a'.repeat(64) }];
    const originals = scenario === 'missing' ? selected.slice(0, 1) : scenario === 'duplicate' ? [selected[0]!, selected[0]!] : scenario === 'extra' ? [...selected, { attachmentId: 'gmail-part:3', hash: 'b'.repeat(64) }] : scenario === 'accepted' ? [selected[0]!, { attachmentId: 'gmail-part:0', hash: selected[1]!.hash }] : selected;
    const client = vi.fn<CodexGmailClient>();
    const request = scenario === 'singleton' ? { gmail: client, messageId: first.gmailMessageId, originalHash: hash } : { gmail: client, messageId: first.gmailMessageId, originalHashes: originals };
    const result = retryCodexSourceMetadata(context, binding.mailboxId, expected, db, request);
    if (scenario === 'duplicate') await expect(result).rejects.toThrow(); else expect(await result).toBe(0);
    expect(client).not.toHaveBeenCalled();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
  });
  it('accepts the existing 200-part MIME bound and rejects a larger selection', async () => {
    const ids = Array.from({ length: 200 }, (_, i) => `gmail-part:${i}`);
    const first = await source({ expectedAttachments: ids });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    const client = vi.fn<CodexGmailClient>(async () => { throw new Error('profile requested'); });
    const selected = ids.map(attachmentId => ({ attachmentId, hash }));
    await expect(retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHashes: selected })).rejects.toThrow('profile requested');
    expect(client).toHaveBeenCalledTimes(1);
    client.mockClear();
    await expect(retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHashes: [...selected, { attachmentId: 'gmail-part:200', hash }] })).rejects.toThrow();
    expect(client).not.toHaveBeenCalled();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
  });
  it('skips an older explicit cutoff without moving the later checkpoint or contacting Gmail', async () => {
    const first = await source({ status: 'queued', lastErrorCode: null });
    const expected = await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { completedUntil: new Date('2026-10-12T03:00:00Z') } });
    const client = vi.fn<CodexGmailClient>();
    expect(await runCodexDaily(context, { db, mode: 'collect', collectionUntil: new Date('2026-10-11T03:00:00Z'), gmail: client, infer: async () => { throw new Error('No inference'); }, maxDownloads: 50, maxAttempts: 0, deadline: Date.now() + 100000 })).toEqual({ downloaded: 0, attempted: 0, pending: 0, failures: 0, suspended: false });
    expect(client).not.toHaveBeenCalled();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: expected.id } })).toEqual(expected);
  });
  it.each(['accepted', 'exhausted', 'multipart', 'history-full', 'unknown-history', 'completed', 'wrong-error', 'legacy-locator'] as const)('preserves ineligible %s sources without contacting Gmail', async scenario => {
    const first = await source({ ...(scenario === 'accepted' ? { acknowledgments: [{ status: 'queued', documentId: 'accepted' }] } : {}), ...(scenario === 'exhausted' ? { attempts: 3 } : {}), ...(scenario === 'multipart' ? { expectedAttachments: ['gmail-part:1', 'gmail-part:2'] } : {}), ...(scenario === 'history-full' ? { recoveryHistory: Array.from({ length: 3 }, () => ({ version: 1, reason: 'attachment_metadata_retry' })) } : {}), ...(scenario === 'unknown-history' ? { recoveryHistory: [{ version: 1, reason: 'unknown' }] } : {}), ...(scenario === 'completed' ? { status: 'completed' } : {}), ...(scenario === 'wrong-error' ? { lastErrorCode: 'codex_suspended' } : {}), ...(scenario === 'legacy-locator' ? { expectedAttachments: ['opaque-old-locator'] } : {}) });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    const client = vi.fn<CodexGmailClient>();
    expect(await retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHash: hash })).toBe(0);
    expect(client).not.toHaveBeenCalled();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: expected.id } })).toEqual(expected);
  });
  it.each(['profile', 'part', 'mime-size', 'hash', 'corrupt'] as const)('rejects changed or unreadable %s evidence without publishing a retry', async scenario => {
    const first = await source();
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    const corrupt = Buffer.alloc(bytes.length, 32); corrupt.set(Buffer.from('%PDF-1.4\nnot a document'));
    if (scenario === 'corrupt') vi.stubGlobal('fetch', async () => new Response(corrupt));
    const client = gmail({ alter: (operation, data) => {
      if (scenario === 'profile' && operation.kind === 'profile') data.id = 'another-account';
      if (operation.kind === 'message') { const payload = data.payload as Record<string, unknown>; if (scenario === 'part') payload.part_id = 'another-part'; if (scenario === 'mime-size') (payload.body as Record<string, unknown>).size = bytes.length + 1; }
    } });
    await expect(retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHash: scenario === 'hash' ? 'a'.repeat(64) : scenario === 'corrupt' ? createHash('sha256').update(corrupt).digest('hex') : hash })).rejects.toThrow();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: expected.id } })).toEqual(expected);
    expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
  });
  it.each(['owner', 'binding', 'disconnected', 'leased', 'source', 'after-download'] as const)('fences a concurrent %s change during network work', async scenario => {
    const first = await source();
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    const change = async () => {
      if (scenario === 'owner') await db!.establishmentMember.update({ where: { id: context.userId }, data: { role: 'member' } });
      else if (scenario === 'binding') await registerCodexMailbox(context, { ...binding, linkId: 'link_rebound' }, db);
      else if (scenario === 'disconnected') await disconnectCodexMailbox(context, binding.mailboxId, db);
      else if (scenario === 'leased') await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { leaseToken: 'concurrent', leaseUntil: new Date(Date.now() + 100000) } });
      else await db!.codexMessage.update({ where: { id: first.id }, data: { revision: { increment: 1 } } });
    };
    const client = gmail(scenario === 'after-download' ? { after: async operation => { if (operation.kind === 'attachment') await change(); } } : { before: async operation => { if (operation.kind === 'attachment') await change(); } });
    await expect(retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail: client, messageId: first.gmailMessageId, originalHash: hash })).rejects.toThrow();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: 'failed', attempts: 1, recoveryHistory: [], acknowledgments: [] });
    expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
  });
});
