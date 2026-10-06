import assert from 'node:assert/strict';

import { specialSecretSig, specialSigKey } from '@pulumi/pulumi/runtime/rpc.js';
import { expect, test } from 'vitest';

import { baseConfig, publicKey, run, runStack } from '../test-support/stack.js';
import type { StackResult } from '../test-support/stack.js';

const redirects = [
  'https://mercurial.lepetitsaintthomas.com/api/auth/callback/google',
  'https://mercurial.lepetitsaintthomas.com/api/mailboxes/google/callback',
];
const client = {
  web: {
    client_id: '961596795254-synthetic.apps.googleusercontent.com',
    client_secret: 'PRIVATE_GOOGLE_SECRET_SENTINEL',
    javascript_origins: ['https://mercurial.lepetitsaintthomas.com'],
    project_id: 'mercurial-510806',
    redirect_uris: redirects,
  },
};
const google = { enabled: true, reconcileGeneration: 'bootstrap' };
const runtime = {
  enabled: true,
  reconcileGeneration: 'existing-runtime',
  sshHostKey: publicKey(4),
};

test('optional Google activation enables only Gmail in the verified existing organization project', () => {
  const stack = runStack({ ...baseConfig, mercurialGoogle: google });
  const gmail = stack.resources.find(
    (resource) => resource.type === 'gcp:projects/service:Service'
  );
  assert.ok(gmail);
  expect(gmail.inputs).toMatchObject({
    disableDependentServices: false,
    disableOnDestroy: false,
    project: 'mercurial-510806',
    service: 'gmail.googleapis.com',
  });
  expect(stack.options[gmail.name].protect).toBe(true);
  expect(stack.options[gmail.name].retainOnDelete).toBe(true);
  expect(stack.outputs.mercurialGoogle).toMatchObject({
    audience: 'External',
    clientConfigured: false,
    organizationId: '751760237350',
    projectId: 'mercurial-510806',
    projectNumber: '961596795254',
    requiredRedirectUris: redirects,
  });
  expect(stack.resources.some((resource) => resource.type === 'command:local:Command')).toBe(false);
  expect(
    stack.resources.some((resource) =>
      /oauthClient|iap\/|organizations\/project/iu.test(resource.type)
    )
  ).toBe(false);
});

test('one validated encrypted client supplies only the existing runtime without contacting Neon', () => {
  const stack = runStack({
    ...baseConfig,
    mercurialGoogle: google,
    mercurialGoogleOAuthClient: JSON.stringify(client),
    mercurialRuntime: runtime,
    mercurialRuntimeEnv:
      'DATABASE_URL=PRIVATE_DATABASE_SENTINEL\nGOOGLE_CLIENT_ID=old-client\nGOOGLE_CLIENT_SECRET=old-secret\nAUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com\nGMAIL_TOKEN_ENCRYPTION_KEY=RETAINED_KEY\n',
    mercurialRuntimeSshPrivateKey: 'PRIVATE_SSH_SENTINEL',
  });
  const auth = stack.resources.find((resource) => resource.type === 'command:local:Command');
  const installed = stack.resources.find((resource) => resource.type === 'command:remote:Command');
  assert.ok(installed);
  expect(auth).toBeUndefined();
  expect(installed.inputs.logging).toBe('none');
  expect(installed.inputs.stdin[specialSigKey]).toBe(specialSecretSig);
  const { environment } = JSON.parse(installed.inputs.stdin.value);
  expect(environment).toContain(`GOOGLE_CLIENT_ID=${client.web.client_id}\n`);
  expect(environment).toContain(`GOOGLE_CLIENT_SECRET=${client.web.client_secret}\n`);
  expect(environment).toContain('AUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com\n');
  expect(environment).toContain('GMAIL_TOKEN_ENCRYPTION_KEY=RETAINED_KEY\n');
  expect(environment).not.toContain('old-client');
  expect(stack.outputs.mercurialGoogle?.clientConfigured).toBe(true);
  expect(JSON.stringify(stack.outputs)).not.toContain(client.web.client_secret);
});

test.each([
  { ...client, web: { ...client.web, project_id: 'wrong-project' } },
  { ...client, web: { ...client.web, client_id: '123-other.apps.googleusercontent.com' } },
  { ...client, web: { ...client.web, redirect_uris: redirects.slice(0, 1) } },
  {
    ...client,
    web: { ...client.web, redirect_uris: [...redirects, 'https://unexpected.example/callback'] },
  },
  { ...client, web: { ...client.web, client_secret: 'PRIVATE\nINJECTED_SENTINEL' } },
])(
  'rejects wrong-project, missing callbacks and unsafe client material before provider changes %#',
  (credential) => {
    const result = run({
      ...baseConfig,
      mercurialGoogle: google,
      mercurialGoogleOAuthClient: JSON.stringify(credential),
      mercurialRuntime: runtime,
      mercurialRuntimeEnv: 'AUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com\n',
      mercurialRuntimeSshPrivateKey: 'PRIVATE_SSH_SENTINEL',
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Invalid Mercurial Google configuration');
    expect(result.stderr).not.toContain('PRIVATE_GOOGLE_SECRET_SENTINEL');
    expect(result.stderr).not.toContain('INJECTED_SENTINEL');
  }
);

test('refuses a project moved outside the expected organization', () => {
  const result = run(
    { ...baseConfig, mercurialGoogle: google },
    {
      googleProject: {
        number: '961596795254',
        orgId: 'other-organization',
        projectId: 'mercurial-510806',
      },
    }
  );
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('Invalid Mercurial Google configuration: organization project');
});

test('uses literal Compose raw values so multiline quotes cannot hide a different sign-in domain', () => {
  const result = run({
    ...baseConfig,
    mercurialGoogle: google,
    mercurialGoogleOAuthClient: JSON.stringify(client),
    mercurialRuntime: runtime,
    mercurialRuntimeEnv: 'OPTIONAL_NOTE="\nAUTH_ALLOWED_DOMAIN=outside.test\nOPTIONAL_NOTE_END="\n',
    mercurialRuntimeSshPrivateKey: 'PRIVATE_SSH_SENTINEL',
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('Invalid Mercurial Google configuration: AUTH_ALLOWED_DOMAIN');
  const line = result.stdout
    .split('\n')
    .find((candidate) => candidate.startsWith('LPST_MOCK_RESULT='));
  assert.ok(line, 'mocked entrypoint must report the resources registered before rejection');
  const stack: StackResult = JSON.parse(line.slice('LPST_MOCK_RESULT='.length));
  expect(
    stack.resources.filter((resource) =>
      ['gcp:projects/service:Service', 'command:local:Command', 'command:remote:Command'].includes(
        resource.type
      )
    )
  ).toEqual([]);
});
