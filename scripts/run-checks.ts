// Runs every fast repository check in one folded job, never stopping on the
// first failure, enforces per-check speed budgets, and prints a full summary.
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
}

const repoRoot = path.join(import.meta.dirname, '..');
const runnerTemp = process.env['RUNNER_TEMP'];

const actionlintBin =
  runnerTemp === undefined ? 'actionlint' : path.join(runnerTemp, 'actionlint');

const zizmorBin =
  runnerTemp === undefined ? 'zizmor' : path.join(runnerTemp, 'zizmor');

const includeWorkflowTools = !process.argv.includes('--skip-workflow-tools');
const enforceBudgets = !process.argv.includes('--no-budget');
const bunBinDir = path.dirname(process.execPath);

const childBaseEnv = {
  ...process.env,
  PATH: `${bunBinDir}${path.delimiter}${process.env['PATH'] ?? ''}`,
};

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
    budgetSeconds: 5,
    command: [process.execPath, 'run', 'lint'],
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

const outcomes: CheckOutcome[] = [];

for (const check of checks) {
  process.stdout.write(
    `\n── ${check.name} (budget: ${check.budgetSeconds}s) ──\n`
  );
  const start = performance.now();

  const child = Bun.spawnSync([...check.command], {
    cwd: check.cwd ?? repoRoot,
    env:
      check.env === undefined
        ? childBaseEnv
        : { ...childBaseEnv, ...check.env },
    stderr: 'inherit',
    stdout: 'inherit',
  });

  const elapsedSeconds = (performance.now() - start) / 1000;
  const exitCode = child.exitCode ?? 1;
  const exceeded = enforceBudgets && elapsedSeconds > check.budgetSeconds;

  outcomes.push({
    budgetSeconds: check.budgetSeconds,
    elapsedSeconds,
    exceeded,
    exitCode,
    name: check.name,
  });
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
