import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readPdf, renderPdfPage, renderPdfPageJpeg } from '../lib/extraction/pdf';
import { syntheticInvoice, syntheticPdf } from '../lib/testing/synthetic-pdf';
import { hasVisibleInk } from '../lib/testing/rendered-text';

async function main() {
  const child = await promisify(execFile)(process.execPath, ['--conditions=react-server','--import','tsx','scripts/import-codex.ts','--help'], {
    cwd:process.cwd(),timeout:15_000,env:{PATH:'',NODE_ENV:'production'},
  });
  assert.match(child.stdout,/Mercurial scheduled imports/);assert.equal(child.stderr,'');
  const native=await readPdf(syntheticInvoice());assert.equal(native.length,1);assert.match(native[0]!.text,/Farine/);
  const scanned=await readPdf(syntheticPdf([],true));assert.match(scanned[0]!.image!,/^data:image\/png;base64,/);
  assert.ok(await hasVisibleInk(await renderPdfPage(syntheticInvoice(),1)));
  assert.ok(await hasVisibleInk(await renderPdfPageJpeg(syntheticInvoice(),1)));
  console.log('Worker packaging verified: credential-free CLI, full PDF text and native PNG/JPEG rendering.');
}
void main().catch(()=>{console.error('Worker packaging qualification failed');process.exitCode=1;});
