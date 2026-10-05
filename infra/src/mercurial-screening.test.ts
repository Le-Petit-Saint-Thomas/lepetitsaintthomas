import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import * as pulumi from '@pulumi/pulumi';
import { specialSecretSig, specialSigKey } from '@pulumi/pulumi/runtime/rpc.js';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { isString } from './config.js';
import type { ConfigurationValue } from './config.js';
import { createMercurialScreening, readMercurialScreeningConfig } from './mercurial-screening.js';

const secretKey = 'synthetic_clef_key_with_32_characters';
const settings = { enabled: true, workersDevSubdomain: 'synthetic-account' };
const resources: pulumi.runtime.MockResourceArgs[] = [];
const resourceOptions: Record<string, pulumi.ResourceOptions> = {};

beforeAll(async () => {
  await pulumi.runtime.setMocks(
    {
      call(args) {
        throw new Error(`Unexpected provider invocation: ${args.token}`);
      },
      newResource(args) {
        resources.push(args);
        return { id: `synthetic-${args.name}`, state: args.inputs };
      },
    },
    'mercurial-screening-test',
    'prod',
    false
  );
});
const configure = (values: Record<string, ConfigurationValue>) =>
  pulumi.runtime.setAllConfig(
    Object.fromEntries(
      Object.entries(values).map(([name, value]) => [
        `mercurial-screening-test:${name}`,
        isString(value) ? value : JSON.stringify(value),
      ])
    )
  );
beforeEach(() => configure({}));

describe('optional Mercurial screening configuration', () => {
  it('remains absent when not enabled', () => {
    expect(readMercurialScreeningConfig()).toBeUndefined();
    configure({ mercurialScreening: { enabled: false } });
    expect(readMercurialScreeningConfig()).toBeUndefined();
  });

  it('keeps the auth key secret and binds the fixed Worker name to the existing account subdomain', async () => {
    configure({ mercurialClefKey: secretKey, mercurialScreening: settings });
    const config = readMercurialScreeningConfig();
    assert.ok(config);
    expect(config?.workerName).toBe('lpst-mercurial-invoice-screening');
    expect(config?.workersDevSubdomain).toBe('synthetic-account');
    expect(await pulumi.isSecret(config.key)).toBe(true);
  });

  it.each([
    null,
    [],
    'PRIVATE_SETTING_SENTINEL',
    { enabled: 'yes' },
    { enabled: true },
    { enabled: true, workersDevSubdomain: 'PRIVATE_HOST_SENTINEL.invalid' },
    { enabled: true, workerName: 'other-worker', workersDevSubdomain: 'synthetic-account' },
    { authKey: 'PRIVATE_KEY_SENTINEL', enabled: true, workersDevSubdomain: 'synthetic-account' },
    { enabled: false, workersDevSubdomain: 'https://private.example' },
  ])('rejects invalid settings without echoing credentials or hostnames %#', (raw) => {
    configure({ mercurialClefKey: secretKey, mercurialScreening: raw });
    expect(() => readMercurialScreeningConfig()).toThrow(
      /Invalid Mercurial screening configuration/u
    );
    assert.throws(readMercurialScreeningConfig, {
      message:
        /^Invalid Mercurial screening configuration: (?:settings|enabled|workerName|workersDevSubdomain)$/u,
    });
  });

  it('requires the separately configured Pulumi secret when enabled', () => {
    configure({ mercurialScreening: settings });
    expect(() => readMercurialScreeningConfig()).toThrow(/mercurialClefKey/u);
  });

  it('rejects an invalid secret through Pulumi serialization without disclosing its value', () => {
    // A failing Pulumi apply rejects several internal output promises; isolate
    // the real engine serialization boundary like the other stack fixtures.
    const program = String.raw`
      import * as pulumi from '@pulumi/pulumi';
      import { readMercurialScreeningConfig } from './src/mercurial-screening.ts';
      await pulumi.runtime.setMocks({
        call() { throw new Error('Unexpected provider invocation'); },
        newResource() { throw new Error('Unexpected resource registration'); },
      }, 'mercurial-screening-test', 'prod', false);
      pulumi.runtime.setAllConfig({
        'mercurial-screening-test:mercurialScreening': JSON.stringify({ enabled: true, workersDevSubdomain: 'synthetic-account' }),
        'mercurial-screening-test:mercurialClefKey': 'PRIVATE_INVALID_KEY_SENTINEL',
      });
      const config = readMercurialScreeningConfig();
      await pulumi.runtime.serializeProperties('screening-key-test', { key: config.key });
    `;
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => !/^(?:PULUMI_|CLOUDFLARE_|HCLOUD_|AWS_)/u.test(name)
      )
    );
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--input-type=module', '-e', program],
      {
        cwd: fileURLToPath(new URL('../', import.meta.url)),
        encoding: 'utf-8',
        env,
        timeout: 30_000,
      }
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Invalid Mercurial screening configuration: mercurialClefKey');
    expect(result.stderr).not.toContain('PRIVATE_INVALID_KEY_SENTINEL');
  });
});

it('registers protected AI-bound screening resources without source logs or preview URLs', async () => {
  configure({ mercurialClefKey: secretKey, mercurialScreening: settings });
  const config = readMercurialScreeningConfig();
  assert.ok(config);
  const outputs = await pulumi.runtime.runInPulumiStack(() => {
    pulumi.runtime.registerStackTransformation((args): undefined => {
      resourceOptions[args.name] = args.opts;
    });
    return Promise.resolve(createMercurialScreening(config, 'a'.repeat(32)));
  });
  expect(outputs).toEqual({
    screeningUrl: 'https://lpst-mercurial-invoice-screening.synthetic-account.workers.dev/screen',
    workerName: 'lpst-mercurial-invoice-screening',
  });
  const ownResources = resources.filter((resource) =>
    resource.name.startsWith('lpst-mercurial-invoice-screening')
  );
  expect(ownResources).toHaveLength(2);
  for (const resource of ownResources) {
    expect(resourceOptions[resource.name]?.protect).toBe(true);
  }
  const worker = ownResources.find(
    (resource) => resource.type === 'cloudflare:index/workersScript:WorkersScript'
  );
  assert.ok(worker);
  expect(worker.inputs.accountId).toBe('a'.repeat(32));
  expect(worker.inputs.bindings[specialSigKey]).toBe(specialSecretSig);
  const bindings = worker.inputs.bindings.value;
  expect(bindings[0]).toEqual({ name: 'AI', type: 'ai' });
  const [, auth] = bindings;
  expect(auth.name).toBe('MERCURIAL_CLEF_KEY');
  expect(auth.type).toBe('secret_text');
  // The provider input is secret-bearing; no key is embedded in source/outputs.
  expect(JSON.stringify(auth.text)).toContain(secretKey);
  expect(worker.inputs.content).not.toContain(secretKey);
  expect(worker.inputs.mainModule).toBe('index.mjs');
  expect(worker.inputs.observability).toEqual({
    enabled: false,
    logs: { enabled: false, invocationLogs: false, persist: false },
    traces: { enabled: false },
  });
  expect(worker.inputs.logpush).toBe(false);
  const endpoint = ownResources.find(
    (resource) => resource.type === 'cloudflare:index/workersScriptSubdomain:WorkersScriptSubdomain'
  );
  assert.ok(endpoint);
  expect(endpoint.inputs.enabled).toBe(true);
  expect(endpoint.inputs.previewsEnabled).toBe(false);
  expect(JSON.stringify(outputs)).not.toContain(secretKey);
});
