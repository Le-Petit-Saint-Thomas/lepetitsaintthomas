import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EvaluationDependencies } from '../lib/evaluation-mercurial-runner';
import { evaluateCorpus } from '../lib/evaluation-mercurial-runner';
import { loadCorpus, loadRawTranscription, type CorpusSet } from '../lib/evaluation-mercurial-corpus';
import { acceptanceFailures } from '../lib/evaluation-mercurial';
import { rawTranscriptionFailures } from '../lib/evaluation-mercurial-raw';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function usage(): void {
  process.stdout.write('Usage: node --conditions=react-server --import tsx scripts/evaluate-mercurial.ts [--set initial|holdout] [--corpus PATH] [--raw-reference PATH] [--buyer-name NAME ...] [--buyer-tax-id ID ...] [--output PATH]\n');
}
function parseArgs(args: string[]) {
  let set: CorpusSet = 'initial';
  let corpus = resolve(appRoot, '.local/corpus-mercurial');
  let output: string | undefined;
  let rawReference: string | undefined;
  const buyerNames: string[] = [];
  const buyerTaxIds: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help') { usage(); return null; }
    const value = args[++i];
    if (!value) throw new Error(`Missing value for ${arg}`);
    if (arg === '--set' && (value === 'initial' || value === 'holdout')) set = value;
    else if (arg === '--corpus') corpus = resolve(value);
    else if (arg === '--output') output = resolve(value);
    else if (arg === '--raw-reference') rawReference = resolve(value);
    else if (arg === '--buyer-name') buyerNames.push(value);
    else if (arg === '--buyer-tax-id') buyerTaxIds.push(value);
    else throw new Error(`Unknown argument ${arg}`);
  }
  if (buyerNames.length === 0 && buyerTaxIds.length === 0) throw new Error('At least one trusted --buyer-name or --buyer-tax-id is required');
  return { set, corpus, output, rawReference, identity: { buyerNames, buyerTaxIds } };
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (!options) return;
  const corpus = loadCorpus(options.corpus, options.set);
  if (options.set === 'initial' && corpus.role.startsWith('identity-corrected') && !options.rawReference) {
    throw new Error('Raw reference required for identity-corrected initial corpus (--raw-reference PATH)');
  }
  const rawReference = options.rawReference ? loadRawTranscription(options.rawReference, corpus) : undefined;
  // These are the application implementations. Loading them after manifest validation
  // keeps --help and integrity checks independent of provider credentials.
  const extractionModule = '../lib/extraction/index';
  const assessmentModule = '../lib/pricing/assessment';
  const { extractInvoices } = await import(extractionModule) as Pick<EvaluationDependencies, 'extractInvoices'>;
  const { assessInvoice } = await import(assessmentModule) as Pick<EvaluationDependencies, 'assessInvoice'>;
  if (typeof extractInvoices !== 'function' || typeof assessInvoice !== 'function') throw new Error('Mercurial runtime exports unavailable');
  const startedAt = new Date().toISOString();
  const report = await evaluateCorpus(corpus, { identity: options.identity, readBytes: readFile, extractInvoices, assessInvoice }, rawReference);
  const acceptance = acceptanceFailures(options.set, report.score, report.failures);
  if (report.rawTranscription) {
    acceptance.push(...rawTranscriptionFailures(report.rawTranscription.score, options.set === 'initial' && corpus.role.startsWith('identity-corrected') ? { lines: 39, printed: 117 } : undefined));
  }
  const output = options.output ?? resolve(options.corpus, 'reports', `${options.set}-${startedAt.replace(/[:.]/g, '-')}.json`);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify({ set: options.set, startedAt, finishedAt: new Date().toISOString(), ...report, acceptanceFailures: acceptance }, null, 2));
  process.stdout.write(`${options.set}: invoices ${report.score.classification.correct}/${report.score.classification.expected}, lines ${report.score.lines.found}/${report.score.lines.expected}, printed ${report.score.printed.correct}/${report.score.printed.expected}, conversions ${report.score.conversions.correct}/${report.score.conversions.expected}, prices correct ${report.score.prices.correct}/${report.score.prices.expected}, unsafe admitted ${report.score.prices.incorrectAdmitted}, abstained ${report.score.prices.abstained}, failures ${report.failures.length}\nReport: ${output}\n`);
  if (report.rawTranscription) process.stdout.write(`Raw transcription: lines ${report.rawTranscription.score.lines.found}/${report.rawTranscription.score.lines.expected}, printed ${report.rawTranscription.score.printed.correct}/${report.rawTranscription.score.printed.expected}, missing ${report.rawTranscription.score.lines.missing}, wrong ${report.rawTranscription.score.printed.wrong}, absent ${report.rawTranscription.score.printed.absent}\n`);
  if (acceptance.length) { process.stderr.write(`Acceptance gaps: ${acceptance.join(', ')}\n`); process.exitCode = 1; }
}
main().catch((error: unknown) => {
  process.stderr.write(`Evaluation failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
  process.exitCode = 1;
});
