// The TypeScript compiles to exactly the blueprint Make last answered
// (live.fixture.json, written by make:pull --write-fixture or make:push).
// When it fails, the TypeScript and Make disagree: either the TypeScript
// was changed and not pushed yet, or Make was edited and the change has
// not been brought here.
import { readFileSync } from 'node:fs';

import { Effect } from 'effect';
import { expect, it } from 'vitest';

import { compile } from '../../compile.ts';
import { parseFixture, resolveFixture } from '../../fixture.ts';
import { giftCards } from './scenario.ts';

const fixture = parseFixture(
  giftCards,
  readFileSync(giftCards.fixture, 'utf-8')
);

it('compiles to the blueprint and scheduling Make last answered', async () => {
  const live = await Effect.runPromise(
    fixture.pipe(Effect.flatMap((parsed) => resolveFixture(giftCards, parsed)))
  );

  expect(compile(giftCards)).toStrictEqual(live.blueprint);
  expect(giftCards.scheduling).toStrictEqual(live.scheduling);
});

it('keeps the email as a reference to email.html, not a copy', async () => {
  const { blueprint } = await Effect.runPromise(fixture);
  const text = JSON.stringify(blueprint);

  expect(text).toMatch(/"content":"file:email\.html sha256:[0-9a-f]{64}"/u);
  expect(text).not.toContain('<!doctype html>');
});

const ascending = (a: number, b: number) => a - b;

it('has editor metadata for each module of the flow, and only for those', () => {
  const ids = giftCards.flow.map((module) => module.id);

  expect(
    Object.keys(giftCards.editor).map(Number).toSorted(ascending)
  ).toStrictEqual(ids.toSorted(ascending));
  expect(new Set(ids).size).toBe(ids.length);
});
