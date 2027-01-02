// Make's API, through its official SDK, as the two calls the scripts need.
// The token comes from MAKE_API_TOKEN and is never printed: it stays
// Redacted until the SDK is built with it.
import { Make, MakeError } from '@makehq/sdk';
import type { JSONValue } from '@makehq/sdk';
import { Config, Context, Effect, Layer, Redacted, Schema } from 'effect';

import type { ScenarioBlueprint, ScenarioScheduling } from './compile.ts';
import { isNumber, isObject } from './json.ts';
import { isScenarioBlueprint, isScenarioScheduling } from './live.ts';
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

const parseBlueprintResponse = (
  scenarioId: number,
  payload: JSONValue
): Effect.Effect<LiveScenario, MakeRequestFailed> => {
  const invalid = () =>
    Effect.fail(
      new MakeRequestFailed({
        message: 'Make returned an unexpected blueprint payload',
        operation: 'read',
        scenarioId,
        status: undefined,
      })
    );

  if (!isObject(payload)) {
    return invalid();
  }

  const response = payload['response'];

  if (!isObject(response)) {
    return invalid();
  }

  const { blueprint, scheduling, version } = response;

  if (
    !isScenarioBlueprint(blueprint) ||
    !isScenarioScheduling(scheduling) ||
    (version !== undefined && !isNumber(version))
  ) {
    return invalid();
  }

  return Effect.succeed({
    blueprint,
    scheduling,
    version,
  });
};

export const makeClient = (make: Make): MakeClientService => ({
  read: (scenarioId) =>
    Effect.tryPromise({
      catch: failure('read', scenarioId),
      try: () => make.fetch<JSONValue>(`/scenarios/${scenarioId}/blueprint`),
    }).pipe(
      Effect.flatMap((payload) => parseBlueprintResponse(scenarioId, payload))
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

const NonEmptyTrimmed = Schema.Trim.pipe(Schema.check(Schema.isNonEmpty()));

const MakeZoneHost = Schema.Trim.pipe(
  Schema.check(
    Schema.isPattern(
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*(?::\d+)?$/iu
    )
  )
);

export const MakeClientLive = Layer.effect(
  MakeClient,
  Effect.gen(function* MakeClientLive() {
    const token = yield* Config.schema(
      Schema.Redacted(NonEmptyTrimmed),
      'MAKE_API_TOKEN'
    );

    const zone = yield* Config.schema(MakeZoneHost, 'MAKE_ZONE').pipe(
      Config.withDefault('eu1.make.com')
    );

    return makeClient(new Make(Redacted.value(token), zone));
  })
);
