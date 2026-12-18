// Make's API, through its official SDK, as the two calls the scripts need.
// The token comes from MAKE_API_TOKEN and is never printed: it stays
// Redacted until the SDK is built with it.
import { Make, MakeError } from '@makehq/sdk';
import { Config, Context, Effect, Layer, Redacted, Schema } from 'effect';

import type { ScenarioBlueprint, ScenarioScheduling } from './compile.ts';
import type { LiveScenario } from './live.ts';

export class MakeRequestFailed extends Schema.TaggedError<
  MakeRequestFailed,
  { readonly brand: unique symbol }
>()('MakeRequestFailed', {
  /** Make's own message (never the request, which holds the token). */
  message: Schema.String,
  operation: Schema.Literals(['read', 'update']),
  scenarioId: Schema.Finite,
  /** Make's HTTP status, when it answered. */
  status: Schema.UndefinedOr(Schema.Finite),
}) {}

export interface MakeClientService {
  /** The scenario's blueprint and scheduling as Make stores them. */
  readonly read: (
    scenarioId: number
  ) => Effect.Effect<LiveScenario, MakeRequestFailed>;
  /** Replaces the scenario's blueprint and scheduling. */
  readonly update: (
    scenarioId: number,
    scenario: {
      readonly blueprint: ScenarioBlueprint;
      readonly scheduling: ScenarioScheduling;
    }
  ) => Effect.Effect<void, MakeRequestFailed>;
}

export class MakeClient extends Context.Service<
  MakeClient,
  MakeClientService
>()('lpst-automation/make/client/MakeClient') {}

/**
 * `GET /scenarios/{id}/blueprint`. The SDK's `blueprints.get` reads the same
 * route but drops the version, so the client asks the route itself.
 */
interface BlueprintResponse {
  readonly response: {
    readonly blueprint: ScenarioBlueprint;
    readonly scheduling: ScenarioScheduling;
    readonly version?: number;
  };
}

const failure =
  (operation: 'read' | 'update', scenarioId: number) =>
  (cause: unknown): MakeRequestFailed =>
    new MakeRequestFailed({
      message:
        cause instanceof Error ? cause.message : 'Make could not be reached',
      operation,
      scenarioId,
      status: cause instanceof MakeError ? cause.statusCode : undefined,
    });

export const makeClient = (make: Make): MakeClientService => ({
  read: (scenarioId) =>
    Effect.tryPromise({
      catch: failure('read', scenarioId),
      try: () =>
        make.fetch<BlueprintResponse>(`/scenarios/${scenarioId}/blueprint`),
    }).pipe(
      Effect.map(({ response }) => ({
        blueprint: response.blueprint,
        scheduling: response.scheduling,
        version: response.version,
      }))
    ),

  update: (scenarioId, { blueprint, scheduling }) =>
    Effect.gen(function* updateScenario() {
      const encodeJson = Schema.encodeUnknownEffect(
        Schema.fromJsonString(Schema.Unknown)
      );
      const blueprintText = yield* encodeJson(blueprint).pipe(
        Effect.mapError(failure('update', scenarioId))
      );
      const schedulingText = yield* encodeJson(scheduling).pipe(
        Effect.mapError(failure('update', scenarioId))
      );

      yield* Effect.tryPromise({
        catch: failure('update', scenarioId),
        // The SDK types `blueprint` as its Blueprint, which also carries the
        // scheduling and the interface; as text it is sent as it is. The
        // scenario's interface (its inputs and outputs) is left as it is.
        try: () =>
          make.scenarios.update(scenarioId, {
            blueprint: blueprintText,
            scheduling: schedulingText,
          }),
      });
    }),
});

export const MakeClientLive = Layer.effect(
  MakeClient,
  Effect.gen(function* MakeClientLive() {
    const token = yield* Config.Redacted('MAKE_API_TOKEN');

    const zone = yield* Config.String('MAKE_ZONE').pipe(
      Config.withDefault('eu1.make.com')
    );

    return makeClient(new Make(Redacted.value(token), zone));
  })
);
