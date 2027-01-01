import { spawnSync } from 'node:child_process';
import path from 'node:path';

import { ConfigProvider, Duration, Effect, Exit, Layer, Redacted } from 'effect';
import { FetchHttpClient, HttpClient, HttpClientResponse } from 'effect/http';
import type { HttpClientRequest } from 'effect/http';
import { describe, expect, test } from 'vitest';

import {
  captureLiveWorkerVersion,
  rollbackWorkerVersion,
  runCli,
  selectDominantVersionId,
} from './worker-rollback.js';

const ACCOUNT_ID = 'a'.repeat(32);
const TOKEN = Redacted.make('cf-test-token-secret');
const VERSION_OLD = '11111111-2222-3333-4444-555555555555';
const VERSION_CANARY = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

const mockHttpLayer = (
  handler: (request: HttpClientRequest.HttpClientRequest) => Response | Promise<Response>
) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.promise(async () => HttpClientResponse.fromWeb(request, await handler(request)))
    )
  );

describe('Cloudflare Worker version snapshot & atomic rollback', () => {
  test('selectDominantVersionId chooses the highest-traffic version from the latest deployment', () => {
    expect(selectDominantVersionId([])).toBeUndefined();
    expect(selectDominantVersionId([{ id: 'dep-0', versions: [] }])).toBeUndefined();
    expect(
      selectDominantVersionId([
        { id: 'dep-zero', versions: [{ percentage: 0, version_id: VERSION_OLD }] },
      ])
    ).toBeUndefined();
    expect(
      selectDominantVersionId([
        {
          id: 'dep-1',
          versions: [
            { percentage: 10, version_id: VERSION_CANARY },
            { percentage: 90, version_id: VERSION_OLD },
          ],
        },
      ])
    ).toBe(VERSION_OLD);

    // Selects the newest deployment by `created_on` even if the API returns ascending order.
    expect(
      selectDominantVersionId([
        {
          created_on: '2026-12-01T10:00:00.000Z',
          id: 'dep-older',
          versions: [{ percentage: 100, version_id: VERSION_OLD }],
        },
        {
          created_on: '2026-12-17T10:00:00.000Z',
          id: 'dep-newer',
          versions: [{ percentage: 100, version_id: VERSION_CANARY }],
        },
      ])
    ).toBe(VERSION_CANARY);
  });

  test('captureLiveWorkerVersion handles first deploy (404), active deployments, API errors, and timeouts', async () => {
    const firstDeploy = await Effect.runPromise(
      captureLiveWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        scriptName: 'lpst-api-prod',
      }).pipe(Effect.provide(mockHttpLayer(() => new Response('not found', { status: 404 }))))
    );
    expect(firstDeploy).toBeUndefined();

    let seenAuth = '';
    let seenUrl = '';
    const liveVersion = await Effect.runPromise(
      captureLiveWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        scriptName: 'lpst-admin-prod',
      }).pipe(
        Effect.provide(
          mockHttpLayer((req) => {
            seenAuth = req.headers['authorization'] ?? '';
            seenUrl = req.url;

            return Response.json({
              result: {
                deployments: [
                  {
                    id: 'dep-99',
                    versions: [
                      { percentage: 20, version_id: VERSION_CANARY },
                      { percentage: 80, version_id: VERSION_OLD },
                    ],
                  },
                ],
              },
              success: true,
            });
          })
        )
      )
    );
    expect(liveVersion).toBe(VERSION_OLD);
    expect(seenAuth).toBe('Bearer cf-test-token-secret');
    expect(seenUrl).toBe(
      `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/workers/scripts/lpst-admin-prod/deployments`
    );

    const serverErrorExit = await Effect.runPromiseExit(
      captureLiveWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        maxAttempts: 2,
        retryDelay: Duration.millis(1),
        scriptName: 'lpst-housing-prod',
      }).pipe(Effect.provide(mockHttpLayer(() => new Response('boom', { status: 503 }))))
    );
    expect(Exit.isFailure(serverErrorExit)).toBe(true);

    const stalledExit = await Effect.runPromiseExit(
      captureLiveWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        maxAttempts: 1,
        scriptName: 'lpst-housing-prod',
        timeout: Duration.millis(30),
      }).pipe(
        Effect.provide(
          Layer.succeed(
            HttpClient.HttpClient,
            HttpClient.make(() => Effect.never)
          )
        )
      )
    );
    expect(Exit.isFailure(stalledExit)).toBe(true);
  });

  test('retries transient 429/5xx failures on capture and rollback without retrying 4xx or malformed responses', async () => {
    let captureAttempts = 0;
    const recoveredCapture = await Effect.runPromise(
      captureLiveWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        maxAttempts: 3,
        retryDelay: Duration.millis(1),
        scriptName: 'lpst-api-prod',
      }).pipe(
        Effect.provide(
          mockHttpLayer(() => {
            captureAttempts += 1;

            if (captureAttempts === 1) {
              return new Response('rate limited', { status: 429 });
            }

            if (captureAttempts === 2) {
              return new Response('upstream error', { status: 502 });
            }

            return Response.json({
              result: {
                deployments: [
                  {
                    id: 'dep-recovered',
                    versions: [{ percentage: 100, version_id: VERSION_CANARY.toUpperCase() }],
                  },
                ],
              },
              success: true,
            });
          })
        )
      )
    );
    expect(recoveredCapture).toBe(VERSION_CANARY);
    expect(captureAttempts).toBe(3);

    // Non-UUID version ID from API fails loudly and is never retried.
    let badUuidAttempts = 0;
    const badUuidExit = await Effect.runPromiseExit(
      captureLiveWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        maxAttempts: 3,
        retryDelay: Duration.millis(1),
        scriptName: 'lpst-api-prod',
      }).pipe(
        Effect.provide(
          mockHttpLayer(() => {
            badUuidAttempts += 1;

            return Response.json({
              result: {
                deployments: [
                  {
                    id: 'dep-corrupt',
                    versions: [{ percentage: 100, version_id: 'not-a-uuid\nevil=1' }],
                  },
                ],
              },
              success: true,
            });
          })
        )
      )
    );
    expect(Exit.isFailure(badUuidExit)).toBe(true);
    expect(badUuidAttempts).toBe(1);

    // 403 Forbidden fails immediately without retrying.
    let forbiddenAttempts = 0;
    const forbiddenExit = await Effect.runPromiseExit(
      rollbackWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        maxAttempts: 3,
        retryDelay: Duration.millis(1),
        scriptName: 'lpst-api-prod',
        versionId: VERSION_OLD,
      }).pipe(
        Effect.provide(
          mockHttpLayer(() => {
            forbiddenAttempts += 1;

            return new Response('forbidden', { status: 403 });
          })
        )
      )
    );
    expect(Exit.isFailure(forbiddenExit)).toBe(true);
    expect(forbiddenAttempts).toBe(1);

    // Transient 503 during rollback retries and succeeds; blank reason falls back to default message.
    let rollbackAttempts = 0;
    let lastRollbackBody = '';
    const recoveredRollback = await Effect.runPromise(
      rollbackWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        maxAttempts: 3,
        reason: '   ',
        retryDelay: Duration.millis(1),
        scriptName: 'lpst-api-prod',
        versionId: VERSION_OLD,
      }).pipe(
        Effect.provide(
          mockHttpLayer((req) => {
            rollbackAttempts += 1;
            lastRollbackBody =
              req.body._tag === 'Uint8Array' ? new TextDecoder().decode(req.body.body) : '';

            if (rollbackAttempts === 1) {
              return new Response('service unavailable', { status: 503 });
            }

            return Response.json({
              result: {
                id: 'dep-rollback-retry',
                versions: [{ percentage: 100, version_id: VERSION_OLD }],
              },
              success: true,
            });
          })
        )
      )
    );
    expect(recoveredRollback).toEqual({
      deploymentId: 'dep-rollback-retry',
      versionId: VERSION_OLD,
    });
    expect(rollbackAttempts).toBe(2);
    expect(JSON.parse(lastRollbackBody).annotations['workers/message']).toBe(
      'Automated CI rollback after failed release verification'
    );

    // Partial rollback response (wrong percentage or wrong version) fails loudly.
    const partialRollbackExit = await Effect.runPromiseExit(
      rollbackWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        maxAttempts: 2,
        retryDelay: Duration.millis(1),
        scriptName: 'lpst-api-prod',
        versionId: VERSION_OLD,
      }).pipe(
        Effect.provide(
          mockHttpLayer(() =>
            Response.json({
              result: {
                id: 'dep-partial',
                versions: [
                  { percentage: 50, version_id: VERSION_OLD },
                  { percentage: 50, version_id: VERSION_CANARY },
                ],
              },
              success: true,
            })
          )
        )
      )
    );
    expect(Exit.isFailure(partialRollbackExit)).toBe(true);
  });

  test('rollbackWorkerVersion shifts 100% traffic back with force=true and validates inputs strictly', async () => {
    let seenUrl = '';
    let seenMethod = '';
    let seenBody = '';

    const result = await Effect.runPromise(
      rollbackWorkerVersion({
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        reason: 'Health check failed on sha abcdef1',
        scriptName: 'lpst-restaurant-prod',
        versionId: VERSION_OLD,
      }).pipe(
        Effect.provide(
          mockHttpLayer((req) => {
            seenUrl = req.url;
            seenMethod = req.method;
            seenBody =
              req.body._tag === 'Uint8Array' ? new TextDecoder().decode(req.body.body) : '';

            return Response.json({
              result: {
                id: 'dep-rollback-1',
                versions: [{ percentage: 100, version_id: VERSION_OLD }],
              },
              success: true,
            });
          })
        )
      )
    );

    expect(result).toEqual({
      deploymentId: 'dep-rollback-1',
      versionId: VERSION_OLD,
    });
    expect(seenMethod).toBe('POST');
    expect(seenUrl).toBe(
      `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/workers/scripts/lpst-restaurant-prod/deployments?force=true`
    );
    expect(JSON.parse(seenBody)).toEqual({
      annotations: {
        'workers/message': 'Health check failed on sha abcdef1',
      },
      strategy: 'percentage',
      versions: [{ percentage: 100, version_id: VERSION_OLD }],
    });

    // Rejects unmanaged script names, malformed account IDs, empty tokens, and non-UUID version IDs.
    const badInputs = [
      {
        accountId: 'short',
        apiToken: TOKEN,
        scriptName: 'lpst-admin-prod',
        versionId: VERSION_OLD,
      },
      {
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        scriptName: 'some-other-worker',
        versionId: VERSION_OLD,
      },
      {
        accountId: ACCOUNT_ID,
        apiToken: Redacted.make(''),
        scriptName: 'lpst-admin-prod',
        versionId: VERSION_OLD,
      },
      {
        accountId: ACCOUNT_ID,
        apiToken: TOKEN,
        scriptName: 'lpst-admin-prod',
        versionId: 'not-a-uuid',
      },
    ];

    for (const input of badInputs) {
      const exit = await Effect.runPromiseExit(
        rollbackWorkerVersion(input).pipe(
          Effect.provide(mockHttpLayer(() => Response.json({ success: true })))
        )
      );
      expect(Exit.isFailure(exit)).toBe(true);
    }
  });

  test('cancels underlying response streams on 404, non-2xx, and declared oversized Content-Length without pulling chunks', async () => {
    const scenarios = [
      {
        headers: { 'content-length': '1024' },
        status: 404,
      },
      {
        headers: { 'content-length': '1024' },
        status: 503,
      },
      {
        headers: { 'content-length': String(512 * 1024) },
        status: 200,
      },
    ] as const;

    for (const scenario of scenarios) {
      let pulls = 0;
      let cancelled = false;

      const layer = mockHttpLayer(
        () =>
          new Response(
            new ReadableStream<Uint8Array>(
              {
                cancel() {
                  cancelled = true;
                },
                pull(controller) {
                  pulls += 1;
                  controller.enqueue(new Uint8Array(1024));
                },
              },
              { highWaterMark: 0 }
            ),
            { headers: scenario.headers, status: scenario.status }
          )
      );

      await Effect.runPromiseExit(
        captureLiveWorkerVersion({
          accountId: ACCOUNT_ID,
          apiToken: TOKEN,
          maxAttempts: 1,
          scriptName: 'lpst-restaurant-prod',
        }).pipe(Effect.provide(layer))
      );

      expect(cancelled).toBe(true);
      expect(pulls).toBe(0);
    }
  });

  test('runCli executes real HTTP capture, rollback, oversized-stream rejection, mid-body stall timeout, and CLI subprocess usage errors', async () => {
    let mode: 'normal' | 'oversized' | 'stall' = 'normal';
    let lastRollbackQuery = '';
    let lastRollbackPayload = '';

    const fakeCloudflare = Bun.serve({
      fetch: async (req) => {
        const url = new URL(req.url);

        if (req.headers.get('authorization') !== 'Bearer cf-test-token-secret') {
          return new Response('unauthorized', { status: 401 });
        }

        if (req.method === 'GET' && mode === 'oversized') {
          return new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(new TextEncoder().encode('x'.repeat(300 * 1024)));
                controller.close();
              },
            }),
            { headers: { 'content-type': 'application/json' }, status: 200 }
          );
        }

        if (req.method === 'GET' && mode === 'stall') {
          return new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(new TextEncoder().encode('{"result":'));
              },
            }),
            { headers: { 'content-type': 'application/json' }, status: 200 }
          );
        }

        if (req.method === 'GET') {
          return Response.json({
            result: {
              deployments: [
                {
                  created_on: '2026-12-17T10:00:00.000Z',
                  id: 'dep-live',
                  versions: [{ percentage: 100, version_id: VERSION_OLD }],
                },
              ],
            },
            success: true,
          });
        }

        lastRollbackQuery = url.search;
        lastRollbackPayload = await req.text();

        return Response.json({
          result: {
            id: 'dep-rolled-back',
            versions: [{ percentage: 100, version_id: VERSION_OLD }],
          },
          success: true,
        });
      },
      hostname: '127.0.0.1',
      port: 0,
    });

    try {
      const apiBaseUrl = `http://127.0.0.1:${fakeCloudflare.port}`;
      const baseEnv = {
        CLOUDFLARE_ACCOUNT_ID: ACCOUNT_ID,
        CLOUDFLARE_API_TOKEN: 'cf-test-token-secret',
        WORKER_NAME: 'lpst-restaurant-prod',
      };

      const baseLayer = Layer.mergeAll(
        FetchHttpClient.layer,
        ConfigProvider.layer(ConfigProvider.fromEnvRecord(baseEnv))
      );

      const captureExit = await Effect.runPromiseExit(
        runCli('capture', { apiBaseUrl }).pipe(Effect.provide(baseLayer))
      );
      expect(Exit.isSuccess(captureExit)).toBe(true);

      const rollbackExit = await Effect.runPromiseExit(
        runCli('rollback', { apiBaseUrl }).pipe(
          Effect.provide([
            FetchHttpClient.layer,
            ConfigProvider.layer(
              ConfigProvider.fromEnvRecord({
                ...baseEnv,
                ROLLBACK_REASON: 'Verify failed',
                ROLLBACK_VERSION_ID: VERSION_OLD,
              })
            ),
          ])
        )
      );
      expect(Exit.isSuccess(rollbackExit)).toBe(true);
      expect(lastRollbackQuery).toBe('?force=true');
      expect(JSON.parse(lastRollbackPayload)).toEqual({
        annotations: { 'workers/message': 'Verify failed' },
        strategy: 'percentage',
        versions: [{ percentage: 100, version_id: VERSION_OLD }],
      });

      mode = 'oversized';
      const oversizedExit = await Effect.runPromiseExit(
        runCli('capture', { apiBaseUrl }).pipe(Effect.provide(baseLayer))
      );
      expect(Exit.isFailure(oversizedExit)).toBe(true);

      mode = 'stall';
      const stallExit = await Effect.runPromiseExit(
        runCli('capture', { apiBaseUrl, maxAttempts: 1, timeout: Duration.millis(80) }).pipe(
          Effect.provide(baseLayer)
        )
      );
      expect(Exit.isFailure(stallExit)).toBe(true);
    } finally {
      await fakeCloudflare.stop(true);
    }

    // Real subprocess invocation fails cleanly with exit 1 on missing/invalid CLI args.
    const scriptPath = path.resolve(import.meta.dirname, 'worker-rollback.ts');
    const usageProc = spawnSync(process.execPath, [scriptPath], { encoding: 'utf-8' });
    expect(usageProc.status).toBe(1);
    expect(usageProc.stderr).toContain('Usage: bun src/worker-rollback.ts <capture|rollback>');

    const missingEnvProc = spawnSync(process.execPath, [scriptPath, 'capture'], {
      encoding: 'utf-8',
      env: {},
    });
    expect(missingEnvProc.status).toBe(1);
    expect(missingEnvProc.stderr).toContain('CLOUDFLARE_ACCOUNT_ID is required');
  });
});
