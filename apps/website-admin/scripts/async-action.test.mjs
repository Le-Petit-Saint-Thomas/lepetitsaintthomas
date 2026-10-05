import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';

import { runSettledAction } from '../src/lib/async-action.ts';

test('an admin action clears its pending state after success', async () => {
  const events = [];
  await runSettledAction(
    () => {
      events.push('request');
      return Promise.resolve();
    },
    () => events.push('settled')
  );
  assert.deepEqual(events, ['request', 'settled']);
});

test('a failed admin action clears pending state and preserves the error', async () => {
  const error = new Error('API rejected the action');
  let settled = 0;
  await assert.rejects(
    runSettledAction(
      () => Promise.reject(error),
      () => {
        settled += 1;
      }
    ),
    error
  );
  assert.equal(settled, 1);
});

test('a synchronous action failure still clears pending state', async () => {
  const error = new Error('Cannot start the request');
  let settled = false;
  await assert.rejects(
    runSettledAction(
      () => {
        throw error;
      },
      () => {
        settled = true;
      }
    ),
    error
  );
  assert.equal(settled, true);
});

test('an action waits for its final list refresh before clearing pending state', async () => {
  const events = [];
  await runSettledAction(
    () => Promise.resolve(),
    async () => {
      events.push('refresh');
      await setImmediate();
      events.push('settled');
    }
  );
  events.push('returned');
  assert.deepEqual(events, ['refresh', 'settled', 'returned']);
});

test('a failed final refresh rejects the action instead of being dropped', async () => {
  const error = new Error('Refresh failed');
  await assert.rejects(
    runSettledAction(
      () => Promise.resolve(),
      () => Promise.reject(error)
    ),
    error
  );
});
