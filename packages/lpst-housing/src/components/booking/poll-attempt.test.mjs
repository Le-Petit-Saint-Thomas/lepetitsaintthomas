import assert from 'node:assert/strict';

import { test } from 'vitest';

import { advancePollAttempt, MAX_POLL_ATTEMPTS } from './poll-attempt.ts';

test('OpenPro unresolved polling reaches its limit on the 48th tick', () => {
  let attempts = 0;

  for (let tick = 1; tick <= MAX_POLL_ATTEMPTS; tick += 1) {
    const next = advancePollAttempt(attempts);
    ({ attempts } = next);
    assert.equal(attempts, tick);
    assert.equal(next.reachedLimit, tick === MAX_POLL_ATTEMPTS);
  }

  assert.equal(advancePollAttempt(attempts).reachedLimit, true);
});
