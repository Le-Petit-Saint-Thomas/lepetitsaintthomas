// bun run make:check
//
// Exits 1 when a scenario in Make differs from its TypeScript (the editor's
// samples aside), printing how. Run it before make:push, or wherever Make's
// token is at hand.
import { Console, Effect } from 'effect';

import { runScript } from './cli.ts';
import { check } from './commands.ts';
import { scenarios } from './scenarios/index.ts';

runScript([], () =>
  Effect.gen(function* main() {
    for (const [name, scenario] of Object.entries(scenarios)) {
      yield* Console.log(`${name} (scenario ${scenario.id})`);
      yield* check(scenario);
      yield* Console.log('Make matches the TypeScript.');
    }
  })
);
