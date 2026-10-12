import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../../../../libs/mercurial/database/client';
import { registerCodexMailbox, disconnectCodexMailbox } from '../../codex/bindings';
import type { CodexGmailClient, CodexGmailOperation, CodexMailboxBinding, CodexToolEvent } from '../../codex/contracts';
import type { AccessContext } from '../../contracts';
import { syntheticInvoice } from '../../testing/synthetic-pdf';
import { retryCodexSourceMetadata } from './source-recovery';
import { runCodexDaily } from './daily';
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
