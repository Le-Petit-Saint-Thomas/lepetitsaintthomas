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
