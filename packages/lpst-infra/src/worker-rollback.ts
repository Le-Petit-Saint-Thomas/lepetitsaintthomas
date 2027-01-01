// Atomic Cloudflare Workers version snapshot & rollback utility used by CI
// releases (`.github/workflows/ci.yml`). Captures the currently serving Worker
// version before `alchemy deploy` and promotes it back to 100% traffic with
// `?force=true` if post-deploy verification fails.
import { BunRuntime } from '@effect/platform-bun';
import {
  Config,
  Console,
  DateTime,
  Duration,
  Effect,
  Option,
  Redacted,
  Schedule,
  Schema,
  Stream,
} from 'effect';
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4';
const DEFAULT_REQUEST_TIMEOUT = Duration.seconds(15);
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_RETRY_DELAY = Duration.millis(500);
const MAX_API_RESPONSE_BYTES = 256 * 1024;

const ACCOUNT_ID_RE = /^[a-f0-9]{32}$/u;
const SCRIPT_NAME_RE = /^lpst-(?:api|restaurant|housing|admin)-prod$/u;
const VERSION_ID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu;

export class WorkerRollbackInputError extends Schema.TaggedError<
  WorkerRollbackInputError,
  { readonly brand: unique symbol }
>()('WorkerRollbackInputError', {
  message: Schema.String,
}) {}

export class WorkerRollbackApiError extends Schema.TaggedError<
  WorkerRollbackApiError,
  { readonly brand: unique symbol }
>()('WorkerRollbackApiError', {
  message: Schema.String,
  operation: Schema.Literals(['capture', 'rollback']),
  retryable: Schema.optional(Schema.Boolean),
  status: Schema.UndefinedOr(Schema.Finite),
}) {}

export type WorkerRollbackError = WorkerRollbackInputError | WorkerRollbackApiError;

const DeploymentVersionSchema = Schema.Struct({
  percentage: Schema.Finite,
  version_id: Schema.String,
});

const DeploymentEntrySchema = Schema.Struct({
  created_on: Schema.optional(Schema.String),
  id: Schema.String,
  versions: Schema.Array(DeploymentVersionSchema),
});

const ListDeploymentsEnvelopeSchema = Schema.Struct({
  result: Schema.Struct({
    deployments: Schema.Array(DeploymentEntrySchema),
  }),
  success: Schema.Boolean,
});

const CreateDeploymentEnvelopeSchema = Schema.Struct({
  result: DeploymentEntrySchema,
  success: Schema.Boolean,
});

const decodeListDeployments = Schema.decodeEffect(
  Schema.fromJsonString(ListDeploymentsEnvelopeSchema)
);

const decodeCreateDeployment = Schema.decodeEffect(
  Schema.fromJsonString(CreateDeploymentEnvelopeSchema)
);

export interface CaptureWorkerVersionInput {
  readonly accountId: string;
  readonly apiBaseUrl?: string | undefined;
  readonly apiToken: Redacted.Redacted<string>;
  readonly maxAttempts?: number | undefined;
  readonly retryDelay?: Duration.Input | undefined;
  readonly scriptName: string;
  readonly timeout?: Duration.Input | undefined;
}

const isTransientHttpStatus = (status: number): boolean => status === 429 || status >= 500;

const isRetryableError = (error: WorkerRollbackError): boolean =>
  error._tag === 'WorkerRollbackApiError' && error.retryable === true;

const resolveMaxAttempts = (
  maxAttempts: number | undefined
): Effect.Effect<number, WorkerRollbackInputError> => {
  const attempts = maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 10) {
    return Effect.fail(
      new WorkerRollbackInputError({
        message: `Invalid maxAttempts "${String(attempts)}": expected an integer between 1 and 10`,
      })
    );
  }

  return Effect.succeed(attempts);
};

const resolveRetryDelay = (
  retryDelay: Duration.Input | undefined,
  timeout: Duration.Duration
): Duration.Duration => {
  if (retryDelay !== undefined) {
    return Duration.fromInputUnsafe(retryDelay);
  }

  return Duration.min(DEFAULT_RETRY_DELAY, timeout);
};

export interface RollbackWorkerVersionInput extends CaptureWorkerVersionInput {
  readonly reason?: string | undefined;
  readonly versionId: string;
}

const validateAccountAndScript = (
  accountId: string,
  scriptName: string,
  apiToken: Redacted.Redacted<string>
): Effect.Effect<
  { readonly accountId: string; readonly scriptName: string; readonly token: string },
  WorkerRollbackInputError
> => {
  const normalizedAccount = accountId.trim().toLowerCase();
  const normalizedScript = scriptName.trim();
  const token = Redacted.value(apiToken).trim();

  if (!ACCOUNT_ID_RE.test(normalizedAccount)) {
    return Effect.fail(
      new WorkerRollbackInputError({
        message: 'Invalid Cloudflare account ID: expected 32 lowercase hex characters',
      })
    );
  }

  if (!SCRIPT_NAME_RE.test(normalizedScript)) {
    return Effect.fail(
      new WorkerRollbackInputError({
        message: `Refusing to manage unmanaged Worker script "${normalizedScript}"`,
      })
    );
  }

  if (token.length === 0) {
    return Effect.fail(
      new WorkerRollbackInputError({
        message: 'CLOUDFLARE_API_TOKEN is empty',
      })
    );
  }

  return Effect.succeed({
    accountId: normalizedAccount,
    scriptName: normalizedScript,
    token,
  });
};

const validateVersionId = (versionId: string): Effect.Effect<string, WorkerRollbackInputError> => {
  const normalized = versionId.trim().toLowerCase();

  if (!VERSION_ID_RE.test(normalized)) {
    return Effect.fail(
      new WorkerRollbackInputError({
        message: `Invalid Cloudflare Worker version ID "${versionId}": expected a UUID`,
      })
    );
  }

  return Effect.succeed(normalized);
};

const parseCreatedOnMs = (value: string | undefined): number | undefined => {
  if (value === undefined) {
    return undefined;
  }

  return DateTime.make(value).pipe(Option.map(DateTime.toEpochMillis), Option.getOrUndefined);
};

/**
 * Selects the dominant live version ID from a Cloudflare deployments list
 * (highest traffic percentage on the newest deployment by `created_on`,
 * falling back to index 0 when timestamps are absent or equal).
 */
export const selectDominantVersionId = (
  deployments: readonly (typeof DeploymentEntrySchema.Type)[]
): string | undefined => {
  let latest = deployments[0];
  let latestMs = parseCreatedOnMs(latest?.created_on);

  for (const candidate of deployments.slice(1)) {
    const candidateMs = parseCreatedOnMs(candidate.created_on);

    if (candidateMs !== undefined && (latestMs === undefined || candidateMs > latestMs)) {
      latest = candidate;
      latestMs = candidateMs;
    }
  }

  if (latest === undefined || latest.versions.length === 0) {
    return undefined;
  }

  let best: typeof DeploymentVersionSchema.Type | undefined;

  for (const candidate of latest.versions) {
    if (candidate.percentage <= 0) {
      continue;
    }

    if (best === undefined || candidate.percentage > best.percentage) {
      best = candidate;
    }
  }

  return best?.version_id;
};

const cancelApiResponseBody = (
  response: HttpClientResponse.HttpClientResponse
): Effect.Effect<void> =>
  Option.match(HttpClientResponse.toWeb(response), {
    onNone: () => Effect.void,
    onSome: (web) => {
      const stream = web.body;

      return stream === null
        ? Effect.void
        : Effect.tryPromise({
            catch: () => undefined,
            try: () => stream.cancel(),
          }).pipe(Effect.ignore);
    },
  });

interface AccumulatedBody {
  readonly chunks: Uint8Array[];
  readonly totalBytes: number;
}

const initialAccumulatedBody = (): AccumulatedBody => ({
  chunks: [],
  totalBytes: 0,
});

const readBoundedApiResponse = (
  response: HttpClientResponse.HttpClientResponse,
  operation: 'capture' | 'rollback'
): Effect.Effect<string, WorkerRollbackApiError> =>
  Effect.gen(function* readBounded() {
    const contentLengthHeader = response.headers['content-length'];

    if (contentLengthHeader !== undefined) {
      const declared = Number(contentLengthHeader);

      if (Number.isFinite(declared) && declared > MAX_API_RESPONSE_BYTES) {
        yield* cancelApiResponseBody(response);

        return yield* new WorkerRollbackApiError({
          message: `Cloudflare API response exceeds ${MAX_API_RESPONSE_BYTES} bytes`,
          operation,
          status: response.status,
        });
      }
    }

    const accumulated = yield* response.stream.pipe(
      Stream.mapError(
        (cause) =>
          new WorkerRollbackApiError({
            message: `Failed reading Cloudflare API body: ${String(cause)}`,
            operation,
            status: response.status,
          })
      ),
      Stream.runFoldEffect(initialAccumulatedBody, (state, chunk) => {
        const nextTotal = state.totalBytes + chunk.byteLength;

        if (nextTotal > MAX_API_RESPONSE_BYTES) {
          return Effect.fail(
            new WorkerRollbackApiError({
              message: `Cloudflare API response exceeds ${MAX_API_RESPONSE_BYTES} bytes`,
              operation,
              status: response.status,
            })
          );
        }

        state.chunks.push(chunk);

        return Effect.succeed({
          chunks: state.chunks,
          totalBytes: nextTotal,
        });
      })
    );

    const merged = new Uint8Array(accumulated.totalBytes);
    let offset = 0;

    for (const chunk of accumulated.chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return new TextDecoder().decode(merged);
  });

/**
 * Reads the currently serving Cloudflare Worker version ID before a release.
 * Returns `undefined` when the Worker does not exist yet (first deploy, 404).
 */
export const captureLiveWorkerVersion = (
  input: CaptureWorkerVersionInput
): Effect.Effect<string | undefined, WorkerRollbackError, HttpClient.HttpClient> =>
  Effect.gen(function* captureSetup() {
    const validated = yield* validateAccountAndScript(
      input.accountId,
      input.scriptName,
      input.apiToken
    );
    const maxAttempts = yield* resolveMaxAttempts(input.maxAttempts);
    const attemptTimeout = Duration.fromInputUnsafe(input.timeout ?? DEFAULT_REQUEST_TIMEOUT);
    const retryDelay = resolveRetryDelay(input.retryDelay, attemptTimeout);
    const client = yield* HttpClient.HttpClient;
    const base = (input.apiBaseUrl ?? CLOUDFLARE_API_BASE).replace(/\/+$/u, '');
    const url = `${base}/accounts/${validated.accountId}/workers/scripts/${validated.scriptName}/deployments`;

    const request = HttpClientRequest.get(url).pipe(
      HttpClientRequest.setHeaders({
        accept: 'application/json',
        authorization: `Bearer ${validated.token}`,
      })
    );

    const attempt = Effect.gen(function* captureAttempt() {
      const response = yield* client.execute(request).pipe(
        Effect.mapError(
          (cause) =>
            new WorkerRollbackApiError({
              message: `Failed to query live deployments: ${String(cause)}`,
              operation: 'capture',
              retryable: true,
              status: undefined,
            })
        )
      );

      if (response.status === 404) {
        yield* cancelApiResponseBody(response);

        return undefined;
      }

      if (response.status < 200 || response.status >= 300) {
        yield* cancelApiResponseBody(response);

        return yield* new WorkerRollbackApiError({
          message: `Cloudflare deployments query failed with HTTP ${response.status}`,
          operation: 'capture',
          retryable: isTransientHttpStatus(response.status),
          status: response.status,
        });
      }

      const bodyText = yield* readBoundedApiResponse(response, 'capture');

      const parsed = yield* decodeListDeployments(bodyText).pipe(
        Effect.mapError(
          () =>
            new WorkerRollbackApiError({
              message: 'Cloudflare returned an unexpected deployments payload',
              operation: 'capture',
              retryable: false,
              status: response.status,
            })
        )
      );

      if (!parsed.success) {
        return yield* new WorkerRollbackApiError({
          message: 'Cloudflare deployments response reported success=false',
          operation: 'capture',
          retryable: false,
          status: response.status,
        });
      }

      const dominant = selectDominantVersionId(parsed.result.deployments);

      if (dominant === undefined) {
        return undefined;
      }

      const normalizedVersionId = dominant.trim().toLowerCase();

      if (!VERSION_ID_RE.test(normalizedVersionId)) {
        return yield* new WorkerRollbackApiError({
          message: `Cloudflare deployments response returned an invalid version ID "${dominant}"`,
          operation: 'capture',
          retryable: false,
          status: response.status,
        });
      }

      return normalizedVersionId;
    }).pipe(
      Effect.timeoutOrElse({
        duration: attemptTimeout,
        orElse: () =>
          Effect.fail(
            new WorkerRollbackApiError({
              message: 'Timed out querying live Worker deployments',
              operation: 'capture',
              retryable: true,
              status: undefined,
            })
          ),
      })
    );

    if (maxAttempts === 1) {
      return yield* attempt;
    }

    return yield* attempt.pipe(
      Effect.retry({
        schedule: Schedule.exponential(retryDelay),
        times: maxAttempts - 1,
        while: isRetryableError,
      })
    );
  });

/**
 * Atomically shifts 100% of production traffic for `scriptName` back to
 * `versionId` (`force=true` so secret rotations never block an emergency rollback).
 */
export const rollbackWorkerVersion = (
  input: RollbackWorkerVersionInput
): Effect.Effect<
  { readonly deploymentId: string; readonly versionId: string },
  WorkerRollbackError,
  HttpClient.HttpClient
> =>
  Effect.gen(function* rollbackSetup() {
    const validated = yield* validateAccountAndScript(
      input.accountId,
      input.scriptName,
      input.apiToken
    );
    const versionId = yield* validateVersionId(input.versionId);
    const maxAttempts = yield* resolveMaxAttempts(input.maxAttempts);
    const attemptTimeout = Duration.fromInputUnsafe(input.timeout ?? DEFAULT_REQUEST_TIMEOUT);
    const retryDelay = resolveRetryDelay(input.retryDelay, attemptTimeout);
    const client = yield* HttpClient.HttpClient;
    const base = (input.apiBaseUrl ?? CLOUDFLARE_API_BASE).replace(/\/+$/u, '');
    const url = `${base}/accounts/${validated.accountId}/workers/scripts/${validated.scriptName}/deployments?force=true`;
    const trimmedReason = input.reason?.trim() ?? '';
    const reason = (
      trimmedReason.length > 0
        ? trimmedReason
        : 'Automated CI rollback after failed release verification'
    ).slice(0, 500);

    const request = HttpClientRequest.post(url).pipe(
      HttpClientRequest.setHeaders({
        accept: 'application/json',
        authorization: `Bearer ${validated.token}`,
        'content-type': 'application/json',
      }),
      HttpClientRequest.bodyJsonUnsafe({
        annotations: {
          'workers/message': reason,
        },
        strategy: 'percentage',
        versions: [
          {
            percentage: 100,
            version_id: versionId,
          },
        ],
      })
    );

    const attempt = Effect.gen(function* rollbackAttempt() {
      const response = yield* client.execute(request).pipe(
        Effect.mapError(
          (cause) =>
            new WorkerRollbackApiError({
              message: `Failed to execute Worker rollback: ${String(cause)}`,
              operation: 'rollback',
              retryable: true,
              status: undefined,
            })
        )
      );

      if (response.status < 200 || response.status >= 300) {
        yield* cancelApiResponseBody(response);

        return yield* new WorkerRollbackApiError({
          message: `Cloudflare rollback failed with HTTP ${response.status}`,
          operation: 'rollback',
          retryable: isTransientHttpStatus(response.status),
          status: response.status,
        });
      }

      const bodyText = yield* readBoundedApiResponse(response, 'rollback');

      const parsed = yield* decodeCreateDeployment(bodyText).pipe(
        Effect.mapError(
          () =>
            new WorkerRollbackApiError({
              message: 'Cloudflare returned an unexpected rollback response payload',
              operation: 'rollback',
              retryable: false,
              status: response.status,
            })
        )
      );

      if (!parsed.success) {
        return yield* new WorkerRollbackApiError({
          message: 'Cloudflare rollback response reported success=false',
          operation: 'rollback',
          retryable: false,
          status: response.status,
        });
      }

      const confirmed = parsed.result.versions.some(
        (entry) => entry.version_id.trim().toLowerCase() === versionId && entry.percentage === 100
      );

      if (!confirmed) {
        return yield* new WorkerRollbackApiError({
          message: `Cloudflare rollback response did not confirm 100% traffic on version ${versionId}`,
          operation: 'rollback',
          retryable: false,
          status: response.status,
        });
      }

      return {
        deploymentId: parsed.result.id,
        versionId,
      };
    }).pipe(
      Effect.timeoutOrElse({
        duration: attemptTimeout,
        orElse: () =>
          Effect.fail(
            new WorkerRollbackApiError({
              message: 'Timed out executing Worker rollback',
              operation: 'rollback',
              retryable: true,
              status: undefined,
            })
          ),
      })
    );

    if (maxAttempts === 1) {
      return yield* attempt;
    }

    return yield* attempt.pipe(
      Effect.retry({
        schedule: Schedule.exponential(retryDelay),
        times: maxAttempts - 1,
        while: isRetryableError,
      })
    );
  });

export interface RunCliOptions {
  readonly apiBaseUrl?: string | undefined;
  readonly maxAttempts?: number | undefined;
  readonly retryDelay?: Duration.Input | undefined;
  readonly timeout?: Duration.Input | undefined;
}

export const runCli = (command: string | undefined, options: RunCliOptions = {}) =>
  Effect.gen(function* cli() {
    if (command !== 'capture' && command !== 'rollback') {
      return yield* new WorkerRollbackInputError({
        message: 'Usage: bun src/worker-rollback.ts <capture|rollback>',
      });
    }

    const accountId = yield* Config.NonEmptyString('CLOUDFLARE_ACCOUNT_ID').pipe(
      Effect.mapError(
        () =>
          new WorkerRollbackInputError({
            message: 'CLOUDFLARE_ACCOUNT_ID is required',
          })
      )
    );
    const apiToken = yield* Config.Redacted('CLOUDFLARE_API_TOKEN').pipe(
      Effect.mapError(
        () =>
          new WorkerRollbackInputError({
            message: 'CLOUDFLARE_API_TOKEN is required',
          })
      )
    );
    const scriptName = yield* Config.NonEmptyString('WORKER_NAME').pipe(
      Effect.mapError(
        () =>
          new WorkerRollbackInputError({
            message: 'WORKER_NAME is required',
          })
      )
    );

    if (command === 'capture') {
      const versionId = yield* captureLiveWorkerVersion({
        accountId,
        apiBaseUrl: options.apiBaseUrl,
        apiToken,
        maxAttempts: options.maxAttempts,
        retryDelay: options.retryDelay,
        scriptName,
        timeout: options.timeout,
      });

      yield* Console.log(versionId ?? '');

      return;
    }

    const versionId = yield* Config.NonEmptyString('ROLLBACK_VERSION_ID').pipe(
      Effect.mapError(
        () =>
          new WorkerRollbackInputError({
            message: 'ROLLBACK_VERSION_ID is required for rollback',
          })
      )
    );
    const reasonOption = yield* Config.option(Config.String('ROLLBACK_REASON')).pipe(
      Effect.orElseSucceed(() => Option.none<string>())
    );
    const reason = Option.getOrUndefined(reasonOption);

    const result = yield* rollbackWorkerVersion({
      accountId,
      apiBaseUrl: options.apiBaseUrl,
      apiToken,
      maxAttempts: options.maxAttempts,
      reason,
      retryDelay: options.retryDelay,
      scriptName,
      timeout: options.timeout,
      versionId,
    });

    yield* Console.log(
      `Rolled back ${scriptName} to version ${result.versionId} (deployment ${result.deploymentId})`
    );
  });

if (import.meta.main) {
  BunRuntime.runMain(
    runCli(process.argv[2]).pipe(
      Effect.provide(FetchHttpClient.layer),
      Effect.tapError((error) => Console.error(error.message))
    ),
    { disableErrorReporting: true }
  );
}
