// Stand-ins for Make and for the fixtures on disk: the tests never reach
// the network, and never write a committed file.
import { Effect, Layer } from 'effect';

import { MakeClient } from './client.ts';
import type { ScenarioBlueprint, ScenarioScheduling } from './compile.ts';
import { Fixtures } from './fixture.ts';
import type { Fixture } from './fixture.ts';
import type { LiveScenario } from './live.ts';

export interface MakeStub {
  /** What Make answers; an update replaces it and adds one to the version. */
  live: LiveScenario;
  readonly reads: number[];
  readonly updates: {
    readonly blueprint: ScenarioBlueprint;
    readonly scenarioId: number;
    readonly scheduling: ScenarioScheduling;
  }[];
}

export const makeStub = (live: LiveScenario) => {
  const state: MakeStub = { live, reads: [], updates: [] };

  const layer = Layer.succeed(
    MakeClient,
    MakeClient.of({
      read: (scenarioId) =>
        Effect.sync(() => {
          state.reads.push(scenarioId);

          return state.live;
        }),
      update: (scenarioId, { blueprint, scheduling }) =>
        Effect.sync(() => {
          state.updates.push({ blueprint, scenarioId, scheduling });
          state.live = {
            blueprint,
            scheduling,
            version: (state.live.version ?? 0) + 1,
          };
        }),
    })
  );

  return { layer, state };
};

export interface FixturesStub {
  /** The committed fixture, as a write leaves it. */
  fixture: Fixture | undefined;
  writes: number;
}

export const fixturesStub = (initial?: Fixture) => {
  const state: FixturesStub = { fixture: initial, writes: 0 };

  const layer = Layer.succeed(
    Fixtures,
    Fixtures.of({
      read: () =>
        state.fixture === undefined
          ? Effect.die(new Error('the test gave no fixture'))
          : Effect.succeed(state.fixture),
      write: (_scenario, fixture) =>
        Effect.sync(() => {
          state.fixture = fixture;
          state.writes += 1;
        }),
    })
  );

  return { layer, state };
};
