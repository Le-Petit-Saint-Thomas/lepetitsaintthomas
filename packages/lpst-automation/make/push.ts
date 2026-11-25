// bun run make:push [--apply [--force]]
//
// Prints what writing the TypeScript to Make would change. With --apply,
// writes it, unless Make was edited since the fixture was last written
// (someone used Make's editor): --force overwrites those edits. After
// writing, the fixture is refreshed from Make; commit it.
import { Console, Effect } from 'effect';

import { runScript } from './cli.ts';
import { push } from './commands.ts';
import type { PushResult } from './commands.ts';
import { formatChanges } from './diff.ts';
import { scenarios } from './scenarios/index.ts';

const report = (result: PushResult): string => {
  switch (result.kind) {
    case 'up-to-date': {
      return 'Make matches the TypeScript: nothing to write.';
    }

    case 'dry-run': {
      const write = `--apply would write (from Make to the TypeScript):\n${formatChanges(result.changes)}`;

      return result.drift.length === 0
        ? write
        : `${write}\nMake was edited since the fixture; --apply will refuse without --force:\n${formatChanges(result.drift)}`;
    }

    default: {
      const version =
        result.version === undefined ? '' : ` (version ${result.version})`;

      return `Wrote to Make${version}:\n${formatChanges(result.changes)}\nThe fixture was refreshed: commit it.`;
    }
  }
};

runScript(
  ['--apply', '--force'],
  (flags) =>
    Effect.gen(function* main() {
      for (const [name, scenario] of Object.entries(scenarios)) {
        yield* Console.log(`${name} (scenario ${scenario.id})`);

        const result = yield* push(scenario, {
          apply: flags.has('--apply'),
          force: flags.has('--force'),
        });

        yield* Console.log(report(result));
      }
    }),
  (flags) =>
    flags.has('--force') && !flags.has('--apply')
      ? ['--force only goes with --apply']
      : []
);
