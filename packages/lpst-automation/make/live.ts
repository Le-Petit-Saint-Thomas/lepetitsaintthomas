// A scenario as Make answers it, made safe to compare and to commit.
import type { JSONValue } from '@makehq/sdk';

import type { ScenarioBlueprint, ScenarioScheduling } from './compile.ts';
import { isObject } from './json.ts';

export interface LiveScenario {
  readonly blueprint: ScenarioBlueprint;
  readonly scheduling: ScenarioScheduling;
  /** The blueprint's version in Make, when the API answers it. */
  readonly version: number | undefined;
}

const strip = (value: JSONValue, key: string | undefined): JSONValue => {
  if (Array.isArray(value)) {
    return value.map((item) => strip(item, undefined));
  }

  if (!isObject(value)) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => !(key === 'designer' && name === 'samples'))
      .map(([name, item]) => [name, strip(item, name)])
  );
};

/**
 * The blueprint without the editor's `designer.samples`: the bundles of the
 * last runs Make keeps for each module, real customers' names, addresses
 * and payments. They are never compared, printed or written to the
 * repository.
 */
export const stripSamples = (blueprint: ScenarioBlueprint): ScenarioBlueprint =>
  // SAFETY: strip only removes keys named `samples` under a `designer`
  // object, which no field of the blueprint's type is.
  strip(blueprint, undefined) as ScenarioBlueprint;
