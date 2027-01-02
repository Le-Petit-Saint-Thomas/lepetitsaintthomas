import { describe, expect, it } from 'vitest';

import type { ScenarioBlueprint } from './compile.ts';
import { applyUnpushed } from './unpushed.ts';

const baseBlueprint = (flow: ScenarioBlueprint['flow']): ScenarioBlueprint => ({
  flow,
  metadata: {},
  name: 'Synthetic scenario',
});

describe('applyUnpushed', () => {
  it('deletes a removed optional field instead of replacing it with null', () => {
    const fixture = baseBlueprint([
      {
        id: 16,
        mapper: { timeout: '40', url: 'https://example.test' },
        module: 'http:MakeRequest',
        version: 4,
      },
    ]);

    const compiled = baseBlueprint([
      {
        id: 16,
        mapper: { url: 'https://example.test' },
        module: 'http:MakeRequest',
        version: 4,
      },
    ]);

    const result = applyUnpushed(fixture, compiled, [
      { kind: 'field', live: '40', module: 16, path: ['mapper', 'timeout'] },
    ]);

    expect(result.problems).toStrictEqual([]);
    expect(result.blueprint).toStrictEqual(compiled);
  });

  it('creates missing intermediate objects when applying a nested new field', () => {
    const fixture = baseBlueprint([
      {
        id: 12,
        mapper: { url: 'https://example.test' },
        module: 'http:MakeRequest',
        version: 4,
      },
    ]);

    const compiled = baseBlueprint([
      {
        id: 12,
        mapper: {
          options: { retry: true },
          url: 'https://example.test',
        },
        module: 'http:MakeRequest',
        version: 4,
      },
    ]);

    const result = applyUnpushed(fixture, compiled, [
      {
        kind: 'field',
        live: undefined,
        module: 12,
        path: ['mapper', 'options', 'retry'],
      },
    ]);

    expect(result.problems).toStrictEqual([]);
    expect(result.blueprint).toStrictEqual(compiled);
  });

  it('inserts a new module at the start of the flow', () => {
    const first = {
      id: 1,
      mapper: {},
      module: 'util:SetVariable2',
      version: 1,
    };
    const second = { id: 2, mapper: {}, module: 'json:ParseJSON', version: 1 };

    const fixture = baseBlueprint([second]);
    const compiled = baseBlueprint([first, second]);

    const result = applyUnpushed(fixture, compiled, [
      { kind: 'module', module: 1 },
    ]);

    expect(result.problems).toStrictEqual([]);
    expect(result.blueprint).toStrictEqual(compiled);
  });

  it('preserves extra modules in Make when reordering instead of silently dropping them', () => {
    const first = {
      id: 1,
      mapper: {},
      module: 'util:SetVariable2',
      version: 1,
    };
    const second = { id: 2, mapper: {}, module: 'json:ParseJSON', version: 1 };
    const extra = { id: 3, mapper: {}, module: 'builtin:Ignore', version: 1 };

    const fixture = baseBlueprint([second, first, extra]);
    const compiled = baseBlueprint([first, second]);

    const result = applyUnpushed(fixture, compiled, [
      { kind: 'order', live: [2, 1, 3] },
    ]);

    expect(result.problems).toStrictEqual([]);
    expect(result.blueprint).toStrictEqual(
      baseBlueprint([first, second, extra])
    );
  });

  it('reports an empty field path and ignores prototype properties safely', () => {
    const fixture = baseBlueprint([
      { id: 1, mapper: {}, module: 'util:SetVariable2', version: 1 },
    ]);

    const emptyPath = applyUnpushed(fixture, fixture, [
      { kind: 'field', live: null, module: 1, path: [] },
    ]);

    expect(emptyPath.problems).toStrictEqual([
      '#1 field change has an empty path',
    ]);

    const protoPath = applyUnpushed(fixture, fixture, [
      { kind: 'field', live: 'expected', module: 1, path: ['toString'] },
    ]);

    expect(protoPath.problems).toHaveLength(1);
  });
});
