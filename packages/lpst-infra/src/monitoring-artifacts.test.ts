import assert from 'node:assert/strict';

import { test } from 'vitest';

test('deterministic public artifacts exclude secrets and state', async () => {
  const { readMonitoringArtifacts } = await import('./monitoring-artifacts.js');
  const a = readMonitoringArtifacts();
  const b = readMonitoringArtifacts();
  assert.deepEqual(a, b);
  assert.match(a.payloadSha256, /^[a-f0-9]{64}$/u);
  assert.ok(a.files['scripts/reconcile.sh']);
  assert.equal(
    Object.keys(a.files).some(
      (p) =>
        p.includes('tests/') ||
        p.includes('test-support/') ||
        p.includes('.test.') ||
        p.includes('state/') ||
        p.endsWith('.env')
    ),
    false
  );
});
