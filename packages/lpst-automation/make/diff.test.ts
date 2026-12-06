import { describe, expect, it } from 'vitest';

import { diff, formatChanges } from './diff.ts';

const flow = [
  { id: 6, module: 'paypal:HookNewNotification', version: 1 },
  { id: 12, module: 'http:MakeRequest', version: 4 },
];

describe('diff', () => {
  it('finds nothing between equal trees, whatever their key order', () => {
    expect(
      diff({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })
    ).toStrictEqual([]);
  });

  it('names modules by id and kind, and matches them by id', () => {
    const after = [flow[1], { ...flow[0], version: 2 }];

    expect(diff({ flow }, { flow: after })).toStrictEqual([
      {
        after: 2,
        before: 1,
        kind: 'changed',
        path: 'flow[#6 paypal:HookNewNotification].version',
      },
      {
        after: '12 → 6',
        before: '6 → 12',
        kind: 'changed',
        path: 'flow (order)',
      },
    ]);
  });

  it('reports modules added and removed', () => {
    const added = {
      id: 7,
      module: 'google-docs:createADocumentFromTemplate',
      version: 1,
    };

    expect(diff({ flow }, { flow: [flow[0], added] })).toStrictEqual([
      { before: flow[1], kind: 'removed', path: 'flow[#12 http:MakeRequest]' },
      {
        after: added,
        kind: 'added',
        path: 'flow[#7 google-docs:createADocumentFromTemplate]',
      },
      {
        after: '6 → 7',
        before: '6 → 12',
        kind: 'changed',
        path: 'flow (order)',
      },
    ]);
  });

  it('compares other lists item by item', () => {
    expect(diff({ to: ['a'] }, { to: ['a', 'b'] })).toStrictEqual([
      { after: 'b', kind: 'added', path: 'to[1]' },
    ]);
  });
});

describe('formatChanges', () => {
  it('summarises long texts and shows where they first differ', () => {
    const before = `<html>${'x'.repeat(500)}</html>`;
    const after = `<html>${'x'.repeat(300)}y${'x'.repeat(199)}</html>`;
    const text = formatChanges(diff({ content: before }, { content: after }));

    expect(text).toMatch(/^~ content: /u);
    expect(text).toContain('513 characters');
    expect(text).toContain('first difference at character 306');
    expect(text.length).toBeLessThan(600);
  });

  it('marks additions and removals', () => {
    expect(formatChanges(diff({ a: 1 }, { b: 'two' }))).toBe(
      '- a: 1\n+ b: "two"'
    );
  });
});
