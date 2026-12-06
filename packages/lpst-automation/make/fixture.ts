// The committed copy of what Make last answered for a scenario
// (`live.fixture.json`). The round-trip test compares the TypeScript with
// it; `make:push` compares Make with it before writing, to notice an edit
// made in Make's editor since.
//
// A long text the scenario names in `files` (an email, rendered from
// lpst-emails) is not repeated: the fixture holds `file:<name> sha256:<hex>`
// in its place.
// - Comparing with Make needs only the hash: Make's text is put in the same
//   form when its hash is the one the fixture names.
// - The round-trip test needs the text: resolving puts the text back, and
//   fails when it no longer has that hash (the TypeScript was changed and
//   not pushed yet, which the test is there to say, unless the scenario
//   lists the change as unpushed: make/unpushed.ts).
// A text Make answers that matches no file is written out in full.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import type { JSONValue } from '@makehq/sdk';
import { Context, Data, Effect, Layer } from 'effect';

import type {
  Scenario,
  ScenarioBlueprint,
  ScenarioScheduling,
} from './compile.ts';
import { isNumber, isObject, mapStrings } from './json.ts';
import { stripSamples } from './live.ts';
import type { LiveScenario } from './live.ts';

export class FixtureInvalid extends Data.TaggedError('FixtureInvalid')<{
  readonly fixture: string;
  readonly reason: string;
}> {}

export class FixtureUnavailable extends Data.TaggedError('FixtureUnavailable')<{
  readonly fixture: string;
  readonly operation: 'read' | 'write';
  readonly cause: unknown;
}> {}

/** The fixture as committed: placeholders where the scenario's files go. */
export interface Fixture {
  readonly scenarioId: number;
  readonly version: number | null;
  readonly scheduling: ScenarioScheduling;
  /** The blueprint, samples removed, with placeholders. */
  readonly blueprint: JSONValue;
}

const PLACEHOLDER = /^file:(?<name>[\w.-]+) sha256:(?<hash>[0-9a-f]{64})$/u;

/** Only a text at least as long as a placeholder can stand for a file. */
const SHORTEST_FILE = 64;

const sha256 = (text: string): string =>
  createHash('sha256').update(text).digest('hex');

const placeholder = (name: string, hash: string): string =>
  `file:${name} sha256:${hash}`;

const placeholdersIn = (blueprint: JSONValue): Map<string, string> => {
  const found = new Map<string, string>();

  mapStrings(blueprint, (text) => {
    const groups = PLACEHOLDER.exec(text)?.groups;

    if (groups?.['hash'] !== undefined && groups['name'] !== undefined) {
      found.set(groups['hash'], placeholder(groups['name'], groups['hash']));
    }

    return text;
  });

  return found;
};

/**
 * What Make answered, in the fixture's form: samples removed, and the
 * scenario's files (as they are now, or as `previous` names them) replaced
 * by placeholders.
 */
export const toFixture = (
  scenario: Scenario,
  live: LiveScenario,
  previous?: Fixture
): Fixture => {
  const byHash =
    previous === undefined
      ? new Map<string, string>()
      : placeholdersIn(previous.blueprint);

  for (const [name, content] of Object.entries(scenario.files)) {
    const hash = sha256(content);

    byHash.set(hash, placeholder(name, hash));
  }

  return {
    blueprint: mapStrings(stripSamples(live.blueprint), (text) =>
      text.length < SHORTEST_FILE ? text : (byHash.get(sha256(text)) ?? text)
    ),
    scenarioId: scenario.id,
    scheduling: live.scheduling,
    version: live.version ?? null,
  };
};

export const fixtureText = (fixture: Fixture): string =>
  `${JSON.stringify(fixture, null, 2)}\n`;

export const parseFixture = Effect.fn('parseFixture')(function* parseFixture(
  scenario: Scenario,
  text: string
) {
  const invalid = (reason: string) =>
    new FixtureInvalid({ fixture: scenario.fixture.pathname, reason });

  const parsed: JSONValue = yield* Effect.try({
    catch: () => invalid('not JSON'),
    try: () => JSON.parse(text),
  });

  if (
    !isObject(parsed) ||
    !isObject(parsed['scheduling']) ||
    !isObject(parsed['blueprint']) ||
    !Array.isArray(parsed['blueprint']['flow'])
  ) {
    return yield* invalid(
      'expected { scenarioId, version, scheduling, blueprint: { flow } }'
    );
  }

  const { blueprint, scenarioId, scheduling, version } = parsed;

  if (scenarioId !== scenario.id) {
    return yield* invalid(
      `holds scenario ${JSON.stringify(scenarioId)}, not ${scenario.id}`
    );
  }

  return {
    blueprint,
    scenarioId: scenario.id,
    // SAFETY: the scheduling object Make answered, as toFixture wrote it.
    scheduling: scheduling as ScenarioScheduling,
    version: isNumber(version) ? version : null,
  } satisfies Fixture;
});

/** The fixture with the scenario's files put back, as Make answered it. */
export const resolveFixture = Effect.fn('resolveFixture')(
  function* resolveFixture(scenario: Scenario, fixture: Fixture) {
    const problems: string[] = [];

    const blueprint = mapStrings(fixture.blueprint, (text) => {
      const groups = PLACEHOLDER.exec(text)?.groups;

      if (groups === undefined) {
        return text;
      }

      const { hash = '', name = '' } = groups;
      const content = scenario.files[name];

      if (content === undefined) {
        problems.push(
          `it refers to ${name}, which the scenario does not declare`
        );
      } else if (sha256(content) !== hash) {
        problems.push(
          `${name} differs from what Make last answered (sha256 ${hash.slice(0, 12)}…): push the change, or revert it`
        );
      }

      return content ?? text;
    });

    if (problems.length > 0) {
      return yield* new FixtureInvalid({
        fixture: scenario.fixture.pathname,
        reason: problems.join('; '),
      });
    }

    return {
      // SAFETY: a blueprint Make answered, its placeholders swapped for texts.
      blueprint: blueprint as ScenarioBlueprint,
      scheduling: fixture.scheduling,
      version: fixture.version ?? undefined,
    } satisfies LiveScenario;
  }
);

export interface FixturesService {
  readonly read: (
    scenario: Scenario
  ) => Effect.Effect<Fixture, FixtureInvalid | FixtureUnavailable>;
  readonly write: (
    scenario: Scenario,
    fixture: Fixture
  ) => Effect.Effect<void, FixtureUnavailable>;
}

/** Where fixtures are read and written: the scenario's folder, or memory in the tests. */
export class Fixtures extends Context.Service<Fixtures, FixturesService>()(
  'lpst-automation/make/fixture/Fixtures'
) {}

export const FixturesLive = Layer.succeed(
  Fixtures,
  Fixtures.of({
    read: (scenario) => {
      const path = fileURLToPath(scenario.fixture);

      return Effect.tryPromise({
        catch: (cause) =>
          new FixtureUnavailable({ cause, fixture: path, operation: 'read' }),
        try: () => readFile(path, 'utf-8'),
      }).pipe(Effect.flatMap((text) => parseFixture(scenario, text)));
    },
    write: (scenario, fixture) => {
      const path = fileURLToPath(scenario.fixture);

      return Effect.tryPromise({
        catch: (cause) =>
          new FixtureUnavailable({ cause, fixture: path, operation: 'write' }),
        try: () => writeFile(path, fixtureText(fixture)),
      });
    },
  })
);
