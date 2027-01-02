// bun run make:pull [--write-fixture]
//
// Reads each scenario from Make and prints how it differs from the
// TypeScript, which stays the source: nothing here rewrites it. With
// --write-fixture, records what Make answered as the scenario's
// live.fixture.json (samples removed), the state make:push compares Make
// with before it writes.
import { Console, Effect } from 'effect';

import { runScript } from './cli.ts';
import { pull } from './commands.ts';
import { formatChanges } from './diff.ts';
import { fixturePath } from './fixture.ts';
import { scenarios } from './scenarios/index.ts';

runScript(['--write-fixture'], (flags) =>
  Effect.gen(function* main() {
    for (const [name, scenario] of Object.entries(scenarios)) {
      const result = yield* pull(scenario, {
        writeFixture: flags.has('--write-fixture'),
      });

      const version =
        result.version === undefined ? '' : `, version ${result.version}`;

      yield* Console.log(`${name} (scenario ${scenario.id}${version})`);
      yield* Console.log(
        result.changes.length === 0
          ? 'Make matches the TypeScript.'
          : `From Make to the TypeScript:\n${formatChanges(result.changes)}`
      );

      if (result.fixtureWritten) {
        yield* Console.log(`Wrote ${fixturePath(scenario.fixture)}`);
      }
    }
  })
);
