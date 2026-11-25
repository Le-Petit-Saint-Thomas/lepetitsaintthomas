// The TypeScript compiles to exactly the blueprint Make last answered
// (live.fixture.json, written by make:pull --write-fixture or make:push),
// but for the changes listed in unpushed.ts. When it fails, the TypeScript
// and Make disagree: either the TypeScript was changed and the change is
// neither pushed nor listed, or Make was edited and the change has not been
// brought here.
import { readFileSync } from 'node:fs';

import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';

import { push } from '../../commands.ts';
import { compile } from '../../compile.ts';
import type { ScenarioBlueprint } from '../../compile.ts';
import { formatChanges } from '../../diff.ts';
import { parseFixture, resolveFixture } from '../../fixture.ts';
import { fixturesStub, makeStub } from '../../test-support.ts';
import { applyUnpushed } from '../../unpushed.ts';
import { giftCards } from './scenario.ts';
import { unpushed } from './unpushed.ts';

const fixture = await Effect.runPromise(
  parseFixture(giftCards, readFileSync(giftCards.fixture, 'utf-8'))
);

const compiled = compile(giftCards);

const moduleOf = (blueprint: ScenarioBlueprint, id: number) =>
  blueprint.flow.find((node) => node.id === id);

it('compiles to the blueprint Make last answered, but for the unpushed changes', async () => {
  const { blueprint, problems } = applyUnpushed(
    fixture.blueprint,
    compiled,
    unpushed
  );

  expect(problems).toStrictEqual([]);

  const expected = await Effect.runPromise(
    resolveFixture(giftCards, { ...fixture, blueprint })
  );

  expect(compiled).toStrictEqual(expected.blueprint);
  expect(giftCards.scheduling).toStrictEqual(expected.scheduling);
});

it('lists as unpushed nothing the fixture already holds', () => {
  const pushed = applyUnpushed(compiled, compiled, unpushed);

  expect(pushed.problems).toHaveLength(unpushed.length);
});

it('would make make:push write the unpushed changes and nothing else', async () => {
  // Make as the fixture has it: the emails it holds left as references.
  const make = makeStub({
    // SAFETY: the blueprint Make answered, as the fixture recorded it.
    blueprint: fixture.blueprint as ScenarioBlueprint,
    scheduling: fixture.scheduling,
    version: fixture.version ?? undefined,
  });

  const fixtures = fixturesStub(fixture);

  const result = await Effect.runPromise(
    push(giftCards, { apply: false, force: false }).pipe(
      Effect.provide(Layer.mergeAll(make.layer, fixtures.layer))
    )
  );

  expect(result.kind).toBe('dry-run');

  const changes = result.kind === 'dry-run' ? result : undefined;

  expect(changes?.drift).toStrictEqual([]);
  expect(
    changes?.changes.map(({ kind, path }) => `${kind} ${path}`)
  ).toStrictEqual([
    'changed blueprint.flow[#8 google-email:sendAnEmail].mapper.content',
    'added blueprint.flow[#17 util:SetVariable2]',
    'added blueprint.flow[#18 util:SetVariable2]',
    'added blueprint.flow[#19 google-email:sendAnEmail]',
    'changed blueprint.flow (order)',
  ]);
  expect(formatChanges(changes?.changes ?? [])).toContain(
    '"6 → 12 → 16 → 11 → 9 → 14 → 7 → 10 → 8" → "6 → 12 → 16 → 11 → 9 → 14 → 7 → 10 → 8 → 17 → 18 → 19"'
  );
  expect(make.state.updates).toHaveLength(0);
});

it('keeps the emails as references in the fixture, not copies', () => {
  const text = JSON.stringify(fixture.blueprint);

  expect(text).toMatch(/"content":"file:[\w.-]+ sha256:[0-9a-f]{64}"/u);
  expect(text).not.toMatch(/<!doctype html/iu);
});

describe('the emails', () => {
  const buyer = moduleOf(compiled, 8);
  const restaurant = moduleOf(compiled, 19);

  it('are the lpst-emails templates, every expression left for Make', () => {
    for (const node of [buyer, restaurant]) {
      const content = String(node?.mapper?.['content']);

      expect(content).toMatch(/^<!DOCTYPE html/u);
      expect(content).not.toMatch(
        /\{\{[^}]*&(?:quot|amp|lt|gt|#x?[\da-f]+);/iu
      );
      expect(content).toContain('{{16.data.giftId}}');
    }

    expect(String(buyer?.mapper?.['content'])).toContain(
      '{{12.data.firstName}}'
    );
    expect(String(restaurant?.mapper?.['content'])).toContain('{{9.txn_id}}');
  });

  it('read only modules that run before them', () => {
    const order = compiled.flow.map((node) => node.id);

    for (const node of [buyer, restaurant]) {
      const used = [
        ...JSON.stringify(node?.mapper).matchAll(/\{\{(?<id>\d+)\./gu),
      ].map((match) => Number(match.groups?.['id']));

      for (const id of used) {
        expect(order.indexOf(id)).toBeLessThan(order.indexOf(node?.id ?? 0));
      }
    }
  });

  it('send the restaurant the buyer’s card, from the same address', () => {
    expect(restaurant?.mapper).toMatchObject({
      attachments: buyer?.mapper?.['attachments'],
      from: buyer?.mapper?.['from'],
      subject: 'Nouveau bon cadeau {{16.data.giftId}} — {{9.item_name1}}',
      to: ['admin@lepetitsaintthomas.com'],
    });
    expect(restaurant?.parameters).toStrictEqual(buyer?.parameters);
    expect(buyer?.mapper?.['subject']).toBe(
      'Bon cadeau - Le Petit Saint Thomas'
    );
  });
});

const ascending = (a: number, b: number) => a - b;

it('has editor metadata for each module of the flow, and only for those', () => {
  const ids = giftCards.flow.map((module) => module.id);

  expect(
    Object.keys(giftCards.editor).map(Number).toSorted(ascending)
  ).toStrictEqual(ids.toSorted(ascending));
  expect(new Set(ids).size).toBe(ids.length);
});
