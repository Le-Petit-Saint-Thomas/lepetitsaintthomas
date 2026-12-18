// A scenario as Make answers it, made safe to compare and to commit.
import type { JSONValue } from '@makehq/sdk';
import { Record, Result } from 'effect';

import type { ScenarioBlueprint, ScenarioScheduling } from './compile.ts';
import { isObject, isString } from './json.ts';

export interface LiveScenario {
  readonly blueprint: ScenarioBlueprint;
  readonly scheduling: ScenarioScheduling;
  /** The blueprint's version in Make, when the API answers it. */
  readonly version: number | undefined;
}

export const isScenarioBlueprint = (
  value: JSONValue
): value is ScenarioBlueprint =>
  isObject(value) &&
  isString(value['name']) &&
  Array.isArray(value['flow']) &&
  isObject(value['metadata']);

export const isScenarioScheduling = (
  value: JSONValue
): value is ScenarioScheduling => isObject(value) && isString(value['type']);

const strip = (value: JSONValue, key: string | undefined): JSONValue => {
  if (Array.isArray(value)) {
    return value.map((item) => strip(item, undefined));
  }

  if (!isObject(value)) {
    return value;
  }

  return Record.filterMap(value, (item, name) =>
    key === 'designer' && name === 'samples'
      ? Result.failVoid
      : Result.succeed(strip(item, name))
  );
};

/**
 * The blueprint without the editor's `designer.samples`: the bundles of the
 * last runs Make keeps for each module, real customers' names, addresses
 * and payments. They are never compared, printed or written to the
 * repository.
 */
export const stripSamples = (
  blueprint: ScenarioBlueprint
): ScenarioBlueprint => {
  const cleaned = strip(blueprint, undefined);

  return isScenarioBlueprint(cleaned) ? cleaned : blueprint;
};
