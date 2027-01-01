import * as pulumi from '@pulumi/pulumi';

import { isString } from '../src/config.js';
import type { FixtureConfiguration } from './stack-types.js';

const isPlainObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFixtureConfiguration = (value: unknown): value is FixtureConfiguration =>
  isPlainObject(value);

const isFixtureState = (value: unknown): value is FixtureState => isPlainObject(value);

// Execute the real entrypoint in a fresh runtime; only the engine/provider
// boundary is mocked. No cloud CLI, provider plugin or credentials are needed.
const rawConfig: unknown = JSON.parse(process.env.LPST_TEST_CONFIG ?? '{}');

if (!isFixtureConfiguration(rawConfig)) {
  throw new Error('LPST_TEST_CONFIG must be a JSON object');
}

const config: FixtureConfiguration = rawConfig;

interface FixtureState {
  previous?: {
    resources: pulumi.runtime.MockResourceArgs[];
    providerIds: Record<string, string>;
  };
  existingDns?: string[];
}

const rawFixture: unknown = JSON.parse(process.env.LPST_PROVIDER_FIXTURE ?? '{}');

if (!isFixtureState(rawFixture)) {
  throw new Error('LPST_PROVIDER_FIXTURE must be a JSON object');
}

const fixture: FixtureState = rawFixture;
const resources: pulumi.runtime.MockResourceArgs[] = [];
const providerIds: Record<string, string> = {};
const options: Record<string, pulumi.CustomResourceOptions> = {};

await pulumi.runtime.setMocks(
  {
    call(args) {
      throw new Error(`Unexpected provider invocation: ${args.token}`);
    },
    newResource(args) {
      resources.push(args);

      const previous = fixture.previous?.resources.find(
        (resource) => resource.name === args.name && resource.type === args.type
      );

      if (
        !previous &&
        args.type === 'cloudflare:index/dnsRecord:DnsRecord' &&
        args.id &&
        fixture.existingDns &&
        !fixture.existingDns.includes(args.id)
      ) {
        throw new Error('DNS import not found: resource was deleted');
      }

      const inputs: object = isPlainObject(args.inputs) ? args.inputs : {};
      const fallbackId =
        args.type === 'cloudflare:index/dnsRecord:DnsRecord' ? `new-dns-${args.name}` : '201';
      const id = (previous && fixture.previous?.providerIds[args.name]) || args.id || fallbackId;
      providerIds[args.name] = id;

      return {
        id,
        state: {
          ...inputs,
          secret: 'mock-turnstile-secret',
          sitekey: 'mock-turnstile-sitekey',
        },
      };
    },
  },
  'lepetitsaintthomas',
  'prod',
  false
);

pulumi.runtime.setAllConfig(
  Object.fromEntries(
    Object.entries(config).map(([key, value]) => [
      `lepetitsaintthomas:${key}`,
      isString(value) ? value : JSON.stringify(value),
    ])
  )
);

const outputs = await pulumi.runtime.runInPulumiStack(async () => {
  pulumi.runtime.registerStackTransformation((args): undefined => {
    // SAFETY: CustomResource instances receive CustomResourceOptions from the Pulumi engine; component resources have no custom provider options.
    const resourceOptions =
      args.resource instanceof pulumi.CustomResource
        ? (args.opts as pulumi.CustomResourceOptions)
        : undefined;

    options[args.name] = {
      additionalSecretOutputs: resourceOptions?.additionalSecretOutputs,
      customTimeouts: args.opts.customTimeouts,
      ignoreChanges: args.opts.ignoreChanges,
      import: resourceOptions?.import,
      protect: args.opts.protect,
      retainOnDelete: args.opts.retainOnDelete,
    };
  });

  return await import('../index.js');
});

await pulumi.runtime.disconnect();

process.stdout.write(
  `LPST_MOCK_RESULT=${JSON.stringify({ options, outputs, providerIds, resources })}\n`
);

process.exit(0);
