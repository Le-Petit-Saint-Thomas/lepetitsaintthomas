import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../../../../libs/mercurial/database/client';
import { registerCodexMailbox, disconnectCodexMailbox } from '../../codex/bindings';
import { retryCodexSourceMetadata } from './source-recovery';
import { codexExternalId } from './source-authorization';
import { withCodexMailboxLease } from './checkpoints';
import { enqueuePdf } from '../index';
import type { AccessContext } from '../../contracts';
import type { CodexMailboxBinding } from '../../codex/contracts';
import type { CodexGmailClient, CodexToolEvent } from '../../codex/contracts';
import { syntheticInvoice as originalPdf } from '../../testing/synthetic-pdf';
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
  it('hands off every audited pending original above the download batch size', async () => {
    const cutoff = new Date('2026-10-12T03:00:00Z');
    const originals = Array.from({ length: 51 }, (_, index) => ({ attachmentId: `gmail-part:${index}`, hash: 'a'.repeat(64), byteSize: 100 }));
    await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'many-originals', status: 'queued', attempts: 1, expectedAttachments: originals.map(original => original.attachmentId), recoveryHistory: [{ version: 1, reason: 'original_pdf_retry', binding, originals }] } });
    await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { completedUntil: cutoff } });
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      expect(await lease.recoveredOriginal('many-originals')).toEqual(originals);
    }, { db, collectionUntil: cutoff });
  });
  it('retries one freshly verified readable original with an append-only audit and unchanged attempts and cursor', async () => {
    const bytes = Buffer.concat([Buffer.from('<br />Synthetic producer notice<br />\n'), originalPdf()]);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const first = await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'rejected-original', status: 'failed', attempts: 1, revision: 3, expectedAttachments: ['gmail-part:1'], lastErrorCode: 'source_failed' } });
    const expected = await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { windowStart: new Date(0), windowEnd: new Date('2026-10-12T03:00:00Z'), pageToken: 'unchanged-page' } });
    const gmail: CodexGmailClient = async (selected, operation, consume) => {
      const args: Record<string, unknown> = { link_id: selected.linkId };
      let tool: string, data: Record<string, unknown>;
      if (operation.kind === 'profile') { tool = 'get_profile'; data = { id: selected.googleAccountId, email: selected.emailAddress }; }
      else if (operation.kind === 'message') { tool = 'read_email'; Object.assign(args, { message_id: operation.messageId, format: 'full' }); data = { id: operation.messageId, payload: { part_id: '1', mime_type: 'application/pdf', filename: 'synthetic.pdf', read_attachment_supported: true, body: { attachment_id: 'fresh-locator', size: bytes.length }, parts: null } }; }
      else if (operation.kind === 'attachment') { tool = 'read_attachment'; Object.assign(args, { message_id: operation.messageId, attachment_id: operation.attachmentId }); data = { message_id: operation.messageId, attachment_id: operation.attachmentId, filename: 'synthetic.pdf', mime_type: 'application/pdf', size_bytes: bytes.length, file_uri: { download_url: 'https://files.oaiusercontent.com/files/synthetic/raw' } }; }
      else throw new Error('Unexpected search during selected original retry');
      await consume({ tool: `gmail.${tool}`, arguments: args, result: { structured_content: data } } satisfies CodexToolEvent);
    };
    vi.stubGlobal('fetch', async () => new Response(bytes));
    try {
      expect(await retryCodexSourceMetadata(context, binding.mailboxId, expected, db, { gmail, messageId: first.gmailMessageId, originalHash: hash })).toBe(1);
      const after = await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } });
      expect(after).toMatchObject({ status: 'queued', attempts: 1, expectedAttachments: ['gmail-part:1'], acknowledgments: [], recoveryHistory: [{ version: 1, reason: 'original_pdf_retry', originals: [{ attachmentId: 'gmail-part:1', hash, byteSize: bytes.length, pages: 1 }], previous: { status: 'failed', attempts: 1, revision: 3 } }] });
      expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: expected.id } })).toMatchObject({ windowStart: expected.windowStart, windowEnd: expected.windowEnd, pageToken: expected.pageToken, completedUntil: expected.completedUntil, bindingRevision: expected.bindingRevision, attempts: expected.attempts });
      expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });
  it('upgrades an unacknowledged legacy locator manifest with an append-only snapshot and preserved progress', async () => {
    const legacy=['opaque-previous-locator'];
    const history=[{version:1,reason:'attachment_metadata_retry',previous:{status:'failed',attempts:2}}];
    const first=await db!.codexMessage.create({data:{id:randomUUID(),establishmentId:context.establishmentId,mailboxId:binding.mailboxId,gmailMessageId:'legacy-message',attempts:2,revision:5,expectedAttachments:legacy,recoveryHistory:history}});
    const mailbox=await db!.codexMailbox.update({where:{id:binding.mailboxId},data:{windowStart:new Date('2026-01-01T00:00:00Z'),windowEnd:new Date('2026-10-01T00:00:00Z'),pageToken:'unchanged-page',enumerationDone:false}});
    await withCodexMailboxLease(context,binding.mailboxId,async lease=>{await lease.beginMessage('legacy-message',['gmail-part:1']);},{db});
    const after=await db!.codexMessage.findUniqueOrThrow({where:{id:first.id}});
    expect(after).toMatchObject({status:'queued',attempts:2,expectedAttachments:['gmail-part:1'],acknowledgments:[],recoveryHistory:[history[0],{version:1,reason:'attachment_identity_upgrade',actorUserId:context.userId,bindingRevision:mailbox.bindingRevision,binding,previous:{status:first.status,attempts:first.attempts,revision:first.revision,expectedAttachments:legacy,acknowledgments:[],lastErrorCode:first.lastErrorCode,nextAttemptAt:first.nextAttemptAt.toISOString(),updatedAt:first.updatedAt.toISOString()}}]});
    expect(await db!.codexMailbox.findUniqueOrThrow({where:{id:mailbox.id}})).toMatchObject({windowStart:mailbox.windowStart,windowEnd:mailbox.windowEnd,pageToken:mailbox.pageToken,enumerationDone:false,completedUntil:mailbox.completedUntil,bindingRevision:mailbox.bindingRevision});
    await expect(db!.$executeRaw`UPDATE codex_message SET "recoveryHistory"=${JSON.stringify(history)}::jsonb WHERE id=${first.id}`).rejects.toThrow('immutable');
  });
  it.each(['accepted-legacy','changed-count','changed-stable','unsupported-legacy','unsupported-fresh','mixed-identities','full-history','exhausted'] as const)('manifest upgrade preserves nonrepairable %s checkpoints', async scenario => {
    const manifest=scenario==='changed-stable'?['gmail-part:old']:scenario==='unsupported-legacy'?[`unsupported-${'e'.repeat(64)}`]:scenario==='mixed-identities'?['legacy-locator','gmail-part:old']:['legacy-locator'];
    const incoming=scenario==='unsupported-fresh'?[`unsupported-${'f'.repeat(64)}`]:scenario==='changed-count'||scenario==='mixed-identities'?['gmail-part:1','gmail-part:2']:['gmail-part:1'];
    const acknowledgments=scenario==='accepted-legacy'?[{attachmentId:manifest[0]!,externalId:codexExternalId(binding,'legacy-message',manifest[0]!),documentId:'accepted-document',status:'queued'}]:[];
    const first=await db!.codexMessage.create({data:{id:randomUUID(),establishmentId:context.establishmentId,mailboxId:binding.mailboxId,gmailMessageId:'legacy-message',attempts:scenario==='exhausted'?3:0,expectedAttachments:manifest,acknowledgments,recoveryHistory:scenario==='full-history'?Array.from({length:3},()=>({version:1,reason:'attachment_metadata_retry'})):[]}});
    await withCodexMailboxLease(context,binding.mailboxId,async lease=>{await expect(lease.beginMessage('legacy-message',incoming)).rejects.toThrow();},{db});
    expect(await db!.codexMessage.findUniqueOrThrow({where:{id:first.id}})).toEqual(first);
  });
  it('source metadata retry preserves the failed first receipt and attempt budget', async () => {
    const attachmentId = `unsupported-${'a'.repeat(64)}`;
    const acknowledgment = { attachmentId, externalId: codexExternalId(binding, 'failed-source', attachmentId), documentId: null, status: 'failed', errorCode: 'invalid_response' };
    const first = await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'failed-source', status: 'failed', attempts: 2, revision: 4, expectedAttachments: [attachmentId], acknowledgments: [acknowledgment], lastErrorCode: 'source_failed' } });
    const before = await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { attempts: 2, windowStart: new Date('2026-01-01T00:00:00Z'), windowEnd: new Date('2026-10-01T00:00:00Z'), pageToken: 'preserved-page', rescanMonth: '2026-10', completedUntil: new Date('2026-09-01T00:00:00Z') } });
    expect(await retryCodexSourceMetadata(context, binding.mailboxId, before, db)).toBe(1);
    const after = await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } });
    expect(after).toMatchObject({ status: 'queued', attempts: 2, expectedAttachments: null, acknowledgments: [], lastErrorCode: null });
    expect(after).toMatchObject({ recoveryHistory: [{ version: 1, reason: 'attachment_metadata_retry', actorUserId: context.userId, bindingRevision: before.bindingRevision, previous: { status: 'failed', attempts: 2, revision: 4, expectedAttachments: [attachmentId], acknowledgments: [acknowledgment], lastErrorCode: 'source_failed', nextAttemptAt: first.nextAttemptAt.toISOString(), updatedAt: first.updatedAt.toISOString() } }] });
    const mailbox = await db!.codexMailbox.findUniqueOrThrow({ where: { id: before.id } });
    expect(mailbox).toMatchObject({ attempts: before.attempts, windowStart: before.windowStart, windowEnd: before.windowEnd, pageToken: before.pageToken, enumerationDone: before.enumerationDone, rescanMonth: before.rescanMonth, completedUntil: before.completedUntil, lastSuccessfulSyncAt: before.lastSuccessfulSyncAt, bindingRevision: before.bindingRevision });
    await expect(db!.$executeRaw`UPDATE codex_message SET "recoveryHistory"='[]'::jsonb WHERE id=${first.id}`).rejects.toThrow('immutable');
    await expect(db!.$executeRaw`UPDATE codex_message SET "recoveryHistory"='[{"version":1,"reason":"replaced"}]'::jsonb WHERE id=${first.id}`).rejects.toThrow('immutable');
    await expect(db!.codexMessage.delete({ where: { id: first.id } })).rejects.toThrow('immutable');
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(after);
  });
  it.each(['revoked-owner','foreign-tenant','disconnected','suspended','rebound','leased'] as const)('source metadata retry rejects %s before changing receipts', async scenario => {
    const attachmentId = `unsupported-${'b'.repeat(64)}`;
    const acknowledgment = { attachmentId, externalId: codexExternalId(binding, 'failed-source', attachmentId), documentId: null, status: 'failed', errorCode: 'invalid_response' };
    const first = await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'failed-source', status: 'failed', expectedAttachments: [attachmentId], acknowledgments: [acknowledgment], lastErrorCode: 'source_failed' } });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    if (scenario === 'revoked-owner') await db!.establishmentMember.update({ where: { id: context.userId }, data: { role: 'member' } });
    if (scenario === 'disconnected') await disconnectCodexMailbox(context, binding.mailboxId, db);
    if (scenario === 'suspended') await db!.codexMailbox.update({ where: { id: binding.mailboxId }, data: { status: 'suspended' } });
    if (scenario === 'rebound') await registerCodexMailbox(context, { ...binding, linkId: 'link_rebound' }, db);
    const attempt = () => retryCodexSourceMetadata(scenario === 'foreign-tenant' ? { ...context, establishmentId: 'foreign' } : context, binding.mailboxId, expected, db);
    if (scenario === 'leased') await withCodexMailboxLease(context, binding.mailboxId, async () => { await expect(attempt()).rejects.toThrow(); }, { db });
    else await expect(attempt()).rejects.toThrow();
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
  });
  it('source metadata retry reaches eligible messages after a full page of unrelated failures', async () => {
    await db!.codexMessage.createMany({ data: Array.from({ length: 100 }, (_, n) => ({ id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: `older-${n}`, status: 'failed', lastErrorCode: 'source_failed', createdAt: new Date('2026-01-01T00:00:00Z') })) });
    const older = await db!.codexMessage.findMany({ where: { mailboxId: binding.mailboxId }, orderBy: { id: 'asc' } });
    const attachmentId = `unsupported-${'d'.repeat(64)}`;
    const first = await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'eligible-later', status: 'failed', expectedAttachments: [attachmentId], acknowledgments: [{ attachmentId, externalId: codexExternalId(binding, 'eligible-later', attachmentId), documentId: null, status: 'failed', errorCode: 'invalid_response' }], lastErrorCode: 'source_failed' } });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    expect(await retryCodexSourceMetadata(context, binding.mailboxId, expected, db)).toBe(1);
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: 'queued', attempts: first.attempts });
    expect(await db!.codexMessage.findMany({ where: { mailboxId: binding.mailboxId, status: 'failed' }, orderBy: { id: 'asc' } })).toEqual(older);
  });
  it.each(['accepted-part','ordinary-attachment','oversized','wrong-source','exhausted'] as const)('source metadata retry preserves nonrepairable %s failures', async scenario => {
    const attachmentId = scenario === 'ordinary-attachment' ? 'opaque-real-attachment' : `unsupported-${'c'.repeat(64)}`;
    const acknowledgment = { attachmentId, externalId: scenario === 'wrong-source' ? 'unbound-source' : codexExternalId(binding, 'failed-source', attachmentId), documentId: scenario === 'accepted-part' ? 'accepted-document' : null, status: scenario === 'accepted-part' ? 'queued' : 'failed', errorCode: scenario === 'oversized' ? 'pdf_too_large' : 'invalid_response' };
    const first = await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'failed-source', status: 'failed', attempts: scenario === 'exhausted' ? 3 : 0, expectedAttachments: [attachmentId], acknowledgments: [acknowledgment], lastErrorCode: 'source_failed' } });
    const expected = await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } });
    expect(await retryCodexSourceMetadata(context, binding.mailboxId, expected, db)).toBe(0);
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: first.id } })).toEqual(first);
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } })).toEqual(expected);
  });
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
  it('starts at the first mailbox message and continues exactly from the completed cutoff across months', async () => {
    const first = new Date('2027-01-10T03:00:00Z');
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      expect(lease.window.start.toISOString()).toBe('1970-01-01T00:00:00.000Z');
      await lease.persistSearchPage([], null); await lease.completeWindow();
    }, { db, now: first });
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      expect(lease.window.start.toISOString()).toBe('2027-01-10T03:00:00.000Z');
      await lease.persistSearchPage([], null); await lease.completeWindow();
    }, { db, now: new Date('2027-01-11T03:00:00Z') });
    await withCodexMailboxLease(context, binding.mailboxId, async lease => {
      expect(lease.window.start.toISOString()).toBe('2027-01-11T03:00:00.000Z');
    }, { db, now: new Date('2027-02-01T03:00:00Z') });
  });
  it('freezes the requested historical cutoff independently of the current lease clock', async () => {
    const cutoff = new Date('2027-01-10T03:00:00Z');
    await withCodexMailboxLease(context,binding.mailboxId,async lease=>{
      expect(lease.window).toEqual({start:new Date(0),end:cutoff});
      await lease.persistSearchPage(['unfinished'],null);
    },{db,now:new Date('2027-01-10T09:00:00Z'),...{collectionUntil:cutoff}});
    await withCodexMailboxLease(context,binding.mailboxId,async lease=>{
      expect(lease.window).toEqual({start:new Date(0),end:cutoff});
    },{db,now:new Date('2027-01-11T03:00:00Z')});
    expect(await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}})).toMatchObject({completedUntil:null,leaseToken:null,windowEnd:cutoff});
  });
  it('rejects a fractional-second cutoff before acquiring or changing a mailbox lease',async()=>{
    const before=await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}});
    await expect(withCodexMailboxLease(context,binding.mailboxId,async()=>undefined,{db,now:new Date('2027-01-10T09:00:00Z'),...{collectionUntil:new Date('2027-01-10T03:00:00.123Z')}})).rejects.toThrow();
    expect(await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}})).toEqual(before);
  });
  it('preserves a frozen window when an explicit cutoff would shorten it',async()=>{
    const before=await db!.codexMailbox.update({where:{id:binding.mailboxId},data:{windowStart:new Date(0),windowEnd:new Date('2027-01-10T09:00:00Z'),pageToken:'retained-page'}});
    await expect(withCodexMailboxLease(context,binding.mailboxId,async()=>undefined,{db,now:new Date('2027-01-11T03:00:00Z'),collectionUntil:new Date('2027-01-10T03:00:00Z')})).rejects.toThrow();
    expect(await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}})).toEqual(before);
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
