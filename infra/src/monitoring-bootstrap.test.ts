import assert from 'node:assert/strict';

import { test } from 'vitest';

import { publicKey } from '../test-support/stack.js';
import { renderMonitoringBootstrap } from './monitoring-bootstrap.js';

test('bootstrap publishes only its public SSH fingerprint to the authenticated console', () => {
  const text = renderMonitoringBootstrap(publicKey(2));
  assert.match(text, /ssh-keygen -lf \/etc\/ssh\/ssh_host_ed25519_key.pub/u);
  assert.match(text, /tee \/dev\/tty1 \/dev\/ttyS0/u);
  assert.doesNotMatch(text, /PRIVATE KEY/u);
});
