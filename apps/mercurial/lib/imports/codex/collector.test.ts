import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../../../../libs/mercurial/database/client';
import { registerCodexMailbox, disconnectCodexMailbox } from '../../codex/bindings';
import { ExtractionError } from '../../extraction/errors';
import { collectCodexMailbox } from './collector';
import { codexExternalId } from './source-authorization';
import { runCodexDaily } from './daily';
import { enqueuePdf, processNextImport } from '../index';
import { syntheticInvoice } from '../../test-fixtures/mercurial';
import type { AccessContext } from '../../contracts';
import type { CodexGmailClient, CodexGmailOperation, CodexMailboxBinding, CodexToolEvent } from '../../codex/contracts';
import { syntheticInvoice as syntheticSourcePdf } from '../../testing/synthetic-pdf';
import { codexPdfAttachments } from './attachment-metadata';
vi.mock('../../auth-api', () => ({ requireApiSession: vi.fn() }));
const db = process.env.MERCURIAL_TEST_DATABASE_URL ? createDatabase(process.env.MERCURIAL_TEST_DATABASE_URL) : undefined;
(db ? describe : describe.skip)('subscription collector and worker (real PostgreSQL)', () => {
  let context: AccessContext, binding: CodexMailboxBinding, objects: Map<string, Uint8Array>;
  const bytes = Buffer.from('%PDF-collector');
  beforeEach(async () => {
    const id = randomUUID(); context = { userId: id, establishmentId: id };
    await db!.user.create({ data: { id, name: 'Owner', email: `${id}@example.test` } });
    await db!.establishment.create({ data: { id, name: 'Synthetic' } });
    await db!.establishmentMember.create({ data: { id, establishmentId: id, userId: id, role: 'owner' } });
    binding = { mailboxId: randomUUID(), establishmentId: id, ownerUserId: id, googleAccountId: randomUUID(), emailAddress: 'admin@lepetitsaintthomas.com', linkId: 'link_selected' };
    await registerCodexMailbox(context, binding, db); objects = new Map();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(bytes)));
  });
  afterAll(async () => db!.$disconnect()); afterEach(() => vi.unstubAllGlobals());
  const deps = () => ({ db, store: async (b: Uint8Array, h: string) => { objects.set(h, b); return `r2:${h}`; }, read: async (locator: string) => objects.get(locator.slice(3))! });
  function gmail(options: { quota?: boolean; count?: number; pdfs?: number; attachmentId?: string | ((n: number) => string); partIds?: unknown[]; unsupportedPart?: number; rootPdf?: boolean; beforeFinish?: () => Promise<void> } = {}): CodexGmailClient {
    return async (b, op, onEvent) => {
      const args: Record<string, unknown> = { link_id: b.linkId }; let data: Record<string, unknown>, tool: string;
      if (op.kind === 'profile') { tool = 'get_profile'; data = { id: b.googleAccountId, email: b.emailAddress }; }
      else if (op.kind === 'search') { tool = 'search_emails'; Object.assign(args, { query: op.query, max_results: 100, ...(op.pageToken ? { next_page_token: op.pageToken } : {}) }); data = { emails: Array.from({ length: options.count ?? 1 }, (_, n) => ({ id: `message-${n}` })), next_page_token: null }; }
      else if (op.kind === 'message') {
        tool = 'read_email'; Object.assign(args, { message_id: op.messageId, format: 'full' });
        const pdf=(n:number)=>({part_id:options.partIds?options.partIds[n]:`pdf-${n}`,mime_type:'application/pdf',filename:'one.pdf',read_attachment_supported:options.unsupportedPart!==n,body:{attachment_id:typeof options.attachmentId==='function'?options.attachmentId(n):options.attachmentId??`pdf-${n}`,size:bytes.length},parts:null});
        data={id:op.messageId,payload:options.rootPdf?pdf(0):{mime_type:'multipart/mixed',parts:Array.from({length:options.pdfs??1},(_,n)=>pdf(n))}};
      }
      else { tool = 'read_attachment'; Object.assign(args, { message_id: op.messageId, attachment_id: op.attachmentId }); data = { message_id: op.messageId, attachment_id: op.attachmentId, filename: 'one.pdf', mime_type: 'application/pdf', size_bytes: bytes.length, file_uri: { download_url: 'https://files.oaiusercontent.com/files/one/raw?sig=synthetic' } }; }
      await onEvent({ tool: `gmail.${tool}`, arguments: args, result: { structured_content: data } } satisfies CodexToolEvent);
      if (op.kind === 'attachment') { await options.beforeFinish?.(); if (options.quota) throw new ExtractionError('suspended', 'Quota'); }
    };
  }
  it('downloads with the complete opaque locator and persists the immutable MIME part identity', async () => {
    const attachmentId = 'opaque_'.repeat(80);
    const calls: CodexGmailOperation[] = [];
    const ordinary=gmail({attachmentId});
    const client:CodexGmailClient=async (...args)=>{calls.push(args[1]);await ordinary(...args);};
    const result=await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:client,deadline:Date.now()+100000,maxDownloads:50});
    expect(result).toEqual({downloaded:1,failures:0,suspended:false});
    expect(calls).toContainEqual({kind:'attachment',messageId:'message-0',attachmentId});
    const message=await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}});
    expect(message).toMatchObject({status:'completed',expectedAttachments:['gmail-part:pdf-0'],acknowledgments:[{attachmentId:'gmail-part:pdf-0',status:'queued'}]});
    expect(await db!.mercurialDocumentOrigin.findFirstOrThrow({where:{establishmentId:context.establishmentId}})).toMatchObject({externalId:codexExternalId(binding,'message-0','gmail-part:pdf-0')});
    expect(objects.size).toBe(1);
  });
  it.each(['new','old-queued-unsupported'] as const)('collects one refused raw PDF with preserved durable progress (%s)', async scenario => {
    const original = syntheticSourcePdf(), headerId = '<raw-collector@example.invalid>', calls: CodexGmailOperation[] = [];
    const payload = { part_id: '', mime_type: 'multipart/mixed', headers: [{ name: 'Message-ID', value: headerId }], parts: [{ part_id: '0', mime_type: 'text/plain', filename: '', body: { size: 4 } }, { part_id: '1', filename: 'one.pdf', mime_type: 'file', read_attachment_supported: false, body: { size: original.length, attachment_id: 'refused-locator' } }] };
    const previous = scenario === 'old-queued-unsupported' ? await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'message-0', attempts: 1, expectedAttachments: [codexPdfAttachments(payload)[0]!.id] } }) : null;
    const raw = Buffer.from(`Message-ID: ${headerId}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="raw"\r\n\r\n--raw\r\nContent-Type: text/plain\r\n\r\nBody\r\n--raw\r\nContent-Type: text/plain; name="one.pdf"\r\nContent-Disposition: attachment; filename="one.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n${original.toString('base64')}\r\n--raw--\r\n`).toString('base64url');
    const client: CodexGmailClient = async (selected, op, consume) => {
      calls.push(op);
      if (op.kind !== 'message') return gmail()(selected, op, consume);
      const data = op.format === 'raw' ? { id: op.messageId, raw } : { id: op.messageId, payload };
      await consume({ tool: 'gmail.read_email', arguments: { link_id: selected.linkId, message_id: op.messageId, format: op.format ?? 'full' }, result: { structured_content: data } });
    };
    expect(await collectCodexMailbox(context, binding.mailboxId, { ...deps(), gmail: client, deadline: Date.now()+100000, maxDownloads: 50 })).toEqual({ downloaded: 1, failures: 0, suspended: false });
    const hash = createHash('sha256').update(original).digest('hex');
    expect(objects.get(hash)).toEqual(original);
    expect(calls).toContainEqual({ kind: 'message', messageId: 'message-0', format: 'raw' });
    expect(calls.some(c => c.kind === 'attachment')).toBe(false);
    const after = await db!.codexMessage.findFirstOrThrow({ where: { mailboxId: binding.mailboxId } });
    expect(after).toMatchObject({ status: 'completed', attempts: previous?.attempts ?? 0, expectedAttachments: ['gmail-part:1'], acknowledgments: [{ attachmentId: 'gmail-part:1', status: 'queued' }] });
    if (previous) expect(after.recoveryHistory).toMatchObject([{ reason: 'original_pdf_retry', previous: { status: 'queued', attempts: previous.attempts, revision: previous.revision, expectedAttachments: previous.expectedAttachments, acknowledgments: [] }, originals: [{ attachmentId: 'gmail-part:1', hash, byteSize: original.length, pages: 1 }] }]);
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } })).toMatchObject({ status: 'connected' });
    expect(await db!.mercurialDocumentOrigin.findFirstOrThrow({ where: { establishmentId: context.establishmentId } })).toMatchObject({ externalId: codexExternalId(binding, 'message-0', 'gmail-part:1') });
  });
  it.each(['accepted','failed'] as const)('finishes an existing raw source %s receipt without fetching its original again', async scenario => {
    const original = syntheticSourcePdf(), calls: CodexGmailOperation[] = [];
    const payload = { part_id: '', mime_type: 'multipart/mixed', headers: [{ name: 'Message-ID', value: '<durable@example.invalid>' }], parts: [{ part_id: '0', mime_type: 'text/plain', filename: '', body: { size: 4 } }, { part_id: '1', filename: 'one.pdf', mime_type: 'file', read_attachment_supported: false, body: { size: original.length, attachment_id: 'refused-locator' } }] };
    const attachmentId = scenario === 'accepted' ? 'gmail-part:1' : codexPdfAttachments(payload)[0]!.id;
    const externalId = codexExternalId(binding, 'message-0', attachmentId);
    const receipt = scenario === 'accepted' ? await enqueuePdf({ context, bytes: original, filename: 'one.pdf', origin: { kind: 'gmail', externalId, connectionId: null } }, deps()) : null;
    const acknowledgment = receipt ? { attachmentId, externalId, documentId: receipt.documentId, status: 'queued' } : { attachmentId, externalId, documentId: null, status: 'failed', errorCode: 'invalid_response' };
    const before = await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'message-0', attempts: 1, expectedAttachments: [attachmentId], acknowledgments: [acknowledgment] } });
    const origins = await db!.mercurialDocumentOrigin.findMany({ where: { establishmentId: context.establishmentId } });
    const tasks = await db!.mercurialImportTask.findMany({ where: { establishmentId: context.establishmentId } });
    const client: CodexGmailClient = async (selected, op, consume) => {
      calls.push(op);
      if (op.kind !== 'message') return gmail()(selected, op, consume);
      if (op.format === 'raw') throw new ExtractionError('suspended', 'Quota while fetching a durable original');
      await consume({ tool: 'gmail.read_email', arguments: { link_id: selected.linkId, message_id: op.messageId, format: 'full' }, result: { structured_content: { id: op.messageId, payload } } });
    };
    expect(await collectCodexMailbox(context, binding.mailboxId, { ...deps(), gmail: client, deadline: Date.now()+100000, maxDownloads: 50 })).toEqual({ downloaded: 0, failures: scenario === 'failed' ? 1 : 0, suspended: false });
    expect(calls.some(op => op.kind === 'attachment' || op.kind === 'message' && op.format === 'raw')).toBe(false);
    expect(await db!.codexMessage.findUniqueOrThrow({ where: { id: before.id } })).toMatchObject({ status: scenario === 'accepted' ? 'completed' : 'failed', attempts: before.attempts, expectedAttachments: before.expectedAttachments, acknowledgments: before.acknowledgments, recoveryHistory: before.recoveryHistory });
    expect(await db!.mercurialDocumentOrigin.findMany({ where: { establishmentId: context.establishmentId } })).toEqual(origins);
    expect(await db!.mercurialImportTask.findMany({ where: { establishmentId: context.establishmentId } })).toEqual(tasks);
    expect(await db!.codexMailbox.findUniqueOrThrow({ where: { id: binding.mailboxId } })).toMatchObject({ status: 'connected' });
  });
  it('raw source budget expiry preserves its queued receipt and retry count', async () => {
    const original = syntheticSourcePdf(), payload = { part_id: '', mime_type: 'file', filename: 'one.pdf', read_attachment_supported: false, headers: [{ name: 'Message-ID', value: '<budget@example.invalid>' }], body: { attachment_id: 'refused-locator', size: original.length } };
    const client: CodexGmailClient = async (selected, op, consume, signal) => {
      if (op.kind !== 'message') return gmail()(selected, op, consume, signal);
      if (op.format === 'raw') await new Promise<void>((_, reject) => {
        const stopped = () => reject(new ExtractionError('timeout', 'Raw source budget expired'));
        signal!.addEventListener('abort', stopped, { once: true }); if (signal!.aborted) stopped();
      });
      await consume({ tool: 'gmail.read_email', arguments: { link_id: selected.linkId, message_id: op.messageId, format: 'full' }, result: { structured_content: { id: op.messageId, payload } } });
    };
    expect(await collectCodexMailbox(context, binding.mailboxId, { ...deps(), gmail: client, deadline: Date.now()+5000, maxDownloads: 50 })).toEqual({ downloaded: 0, failures: 0, suspended: false });
    expect(await db!.codexMessage.findFirstOrThrow({ where: { mailboxId: binding.mailboxId } })).toMatchObject({ status: 'queued', attempts: 0, acknowledgments: [], expectedAttachments: null, recoveryHistory: [] });
    expect(objects.size).toBe(0);
  }, 15000);
  it('keeps a recovered source held when its freshly downloaded original differs from the audited hash', async () => {
    const history = [{ version: 1, reason: 'original_pdf_retry', binding, originals: [{ attachmentId: 'gmail-part:pdf-0', hash: createHash('sha256').update(bytes).digest('hex'), byteSize: bytes.length, pages: 1 }] }];
    await db!.codexMessage.create({ data: { id: randomUUID(), establishmentId: context.establishmentId, mailboxId: binding.mailboxId, gmailMessageId: 'message-0', expectedAttachments: ['gmail-part:pdf-0'], recoveryHistory: history } });
    const changed = Buffer.from('%PDF-changedxx');
    expect(changed.length).toBe(bytes.length);
    vi.stubGlobal('fetch', async () => new Response(changed));
    const result = await collectCodexMailbox(context, binding.mailboxId, { ...deps(), gmail: gmail(), deadline: Date.now() + 100000, maxDownloads: 50 });
    expect(result).toMatchObject({ downloaded: 0, failures: 1, suspended: false });
    expect(objects.size).toBe(0);
    expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
    expect(await db!.codexMessage.findFirstOrThrow({ where: { mailboxId: binding.mailboxId } })).toMatchObject({ status: 'failed', recoveryHistory: history });
  });
  it.each(['message','search'] as const)('collection budget expiry during %s defers without spending a source retry',async kind=>{
    const ordinary=gmail();
    const client:CodexGmailClient=async (...args)=>{
      if(args[1].kind===kind){
        const signal=args[3]!;
        await new Promise<void>((_,reject)=>{
          const stopped=()=>reject(new ExtractionError('timeout','Collection request cancelled'));
          signal.addEventListener('abort',stopped,{once:true});
          if(signal.aborted)stopped();
        });
      }
      await ordinary(...args);
    };
    const result=await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:client,deadline:Date.now()+5000,maxDownloads:50});
    expect(result).toEqual({downloaded:0,failures:0,suspended:false});
    const mailbox=await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}});
    expect(mailbox).toMatchObject({leaseToken:null,completedUntil:null,lastErrorCode:null});
    expect(mailbox.windowStart).not.toBeNull();
    if(kind==='message')expect(await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}})).toMatchObject({status:'queued',attempts:0,lastErrorCode:null});
  },15000);
  it('collection budget expiry preserves a saved continuation cursor',async()=>{
    const before=await db!.codexMailbox.update({where:{id:binding.mailboxId},data:{windowStart:new Date(0),windowEnd:new Date('2026-10-01T03:00:00Z'),pageToken:'next-history-page',enumerationDone:false}});
    const ordinary=gmail();
    const client:CodexGmailClient=async(...args)=>{
      if(args[1].kind==='search'){
        expect(args[1].pageToken).toBe(before.pageToken);
        await new Promise<void>((_,reject)=>args[3]!.addEventListener('abort',()=>reject(new ExtractionError('timeout','Collection cancelled')),{once:true}));
      }
      await ordinary(...args);
    };
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:client,deadline:Date.now()+5000,maxDownloads:50})).toEqual({downloaded:0,failures:0,suspended:false});
    expect(await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}})).toMatchObject({pageToken:before.pageToken,enumerationDone:false,windowStart:before.windowStart,windowEnd:before.windowEnd,completedUntil:null,leaseToken:null});
  },15000);
  it.each(['network','timeout'] as const)('a transient search %s preserves the cursor and prior source receipts for the ordinary later retry',async code=>{
    const receipt=await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'gmail',externalId:codexExternalId(binding,'prior-message','gmail-part:pdf-0'),connectionId:null}},deps());
    const history=[{version:1,reason:'original_pdf_retry',actorUserId:context.userId,bindingRevision:1,binding,originals:[{attachmentId:'gmail-part:pdf-0',hash:createHash('sha256').update(bytes).digest('hex'),byteSize:bytes.length,pages:1}],previous:{status:'failed',attempts:1}}];
    const prior=await db!.codexMessage.create({data:{id:randomUUID(),establishmentId:context.establishmentId,mailboxId:binding.mailboxId,gmailMessageId:'prior-message',attempts:1,revision:3,expectedAttachments:['gmail-part:pdf-0','gmail-part:pdf-1'],acknowledgments:[{attachmentId:'gmail-part:pdf-0',externalId:codexExternalId(binding,'prior-message','gmail-part:pdf-0'),documentId:receipt.documentId,status:'queued'}],recoveryHistory:history,lastErrorCode:'source_failed',nextAttemptAt:new Date(Date.now()+3600000)}});
    const before=await db!.codexMailbox.update({where:{id:binding.mailboxId},data:{windowStart:new Date(0),windowEnd:new Date('2026-10-01T03:00:00Z'),pageToken:'next-history-page',enumerationDone:false}});
    const origins=await db!.mercurialDocumentOrigin.findMany({where:{establishmentId:context.establishmentId}});
    const tasks=await db!.mercurialImportTask.findMany({where:{establishmentId:context.establishmentId}});
    const documents=await db!.mercurialDocument.findMany({where:{establishmentId:context.establishmentId}});
    const ordinary=gmail(), searches:CodexGmailOperation[]=[];
    const client:CodexGmailClient=async(...args)=>{
      if(args[1].kind==='search'){searches.push(args[1]);throw new ExtractionError(code,'Temporary search failure before the Gmail response');}
      await ordinary(...args);
    };
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:client,deadline:Date.now()+100000,maxDownloads:50})).toEqual({downloaded:0,failures:1,suspended:false});
    expect(searches).toEqual([{kind:'search',query:'in:anywhere has:attachment filename:pdf before:1790823600',pageToken:before.pageToken}]);
    const after=await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}});
    expect(after).toMatchObject({status:'connected',syncState:'error',lastErrorCode:'source_failed',pageToken:before.pageToken,enumerationDone:false,windowStart:before.windowStart,windowEnd:before.windowEnd,completedUntil:before.completedUntil,leaseToken:null,leaseUntil:null,attempts:before.attempts+1});
    expect(after.nextAttemptAt.getTime()).toBeGreaterThan(Date.now()+3000000);
    expect(await db!.codexMessage.findMany({where:{mailboxId:binding.mailboxId}})).toEqual([prior]);
    expect(await db!.mercurialDocumentOrigin.findMany({where:{establishmentId:context.establishmentId}})).toEqual(origins);
    expect(await db!.mercurialImportTask.findMany({where:{establishmentId:context.establishmentId}})).toEqual(tasks);
    expect(await db!.mercurialDocument.findMany({where:{establishmentId:context.establishmentId}})).toEqual(documents);
  });
  it.each([false,true])('a nonretryable search error retains the single cursor restart (second search fails: %s)',async secondFails=>{
    const before=await db!.codexMailbox.update({where:{id:binding.mailboxId},data:{windowStart:new Date(0),windowEnd:new Date('2026-10-01T03:00:00Z'),pageToken:'stale-history-page',enumerationDone:false}});
    const ordinary=gmail({count:0}), searches:CodexGmailOperation[]=[];
    const client:CodexGmailClient=async(...args)=>{
      if(args[1].kind==='search'){
        searches.push(args[1]);
        if(searches.length===1||secondFails)throw new ExtractionError('invalid_response','Rejected search cursor');
      }
      await ordinary(...args);
    };
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:client,deadline:Date.now()+100000,maxDownloads:50})).toEqual({downloaded:0,failures:secondFails?1:0,suspended:false});
    expect(searches).toEqual([{kind:'search',query:'in:anywhere has:attachment filename:pdf before:1790823600',pageToken:before.pageToken},{kind:'search',query:'in:anywhere has:attachment filename:pdf before:1790823600'}]);
    expect(await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}})).toMatchObject({pageToken:null,enumerationDone:false,windowStart:secondFails?before.windowStart:null,windowEnd:secondFails?before.windowEnd:null,completedUntil:secondFails?null:before.windowEnd,leaseToken:null});
    expect(await db!.codexMessage.count({where:{mailboxId:binding.mailboxId}})).toBe(0);
  });
  it('collection budget expiry during original download defers without spending a retry',async()=>{
    vi.stubGlobal('fetch',vi.fn<typeof fetch>(async(_url,options)=>new Promise<Response>((_,reject)=>{
      const signal=options!.signal!;
      const stopped=()=>reject(new DOMException('Download cancelled','AbortError'));
      signal.addEventListener('abort',stopped,{once:true});if(signal.aborted)stopped();
    })));
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:gmail(),deadline:Date.now()+5000,maxDownloads:50})).toEqual({downloaded:0,failures:0,suspended:false});
    expect(await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}})).toMatchObject({status:'queued',attempts:0,lastErrorCode:null,acknowledgments:[]});
    expect(objects.size).toBe(0);
  },15000);
  it('a completed historical cutoff skips Gmail and leaves the source checkpoint unchanged',async()=>{
    const collectionUntil=new Date('2026-10-01T03:00:00Z');
    const before=await db!.codexMailbox.update({where:{id:binding.mailboxId},data:{completedUntil:collectionUntil,windowStart:null,windowEnd:null}});
    const client=vi.fn<CodexGmailClient>(async()=>{throw Error('Unexpected Gmail request');});
    expect(await runCodexDaily(context,{...deps(),gmail:client,infer:async()=>{throw Error('Unexpected inference');},collectionUntil,deadline:Date.now()+100000,maxDownloads:50,maxAttempts:0,mode:'collect'})).toEqual({downloaded:0,attempted:0,pending:0,failures:0,suspended:false});
    expect(client).not.toHaveBeenCalled();
    expect(await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}})).toEqual(before);
  });
  it('rotating download locators preserve accepted parts across a bounded partial batch', async () => {
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:gmail({pdfs:2,attachmentId:n=>`first-locator-${n}`}),deadline:Date.now()+100000,maxDownloads:1})).toEqual({downloaded:1,failures:0,suspended:false});
    const before=await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}});
    const origins=await db!.mercurialDocumentOrigin.findMany({where:{establishmentId:context.establishmentId}});
    expect(before).toMatchObject({status:'queued',attempts:0,expectedAttachments:['gmail-part:pdf-0','gmail-part:pdf-1']});
    const next=vi.fn(gmail({pdfs:2,attachmentId:n=>`fresh-locator-${n}`}));
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:next,deadline:Date.now()+100000,maxDownloads:1})).toEqual({downloaded:1,failures:0,suspended:false});
    expect(next.mock.calls.filter(c=>c[1].kind==='attachment').map(c=>c[1])).toEqual([{kind:'attachment',messageId:'message-0',attachmentId:'fresh-locator-1'}]);
    const after=await db!.codexMessage.findUniqueOrThrow({where:{id:before.id}});
    expect(after).toMatchObject({status:'completed',attempts:0,expectedAttachments:before.expectedAttachments});
    expect((after.acknowledgments as unknown[])[0]).toEqual((before.acknowledgments as unknown[])[0]);
    expect(await db!.mercurialDocumentOrigin.findUniqueOrThrow({where:{id:origins[0]!.id}})).toEqual(origins[0]);
    expect(await db!.mercurialDocumentOrigin.count({where:{establishmentId:context.establishmentId}})).toBe(2);
  });
  it('a fresh locator completes an unacknowledged legacy manifest without losing its audit or attempts', async () => {
    const history=[{version:1,reason:'attachment_metadata_retry',previous:{status:'failed'}}];
    const before=await db!.codexMessage.create({data:{id:randomUUID(),establishmentId:context.establishmentId,mailboxId:binding.mailboxId,gmailMessageId:'message-0',expectedAttachments:['prior-opaque-locator'],attempts:1,recoveryHistory:history}});
    const client=vi.fn(gmail({attachmentId:'fresh-opaque-locator'}));
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:client,deadline:Date.now()+100000,maxDownloads:50})).toEqual({downloaded:1,failures:0,suspended:false});
    expect(client.mock.calls.filter(c=>c[1].kind==='attachment').map(c=>c[1])).toEqual([{kind:'attachment',messageId:'message-0',attachmentId:'fresh-opaque-locator'}]);
    const after=await db!.codexMessage.findUniqueOrThrow({where:{id:before.id}});
    expect(after).toMatchObject({status:'completed',attempts:1,expectedAttachments:['gmail-part:pdf-0'],recoveryHistory:[history[0],{reason:'attachment_identity_upgrade',previous:{expectedAttachments:before.expectedAttachments,acknowledgments:before.acknowledgments,attempts:1}}]});
    expect(after.acknowledgments).toMatchObject([{attachmentId:'gmail-part:pdf-0',externalId:codexExternalId(binding,'message-0','gmail-part:pdf-0')}]);
  });
  it('an empty root MIME part ID has a stable nonempty source identity', async () => {
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:gmail({partIds:[''],rootPdf:true}),deadline:Date.now()+100000,maxDownloads:50})).toEqual({downloaded:1,failures:0,suspended:false});
    expect(await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}})).toMatchObject({status:'completed',expectedAttachments:['gmail-part:']});
  });
  it.each([undefined, null, 7, 'bad\u0000part', 'x'.repeat(201)])('holds a PDF without a valid immutable part ID: %s', async partId => {
    const client=vi.fn(gmail({partIds:[partId]}));
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:client,deadline:Date.now()+100000,maxDownloads:50})).toEqual({downloaded:0,failures:1,suspended:false});
    expect(client.mock.calls.some(c=>c[1].kind==='attachment')).toBe(false);
    expect(objects.size).toBe(0);
  });
  it.each(['supported','invalid-locator','unsupported'] as const)('duplicate MIME part identities fail before any download with a %s second part', async scenario => {
    const client=vi.fn(gmail({pdfs:2,partIds:['one','one'],...(scenario==='invalid-locator'?{attachmentId:n=>n===1?'invalid\u0000locator':`locator-${n}`}:{}) ,...(scenario==='unsupported'?{unsupportedPart:1}:{})}));
    const result=await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:client,deadline:Date.now()+100000,maxDownloads:50});
    expect(result).toMatchObject({downloaded:0,suspended:false});
    expect(result.failures).toBeGreaterThan(0);
    expect(client.mock.calls.some(c=>c[1].kind==='attachment')).toBe(false);
    expect(objects.size).toBe(0);
  });
  it.each(['x'.repeat(4097), 'embedded\u0000control', 'embedded\u007fcontrol'])('holds invalid attachment metadata without downloading an original', async attachmentId => {
    const result=await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:gmail({attachmentId}),deadline:Date.now()+100000,maxDownloads:50});
    expect(result).toEqual({downloaded:0,failures:1,suspended:false});
    expect(objects.size).toBe(0);
    const message=await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}});
    expect(message).toMatchObject({status:'failed',acknowledgments:[{status:'failed',documentId:null,errorCode:'invalid_response'}]});
  });
  it('signed_link_consumed_before_turn_finishes and duplicate_origins_are_idempotent', async () => {
    const result = await collectCodexMailbox(context, binding.mailboxId, { ...deps(), gmail: gmail({ beforeFinish: async () => { expect(objects.size).toBe(1); expect(await db!.mercurialDocument.count({ where: { establishmentId: context.establishmentId } })).toBe(1); } }), deadline: Date.now() + 100000, maxDownloads: 50 });
    expect(result.downloaded).toBe(1);
    await collectCodexMailbox(context, binding.mailboxId, { ...deps(), gmail: gmail(), deadline: Date.now()+100000, maxDownloads: 50 });
    expect(await db!.mercurialDocumentOrigin.count({ where: { establishmentId: context.establishmentId } })).toBe(1);
    expect(await db!.mercurialImportTask.count({ where: { establishmentId: context.establishmentId } })).toBe(1);
  });
  it.each(['network','timeout'] as const)('a retryable %s resumes the remaining attachments on a later run',async code=>{
    const ordinary=gmail({pdfs:2});
    const failing:CodexGmailClient=async (...args)=>{
      if(args[1].kind==='attachment'&&args[1].attachmentId==='pdf-1')throw new ExtractionError(code,'Temporary source failure');
      await ordinary(...args);
    };
    const first=await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:failing,deadline:Date.now()+100000,maxDownloads:50});
    expect(first).toMatchObject({downloaded:1,suspended:false});
    const pending=await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}});
    expect(pending).toMatchObject({status:'queued',attempts:1});
    expect(pending.acknowledgments).toHaveLength(1);expect(pending.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    const mailbox=await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}});
    expect(mailbox.completedUntil).toBeNull();expect(mailbox.windowStart).not.toBeNull();
    await db!.codexMailbox.update({where:{id:binding.mailboxId},data:{nextAttemptAt:new Date(0)}});
    await db!.codexMessage.update({where:{id:pending.id},data:{nextAttemptAt:new Date(0)}});
    const next=vi.fn(ordinary);
    expect(await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:next,deadline:Date.now()+100000,maxDownloads:50})).toMatchObject({downloaded:1,failures:0,suspended:false});
    expect(next.mock.calls.filter(c=>c[1].kind==='attachment').map(c=>(c[1] as {attachmentId:string}).attachmentId)).toEqual(['pdf-1']);
    expect(await db!.codexMessage.findUniqueOrThrow({where:{id:pending.id}})).toMatchObject({status:'completed',attempts:1});
    expect(await db!.mercurialDocumentOrigin.count({where:{establishmentId:context.establishmentId}})).toBe(2);
    expect(await db!.mercurialImportTask.count({where:{establishmentId:context.establishmentId}})).toBe(1);
  });
  it('a transient failure before the message manifest receives three bounded attempts',async()=>{
    const ordinary=gmail();
    const failing:CodexGmailClient=async(...args)=>{if(args[1].kind==='message')throw new ExtractionError('network','Temporary read failure');await ordinary(...args);};
    for(let attempt=1;attempt<=3;attempt++){
      await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:failing,deadline:Date.now()+100000,maxDownloads:50});
      const row=await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}});
      expect(row).toMatchObject({status:attempt<3?'queued':'failed',attempts:attempt});
      await db!.codexMailbox.update({where:{id:binding.mailboxId},data:{nextAttemptAt:new Date(0)}});
      await db!.codexMessage.update({where:{id:row.id},data:{nextAttemptAt:new Date(0)}});
    }
    expect(await db!.mercurialDocument.count({where:{establishmentId:context.establishmentId}})).toBe(0);
  });
  it.each(['upload','gmail'] as const)('a later Codex origin fences an earlier %s original before publishing',async kind=>{
    const receipt=await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind,externalId:kind==='gmail'?'legacy-gmail-source':null,connectionId:null}},deps());
    await db!.mercurialDocumentOrigin.updateMany({where:{establishmentId:context.establishmentId,documentId:receipt.documentId},data:{createdAt:new Date(0)}});
    const duplicate=await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'gmail',externalId:codexExternalId(binding,'message','pdf'),connectionId:null}},deps());
    expect(duplicate.documentId).toBe(receipt.documentId);
    const extract=vi.fn(async source=>{await disconnectCodexMailbox(context,binding.mailboxId,db);return {documentId:source.id,invoices:[syntheticInvoice({documentId:source.id})],pageCount:1,complete:true,issues:[]};});
    await processNextImport(context,{...deps(),provider:'codex-subscription',extract});
    expect(extract).toHaveBeenCalledTimes(1);
    expect(await db!.mercurialImportTask.findUniqueOrThrow({where:{id:receipt.taskId}})).toMatchObject({status:'suspended',leaseToken:null,leaseUntil:null});
    expect(await db!.mercurialInvoice.count({where:{establishmentId:context.establishmentId}})).toBe(0);
  });
  it('a Codex origin added during an upload extraction cannot inherit an unchecked binding',async()=>{
    const receipt=await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    const extract=vi.fn(async source=>{
      await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'gmail',externalId:codexExternalId(binding,'message','pdf'),connectionId:null}},deps());
      await disconnectCodexMailbox(context,binding.mailboxId,db);
      return {documentId:source.id,invoices:[syntheticInvoice({documentId:source.id})],pageCount:1,complete:true,issues:[]};
    });
    await processNextImport(context,{...deps(),provider:'codex-subscription',extract});
    expect(await db!.mercurialImportTask.findUniqueOrThrow({where:{id:receipt.taskId}})).toMatchObject({status:'suspended'});
    expect(await db!.mercurialInvoice.count({where:{establishmentId:context.establishmentId}})).toBe(0);
  });
  it('quota_after_commit_preserves_work_without_fallback', async () => {
    const infer = vi.fn();
    const result = await runCodexDaily(context, { ...deps(), gmail: gmail({ quota: true }), infer, deadline: Date.now()+7200000, maxDownloads: 50, maxAttempts: 6 });
    expect(result).toMatchObject({ downloaded: 1, attempted: 0, pending: 1, suspended: true }); expect(infer).not.toHaveBeenCalled();
    expect(await db!.mercurialImportTask.findFirstOrThrow({ where: { establishmentId: context.establishmentId } })).toMatchObject({ status: 'queued', attempts: 0 });
  });
  it('a known inference suspension stops Gmail as well until an explicit repair',async()=>{
    const receipt=await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    await db!.mercurialImportTask.update({where:{id:receipt.taskId},data:{status:'suspended',lastErrorCode:'suspended'}});
    const collect=vi.fn(gmail()),infer=vi.fn();
    expect(await runCodexDaily(context,{...deps(),gmail:collect,infer,deadline:Date.now()+7200000,maxDownloads:50,maxAttempts:6})).toMatchObject({suspended:true,downloaded:0,attempted:0});
    expect(collect).not.toHaveBeenCalled();expect(infer).not.toHaveBeenCalled();
  });
  it('daily Codex continues a queued upload without a connected mailbox', async () => {
    await db!.codexMailbox.delete({ where: { id: binding.mailboxId } });
    const receipt = await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    const collect = vi.fn<CodexGmailClient>(), infer = vi.fn();
    const extract = vi.fn(async source => ({documentId:source.id,invoices:[syntheticInvoice({documentId:source.id})],pageCount:1,complete:true,issues:[]}));
    expect(await runCodexDaily(context,{...deps(),extract,gmail:collect,infer,deadline:Date.now()+7200000,maxDownloads:50,maxAttempts:6})).toEqual({downloaded:0,attempted:1,pending:0,failures:0,suspended:false});
    expect(collect).not.toHaveBeenCalled();
    expect(extract).toHaveBeenCalledOnce();
    expect(await db!.mercurialImportTask.findUniqueOrThrow({where:{id:receipt.taskId}})).toMatchObject({status:'completed',attempts:1,leaseToken:null});
  });
  it('a collection failure still drains durable uploads, and a removed owner cannot start another run', async () => {
    const receipt = await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    const collect = vi.fn<CodexGmailClient>(async () => { throw new ExtractionError('network','Private collection failure'); });
    const extract = vi.fn(async source => ({documentId:source.id,invoices:[syntheticInvoice({documentId:source.id})],pageCount:1,complete:true,issues:[]}));
    const options = {...deps(),extract,gmail:collect,infer:vi.fn(),deadline:Date.now()+7200000,maxDownloads:50,maxAttempts:6};
    expect(await runCodexDaily(context,options)).toMatchObject({downloaded:0,attempted:1,pending:0,failures:1,suspended:false});
    expect(await db!.mercurialImportTask.findUniqueOrThrow({where:{id:receipt.taskId}})).toMatchObject({status:'completed',attempts:1});
    const queued = await enqueuePdf({context,bytes:Buffer.from('%PDF-later-upload'),filename:'later.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    await db!.establishmentMember.update({where:{id:context.userId},data:{role:'member'}});
    collect.mockClear(); extract.mockClear();
    await expect(runCodexDaily(context,options)).rejects.toThrow();
    expect(collect).not.toHaveBeenCalled(); expect(extract).not.toHaveBeenCalled();
    expect(await db!.mercurialImportTask.findUniqueOrThrow({where:{id:queued.taskId}})).toMatchObject({status:'queued',attempts:0});
  });
  it('a message larger than the daily download remainder resumes individual durable attachments', async () => {
    const first = await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:gmail({pdfs:2}),deadline:Date.now()+100000,maxDownloads:1});
    expect(first.downloaded).toBe(1);
    expect(await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}})).toMatchObject({status:'queued'});
    const second = await collectCodexMailbox(context,binding.mailboxId,{...deps(),gmail:gmail({pdfs:2}),deadline:Date.now()+100000,maxDownloads:1});
    expect(second.downloaded).toBe(1);
    expect(await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}})).toMatchObject({status:'completed'});
    expect(await db!.mercurialDocumentOrigin.count({where:{establishmentId:context.establishmentId}})).toBe(2);
  });
  it('bounded collection retains the entire pending page', async () => {
    const result = await collectCodexMailbox(context, binding.mailboxId, { ...deps(), gmail: gmail({ count: 52 }), deadline: Date.now()+100000, maxDownloads: 50 });
    expect(result.downloaded).toBe(50); expect(await db!.codexMessage.count({ where: { mailboxId: binding.mailboxId, status: 'queued' } })).toBe(2);
  }, 20_000);
  it('daily attempts stop at six and a short remaining window leaves every attempt untouched', async () => {
    for (let n=0;n<7;n++) await enqueuePdf({context,bytes:Buffer.from(`%PDF-synthetic-${n}`),filename:'one.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    const extract=vi.fn(async source=>({documentId:source.id,invoices:[syntheticInvoice({documentId:source.id})],pageCount:1,complete:true,issues:[]}));
    const infer=vi.fn();
    const short=await runCodexDaily(context,{...deps(),extract,gmail:gmail(),infer,deadline:Date.now()+900000,maxDownloads:50,maxAttempts:99,mode:'drain'});
    expect(short.attempted).toBe(0);expect(extract).not.toHaveBeenCalled();
    const full=await runCodexDaily(context,{...deps(),extract,gmail:gmail(),infer,deadline:Date.now()+99_000_000,maxDownloads:99,maxAttempts:99,mode:'drain'});
    expect(full).toMatchObject({attempted:6,pending:1});expect(extract).toHaveBeenCalledTimes(6);expect(infer).not.toHaveBeenCalled();
  });
  it('the shared two hour deadline stops new work even when a caller requests longer', async () => {
    for (let n=0;n<2;n++) await enqueuePdf({context,bytes:Buffer.from(`%PDF-deadline-${n}`),filename:'one.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    let now=Date.now();const clock=vi.spyOn(Date,'now').mockImplementation(()=>now);
    const extract=vi.fn(async source=>{now+=6_500_000;return {documentId:source.id,invoices:[syntheticInvoice({documentId:source.id})],pageCount:1,complete:true,issues:[]};});
    try {
      const result=await runCodexDaily(context,{...deps(),extract,gmail:gmail(),infer:vi.fn(),deadline:now+99_000_000,maxDownloads:50,maxAttempts:6,mode:'drain'});
      expect(result.attempted).toBe(1);expect(extract).toHaveBeenCalledTimes(1);
    } finally {clock.mockRestore();}
  });
  it('codex_claim_needs_901_seconds_and_960_second_lease and stale binding cannot publish', async () => {
    const receipt = await enqueuePdf({ context, bytes, filename: 'one.pdf', origin: { kind: 'gmail', connectionId: null, externalId: codexExternalId(binding, 'message', 'pdf') } }, deps());
    const extract = vi.fn(async (source, options) => {
      expect(options.timeBudgetMs).toBe(900000);
      const task = await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } });
      expect(task.leaseUntil!.getTime() - task.updatedAt.getTime()).toBeGreaterThan(959000);
      await disconnectCodexMailbox(context, binding.mailboxId, db);
      return { documentId: source.id, invoices: [syntheticInvoice({ documentId: source.id })], pageCount: 1, complete: true, issues: [] };
    });
    expect(await processNextImport(context, { ...deps(), provider: 'codex-subscription', timeLimitMs: 900000, extract })).toBeNull();
    expect(extract).not.toHaveBeenCalled();
    await processNextImport(context, { ...deps(), provider: 'codex-subscription', extract });
    expect(await db!.mercurialInvoice.count({ where: { establishmentId: context.establishmentId } })).toBe(0);
    expect(await db!.mercurialImportTask.findUniqueOrThrow({ where: { id: receipt.taskId } })).toMatchObject({ status: 'suspended' });
  });
  it('ordinary Codex originals must match their immutable hash and byte size before inference', async () => {
    const receipt=await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    const infer=vi.fn();
    const extract=vi.fn(async source=>{await source.readBytes(); await infer(); return {documentId:source.id,invoices:[syntheticInvoice({documentId:source.id})],pageCount:1,complete:true,issues:[]};});
    await processNextImport(context,{...deps(),provider:'codex-subscription',read:async()=>Buffer.from('%PDF-corrupted'),extract});
    expect(infer).not.toHaveBeenCalled();
    expect(await db!.mercurialImportTask.findUniqueOrThrow({where:{id:receipt.taskId}})).toMatchObject({status:'failed',lastErrorCode:'corrupt_pdf',leaseToken:null,leaseUntil:null});
    expect(await db!.mercurialInvoice.count({where:{establishmentId:context.establishmentId}})).toBe(0);
  });
  it('graceful worker cancellation aborts inference and releases the claimed task without starting another', async () => {
    const first=await enqueuePdf({context,bytes,filename:'one.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    await enqueuePdf({context,bytes:Buffer.from('%PDF-next'),filename:'next.pdf',origin:{kind:'upload',externalId:null,connectionId:null}},deps());
    const controller=new AbortController(); let unblock:()=>void=()=>{};
    const extract=vi.fn(async (source,options)=>{
      await new Promise<void>((resolve,reject)=>{unblock=resolve;options.signal.addEventListener('abort',()=>reject(new ExtractionError('timeout','Cancelled')),{once:true}); controller.abort();});
      return {documentId:source.id,invoices:[syntheticInvoice({documentId:source.id})],pageCount:1,complete:true,issues:[]};
    });
    const cleanup=setTimeout(()=>unblock(),300);
    try {
      const result=await runCodexDaily(context,{...deps(),signal:controller.signal,extract,gmail:vi.fn(),infer:vi.fn(),deadline:Date.now()+7200000,maxDownloads:0,maxAttempts:6,mode:'drain'});
      expect(result.attempted).toBe(1);expect(extract).toHaveBeenCalledTimes(1);
      expect(await db!.mercurialImportTask.findUniqueOrThrow({where:{id:first.taskId}})).toMatchObject({status:'queued',attempts:1,lastErrorCode:'timeout',leaseToken:null,leaseUntil:null});
      expect(await db!.mercurialImportTask.count({where:{establishmentId:context.establishmentId,leaseToken:{not:null}}})).toBe(0);
      expect(await db!.mercurialInvoice.count({where:{establishmentId:context.establishmentId}})).toBe(0);
    } finally {clearTimeout(cleanup);unblock();}
  });
  it('collector cancellation preserves partial acknowledgments and queued source work without backoff or failure', async () => {
    const controller=new AbortController();
    const collect=gmail({pdfs:2,beforeFinish:async()=>controller.abort()});
    const result=await collectCodexMailbox(context,binding.mailboxId,{...deps(),signal:controller.signal,gmail:collect,deadline:Date.now()+100000,maxDownloads:50});
    expect(result).toMatchObject({downloaded:1,failures:0,suspended:false});
    const message=await db!.codexMessage.findFirstOrThrow({where:{mailboxId:binding.mailboxId}});
    expect(message).toMatchObject({status:'queued',lastErrorCode:null});
    expect(message.acknowledgments).toHaveLength(1);
    expect(await db!.codexMailbox.findUniqueOrThrow({where:{id:binding.mailboxId}})).toMatchObject({status:'connected',leaseToken:null,leaseUntil:null,lastErrorCode:null});
  });
});
