import assert from 'node:assert/strict';

import { test } from 'vitest';

import { baseConfig, publicKey, run, runStack } from '../test-support/stack.js';

export const codexFixture = {
  ...baseConfig,
  mercurialCodex: {
    bindings: ['admin@lepetitsaintthomas.com', 'david.bourmaud@gmail.com'].map(
      (emailAddress, index) => ({
        emailAddress,
        establishmentId: 'existing-establishment',
        googleAccountId: `google-${index}`,
        linkId: `link_PRIVATE_SENTINEL_${index}`,
        mailboxId: `mailbox-${index}`,
        ownerUserId: 'existing-owner',
      })
    ),
    reconcileGeneration: 'initial',
  },
  mercurialRuntime: { enabled: true, reconcileGeneration: 'initial', sshHostKey: publicKey(4) },
  mercurialRuntimeEnv: 'INVOICE_AI_PROVIDER=codex-subscription\n',
  mercurialRuntimeSshPrivateKey: 'PRIVATE_KEY_SENTINEL',
};
test('absent Codex configuration creates no runner or account resource', () => {
  assert.ok(
    runStack(baseConfig).resources.every(
      (resource) => resource.name !== 'lpst-mercurial-codex-runtime'
    )
  );
});
test('Codex runtime is pinned, protected, retained and private across in-place binding updates', () => {
  const stack = runStack(codexFixture);
  const resource = stack.resources.find(
    (candidate) => candidate.name === 'lpst-mercurial-codex-runtime'
  );
  assert.ok(resource);
  assert.equal(resource.type, 'command:remote:Command');
  if (resource.type !== 'command:remote:Command') {
    throw new Error('wrong resource');
  }
  assert.equal(resource.inputs.connection.value.user, 'root');
  assert.equal(
    resource.inputs.connection.value.hostKey,
    publicKey(4).split(' ').slice(0, 2).join(' ')
  );
  assert.equal(resource.inputs.logging, 'none');
  assert.equal(resource.inputs.addPreviousOutputInEnv, false);
  assert.equal(resource.inputs.delete, undefined);
  assert.equal(stack.options[resource.name].protect, true);
  assert.equal(stack.options[resource.name].retainOnDelete, true);
  assert.deepEqual(stack.options[resource.name].ignoreChanges, ['triggers']);
  assert.doesNotMatch(
    resource.inputs.create + JSON.stringify(stack.outputs),
    /PRIVATE_SENTINEL|existing-owner|existing-establishment/u
  );
  assert.match(
    resource.inputs.create,
    /306865417d4ee7a927785852910a527f41e1e159add390ac5ae3accb67d44a13/u
  );
  assert.match(
    resource.inputs.create,
    /ac6cd6288f0e39f46a33eba1cfd37711651f14f33dbc73d6a1b82eb45e038cac/u
  );
  assert.ok(resource.inputs.stdin.value.includes('link_PRIVATE_SENTINEL'));
  const next = runStack({
    ...codexFixture,
    mercurialCodex: { ...codexFixture.mercurialCodex, reconcileGeneration: 'next' },
  });
  const updated = next.resources.find((candidate) => candidate.name === resource.name);
  assert.ok(updated?.type === 'command:remote:Command');
  assert.notEqual(updated.inputs.update, resource.inputs.update);
});
test('Codex requires existing runtime and exactly the two distinct, tenant-bound selected accounts', () => {
  const { bindings } = codexFixture.mercurialCodex;
  for (const mercurialCodex of [
    null,
    { bindings: [], reconcileGeneration: 'initial' },
    { bindings, reconcileGeneration: 'bad;command' },
    { bindings: [bindings[0], bindings[0]], reconcileGeneration: 'initial' },
    {
      bindings: [bindings[0], { ...bindings[1], ownerUserId: 'foreign-owner' }],
      reconcileGeneration: 'initial',
    },
    {
      bindings: [bindings[0], { ...bindings[1], emailAddress: 'foreign@example.test' }],
      reconcileGeneration: 'initial',
    },
  ]) {
    const result = run({ ...codexFixture, mercurialCodex });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Invalid Mercurial Codex configuration/u);
    assert.doesNotMatch(result.stderr, /PRIVATE_SENTINEL/u);
  }
  assert.notEqual(run({ ...baseConfig, mercurialCodex: codexFixture.mercurialCodex }).status, 0);
});
