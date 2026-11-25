import type { BlueprintNode } from '@makehq/sdk';
import { describe, expect, it } from 'vitest';

import { compile } from './compile.ts';
import type { ScenarioBlueprint } from './compile.ts';
import { fixtureText, toFixture } from './fixture.ts';
import { stripSamples } from './live.ts';
import { giftCards } from './scenarios/gift-cards/scenario.ts';

// What Make keeps of a run in the editor: synthetic here, a customer's
// payment in Make.
const SAMPLES = {
  6: [{ gross: '50.00', payer: { firstName: 'Synthetic', lastName: 'Buyer' } }],
};

const withSamples = (node: BlueprintNode): BlueprintNode => ({
  ...node,
  metadata: {
    ...node.metadata,
    designer: { x: 1, y: 2, samples: SAMPLES },
  },
});

const blueprint = compile(giftCards);

const sampled: ScenarioBlueprint = {
  ...blueprint,
  flow: [
    ...blueprint.flow.map(withSamples),
    {
      id: 99,
      module: 'builtin:BasicRouter',
      routes: [
        {
          flow: [
            withSamples({ id: 100, module: 'util:SetVariable2', version: 1 }),
          ],
        },
      ],
      version: 1,
      onerror: [withSamples({ id: 101, module: 'builtin:Ignore', version: 1 })],
    },
  ],
};

describe('stripSamples', () => {
  it('removes the editor samples of every module, routes and error handlers included', () => {
    const text = JSON.stringify(stripSamples(sampled));

    expect(text).not.toContain('samples');
    expect(text).not.toContain('Synthetic');
  });

  it('keeps everything else, the designer positions included', () => {
    const stripped = stripSamples(sampled);

    expect(stripped.flow[0]?.metadata?.['designer']).toStrictEqual({
      x: 1,
      y: 2,
    });
    expect(stripped.name).toBe(blueprint.name);
    expect(stripped.flow).toHaveLength(sampled.flow.length);
  });

  it('leaves its argument as it was', () => {
    stripSamples(sampled);

    expect(JSON.stringify(sampled)).toContain('Synthetic');
  });

  it('keeps a key named samples anywhere but under designer', () => {
    const mapper = { samples: 'kept' };

    const stripped = stripSamples({
      ...blueprint,
      flow: [{ id: 1, mapper, module: 'util:SetVariable2', version: 1 }],
    });

    expect(stripped.flow[0]?.mapper).toStrictEqual(mapper);
  });
});

describe('the fixture', () => {
  it('is written without samples', () => {
    const text = fixtureText(
      toFixture(giftCards, {
        blueprint: sampled,
        scheduling: giftCards.scheduling,
        version: 3,
      })
    );

    expect(text).not.toContain('samples');
    expect(text).not.toContain('Synthetic');
  });
});
