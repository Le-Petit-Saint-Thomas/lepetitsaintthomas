import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chmod, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readOriginalManifest, runCodexImportCli } from './import-codex';
it('reads the full protected 200-part manifest including root identity', async () => {
  const directory = await mkdtemp(join(process.cwd(), '.original-manifest-test-'));
  try {
    const path = join(directory, 'pending.json');
    const originals = [{ attachmentId: 'gmail-part:', hash: 'a'.repeat(64) }, ...Array.from({ length: 199 }, (_, i) => ({ attachmentId: `gmail-part:${'界'.repeat(197)}${String(i).padStart(3, '0')}`, hash: 'a'.repeat(64) }))];
    const content = JSON.stringify({ version: 1, originals });
    expect(Buffer.byteLength(content)).toBeGreaterThan(65_536);
    await writeFile(path, content, { mode: 0o600 });
    expect(await readOriginalManifest(path)).toEqual(originals);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
it.each(['symlink', 'mode', 'oversize', 'json', 'extra-field', 'duplicate'] as const)('rejects a protected manifest with %s violation', async scenario => {
  const directory = await mkdtemp(join(process.cwd(), '.original-manifest-test-'));
  try {
    const path = join(directory, 'pending.json');
    const original = { attachmentId: 'gmail-part:', hash: 'a'.repeat(64) };
    const payload = scenario === 'json' ? '{' : scenario === 'oversize' ? ' '.repeat(300_001)
      : JSON.stringify({ version: 1, originals: scenario === 'duplicate' ? [original, original] : [original], ...(scenario === 'extra-field' ? { ignored: true } : {}) });
    await writeFile(path, payload, { mode: 0o600 });
    if (scenario === 'mode') await chmod(path, 0o644);
    if (scenario === 'symlink') {
      const link = join(directory, 'link.json');
      await symlink(path, link);
      await expect(readOriginalManifest(link)).rejects.toThrow();
    } else await expect(readOriginalManifest(path)).rejects.toThrow();
  } finally { await rm(directory, { recursive: true, force: true }); }
});
it('help works in a real process without credentials or database initialization',async()=>{
  const {stdout,stderr}=await promisify(execFile)(process.execPath,['--conditions=react-server','--import','tsx','scripts/import-codex.ts','--help'],{cwd:process.cwd(),env:{PATH:process.env.PATH,NODE_ENV:'production'},timeout:10000});
  expect(stdout).toContain('collect|drain|daily');expect(stderr).toBe('');
});
it('rejects a job longer than two hours before connecting to services',async()=>{
  expect(await runCodexImportCli(['daily','--user','owner','--establishment','tenant','--seconds','7201'])).toBe(1);
});
it.each([
  ['retry-source','--mailbox','selected'],
  ['retry-source','--message','message','--hash','a'.repeat(64)],
  ['retry-source','--mailbox','selected','--message','message','--hash','A'.repeat(64)],
  ['collect','--mailbox','selected','--message','message','--hash','a'.repeat(64)],
  ['retry-source','--mailbox','selected','--message','x'.repeat(201),'--hash','a'.repeat(64)],
  ['retry-source','--mailbox','selected','--message','message','--manifest','pending.json','--hash','a'.repeat(64)],
  ['retry-source','--mailbox','selected','--manifest','pending.json'],
  ['collect','--mailbox','selected','--message','message','--manifest','pending.json'],
].map(args=>({args})))('rejects incomplete or invalid selected-original arguments before connecting to services: $args',async ({args})=>{
  expect(await runCodexImportCli([...args,'--user','owner','--establishment','tenant'])).toBe(1);
});
