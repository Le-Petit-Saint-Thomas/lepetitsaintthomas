// What the three scripts share: their flags, their report of a failure, and
// the runtime they run on.
import { BunRuntime } from '@effect/platform-bun';
import { Cause, Config, Console, Effect, Schema } from 'effect';

import type { MakeClient } from './client.ts';
import { MakeClientLive, MakeRequestFailed } from './client.ts';
import { LiveDiffersFromSource, LiveEditedSinceFixture } from './commands.ts';
import { formatChanges } from './diff.ts';
import type { Fixtures } from './fixture.ts';
import { FixtureInvalid, FixturesLive, FixtureUnavailable } from './fixture.ts';

export class UsageError extends Schema.TaggedError<
  UsageError,
  { readonly brand: unique symbol }
>()('UsageError', {
  message: Schema.String,
}) {}

/** The flags given, each one of `known`; anything else is a usage error. */
export const parseFlags = <const Flag extends string>(
  argv: readonly string[],
  known: readonly Flag[]
): Effect.Effect<ReadonlySet<Flag>, UsageError> => {
  const unknown = argv.filter(
    (argument) => !known.some((flag) => flag === argument)
  );

  if (unknown.length > 0) {
    const expected = known.length > 0 ? known.join(', ') : 'no flag';

    return Effect.fail(
      new UsageError({
        message: `Unknown ${unknown.join(', ')}; expected ${expected}`,
      })
    );
  }

  return Effect.succeed(new Set(known.filter((flag) => argv.includes(flag))));
};

/** One readable account of a failure: never the request, which holds the token. */
export const describeFailure = (cause: Cause.Cause<unknown>): string => {
  const error = Cause.squash(cause);

  if (Schema.is(LiveDiffersFromSource)(error)) {
    return `Make differs from the TypeScript (from Make to the TypeScript):\n${formatChanges(error.changes)}`;
  }

  if (Schema.is(LiveEditedSinceFixture)(error)) {
    return [
      'Refused: Make was edited since the fixture was written (from the fixture to Make):',
      formatChanges(error.changes),
      'Bring those edits into the TypeScript (make:pull shows them; --write-fixture records them), or pass --force to overwrite them.',
    ].join('\n');
  }

  if (Schema.is(MakeRequestFailed)(error)) {
    const status =
      error.status === undefined ? 'nothing' : String(error.status);

    return `Make answered ${status} to the ${error.operation} of scenario ${error.scenarioId}: ${error.message}`;
  }

  if (Schema.is(FixtureInvalid)(error)) {
    return `The fixture ${error.fixture} cannot be used: ${error.reason}`;
  }

  if (Schema.is(FixtureUnavailable)(error)) {
    return `The fixture ${error.fixture} could not be ${error.operation === 'read' ? 'read' : 'written'}`;
  }

  if (Schema.is(UsageError)(error)) {
    return error.message;
  }

  if (error instanceof Config.ConfigError) {
    return `MAKE_API_TOKEN is not set, or MAKE_ZONE is not valid: ${error.message}`;
  }

  return Cause.pretty(cause);
};

/**
 * Runs a script: its flags first, then the script with Make's client and
 * the fixtures on disk. A failure is described and exits 1.
 */
export const runScript = <const Flag extends string, A, E>(
  known: readonly Flag[],
  main: (
    flags: ReadonlySet<Flag>
  ) => Effect.Effect<A, E, Fixtures | MakeClient>,
  /** What is wrong with the flags taken together. */
  misuse: (flags: ReadonlySet<Flag>) => readonly string[] = () => []
): void => {
  BunRuntime.runMain(
    parseFlags(process.argv.slice(2), known).pipe(
      Effect.flatMap((flags) => {
        const problems = misuse(flags);

        return problems.length === 0
          ? Effect.succeed(flags)
          : Effect.fail(new UsageError({ message: problems.join('; ') }));
      }),
      Effect.flatMap((flags) =>
        main(flags).pipe(Effect.provide([MakeClientLive, FixturesLive]))
      ),
      Effect.tapCause((cause) => Console.error(describeFailure(cause)))
    ),
    { disableErrorReporting: true }
  );
};
