import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readPdf, renderPdfPage, renderPdfPageJpeg } from '../lib/extraction/pdf';
import { syntheticFaxPdf, syntheticInvoice, syntheticPdf } from '../lib/testing/synthetic-pdf';
import { hasVisibleInk } from '../lib/testing/rendered-text';

async function main() {
  const child = await promisify(execFile)(process.execPath, ['--conditions=react-server','--import','tsx','scripts/import-codex.ts','--help'], {
    cwd:process.cwd(),timeout:15_000,env:{PATH:'',NODE_ENV:'production'},
  });
  assert.match(child.stdout,/Mercurial scheduled imports/);assert.equal(child.stderr,'');
  const imports = await promisify(execFile)(process.execPath, [
    '--conditions=react-server', '--import', 'tsx', '--input-type=module', '--eval',
    `globalThis.fetch = async () => { throw new Error('Unexpected worker-import HTTP call'); };
     await import('./lib/imports/index.ts');
     await import('./lib/codex/client.ts');
     await import('./lib/mercurial/data.ts');
     await import('./lib/extraction/identity.ts');
     await import('./lib/inventory/index.ts');
     console.log('Worker pipeline imports resolved.');`,
  ], {
    cwd: process.cwd(), timeout: 30_000,
    env: {
      PATH: '', NODE_ENV: 'production', SKIP_ENV_VALIDATION: 'true',
      DATABASE_URL: 'postgresql://synthetic:synthetic@127.0.0.1:1/mercurial',
      BETTER_AUTH_SECRET: 'synthetic-cookie-secret-please-replace-1234567890',
      MERCURIAL_URL: 'https://mercurial.synthetic.example',
      AUTH_ALLOWED_DOMAIN: 'lepetitsaintthomas.com',
      GOOGLE_CLIENT_ID: 'synthetic-client', GOOGLE_CLIENT_SECRET: 'synthetic-secret',
    },
  });
  assert.match(imports.stdout, /Worker pipeline imports resolved/);
  assert.equal(imports.stderr, '');
  const native=await readPdf(syntheticInvoice());assert.equal(native.length,1);assert.match(native[0]!.text,/Farine/);
  const scanned=await readPdf(syntheticPdf([],true));assert.match(scanned[0]!.image!,/^data:image\/png;base64,/);
  const fax=syntheticFaxPdf();const faxPages=await readPdf(fax);assert.equal(faxPages.length,1);
  assert.ok(faxPages[0]!.image && await hasVisibleInk(faxPages[0]!.image));
  assert.ok(await hasVisibleInk(await renderPdfPage(fax,1)));
  assert.ok(await hasVisibleInk(await renderPdfPageJpeg(fax,1)));
  assert.ok(await hasVisibleInk(await renderPdfPage(syntheticInvoice(),1)));
  assert.ok(await hasVisibleInk(await renderPdfPageJpeg(syntheticInvoice(),1)));
  console.log('Worker packaging verified: credential-free CLI, full pipeline imports, full PDF text and native PNG/JPEG/CCITT rendering.');
}
void main().catch(()=>{console.error('Worker packaging qualification failed');process.exitCode=1;});
