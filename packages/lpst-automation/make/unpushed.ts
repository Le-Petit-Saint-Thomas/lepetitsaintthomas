// Changes made in the TypeScript that Make does not have yet. The round-trip
// test applies them to the fixture (what Make last answered) before
// comparing it with the compiled blueprint, so that every difference but
// these still fails it; `make:push` shows these and nothing else.
//
// Each change says what the fixture holds before it, and the test fails
// when that no longer is so: once `make:push --apply` wrote the change and
// refreshed the fixture, the change is removed from the scenario's list.
import type { JSONValue } from '@makehq/sdk';

import type { ScenarioBlueprint } from './compile.ts';
import { isNumber, isObject } from './json.ts';
import type { JSONObject } from './json.ts';

export type UnpushedChange =
  | {
      /** One of a module's fields takes the compiled value. */
      readonly kind: 'field';
      readonly module: number;
      /** Where, from the module: `['mapper', 'content']`. */
      readonly path: readonly string[];
      /** What the fixture holds there, in the fixture's form. */
      readonly live: JSONValue;
    }
  | {
      /** A module Make does not have, inserted where the compiled flow has it. */
      readonly kind: 'module';
      readonly module: number;
    }
  | {
      /** Existing modules reordered to match the compiled flow's order. */
      readonly kind: 'order';
      /** Module ids in the order the fixture currently holds. */
      readonly live: readonly number[];
    };

const canonicalJson = (value: JSONValue | undefined): string => {
  if (value === undefined) {
    return 'undefined';
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }

  if (isObject(value)) {
    const entries = Object.keys(value)
      .toSorted()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);

    return `{${entries.join(',')}}`;
  }

  return JSON.stringify(value);
};

const at = (
  value: JSONValue,
  path: readonly string[]
): JSONValue | undefined => {
  let node: JSONValue | undefined = value;

  for (const key of path) {
    node = node !== undefined && isObject(node) ? node[key] : undefined;
  }

  return node;
};

const setAt = (
  value: JSONObject,
  path: readonly string[],
  replacement: JSONValue
): JSONObject => {
  const [key, ...rest] = path;

  if (key === undefined) {
    return value;
  }

  const inner = value[key];

  return {
    ...value,
    [key]:
      rest.length > 0 && inner !== undefined && isObject(inner)
        ? setAt(inner, rest, replacement)
        : replacement,
  };
};

const idOf = (node: JSONValue): number | undefined => {
  const id = isObject(node) ? node['id'] : undefined;

  return id !== undefined && isNumber(id) ? id : undefined;
};

/** The fixture's blueprint with the changes applied, and what kept one from applying. */
export interface AppliedChanges {
  readonly blueprint: JSONValue;
  readonly problems: readonly string[];
}

const flowOf = (blueprint: JSONValue): readonly JSONValue[] | undefined => {
  const flow = isObject(blueprint) ? blueprint['flow'] : undefined;

  return flow !== undefined && Array.isArray(flow) ? flow : undefined;
};

const REMOVE = 'if it was pushed, remove it from the unpushed changes';

/**
 * The fixture's blueprint (in the fixture's form) with the changes applied,
 * each new value taken from the compiled blueprint.
 */
export const applyUnpushed = (
  fixture: JSONValue,
  compiled: ScenarioBlueprint,
  changes: readonly UnpushedChange[]
): AppliedChanges => {
  const source = flowOf(compiled) ?? [];
  const live = flowOf(fixture);

  if (live === undefined || !isObject(fixture)) {
    return { blueprint: fixture, problems: ['the fixture has no flow'] };
  }

  const order = source.map(idOf);
  const problems: string[] = [];
  let flow = live;

  for (const change of changes) {
    if (change.kind === 'order') {
      const currentOrder = flow.map(idOf);

      if (JSON.stringify(currentOrder) === JSON.stringify(change.live)) {
        const byId = new Map(flow.map((item) => [idOf(item), item]));

        flow = order
          .map((id) => byId.get(id))
          .filter((item): item is JSONValue => item !== undefined);
      } else {
        problems.push(
          `flow order no longer matches what the change expects: ${REMOVE}`
        );
      }

      continue;
    }

    const wanted = source.find((node) => idOf(node) === change.module);
    const index = flow.findIndex((node) => idOf(node) === change.module);
    const node = flow[index];

    if (wanted === undefined) {
      problems.push(`#${change.module} is not in the compiled flow`);
    } else if (change.kind === 'module') {
      const previous = order[order.indexOf(change.module) - 1];
      const after = flow.findIndex((item) => idOf(item) === previous);

      if (node !== undefined) {
        problems.push(`#${change.module} is in Make already: ${REMOVE}`);
      } else if (after === -1) {
        problems.push(
          `#${change.module} follows #${String(previous)}, which Make lacks`
        );
      } else {
        flow = flow.toSpliced(after + 1, 0, wanted);
      }
    } else if (node === undefined || !isObject(node)) {
      problems.push(`#${change.module} is not in Make`);
    } else if (
      canonicalJson(at(node, change.path)) === canonicalJson(change.live)
    ) {
      flow = flow.with(
        index,
        setAt(node, change.path, at(wanted, change.path) ?? null)
      );
    } else {
      problems.push(
        `#${change.module}.${change.path.join('.')} no longer holds what the change expects: ${REMOVE}`
      );
    }
  }

  return { blueprint: { ...fixture, flow: [...flow] }, problems };
};
