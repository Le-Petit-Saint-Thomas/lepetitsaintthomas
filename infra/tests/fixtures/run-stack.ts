import * as pulumi from '@pulumi/pulumi';

// Execute the real entrypoint in a fresh runtime; only the engine/provider
// boundary is mocked. No cloud CLI, provider plugin or credentials are needed.
const config = JSON.parse(process.env.LPST_TEST_CONFIG ?? '{}') as Record<
  string,
  unknown
>;
type FixtureState = {
  previous?: {
    resources: pulumi.runtime.MockResourceArgs[];
    providerIds: Record<string, string>;
  };
  existingDns?: string[];
  existingSshKeys?: Record<string, string>;
};
const fixture = JSON.parse(
  process.env.LPST_PROVIDER_FIXTURE ?? '{}',
) as FixtureState;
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
      // Model the engine's already-managed URNs and provider-side existence.
      // A removed AAAA has neither a managed URN nor a valid original import ID.
      const previous = fixture.previous?.resources.find(
        (resource) =>
          resource.name === args.name && resource.type === args.type,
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
        if (existingId && args.id !== existingId)
          throw new Error('ssh_key_fingerprint_already_exists');
      }
      const id =
        (previous && fixture.previous?.providerIds[args.name]) ||
        args.id ||
        (args.type === 'hcloud:index/primaryIp:PrimaryIp'
          ? '101'
          : args.type === 'cloudflare:index/dnsRecord:DnsRecord'
            ? `new-dns-${args.name}`
            : '201');
      providerIds[args.name] = id;
      return {
        id,
        state: {
          ...args.inputs,
          stdout: JSON.stringify({
            pushUrl:
              'https://monitoring.lepetitsaintthomas.com/api/push/FIXTURE_PRIVATE_PUSH_TOKEN',
          }),
          stderr: '',
          ipAddress: '203.0.113.10',
          ipv4Address: '203.0.113.10',
        },
      };
    },
  },
  'lepetitsaintthomas',
  'prod',
  false,
);
pulumi.runtime.setAllConfig(
  Object.fromEntries(
    Object.entries(config).map(([key, value]) => [
      `lepetitsaintthomas:${key}`,
      typeof value === 'string' ? value : JSON.stringify(value),
    ]),
  ),
);

const outputs = await pulumi.runtime.runInPulumiStack(async () => {
  pulumi.runtime.registerStackTransformation((args) => {
    options[args.name] = {
      protect: args.opts.protect,
      ignoreChanges: args.opts.ignoreChanges,
      import: (args.opts as pulumi.CustomResourceOptions).import,
      retainOnDelete: args.opts.retainOnDelete,
      additionalSecretOutputs: (args.opts as pulumi.CustomResourceOptions)
        .additionalSecretOutputs,
      customTimeouts: args.opts.customTimeouts,
    };
    return undefined;
  });
  return await import('../../index.js');
});
await pulumi.runtime.disconnect();
console.log(
  `LPST_MOCK_RESULT=${JSON.stringify({ resources, options, outputs, providerIds })}`,
);
