import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { specialSecretSig, specialSigKey } from '@pulumi/pulumi/runtime/rpc.js';
import { expect, test } from 'vitest';

import { baseConfig, publicKey, run, runStack } from '../test-support/stack.js';
import type { StackResult } from '../test-support/stack.js';

const redirects = [
  'https://mercurial.lepetitsaintthomas.com/api/auth/callback/google',
  'https://mercurial.lepetitsaintthomas.com/api/mailboxes/google/callback',
  'https://ep-blue-bar-b2hoxcib.neonauth.c-6.eu-central-1.aws.neon.tech/neondb/auth/callback/google',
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

test('one validated encrypted client supplies Neon and the existing runtime without exposing credentials', () => {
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
  assert.ok(auth && installed);
  expect(auth.inputs.logging).toBe('none');
  expect(auth.inputs.stdin[specialSigKey]).toBe(specialSecretSig);
  expect(JSON.parse(auth.inputs.stdin.value)).toMatchObject({
    clientId: client.web.client_id,
    clientSecret: client.web.client_secret,
  });
  const { environment } = JSON.parse(installed.inputs.stdin.value);
  expect(environment).toContain(`GOOGLE_CLIENT_ID=${client.web.client_id}\n`);
  expect(environment).toContain(`GOOGLE_CLIENT_SECRET=${client.web.client_secret}\n`);
  expect(environment).toContain('AUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com\n');
  expect(environment).toContain('GMAIL_TOKEN_ENCRYPTION_KEY=RETAINED_KEY\n');
  expect(environment).not.toContain('old-client');
  expect(stack.outputs.mercurialGoogle?.clientConfigured).toBe(true);
  expect(JSON.stringify(stack.outputs)).not.toContain(client.web.client_secret);
  expect(auth.inputs.create).not.toContain(client.web.client_secret);
  expect(stack.options[auth.name].protect).toBe(true);
  expect(stack.options[auth.name].retainOnDelete).toBe(true);
  expect(stack.options[auth.name].ignoreChanges).toEqual(['triggers']);
});

test.each([
  { ...client, web: { ...client.web, project_id: 'wrong-project' } },
  { ...client, web: { ...client.web, client_id: '123-other.apps.googleusercontent.com' } },
  { ...client, web: { ...client.web, redirect_uris: redirects.slice(0, 2) } },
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

test.each([false, true])(
  'Neon reconciliation checks full or masked secret readback (masked=%s)',
  (masked) => {
    const stack = runStack({
      ...baseConfig,
      mercurialGoogle: google,
      mercurialGoogleOAuthClient: JSON.stringify(client),
      mercurialRuntime: runtime,
      mercurialRuntimeEnv: 'AUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com\n',
      mercurialRuntimeSshPrivateKey: 'PRIVATE_SSH_SENTINEL',
    });
    const auth = stack.resources.find((resource) => resource.type === 'command:local:Command');
    assert.ok(auth);
    const root = mkdtempSync(path.join(tmpdir(), 'mercurial-google-'));
    const calls = path.join(root, 'calls.jsonl');
    writeFileSync(
      path.join(root, 'neon'),
      `#!/usr/bin/env node\n${String.raw`
      const fs = require('node:fs');
      const args = process.argv.slice(2);
      if (process.env.LPST_NEON_FAIL === '1') {
        process.stderr.write('PRIVATE_PROVIDER_ERROR_SENTINEL');
        process.exit(1);
      }
      const body = args.includes('-d') ? JSON.parse(fs.readFileSync(0, 'utf8')) : undefined;
      fs.appendFileSync(process.env.LPST_NEON_CALLS, JSON.stringify({ args, body }) + '\n');
      const previous = fs.readFileSync(process.env.LPST_NEON_CALLS, 'utf8');
      if (args.includes('PATCH')) {
        process.stdout.write('{}');
      } else {
        const secret = process.env.LPST_NEON_BAD_SECRET === '1' ? 'wrong-secret' : 'PRIVATE_GOOGLE_SECRET_SENTINEL';
        process.stdout.write(JSON.stringify({ providers: [{ id: 'google', client_id: previous.includes('PATCH') ? '961596795254-synthetic.apps.googleusercontent.com' : 'old-client', client_secret: process.env.LPST_NEON_MASK_SECRET === '1' ? '****' + secret.slice(-4) : secret }] }));
      }
    `}`,
      { mode: 0o700 }
    );
    const env = {
      ...process.env,
      LPST_NEON_CALLS: calls,
      LPST_NEON_MASK_SECRET: masked ? '1' : '0',
      PATH: `${root}:${path.dirname(process.execPath)}:${process.env.PATH}`,
    };
    try {
      const result = spawnSync('bash', ['-c', auth.inputs.create], {
        encoding: 'utf-8',
        env,
        input: auth.inputs.stdin.value,
        timeout: 30_000,
      });
      expect(result.status).toBe(0);
      const records = readFileSync(calls, 'utf-8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
      expect(records).toHaveLength(3);
      expect(records[1]).toEqual({
        args: [
          'api',
          '/projects/frosty-mode-72245750/branches/br-orange-flower-b2tm5oea/auth/oauth_providers/google',
          '-X',
          'PATCH',
          '-d',
          '-',
        ],
        body: { client_id: client.web.client_id, client_secret: client.web.client_secret },
      });
      expect(result.stdout).not.toContain(client.web.client_secret);
      const mismatch = spawnSync('bash', ['-c', auth.inputs.create], {
        encoding: 'utf-8',
        env: { ...env, LPST_NEON_BAD_SECRET: '1' },
        input: auth.inputs.stdin.value,
        timeout: 30_000,
      });
      expect(mismatch.status).not.toBe(0);
      expect(mismatch.stderr).not.toContain(client.web.client_secret);
      const rejected = spawnSync('bash', ['-c', auth.inputs.create], {
        encoding: 'utf-8',
        env: { ...env, LPST_NEON_FAIL: '1' },
        input: auth.inputs.stdin.value,
        timeout: 30_000,
      });
      expect(rejected.status).not.toBe(0);
      expect(rejected.stderr).toContain('Mercurial Neon Google reconciliation failed');
      expect(rejected.stderr).not.toContain('PRIVATE_PROVIDER_ERROR_SENTINEL');
      expect(rejected.stderr).not.toContain(client.web.client_secret);
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  }
);
