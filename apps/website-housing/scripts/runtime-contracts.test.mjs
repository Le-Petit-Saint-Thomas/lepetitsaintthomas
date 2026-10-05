import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  advancePollAttempt,
  MAX_POLL_ATTEMPTS,
} from '../src/components/booking/poll-attempt.ts';
import { buildGalleryRows } from '../src/lib/gallery-layout.ts';
import { serializeJsonLd } from '../src/lib/serialize-json-ld.ts';

test('JSON-LD text cannot close its script element', () => {
  const data = {
    description: '<b>Welcome</b>',
    name: '</script><script>alert(1)</script>',
  };
  const serialized = serializeJsonLd(data);
  assert.equal(serialized.includes('<'), false);
  assert.deepEqual(JSON.parse(serialized), data);
});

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

test('gallery rows keep first-to-last image order across every current row shape', () => {
  assert.deepEqual(
    buildGalleryRows(10).map((row) => row.cells.length),
    [1, 2, 1, 1, 2, 1, 2]
  );
  for (let count = 0; count <= 32; count += 1) {
    const indices = buildGalleryRows(count).flatMap((row) =>
      row.cells.map((_cell, index) => row.startIndex + index)
    );
    assert.deepEqual(
      indices,
      Array.from({ length: count }, (_value, index) => index)
    );
  }
});
