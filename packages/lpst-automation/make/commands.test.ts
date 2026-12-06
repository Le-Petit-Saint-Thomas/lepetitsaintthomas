// make:check, make:pull and make:push against a stand-in for Make.
import type { JSONValue } from '@makehq/sdk';
import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';

import type { MakeClient } from './client.ts';
import {
  check,
  LiveDiffersFromSource,
  LiveEditedSinceFixture,
  pull,
  push,
} from './commands.ts';
import { compile } from './compile.ts';
import type { Scenario, ScenarioBlueprint } from './compile.ts';
import { toFixture } from './fixture.ts';
import type { Fixture, Fixtures } from './fixture.ts';
import { isObject } from './json.ts';
import type { LiveScenario } from './live.ts';
import { giftCards } from './scenarios/gift-cards/scenario.ts';
import { fixturesStub, makeStub } from './test-support.ts';

const compiled = compile(giftCards);

const liveOf = (blueprint: ScenarioBlueprint, version = 32): LiveScenario => ({
  blueprint,
  scheduling: giftCards.scheduling,
  version,
});

/** The blueprint with one module's mapper changed. */
const editMapper = (
  blueprint: ScenarioBlueprint,
  id: number,
  changes: Record<string, JSONValue>
): ScenarioBlueprint => ({
  ...blueprint,
  flow: blueprint.flow.map((node) =>
    node.id === id ? { ...node, mapper: { ...node.mapper, ...changes } } : node
  ),
});

/** As someone editing in Make's editor would leave it. */
const editedInMake = editMapper(compiled, 12, {
  url: 'https://example.test/decode-name',
});

/** As Make answers after a run: the editor keeps the run's bundles. */
const withSamples = (blueprint: ScenarioBlueprint): ScenarioBlueprint => ({
  ...blueprint,
  flow: blueprint.flow.map((node) => {
    const designer = node.metadata?.['designer'];

    return {
      ...node,
      metadata: {
        ...node.metadata,
        designer: isObject(designer)
          ? { ...designer, samples: { [node.id]: [{ synthetic: true }] } }
          : { samples: { [node.id]: [{ synthetic: true }] } },
      },
    };
  }),
});

const run = <A, E>(
  program: Effect.Effect<A, E, Fixtures | MakeClient>,
  live: LiveScenario,
  fixture?: Fixture
) => {
  const make = makeStub(live);
  const fixtures = fixturesStub(fixture);
  const layer = Layer.mergeAll(make.layer, fixtures.layer);

  return {
    fails: () => Effect.runPromise(Effect.flip(Effect.provide(program, layer))),
    fixtures: fixtures.state,
    make: make.state,
    succeeds: () => Effect.runPromise(Effect.provide(program, layer)),
  };
};

describe('check', () => {
  it('passes when Make matches the TypeScript', async () => {
    const session = run(check(giftCards), liveOf(compiled));

    await expect(session.succeeds()).resolves.toBeUndefined();
    expect(session.make.reads).toStrictEqual([giftCards.id]);
  });

  it('ignores the editor samples Make keeps', async () => {
    const session = run(check(giftCards), liveOf(withSamples(compiled)));

    await expect(session.succeeds()).resolves.toBeUndefined();
  });

  it('fails with the differences when Make was edited', async () => {
    const error = await run(check(giftCards), liveOf(editedInMake)).fails();

    expect(error).toBeInstanceOf(LiveDiffersFromSource);
    expect(error).toMatchObject({
      changes: [
        {
          after: 'https://api.lepetitsaintthomas.com/make/decode-name',
          before: 'https://example.test/decode-name',
          kind: 'changed',
          path: 'blueprint.flow[#12 http:MakeRequest].mapper.url',
        },
      ],
    });
  });

  it('fails when the scheduling differs', async () => {
    const error = await run(check(giftCards), {
      ...liveOf(compiled),
      scheduling: { maximum_runs_per_minute: 5, type: 'immediately' },
    }).fails();

    expect(error).toMatchObject({
      changes: [{ path: 'scheduling.maximum_runs_per_minute' }],
    });
  });
});

describe('pull', () => {
  it('reports the differences and writes nothing by default', async () => {
    const session = run(
      pull(giftCards, { writeFixture: false }),
      liveOf(editedInMake)
    );

    const result = await session.succeeds();

    expect(result.changes).toHaveLength(1);
    expect(result.fixtureWritten).toBe(false);
    expect(session.fixtures.writes).toBe(0);
  });

  it('records what Make answered, samples removed, with --write-fixture', async () => {
    const session = run(
      pull(giftCards, { writeFixture: true }),
      liveOf(withSamples(compiled), 40)
    );

    await session.succeeds();

    expect(session.fixtures.fixture).toStrictEqual(
      toFixture(giftCards, liveOf(withSamples(compiled), 40))
    );
    expect(JSON.stringify(session.fixtures.fixture)).not.toContain('samples');
    expect(session.fixtures.fixture?.version).toBe(40);
  });
});

/** The fixture as make:pull --write-fixture left it when Make held `blueprint`. */
const lastPulled = (blueprint: ScenarioBlueprint) =>
  toFixture(giftCards, liveOf(blueprint));

describe('push', () => {
  it('does nothing when Make matches the TypeScript', async () => {
    const session = run(
      push(giftCards, { apply: true, force: false }),
      liveOf(compiled),
      lastPulled(compiled)
    );

    await expect(session.succeeds()).resolves.toStrictEqual({
      kind: 'up-to-date',
    });
    expect(session.make.updates).toHaveLength(0);
  });

  it('only reports what it would write without --apply', async () => {
    const session = run(
      push(giftCards, { apply: false, force: false }),
      liveOf(editedInMake),
      lastPulled(editedInMake)
    );

    await expect(session.succeeds()).resolves.toMatchObject({
      changes: [{ path: 'blueprint.flow[#12 http:MakeRequest].mapper.url' }],
      drift: [],
      kind: 'dry-run',
    });
    expect(session.make.updates).toHaveLength(0);
    expect(session.fixtures.writes).toBe(0);
  });

  it('writes the compiled blueprint and scheduling with --apply, then refreshes the fixture', async () => {
    const session = run(
      push(giftCards, { apply: true, force: false }),
      liveOf(editedInMake),
      lastPulled(editedInMake)
    );

    await expect(session.succeeds()).resolves.toMatchObject({
      kind: 'applied',
      version: 33,
    });
    expect(session.make.updates).toStrictEqual([
      {
        blueprint: compiled,
        scenarioId: giftCards.id,
        scheduling: giftCards.scheduling,
      },
    ]);
    expect(session.fixtures.fixture).toStrictEqual(
      toFixture(giftCards, liveOf(compiled, 33))
    );
  });

  it('refuses with --apply when Make was edited since the fixture', async () => {
    const session = run(
      push(giftCards, { apply: true, force: false }),
      liveOf(editedInMake),
      lastPulled(compiled)
    );

    const error = await session.fails();

    expect(error).toBeInstanceOf(LiveEditedSinceFixture);
    expect(error).toMatchObject({
      changes: [
        {
          after: 'https://example.test/decode-name',
          before: 'https://api.lepetitsaintthomas.com/make/decode-name',
          path: 'blueprint.flow[#12 http:MakeRequest].mapper.url',
        },
      ],
    });
    expect(session.make.updates).toHaveLength(0);
    expect(session.fixtures.writes).toBe(0);
  });

  it('says so in a dry run when Make was edited since the fixture', async () => {
    const session = run(
      push(giftCards, { apply: false, force: false }),
      liveOf(editedInMake),
      lastPulled(compiled)
    );

    await expect(session.succeeds()).resolves.toMatchObject({
      drift: [{ path: 'blueprint.flow[#12 http:MakeRequest].mapper.url' }],
      kind: 'dry-run',
    });
  });

  it('overwrites the edits made in Make with --force', async () => {
    const session = run(
      push(giftCards, { apply: true, force: true }),
      liveOf(editedInMake),
      lastPulled(compiled)
    );

    await expect(session.succeeds()).resolves.toMatchObject({
      kind: 'applied',
    });
    expect(session.make.updates).toHaveLength(1);
  });

  it('sees no edit in Make when only the email changed here', async () => {
    const html = '<p>Synthetic email</p>'.repeat(4);

    const changed: Scenario = {
      ...giftCards,
      files: { 'gift-card.html': html },
      flow: giftCards.flow.map((module) =>
        module.id === 8
          ? { ...module, mapper: { ...module.mapper, content: html } }
          : module
      ),
    };

    const session = run(
      push(changed, { apply: true, force: false }),
      liveOf(compiled),
      lastPulled(compiled)
    );

    await expect(session.succeeds()).resolves.toMatchObject({
      changes: [
        { path: 'blueprint.flow[#8 google-email:sendAnEmail].mapper.content' },
      ],
      kind: 'applied',
    });
    expect(JSON.stringify(session.fixtures.fixture)).not.toContain(
      'Synthetic email'
    );
  });
});
