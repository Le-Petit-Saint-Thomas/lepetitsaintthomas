import * as pulumi from '@pulumi/pulumi';

import { isString } from '../src/config.js';
import type { FixtureConfiguration } from './stack-types.js';

// Execute the real entrypoint in a fresh runtime; only the engine/provider
// boundary is mocked. No cloud CLI, provider plugin or credentials are needed.
const config: FixtureConfiguration = JSON.parse(process.env.LPST_TEST_CONFIG ?? '{}');
interface FixtureState {
  googleProject?: { projectId: string; number: string; orgId: string };
  previous?: {
    resources: pulumi.runtime.MockResourceArgs[];
    providerIds: Record<string, string>;
  };
  existingDns?: string[];
  existingSshKeys?: Record<string, string>;
}
const fixture: FixtureState = JSON.parse(process.env.LPST_PROVIDER_FIXTURE ?? '{}');
const resources: pulumi.runtime.MockResourceArgs[] = [];
const providerIds: Record<string, string> = {};
const options: Record<string, pulumi.CustomResourceOptions> = {};
await pulumi.runtime.setMocks(
  {
    call(args) {
      if (args.token === 'gcp:organizations/getProject:getProject') {
        if (args.inputs.projectId !== 'mercurial-510806') {
          throw new Error('Unexpected Google project');
        }
        return (
          fixture.googleProject ?? {
            number: '961596795254',
            orgId: '751760237350',
            projectId: 'mercurial-510806',
          }
        );
      }
      throw new Error(`Unexpected provider invocation: ${args.token}`);
    },
    newResource(args) {
      resources.push(args);
      // Model the engine's already-managed URNs and provider-side existence.
      // A removed AAAA has neither a managed URN nor a valid original import ID.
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
      if (!previous && args.type === 'hcloud:index/sshKey:SshKey') {
        const existingId = fixture.existingSshKeys?.[args.inputs.publicKey];
        if (existingId && args.id !== existingId) {
          throw new Error('ssh_key_fingerprint_already_exists');
        }
      }
      let fallbackId = '201';
      if (args.type === 'hcloud:index/primaryIp:PrimaryIp') {
        fallbackId = '101';
      } else if (args.type === 'cloudflare:index/dnsRecord:DnsRecord') {
        fallbackId = `new-dns-${args.name}`;
      }
      const id = (previous && fixture.previous?.providerIds[args.name]) || args.id || fallbackId;
      providerIds[args.name] = id;
      return {
        id,
        state: {
          ...args.inputs,
          ipAddress: '203.0.113.10',
          ipv4Address: '203.0.113.10',
          stderr: '',
          stdout: JSON.stringify({
            pushUrl:
              'https://monitoring.lepetitsaintthomas.com/api/push/FIXTURE_PRIVATE_PUSH_TOKEN',
          }),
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
console.log(`LPST_MOCK_RESULT=${JSON.stringify({ options, outputs, providerIds, resources })}`);
