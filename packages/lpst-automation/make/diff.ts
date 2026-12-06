// A structural diff of two blueprints (or any JSON), readable in a
// terminal: modules are named by id and kind rather than by their place in
// the flow, and long texts (the email) are summarised rather than printed.
import { createHash } from 'node:crypto';

import type { JSONValue } from '@makehq/sdk';

import { isObject, isString } from './json.ts';
import type { JSONObject } from './json.ts';

export interface Change {
  readonly kind: 'added' | 'changed' | 'removed';
  /** Where, as `blueprint.flow[#16 http:MakeRequest].mapper.url`. */
  readonly path: string;
  readonly before?: JSONValue;
  readonly after?: JSONValue;
}

interface Identified {
  readonly id: number;
  readonly module?: JSONValue;
}

const isIdentified = (value: JSONValue): value is Identified & JSONObject =>
  isObject(value) && Number.isInteger(value['id']);

const labelOf = (node: Identified): string =>
  isString(node.module) ? `#${node.id} ${node.module}` : `#${node.id}`;

const join = (path: string, key: string): string =>
  path === '' ? key : `${path}.${key}`;

const diffInto = (
  changes: Change[],
  path: string,
  before: JSONValue,
  after: JSONValue
): void => {
  if (Array.isArray(before) && Array.isArray(after)) {
    if (before.every(isIdentified) && after.every(isIdentified)) {
      diffModules(changes, path, before, after);
    } else {
      diffItems(changes, path, before, after);
    }

    return;
  }

  if (isObject(before) && isObject(after)) {
    const keys = [
      ...new Set([...Object.keys(before), ...Object.keys(after)]),
    ].toSorted();

    for (const key of keys) {
      const at = join(path, key);

      if (!Object.hasOwn(before, key)) {
        changes.push({ after: after[key], kind: 'added', path: at });
      } else if (Object.hasOwn(after, key)) {
        diffInto(changes, at, before[key], after[key]);
      } else {
        changes.push({ before: before[key], kind: 'removed', path: at });
      }
    }

    return;
  }

  if (!Object.is(before, after)) {
    changes.push({ after, before, kind: 'changed', path });
  }
};

const diffItems = (
  changes: Change[],
  path: string,
  before: readonly JSONValue[],
  after: readonly JSONValue[]
): void => {
  for (
    let index = 0;
    index < Math.max(before.length, after.length);
    index += 1
  ) {
    const at = `${path}[${index}]`;

    if (index >= before.length) {
      changes.push({ after: after[index], kind: 'added', path: at });
    } else if (index >= after.length) {
      changes.push({ before: before[index], kind: 'removed', path: at });
    } else {
      diffInto(changes, at, before[index], after[index]);
    }
  }
};

// Modules (and anything else with an `id`) are matched by id: a module
// moved, added or removed shows as that, not as every later one changing.
const diffModules = (
  changes: Change[],
  path: string,
  before: readonly (Identified & JSONObject)[],
  after: readonly (Identified & JSONObject)[]
): void => {
  const afterById = new Map(after.map((node) => [node.id, node]));
  const beforeIds = new Set(before.map((node) => node.id));

  for (const node of before) {
    const other = afterById.get(node.id);
    const at = `${path}[${labelOf(node)}]`;

    if (other === undefined) {
      changes.push({ before: node, kind: 'removed', path: at });
    } else {
      diffInto(changes, at, node, other);
    }
  }

  for (const node of after) {
    if (!beforeIds.has(node.id)) {
      changes.push({
        after: node,
        kind: 'added',
        path: `${path}[${labelOf(node)}]`,
      });
    }
  }

  const order = (nodes: readonly Identified[]) =>
    nodes.map((node) => node.id).join(' → ');

  if (order(before) !== order(after)) {
    changes.push({
      after: order(after),
      before: order(before),
      kind: 'changed',
      path: `${path} (order)`,
    });
  }
};

/** What changes from `before` to `after`, keys in alphabetical order. */
export const diff = (
  before: JSONValue,
  after: JSONValue
): readonly Change[] => {
  const changes: Change[] = [];

  diffInto(changes, '', before, after);

  return changes;
};

const LONG = 120;

const sha = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 12);

const describe = (value: JSONValue): string => {
  if (value === undefined) {
    return 'nothing';
  }

  if (isString(value) && value.length > LONG) {
    const start = JSON.stringify(`${value.slice(0, 60)}…`);

    return `${start} (${value.length} characters, sha256 ${sha(value)}…)`;
  }

  const text = JSON.stringify(value);

  return text.length > LONG
    ? `${text.slice(0, LONG)}… (${text.length} characters)`
    : text;
};

const firstDifference = (before: string, after: string): number => {
  let index = 0;

  while (
    index < before.length &&
    index < after.length &&
    before[index] === after[index]
  ) {
    index += 1;
  }

  return index;
};

const describeChange = ({ after, before }: Change): string => {
  const both = `${describe(before)} → ${describe(after)}`;

  if (!isString(before) || !isString(after)) {
    return both;
  }

  if (before.length <= LONG && after.length <= LONG) {
    return both;
  }

  const at = firstDifference(before, after);

  const around = (text: string) =>
    JSON.stringify(text.slice(Math.max(0, at - 20), at + 40));

  return `${both}; first difference at character ${at}: ${around(before)} → ${around(after)}`;
};

/** One line per change: `+` added, `-` removed, `~` changed. */
export const formatChanges = (changes: readonly Change[]): string =>
  changes
    .map((change) => {
      switch (change.kind) {
        case 'added': {
          return `+ ${change.path}: ${describe(change.after)}`;
        }

        case 'removed': {
          return `- ${change.path}: ${describe(change.before)}`;
        }

        default: {
          return `~ ${change.path}: ${describeChange(change)}`;
        }
      }
    })
    .join('\n');
