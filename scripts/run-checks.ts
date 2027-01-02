// Runs every fast repository check in one folded job, never stopping on the
// first failure, enforces per-check speed budgets, and prints a full summary.
import { existsSync } from 'node:fs';
import path from 'node:path';

interface CheckSpec {
  readonly budgetSeconds: number;
  readonly command: readonly string[];
  readonly cwd?: string;
  readonly env?: Record<string, string | undefined>;
  readonly name: string;
}

interface CheckOutcome {
  readonly budgetSeconds: number;
  readonly elapsedSeconds: number;
  readonly exceeded: boolean;
  readonly exitCode: number;
  readonly name: string;
  readonly output: string;
}

const repoRoot = path.join(import.meta.dirname, '..');
const runnerTemp = process.env['RUNNER_TEMP'];

const resolveRunnerTool = (tool: string): string => {
  if (runnerTemp !== undefined && runnerTemp !== '') {
    const candidate = path.join(runnerTemp, tool);

    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return tool;
};

const actionlintBin = resolveRunnerTool('actionlint');
const zizmorBin = resolveRunnerTool('zizmor');

const includeWorkflowTools = !process.argv.includes('--skip-workflow-tools');
const enforceBudgets = !process.argv.includes('--no-budget');
const bunBinDir = path.dirname(process.execPath);

const childBaseEnv = {
  ...process.env,
  PATH: `${bunBinDir}${path.delimiter}${process.env['PATH'] ?? ''}`,
};

const effectTsgoBin = path.join(repoRoot, 'node_modules/.bin/effect-tsgo');

const checks: CheckSpec[] = [
  {
    budgetSeconds: 1,
    command: [process.execPath, 'fmt', '--no-script', '--check'],
    name: 'format (bun fmt)',
  },
  {
    budgetSeconds: 1,
    command: [process.execPath, 'scripts/check-no-suppressions.ts'],
    name: 'no-suppressions',
  },
  {
    // Cold 4-vCPU CI runners take ~5s across 280 type-aware linted files (753 rules).
    budgetSeconds: process.env['CI'] === 'true' ? 8 : 5,
    command: [
      existsSync(effectTsgoBin) ? effectTsgoBin : 'effect-tsgo',
      '--tsrs-lint',
      'oxlint',
      '--deny-warnings',
    ],
    name: 'lint (effect-tsgo oxlint)',
  },
  {
    budgetSeconds: 5,
    command: [process.execPath, 'run', 'typecheck'],
    name: 'typecheck (bun check)',
  },
  {
    budgetSeconds: 5,
    command: [process.execPath, 'audit', '--prod', '--audit-level=high'],
    name: 'audit (bun audit)',
  },
  {
    budgetSeconds: 5,
    command: [process.execPath, 'run', 'auth:schema', '--check'],
    cwd: path.join(repoRoot, 'packages/lpst-server'),
    name: 'auth-schema',
  },
  {
    budgetSeconds: 5,
    command: [process.execPath, 'run', 'test:workflows'],
    cwd: path.join(repoRoot, 'packages/lpst-infra'),
    name: 'workflow-contracts',
  },
];

if (includeWorkflowTools) {
  checks.push(
    {
      budgetSeconds: 5,
      command: [actionlintBin, '-color'],
      name: 'actionlint',
    },
    {
      budgetSeconds: 5,
      command: [
        zizmorBin,
        '--format',
        process.env['CI'] === 'true' ? 'github' : 'plain',
        '.github',
      ],
      name: 'zizmor',
    }
  );
}

const runCheck = async (check: CheckSpec): Promise<CheckOutcome> => {
  const start = performance.now();

  let child: ReturnType<typeof Bun.spawn>;

  try {
    child = Bun.spawn([...check.command], {
      cwd: check.cwd ?? repoRoot,
      env:
        check.env === undefined
          ? childBaseEnv
          : { ...childBaseEnv, ...check.env },
      stderr: 'pipe',
      stdout: 'pipe',
    });
  } catch (error) {
    const elapsedSeconds = (performance.now() - start) / 1000;

    return {
      budgetSeconds: check.budgetSeconds,
      elapsedSeconds,
      exceeded: false,
      exitCode: 127,
      name: check.name,
      output: `${String(error)}\n`,
    };
  }

  const [stdout, stderr, exitCode] = await Promise.all([
    child.stdout instanceof ReadableStream
      ? new Response(child.stdout).text()
      : Promise.resolve(''),
    child.stderr instanceof ReadableStream
      ? new Response(child.stderr).text()
      : Promise.resolve(''),
    child.exited,
  ]);

  const elapsedSeconds = (performance.now() - start) / 1000;
  const exceeded = enforceBudgets && elapsedSeconds > check.budgetSeconds;

  return {
    budgetSeconds: check.budgetSeconds,
    elapsedSeconds,
    exceeded,
    exitCode,
    name: check.name,
    output: `${stdout}${stderr}`,
  };
};

// Run in three contention-free waves:
// 1. Sub-second 1s-budget checks (`format`, `no-suppressions`) alone (~0.2s)
// 2. `lint` (`effect-tsgo` + `oxlint`) alone so its thread pool never stalls (~1.5s)
// 3. Remaining independent 5s-budget checks concurrently (~3s)
const fastWaveNames = new Set(['format (bun fmt)', 'no-suppressions']);
const lintWaveNames = new Set(['lint (effect-tsgo oxlint)']);

const fastWave = checks.filter((check) => fastWaveNames.has(check.name));
const lintWave = checks.filter((check) => lintWaveNames.has(check.name));
const restWave = checks.filter(
  (check) => !fastWaveNames.has(check.name) && !lintWaveNames.has(check.name)
);

const fastOutcomes = await Promise.all(fastWave.map(runCheck));
const lintOutcomes = await Promise.all(lintWave.map(runCheck));
const restOutcomes = await Promise.all(restWave.map(runCheck));

const outcomeByName = new Map<string, CheckOutcome>();

for (const outcome of [...fastOutcomes, ...lintOutcomes, ...restOutcomes]) {
  outcomeByName.set(outcome.name, outcome);
}

const outcomes: CheckOutcome[] = [];

for (const check of checks) {
  const outcome = outcomeByName.get(check.name);

  if (outcome === undefined) {
    continue;
  }

  process.stdout.write(
    `\n── ${outcome.name} (budget: ${outcome.budgetSeconds}s) ──\n`
  );

  if (outcome.output.length > 0) {
    process.stdout.write(outcome.output);
  }

  outcomes.push(outcome);
}

process.stdout.write('\n=== Checks Summary ===\n');

const failures: CheckOutcome[] = [];

for (const outcome of outcomes) {
  let status = 'PASS';

  if (outcome.exitCode !== 0) {
    status = `FAIL (exit ${outcome.exitCode})`;
    failures.push(outcome);
  } else if (outcome.exceeded) {
    status = `BUDGET EXCEEDED (${outcome.elapsedSeconds.toFixed(2)}s > ${outcome.budgetSeconds}s)`;
    failures.push(outcome);
  }

  process.stdout.write(
    `  ${status.padEnd(20)} ${outcome.name.padEnd(32)} ${outcome.elapsedSeconds.toFixed(2)}s / ${outcome.budgetSeconds}s\n`
  );
}

if (failures.length > 0) {
  process.stderr.write(`\n${failures.length} check(s) failed:\n`);

  for (const failure of failures) {
    const detail =
      failure.exitCode === 0
        ? `took ${failure.elapsedSeconds.toFixed(2)}s > ${failure.budgetSeconds}s budget`
        : `exit ${failure.exitCode}`;

    process.stderr.write(`  - ${failure.name}: ${detail}\n`);
  }

  process.exit(1);
}
