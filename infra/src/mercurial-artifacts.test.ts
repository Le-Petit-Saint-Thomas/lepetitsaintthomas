import assert from 'node:assert/strict';

import { test } from 'vitest';

import { readMercurialArtifacts } from './mercurial-artifacts.js';

test('Mercurial artifacts deterministically contain only reviewed public runtime files', () => {
  const first = readMercurialArtifacts();
  assert.deepEqual(first, readMercurialArtifacts());
  assert.match(first.payloadSha256, /^[a-f0-9]{64}$/u);
  assert.ok(first.files['scripts/install-mercurial-runtime.sh']);
  assert.ok(first.files['scripts/check-mercurial-env.py']);
  assert.ok(first.files['scripts/apply-config.sh']);
  assert.equal(
    Object.keys(first.files).some((name) =>
      /(?:\.env$|\.test\.|test-support\/|state\/|data\/)/u.test(name)
    ),
    false
  );
});
