import * as pulumi from '@pulumi/pulumi';

// Execute the real entrypoint in a fresh runtime; only the engine/provider
// boundary is mocked. No cloud CLI, provider plugin or credentials are needed.
const config = JSON.parse(process.env.LPST_TEST_CONFIG ?? '{}') as Record<string, unknown>;
const resources: pulumi.runtime.MockResourceArgs[] = [];
const options: Record<string, { protect?: boolean; ignoreChanges?: string[]; import?: string }> = {};
await pulumi.runtime.setMocks({
  call(args) { throw new Error(`Unexpected provider invocation: ${args.token}`); },
  newResource(args) {
    resources.push(args);
    const id = args.id || (args.type === 'hcloud:index/primaryIp:PrimaryIp' ? '101' : '201');
    return { id, state: { ...args.inputs, ipAddress: '203.0.113.10', ipv4Address: '203.0.113.10' } };
  },
}, 'lepetitsaintthomas', 'prod', false);
pulumi.runtime.setAllConfig(Object.fromEntries(Object.entries(config).map(([key, value]) => [
  `lepetitsaintthomas:${key}`, typeof value === 'string' ? value : JSON.stringify(value),
])));

const outputs = await pulumi.runtime.runInPulumiStack(async () => {
  pulumi.runtime.registerStackTransformation(args => {
    options[args.name] = {
      protect: args.opts.protect,
      ignoreChanges: args.opts.ignoreChanges,
      import: (args.opts as pulumi.CustomResourceOptions).import,
    };
    return undefined;
  });
  return await import('../../index.js');
});
await pulumi.runtime.disconnect();
console.log(`LPST_MOCK_RESULT=${JSON.stringify({ resources, options, outputs })}`);
