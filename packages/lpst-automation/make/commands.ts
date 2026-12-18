// What make:pull, make:check and make:push decide, apart from the command
// line and the terminal: each reads Make through MakeClient and the
// committed fixture through Fixtures, and answers what it found.
import { Effect, Schema } from 'effect';

import { MakeClient } from './client.ts';
import { compile } from './compile.ts';
import type { Scenario } from './compile.ts';
import { ChangeSchema, diff } from './diff.ts';
import type { Change } from './diff.ts';
import { Fixtures, toFixture } from './fixture.ts';
import type { Fixture } from './fixture.ts';
import { stripSamples } from './live.ts';
import type { LiveScenario } from './live.ts';

/** make:check: Make no longer matches the TypeScript. */
export class LiveDiffersFromSource extends Schema.TaggedError<
  LiveDiffersFromSource,
  { readonly brand: unique symbol }
>()('LiveDiffersFromSource', {
  /** From Make to the TypeScript. */
  changes: Schema.Array(ChangeSchema),
  scenarioId: Schema.Finite,
}) {}

/** make:push --apply: Make was edited since the fixture was last written. */
export class LiveEditedSinceFixture extends Schema.TaggedError<
  LiveEditedSinceFixture,
  { readonly brand: unique symbol }
>()('LiveEditedSinceFixture', {
  /** From the fixture to Make. */
  changes: Schema.Array(ChangeSchema),
  scenarioId: Schema.Finite,
}) {}

const readLive = Effect.fn('readLive')(function* readLive(scenario: Scenario) {
  const make = yield* MakeClient;
  const live = yield* make.read(scenario.id);

  return {
    ...live,
    blueprint: stripSamples(live.blueprint),
  } satisfies LiveScenario;
});

/** From Make to the TypeScript. */
const sourceChanges = (
  scenario: Scenario,
  live: LiveScenario
): readonly Change[] =>
  diff(
    { blueprint: live.blueprint, scheduling: live.scheduling },
    { blueprint: compile(scenario), scheduling: scenario.scheduling }
  );

/** From the fixture to Make, compared in the fixture's form. */
const driftSince = (
  scenario: Scenario,
  fixture: Fixture,
  live: LiveScenario
): readonly Change[] => {
  const current = toFixture(scenario, live, fixture);

  return diff(
    { blueprint: fixture.blueprint, scheduling: fixture.scheduling },
    { blueprint: current.blueprint, scheduling: current.scheduling }
  );
};

export interface PullResult {
  /** From Make to the TypeScript. */
  readonly changes: readonly Change[];
  readonly fixtureWritten: boolean;
  readonly version: number | undefined;
}

/** Reads Make, compares it with the TypeScript, and refreshes the fixture when asked. */
export const pull = Effect.fn('pull')(function* pull(
  scenario: Scenario,
  options: { readonly writeFixture: boolean }
) {
  const live = yield* readLive(scenario);

  if (options.writeFixture) {
    const fixtures = yield* Fixtures;

    yield* fixtures.write(scenario, toFixture(scenario, live));
  }

  return {
    changes: sourceChanges(scenario, live),
    fixtureWritten: options.writeFixture,
    version: live.version,
  } satisfies PullResult;
});

/** Fails with LiveDiffersFromSource when Make does not match the TypeScript. */
export const check = Effect.fn('check')(function* check(scenario: Scenario) {
  const live = yield* readLive(scenario);
  const changes = sourceChanges(scenario, live);

  if (changes.length > 0) {
    return yield* new LiveDiffersFromSource({
      changes,
      scenarioId: scenario.id,
    });
  }
});

export type PushResult =
  | { readonly kind: 'up-to-date' }
  | {
      readonly kind: 'dry-run';
      /** From Make to the TypeScript: what --apply would write. */
      readonly changes: readonly Change[];
      /** From the fixture to Make: edits made in Make since the fixture. */
      readonly drift: readonly Change[];
    }
  | {
      readonly kind: 'applied';
      readonly changes: readonly Change[];
      /** Make's version after the update, when it answers one. */
      readonly version: number | undefined;
    };

/**
 * Writes the TypeScript to Make when `apply` is set, and only then. Refuses
 * when Make was edited since the fixture (someone used Make's editor),
 * unless `force`: those edits would be lost. After writing, the fixture is
 * refreshed from what Make then answers.
 */
export const push = Effect.fn('push')(function* push(
  scenario: Scenario,
  options: { readonly apply: boolean; readonly force: boolean }
) {
  const fixtures = yield* Fixtures;
  const fixture = yield* fixtures.read(scenario);
  const live = yield* readLive(scenario);
  const changes = sourceChanges(scenario, live);
  const drift = driftSince(scenario, fixture, live);

  if (changes.length === 0) {
    return { kind: 'up-to-date' } satisfies PushResult;
  }

  if (!options.apply) {
    return { changes, drift, kind: 'dry-run' } satisfies PushResult;
  }

  if (drift.length > 0 && !options.force) {
    return yield* new LiveEditedSinceFixture({
      changes: drift,
      scenarioId: scenario.id,
    });
  }

  const make = yield* MakeClient;

  yield* make.update(scenario.id, {
    blueprint: compile(scenario),
    scheduling: scenario.scheduling,
  });

  const written = yield* readLive(scenario);

  yield* fixtures.write(scenario, toFixture(scenario, written));

  return {
    changes,
    kind: 'applied',
    version: written.version,
  } satisfies PushResult;
});
