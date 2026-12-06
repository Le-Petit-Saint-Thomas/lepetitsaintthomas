// A scenario as this package writes it, and the blueprint Make stores for it.
import type { Blueprint, JSONValue, Scheduling } from '@makehq/sdk';

import type { Module } from './modules.ts';

/**
 * A scenario's blueprint as Make's REST API reads and writes it
 * (`GET /scenarios/{id}/blueprint`, `PATCH /scenarios/{id}`). The SDK's
 * `Blueprint` also carries the scheduling and the scenario's interface,
 * which the API keeps beside the blueprint, not in it.
 */
export type ScenarioBlueprint = Omit<
  Blueprint,
  'interface' | 'io' | 'scheduling'
>;

/**
 * The SDK's `Scheduling`, plus the throttle an instant (webhook) scenario
 * has, which the API answers and accepts but the SDK does not type.
 */
export type ScenarioScheduling = Scheduling & {
  readonly maximum_runs_per_minute?: number;
};

/** The editor's metadata for each module (positions, labels, field specs), by module id. */
export type EditorMetadata = Readonly<
  Record<string, Record<string, JSONValue>>
>;

export interface Scenario {
  /** Make's scenario id (the number in the editor's URL). */
  readonly id: number;
  readonly name: string;
  readonly scheduling: ScenarioScheduling;
  /** The blueprint's own settings (Make → scenario settings). */
  readonly metadata: Record<string, JSONValue>;
  /** The modules, in the order they run. */
  readonly flow: readonly Module[];
  readonly editor: EditorMetadata;
  /**
   * Long texts the blueprint holds (the emails), each by a file name. The
   * fixture refers to them by name and hash instead of repeating them
   * (`fixture.ts`).
   */
  readonly files: Readonly<Record<string, string>>;
  /** The last blueprint read from Make, committed (`make:pull --write-fixture`). */
  readonly fixture: URL;
}

export const compile = (scenario: Scenario): ScenarioBlueprint =>
  ({
    flow: scenario.flow.map((module) => {
      const metadata = scenario.editor[String(module.id)];

      return metadata === undefined ? { ...module } : { ...module, metadata };
    }),
    metadata: scenario.metadata,
    name: scenario.name,
  }) satisfies ScenarioBlueprint;
