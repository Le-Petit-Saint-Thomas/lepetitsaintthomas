import { Effect } from 'effect';
import { describe, expect, it } from 'vitest';

import { compile } from './compile.ts';
import {
  FixtureInvalid,
  fixturePath,
  parseFixture,
  resolveFixture,
  toFixture,
} from './fixture.ts';
import { giftCards } from './scenarios/gift-cards/scenario.ts';

const compiled = compile(giftCards);

describe('parseFixture', () => {
  it('rejects a blueprint missing name or metadata', async () => {
    const broken = JSON.stringify({
      blueprint: { flow: [] },
      scenarioId: giftCards.id,
      scheduling: giftCards.scheduling,
      version: 1,
    });

    const error = await Effect.runPromise(
      Effect.flip(parseFixture(giftCards, broken))
    );

    expect(error).toBeInstanceOf(FixtureInvalid);
  });

  it('rejects a non-numeric version value', async () => {
    const broken = JSON.stringify({
      blueprint: compiled,
      scenarioId: giftCards.id,
      scheduling: giftCards.scheduling,
      version: '35',
    });

    const error = await Effect.runPromise(
      Effect.flip(parseFixture(giftCards, broken))
    );

    expect(error).toBeInstanceOf(FixtureInvalid);
    expect(error.reason).toContain('version');
  });
});

describe('resolveFixture', () => {
  it('rejects prototype property names in file placeholders instead of crashing', async () => {
    const base = toFixture(giftCards, {
      blueprint: compiled,
      scheduling: giftCards.scheduling,
      version: 1,
    });

    const poisoned = {
      ...base,
      blueprint: {
        ...compiled,
        flow: [
          {
            id: 8,
            mapper: {
              content: `file:toString sha256:${'0'.repeat(64)}`,
            },
            module: 'google-email:sendAnEmail',
            version: 4,
          },
        ],
      },
    };

    const error = await Effect.runPromise(
      Effect.flip(resolveFixture(giftCards, poisoned))
    );

    expect(error).toBeInstanceOf(FixtureInvalid);
    expect(error.reason).toContain('toString');
  });
});

describe('fixturePath', () => {
  it('decodes file URLs containing spaces', () => {
    expect(
      fixturePath(new URL('file:///tmp/my%20folder/live.fixture.json'))
    ).toBe('/tmp/my folder/live.fixture.json');
  });
});
