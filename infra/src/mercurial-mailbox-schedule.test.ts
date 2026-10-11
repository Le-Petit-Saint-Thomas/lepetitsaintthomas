import assert from 'node:assert/strict';

import { test } from 'vitest';

import { baseConfig, publicKey, run, runStack } from '../test-support/stack.js';

const config = {
  ...baseConfig,
  mercurialCodex: {
    bindings: ['admin@lepetitsaintthomas.com', 'david.bourmaud@gmail.com'].map(
      (emailAddress, index) => ({
        emailAddress,
        establishmentId: 'existing-establishment',
        googleAccountId: `google-${index}`,
        linkId: `link_${index}`,
        mailboxId: `mailbox-${index}`,
        ownerUserId: 'existing-owner',
      })
    ),
    reconcileGeneration: 'initial',
  },
  mercurialMailboxSchedule: { enabled: true, reconcileGeneration: 'initial' },
  mercurialRuntime: { enabled: true, reconcileGeneration: 'initial', sshHostKey: publicKey(4) },
  mercurialRuntimeEnv: 'GMAIL_CRON_SECRET=CRON_SECRET_SENTINEL\n',
  mercurialRuntimeSshPrivateKey: 'PRIVATE_KEY_SENTINEL',
};
const scheduler = (configuration = config) =>
  runStack(configuration)
    .resources.filter((resource) => resource.type === 'command:remote:Command')
    .find((resource) => resource.name === 'lpst-mercurial-mailbox-schedule');

test('the absent mailbox schedule leaves existing infrastructure without a scheduler', () => {
  const stack = runStack(baseConfig);
  assert.ok(
    stack.resources.every((resource) => resource.name !== 'lpst-mercurial-mailbox-schedule')
  );
});

test('mailbox scheduling is a protected retained reconciliation on the existing pinned root connection', () => {
  const stack = runStack(config);
  const resource = stack.resources.find(
    (candidate) => candidate.name === 'lpst-mercurial-mailbox-schedule'
  );
  assert.ok(resource);
  assert.equal(resource.type, 'command:remote:Command');
  assert.equal(resource.inputs.connection.value.host, stack.outputs.publicIpv4);
  assert.equal(resource.inputs.connection.value.user, 'root');
  assert.equal(
    resource.inputs.connection.value.hostKey,
    publicKey(4).split(' ').slice(0, 2).join(' ')
  );
  assert.equal(resource.inputs.logging, 'none');
  assert.equal(resource.inputs.addPreviousOutputInEnv, false);
  assert.equal(resource.inputs.create, resource.inputs.update);
  assert.equal(resource.inputs.delete, undefined);
  assert.equal(stack.options[resource.name].protect, true);
  assert.equal(stack.options[resource.name].retainOnDelete, true);
  assert.deepEqual(stack.options[resource.name].ignoreChanges, ['triggers']);
  assert.doesNotMatch(
    resource.inputs.create + resource.inputs.stdin.value + JSON.stringify(stack.outputs),
    /CRON_SECRET_SENTINEL|PRIVATE_KEY_SENTINEL/u
  );
});

test('explicit disable and generation changes update the same protected scheduler without replacement', () => {
  const enabled = scheduler();
  const disabled = scheduler({
    ...config,
    mercurialMailboxSchedule: { enabled: false, reconcileGeneration: 'disabled' },
  });
  const reconciled = scheduler({
    ...config,
    mercurialMailboxSchedule: { enabled: true, reconcileGeneration: 'next' },
  });
  assert.ok(enabled && disabled && reconciled);
  assert.equal(enabled.name, disabled.name);
  assert.notEqual(enabled.inputs.update, disabled.inputs.update);
  assert.notEqual(enabled.inputs.update, reconciled.inputs.update);
});

test('invalid schedule metadata or missing runtime fails before scheduler registration without secret output', () => {
  for (const mercurialMailboxSchedule of [
    null,
    [],
    { enabled: 'yes', reconcileGeneration: 'initial' },
    { enabled: true },
    { enabled: true, reconcileGeneration: ';injected' },
    { cron: '* * * * *', enabled: true, reconcileGeneration: 'initial' },
  ]) {
    const result = run({ ...config, mercurialMailboxSchedule });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Invalid Mercurial mailbox schedule configuration/u);
    assert.doesNotMatch(result.stderr, /CRON_SECRET_SENTINEL|PRIVATE_KEY_SENTINEL/u);
  }
  const result = run({ ...baseConfig, mercurialMailboxSchedule: config.mercurialMailboxSchedule });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Invalid Mercurial mailbox schedule configuration/u);
});

test('Codex uses the retained scheduler, calendar-only artifacts and installed runner dependency', () => {
  const bindings = ['admin@lepetitsaintthomas.com', 'david.bourmaud@gmail.com'].map(
    (emailAddress, index) => ({
      emailAddress,
      establishmentId: 'existing-establishment',
      googleAccountId: `google-${index}`,
      linkId: `link_PRIVATE_SENTINEL_${index}`,
      mailboxId: `mailbox-${index}`,
      ownerUserId: 'existing-owner',
    })
  );
  const configuration = {
    ...config,
    mercurialCodex: { bindings, reconcileGeneration: 'initial' },
    mercurialMailboxSchedule: {
      ...config.mercurialMailboxSchedule,
      enabled: false,
      runner: 'codex',
    },
  };
  const resource = scheduler(configuration);
  assert.ok(resource);
  assert.match(resource.inputs.create, /false codex/u);
  const bundle = JSON.parse(resource.inputs.stdin.value);
  const service = bundle.files['systemd/lpst-mercurial-mailboxes.service'];
  const timer = bundle.files['systemd/lpst-mercurial-mailboxes.timer'];
  assert.match(service, /TimeoutStartSec=7500/u);
  assert.match(service, /Requires=lpst-mercurial-codex-runner.service/u);
  assert.match(service, /ExecStart=\/opt\/lpst-codex\/runtime\/run-mercurial-codex.sh/u);
  assert.match(timer, /OnCalendar=\*-\*-\* 03:00:00 UTC/u);
  assert.match(timer, /Persistent=true/u);
  assert.doesNotMatch(timer, /OnBootSec|OnUnitInactiveSec/u);
  assert.doesNotMatch(JSON.stringify(bundle), /PRIVATE_SENTINEL_0/u);
  for (const runner of ['http', 'unknown', null]) {
    assert.notEqual(
      run({ ...config, mercurialMailboxSchedule: { ...config.mercurialMailboxSchedule, runner } })
        .status,
      0
    );
  }
  assert.notEqual(
    run({
      ...config,
      mercurialCodex: undefined,
      mercurialMailboxSchedule: { ...config.mercurialMailboxSchedule, runner: 'codex' },
    }).status,
    0
  );
});
