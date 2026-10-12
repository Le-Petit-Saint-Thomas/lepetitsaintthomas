import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { runCodexImportCli } from './import-codex';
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
