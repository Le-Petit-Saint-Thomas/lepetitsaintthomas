import assert from 'node:assert/strict';

import { test } from 'vitest';

import { buildGalleryRows } from './gallery-layout.ts';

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
