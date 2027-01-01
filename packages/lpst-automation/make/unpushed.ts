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
import { diff } from './diff.ts';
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

const at = (
  value: JSONValue,
  path: readonly string[]
): JSONValue | undefined => {
  let node: JSONValue | undefined = value;

  for (const key of path) {
    node =
      node !== undefined && isObject(node) && Object.hasOwn(node, key)
        ? node[key]
        : undefined;
  }

  return node;
};

const withoutKey = (value: JSONObject, key: string): JSONObject => {
  const result: Record<string, JSONValue> = {};

  for (const [entryKey, entryValue] of Object.entries(value)) {
    if (entryKey !== key) {
      result[entryKey] = entryValue;
    }
  }

  return result;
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

  if (rest.length === 0) {
    if (replacement === undefined) {
      return withoutKey(value, key);
    }

    return { ...value, [key]: replacement };
  }

  const inner = Object.hasOwn(value, key) ? value[key] : undefined;

  return {
    ...value,
    [key]: setAt(
      inner !== undefined && isObject(inner) ? inner : {},
      rest,
      replacement
    ),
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

      if (
        currentOrder.length === change.live.length &&
        currentOrder.every((id, index) => id === change.live[index])
      ) {
        const byId = new Map(flow.map((item) => [idOf(item), item]));
        const inOrder = new Set(order);

        const reordered = order
          .map((id) => byId.get(id))
          .filter((item): item is JSONValue => item !== undefined);

        const extras = flow.filter((item) => !inOrder.has(idOf(item)));

        flow = [...reordered, ...extras];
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
      const position = order.indexOf(change.module);

      if (node !== undefined) {
        problems.push(`#${change.module} is in Make already: ${REMOVE}`);
      } else if (position === 0) {
        flow = flow.toSpliced(0, 0, wanted);
      } else {
        const previous = order[position - 1];
        const after =
          previous === undefined
            ? -1
            : flow.findIndex((item) => idOf(item) === previous);

        if (after === -1) {
          problems.push(
            `#${change.module} follows #${String(previous)}, which Make lacks`
          );
        } else {
          flow = flow.toSpliced(after + 1, 0, wanted);
        }
      }
    } else if (change.path.length === 0) {
      problems.push(`#${change.module} field change has an empty path`);
    } else if (node === undefined || !isObject(node)) {
      problems.push(`#${change.module} is not in Make`);
    } else if (diff(at(node, change.path), change.live).length === 0) {
      flow = flow.with(
        index,
        setAt(node, change.path, at(wanted, change.path))
      );
    } else {
      problems.push(
        `#${change.module}.${change.path.join('.')} no longer holds what the change expects: ${REMOVE}`
      );
    }
  }

  return { blueprint: { ...fixture, flow: [...flow] }, problems };
};
