// Runs a command and fails loudly if either the command fails or its elapsed
// wall-clock duration exceeds `--max-seconds=<N>`.
//
// Usage:
//   bun scripts/check-budget.ts --name <label> --max-seconds <N> -- <command...>

export interface BudgetCheckResult {
  readonly budgetSeconds: number;
  readonly elapsedSeconds: number;
  readonly exitCode: number;
  readonly exceeded: boolean;
  readonly name: string;
}

export const evaluateBudget = (
  name: string,
  elapsedSeconds: number,
  budgetSeconds: number,
  exitCode: number
): BudgetCheckResult => ({
  budgetSeconds,
  elapsedSeconds,
  exceeded: elapsedSeconds > budgetSeconds,
  exitCode,
  name,
});

export const readFlagValue = (
  flagArgs: readonly string[],
  flagName: string
): string | undefined => {
  const prefix = `${flagName}=`;

  for (let index = 0; index < flagArgs.length; index += 1) {
    const arg = flagArgs[index];

    if (arg === undefined) {
      continue;
    }

    if (arg.startsWith(prefix)) {
      return arg.slice(prefix.length);
    }

    if (arg === flagName) {
      return flagArgs[index + 1];
    }
  }

  return undefined;
};

if (import.meta.main) {
  const args = process.argv.slice(2);
  const sep = args.indexOf('--');

  if (sep === -1 || sep + 1 >= args.length) {
    process.stderr.write(
      'Usage: bun scripts/check-budget.ts --name <label> --max-seconds <N> -- <command...>\n'
    );
    process.exit(2);
  }

  const flagArgs = args.slice(0, sep);
  const command = args.slice(sep + 1);
  const name = readFlagValue(flagArgs, '--name') ?? command[0] ?? 'command';
  const rawMax = readFlagValue(flagArgs, '--max-seconds');
  const maxSeconds = rawMax === undefined ? Number.NaN : Number(rawMax);

  if (!Number.isFinite(maxSeconds) || maxSeconds <= 0) {
    process.stderr.write('Invalid --max-seconds value.\n');
    process.exit(2);
  }

  const start = performance.now();

  const child = Bun.spawnSync(command, {
    stderr: 'inherit',
    stdout: 'inherit',
  });

  const elapsedSeconds = (performance.now() - start) / 1000;

  const result = evaluateBudget(
    name,
    elapsedSeconds,
    maxSeconds,
    child.exitCode ?? 1
  );

  process.stdout.write(
    `[budget] ${result.name}: ${result.elapsedSeconds.toFixed(2)}s / ${result.budgetSeconds}s\n`
  );

  if (result.exitCode !== 0) {
    process.exit(result.exitCode);
  }

  if (result.exceeded) {
    process.stderr.write(
      `[budget] FAILED: ${result.name} took ${result.elapsedSeconds.toFixed(2)}s (budget: ${result.budgetSeconds}s).\n`
    );
    process.exit(1);
  }
}
