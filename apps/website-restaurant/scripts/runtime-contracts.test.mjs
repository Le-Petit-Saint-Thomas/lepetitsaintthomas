import assert from 'node:assert/strict';
import { test } from 'node:test';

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
