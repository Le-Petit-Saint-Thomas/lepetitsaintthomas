import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../../../../libs/mercurial/database/client';
import { registerCodexMailbox, disconnectCodexMailbox } from '../../codex/bindings';
import { withCodexMailboxLease } from './checkpoints';
import { enqueuePdf } from '../index';
import type { AccessContext } from '../../contracts';
import type { CodexMailboxBinding } from '../../codex/contracts';
vi.mock('../../auth-api', () => ({ requireApiSession: vi.fn() }));

const db = process.env.MERCURIAL_TEST_DATABASE_URL ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL) : undefined;
(db ? describe : describe.skip)('Codex checkpoints (real PostgreSQL)', () => {
  let context: AccessContext, binding: CodexMailboxBinding;
  beforeEach(async () => {
    const id = randomUUID(); context = { userId: id, establishmentId: id };
    await db!.user.create({ data: { id, name: 'Owner', email: `${id}@example.test` } });
    await db!.establishment.create({ data: { id, name: 'Synthetic' } });
    await db!.establishmentMember.create({ data: { id, userId: id, establishmentId: id, role: 'owner' } });
    binding = { mailboxId: randomUUID(), ownerUserId: id, establishmentId: id, googleAccountId: id, emailAddress: 'admin@lepetitsaintthomas.com', linkId: 'link_synthetic' };
    await registerCodexMailbox(context, binding, db);
  });
  afterAll(async () => db!.$disconnect());
  it('foreign_tenant_binding_rejected', async () => {
    await expect(registerCodexMailbox(context, { ...binding, establishmentId: 'foreign' }, db)).rejects.toThrow();
    await expect(db!.$executeRaw`INSERT INTO codex_message(id,"establishmentId","mailboxId","gmailMessageId","updatedAt") VALUES(${randomUUID()},${context.establishmentId},'foreign','one',NOW())`).rejects.toThrow();
  });
  it('owner_removed_or_disconnected_fences_commit', async () => {
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      await disconnectCodexMailbox(context, binding.mailboxId, db);
      await expect(lease.persistSearchPage(['one'], null)).rejects.toThrow();
    }, { db });
    await registerCodexMailbox(context, binding, db);
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      await db!.establishmentMember.delete({ where: { establishmentId_userId: { establishmentId: context.establishmentId, userId: context.userId } } });
      await expect(lease.persistSearchPage(['one'], null)).rejects.toThrow();
    }, { db });
    expect(await db!.codexMessage.count({ where: { mailboxId: binding.mailboxId } })).toBe(0);
  });
  it('cursor_waits_for_durable_messages', async () => {
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      await lease.persistSearchPage(['one', 'one'], null);
      await expect(lease.completeWindow()).rejects.toThrow();
      await lease.beginMessage('one', ['pdf']);
      await expect(lease.acknowledgeMessage('one', [])).rejects.toThrow();
      await lease.acknowledgeMessage('one', [{ attachmentId: 'pdf', externalId: 'one-pdf', documentId: null, status: 'failed', errorCode: 'pdf_too_large' }]);
      await lease.completeWindow();
    }, { db });
    const message = await db!.codexMessage.findFirstOrThrow({ where: { mailboxId: binding.mailboxId } });
    const mailbox = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    expect(message.status).toBe('failed'); expect(mailbox.lastSuccessfulSyncAt).toBeNull();
    expect(mailbox.lastErrorCode).toBe('source_failed');
  });
  it('expired_page_token_restarts_same_window', async () => {
    let start: number, end: number;
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      start = lease.window.start.getTime(); end = lease.window.end.getTime();
      await lease.persistSearchPage(['one'], 'expired');
    }, { db });
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      expect(lease.window.start.getTime()).toBe(start); expect(lease.window.end.getTime()).toBe(end);
      await lease.restartSearch();
      expect(lease.pageToken).toBeNull();
      expect((await lease.pendingMessages()).map(m => m.gmailMessageId)).toEqual(['one']);
    }, { db });
  });
  it('late mail monthly rescan and seven day overlap use frozen ranges', async () => {
    const first = new Date('2027-01-10T03:00:00Z');
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      expect(lease.window.start.toISOString()).toBe('2026-01-01T00:00:00.000Z');
      await lease.persistSearchPage([], null); await lease.completeWindow();
    }, { db, now: first });
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      expect(lease.window.start.toISOString()).toBe('2027-01-03T03:00:00.000Z');
      await lease.persistSearchPage([], null); await lease.completeWindow();
    }, { db, now: new Date('2027-01-11T03:00:00Z') });
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      expect(lease.window.start.toISOString()).toBe('2026-02-01T00:00:00.000Z');
    }, { db, now: new Date('2027-02-01T03:00:00Z') });
  });
  it('acknowledgment requires the committed tenant source, and another lease cannot run', async () => {
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      await expect(withCodexMailboxLease(context, binding.mailboxId, async () => undefined, { db })).rejects.toThrow();
      await lease.persistSearchPage(['one'], null); await lease.beginMessage('one', ['pdf']);
      await expect(lease.acknowledgeMessage('one', [{ attachmentId: 'pdf', externalId: 'absent', documentId: 'absent', status: 'queued' }])).rejects.toThrow('Missing durable');
      expect(await db!.codexMessage.findFirstOrThrow({ where: { mailboxId: binding.mailboxId } })).toMatchObject({ status: 'queued' });
    }, { db });
  });
  it('r2_then_crash_retries_without_duplicate', async () => {
    const objects = new Map<string, Uint8Array>(); let first = true;
    const input = { context, bytes: Buffer.from('%PDF-synthetic'), filename: 'one.pdf', origin: { kind: 'gmail' as const, externalId: 'codex-one', connectionId: null } };
    const deps = { db, store: async (bytes: Uint8Array, hash: string) => { objects.set(hash, bytes); return `r2:${hash}`; }, beforeEnqueueCommit: async () => { if (first) { first = false; throw new Error('simulated crash'); } } };
    await expect(enqueuePdf(input, deps)).rejects.toThrow('simulated crash');
    const receipt = await enqueuePdf(input, deps); const again = await enqueuePdf(input, deps);
    expect(again.documentId).toBe(receipt.documentId); expect(objects.size).toBe(1);
    expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(1);
  });
});
