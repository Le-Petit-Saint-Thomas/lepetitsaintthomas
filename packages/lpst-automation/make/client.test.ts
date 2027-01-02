import { Make } from '@makehq/sdk';
import type { JSONValue } from '@makehq/sdk';
import { Config, ConfigProvider, Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';

import {
  MakeClient,
  makeClient,
  MakeClientLive,
  MakeRequestFailed,
} from './client.ts';
import { compile } from './compile.ts';
import { giftCards } from './scenarios/gift-cards/scenario.ts';

const compiled = compile(giftCards);

class StubMake extends Make {
  readonly #respond: () => Response;

  constructor(respond: () => Response) {
    super('synthetic-placeholder', 'eu1.make.com');
    this.#respond = respond;
  }

  protected override handleRequest(): Promise<Response> {
    return Promise.resolve(this.#respond());
  }
}

const jsonResponse = (body: JSONValue, status = 200): Response =>
  new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json' },
    status,
  });

describe('makeClient.read', () => {
  it('returns the blueprint, scheduling, and version for a valid response', async () => {
    const client = makeClient(
      new StubMake(() =>
        jsonResponse({
          response: {
            blueprint: compiled,
            scheduling: giftCards.scheduling,
            version: 35,
          },
        })
      )
    );

    const live = await Effect.runPromise(client.read(giftCards.id));

    expect(live).toStrictEqual({
      blueprint: compiled,
      scheduling: giftCards.scheduling,
      version: 35,
    });
  });

  it('fails with MakeRequestFailed instead of dying on a malformed payload', async () => {
    const payloads = [
      null,
      {},
      { response: null },
      {
        response: {
          blueprint: { flow: [] },
          scheduling: { type: 'immediately' },
        },
      },
      { response: { blueprint: compiled, scheduling: {}, version: 1 } },
      {
        response: {
          blueprint: compiled,
          scheduling: giftCards.scheduling,
          version: 'bad',
        },
      },
    ];

    const errors = await Promise.all(
      payloads.map((payload) => {
        const client = makeClient(new StubMake(() => jsonResponse(payload)));

        return Effect.runPromise(Effect.flip(client.read(giftCards.id)));
      })
    );

    for (const error of errors) {
      expect(error).toBeInstanceOf(MakeRequestFailed);
      expect(error.operation).toBe('read');
      expect(error.scenarioId).toBe(giftCards.id);
    }
  });

  it('preserves HTTP status from MakeError', async () => {
    const client = makeClient(
      new StubMake(() => jsonResponse({ message: 'Rate limited' }, 429))
    );

    const error = await Effect.runPromise(
      Effect.flip(client.read(giftCards.id))
    );

    expect(error).toBeInstanceOf(MakeRequestFailed);
    expect(error.status).toBe(429);
    expect(error.message).toBe('Rate limited');
  });
});

const provideEnv = (env: Readonly<Record<string, string>>) =>
  Effect.provide(
    Effect.service(MakeClient),
    MakeClientLive.pipe(
      Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env)))
    )
  );

describe('MakeClientLive config validation', () => {
  it('accepts a non-empty key and a bare hostname zone', async () => {
    const exit = await Effect.runPromiseExit(
      provideEnv({
        MAKE_API_TOKEN: '  synthetic-value  ',
        MAKE_ZONE: 'us1.make.com',
      })
    );

    expect(exit._tag).toBe('Success');
  });

  it('rejects whitespace-only credentials and malformed zones', async () => {
    const invalidEnvs = [
      { MAKE_API_TOKEN: '   ' },
      { MAKE_API_TOKEN: 'synthetic-value', MAKE_ZONE: 'https://eu1.make.com' },
      { MAKE_API_TOKEN: 'synthetic-value', MAKE_ZONE: 'eu1.make.com/api' },
      { MAKE_API_TOKEN: 'synthetic-value', MAKE_ZONE: '   ' },
    ];

    const errors = await Promise.all(
      invalidEnvs.map((env) => Effect.runPromise(Effect.flip(provideEnv(env))))
    );

    for (const error of errors) {
      expect(error).toBeInstanceOf(Config.ConfigError);
    }
  });
});
