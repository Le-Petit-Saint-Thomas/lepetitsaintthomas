import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { isCodexMimePartIdentity } from '../lib/imports/codex/attachment-identity';
const help = `Mercurial scheduled imports (Node 22)
Usage: node --conditions=react-server --import tsx scripts/import-codex.ts <collect|drain|daily|register|resume|retry-source|reextract> --user <existing-owner> --establishment <existing-establishment>
  --bindings <protected-file>    Register independently verified selected Gmail accounts
  --document <id>               Guarded owner re-extraction of one nonusable document
  retry-source                  Profile-verified attachment metadata retry; previous failures and attempts retained
  --mailbox --message --hash     Select one unacknowledged failed original for a fresh profile, exact hash and complete PDF verification
  --mailbox --message --manifest <protected-file>  Select all pending stable parts with {"version":1,"originals":[{"attachmentId":"gmail-part:...","hash":"sha256"}]}
  --downloads <0..50> --attempts <0..6> --seconds <1..7200>
  --until <UTC ISO timestamp>    Past whole-second cutoff for collect/daily; default latest 03:00 UTC
                                First pass covers all mailbox years; subsequent passes continue the completed boundary
  --help                        No credentials or service connection needed
Source failures and suspensions remain visible. No accounts, memberships or paid API fallbacks are created.`;
export async function readOriginalManifest(path: string): Promise<{ attachmentId: string; hash: string }[]> {
  const { open } = await import('node:fs/promises'), { constants } = await import('node:fs');
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  let parsed: unknown;
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.mode & 0o077 || stat.size > 300_000) throw new Error('manifest');
    parsed = JSON.parse(await file.readFile('utf8'));
  } finally { await file.close(); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).sort().join(',') !== 'originals,version'
    || (parsed as { version?: unknown }).version !== 1 || !Array.isArray((parsed as { originals?: unknown }).originals)) throw new Error('manifest');
  const entries = (parsed as { originals: unknown[] }).originals;
  if (entries.length < 1 || entries.length > 200 || !entries.every(entry => entry && typeof entry === 'object' && !Array.isArray(entry)
    && Object.keys(entry).sort().join(',') === 'attachmentId,hash'
    && isCodexMimePartIdentity((entry as { attachmentId?: unknown }).attachmentId)
    && typeof (entry as { hash?: unknown }).hash === 'string' && /^[a-f0-9]{64}$/.test((entry as { hash: string }).hash))) throw new Error('manifest');
  const originals = entries as { attachmentId: string; hash: string }[];
  if (new Set(originals.map(entry => entry.attachmentId)).size !== originals.length) throw new Error('manifest');
  return originals;
}
export async function runCodexImportCli(args: string[]): Promise<number> {
  let database: typeof import('@lpst/mercurial-database').database | undefined;
  const controller=new AbortController();
  const stop=()=>controller.abort();
  process.on('SIGTERM',stop);process.on('SIGINT',stop);
  const signal=(ms:number)=>AbortSignal.any([controller.signal,AbortSignal.timeout(ms)]);
  let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { help: { type: 'boolean' }, user: { type: 'string' }, establishment: { type: 'string' }, bindings: { type: 'string' }, document: { type: 'string' }, mailbox: { type: 'string' }, message: { type: 'string' }, hash: { type: 'string' }, manifest: { type: 'string' }, downloads: { type: 'string' }, attempts: { type: 'string' }, seconds: { type: 'string' }, until: { type: 'string' } } });
    if (values.help) { console.log(help); return 0; }
    const command = positionals[0];
    const limit = (raw: string | undefined, fallback: number, max: number) => { const n = raw === undefined ? fallback : Number(raw); if (!Number.isSafeInteger(n) || n < 0 || n > max) throw new Error('limits'); return n; };
    const downloads = limit(values.downloads,50,50), attempts = limit(values.attempts,6,6), seconds = limit(values.seconds,7200,7200);
    if (!seconds || positionals.length !== 1 || !values.user || !values.establishment || !['collect','drain','daily','register','resume','retry-source','reextract'].includes(command!)) throw new Error('arguments');
    const originalRetry = values.mailbox !== undefined || values.message !== undefined || values.hash !== undefined || values.manifest !== undefined;
    if (originalRetry && (command !== 'retry-source' || !values.mailbox || values.mailbox.length > 200 || !values.message || values.message.length > 200
      || (values.hash === undefined) === (values.manifest === undefined) || values.hash !== undefined && !/^[a-f0-9]{64}$/.test(values.hash))) throw new Error('arguments');
    let originalHashes: { attachmentId: string; hash: string }[] | undefined;
    if (values.manifest !== undefined) originalHashes = await readOriginalManifest(values.manifest);
    const collectionUntil=values.until ? new Date(values.until) : undefined;
    if (values.until && (!['collect','daily'].includes(command!) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.000)?Z$/.test(values.until) || !Number.isFinite(collectionUntil!.getTime()) || collectionUntil!.getTime()<0 || collectionUntil!.getTime()>Date.now() || collectionUntil!.toISOString()!==values.until.replace(/Z$/,values.until.includes('.')?'Z':'.000Z'))) throw new Error('cutoff');
    deadlineTimer=setTimeout(stop,seconds*1000);deadlineTimer.unref();
    const socketPath=process.env.MERCURIAL_CODEX_SOCKET,spoolPath=process.env.MERCURIAL_CODEX_SPOOL;
    if (!socketPath?.startsWith('/') || !spoolPath?.startsWith('/')) throw new Error('bridge');
    database=(await import('@lpst/mercurial-database')).database;
    const { requireAccessContext, withMercurialTransaction }=await import('../lib/mercurial/data');
    const { requireCodexOwner, registerCodexMailbox }=await import('../lib/codex/bindings');
    const context=await requireAccessContext(values.user,values.establishment);
    await withMercurialTransaction(context,tx=>requireCodexOwner(tx,context));
    const { createCodexGmailClient,createCodexInferenceClient }=await import('../lib/codex/client');
    const gmail=createCodexGmailClient({socketPath,spoolPath}),infer=createCodexInferenceClient({socketPath,spoolPath});
    if (command==='retry-source') {
      if (values.bindings || values.document) throw new Error('arguments');
      const {mailboxBinding}=await import('../lib/codex/bindings');
      const {retryCodexSourceMetadata}=await import('../lib/imports/codex/source-recovery');
      if (originalRetry) {
        const row = await database.codexMailbox.findFirst({ where: { id: values.mailbox, establishmentId: context.establishmentId, ownerUserId: context.userId, status: 'connected' } });
        if (!row) throw new Error('binding');
        const selection = originalHashes ? { originalHashes } : { originalHash: values.hash! };
        const retried = await retryCodexSourceMetadata(context, row.id, row, undefined, { gmail, messageId: values.message!, ...selection, signal: controller.signal });
        console.log(JSON.stringify({ retried })); return 0;
      }
      const rows=await database.codexMailbox.findMany({where:{establishmentId:context.establishmentId,ownerUserId:context.userId,status:'connected'}});
      let retried=0;
      for (const row of rows) {
        await gmail(mailboxBinding(row),{kind:'profile'},async()=>{},signal(480000));
        retried+=await retryCodexSourceMetadata(context,row.id,row);
      }
      console.log(JSON.stringify({retried}));return 0;
    }
    if (command==='resume') {
      if (values.bindings || values.document) throw new Error('arguments');
      const {mailboxBinding,resumeCodexMailbox}=await import('../lib/codex/bindings');
      const rows=await database.codexMailbox.findMany({where:{establishmentId:context.establishmentId,ownerUserId:context.userId,status:'suspended'}});
      let resumed=0;
      for (const row of rows) {
        await gmail(mailboxBinding(row),{kind:'profile'},async()=>{},signal(480000));
        if(await resumeCodexMailbox(context,row.id,undefined,row))resumed++;
      }
      console.log(JSON.stringify({resumed}));return 0;
    }
    if (command==='register') {
      if (!values.bindings || values.document) throw new Error('bindings');
      const { open }=await import('node:fs/promises'),{constants}=await import('node:fs');
      const file=await open(values.bindings,constants.O_RDONLY|constants.O_NOFOLLOW);
      let bindings: unknown;
      try { const st=await file.stat(); if (!st.isFile() || st.mode & 0o027 || st.size>10000) throw new Error('bindings'); bindings=JSON.parse(await file.readFile('utf8')); } finally {await file.close();}
      if (!Array.isArray(bindings) || bindings.length!==2 || new Set(bindings.map(b=>b.emailAddress)).size!==2) throw new Error('bindings');
      for (const binding of bindings) {
        if (binding.ownerUserId!==context.userId || binding.establishmentId!==context.establishmentId) throw new Error('bindings');
        await gmail(binding,{kind:'profile'},async()=>{},signal(480000));
        await registerCodexMailbox(context,binding);
      }
      console.log(JSON.stringify({registered:2})); return 0;
    }
    const { runCodexDaily }=await import('../lib/imports/codex/daily');
    if (command==='reextract') {
      if (!values.document || values.document.length>200 || values.bindings) throw new Error('document');
      const { reextractDocument,drainImports }=await import('../lib/imports');
      const receipt=await reextractDocument(context,values.document);
      const result=await drainImports(context,{signal:controller.signal,provider:'codex-subscription',model:'gpt-6.1-sol',reasoningEffort:'max',codexInfer:infer,documentIds:[receipt.documentId],maxTasks:1,budgetMs:seconds*1000});
      console.log(JSON.stringify({processed:result.processed,pending:result.pending,suspended:result.suspended}));return result.suspended?3:0;
    }
    if (values.bindings || values.document) throw new Error('arguments');
    const result=await runCodexDaily(context,{signal:controller.signal,gmail,infer,collectionUntil,deadline:Date.now()+seconds*1000,maxDownloads:downloads,maxAttempts:attempts,mode:command as 'collect'|'drain'|'daily'});
    console.log(JSON.stringify(result));return controller.signal.aborted?143:result.suspended?3:result.failures?2:0;
  } catch { console.error('Import quotidien interrompu. Vérifiez les connexions, la configuration et les erreurs dans Mercurial.');return controller.signal.aborted?143:1; }
  finally { if(deadlineTimer)clearTimeout(deadlineTimer);process.removeListener('SIGTERM',stop);process.removeListener('SIGINT',stop);await database?.$disconnect(); }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) void runCodexImportCli(process.argv.slice(2)).then(code=>{process.exitCode=code;});
