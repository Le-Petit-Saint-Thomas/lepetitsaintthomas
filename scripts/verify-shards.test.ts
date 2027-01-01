import { describe, expect, test } from 'vitest';

import { parseShardTimingsJson, verifyShardCoverage } from './verify-shards.ts';

describe('verifyShardCoverage', () => {
  test('extracts timings from both Bun versioned documents and flat maps', () => {
    expect(
      parseShardTimingsJson(
        JSON.stringify({
          files: { 'packages/a/one.test.ts': 42 },
          version: 1,
        })
      )
    ).toEqual({ 'packages/a/one.test.ts': 42 });
    expect(
      parseShardTimingsJson(JSON.stringify({ 'packages/a/one.test.ts': 12 }))
    ).toEqual({
      'packages/a/one.test.ts': 12,
    });
    expect(parseShardTimingsJson(JSON.stringify({ invalid: 'nope' }))).toEqual(
      {}
    );
  });
  test('passes when shards partition every expected file exactly once', () => {
    const result = verifyShardCoverage(
      [
        'packages/a/one.test.ts',
        'packages/b/two.test.ts',
        'packages/c/three.test.ts',
      ],
      [
        { 'packages/a/one.test.ts': 120 },
        { './packages/b/two.test.ts': 80, 'packages/c/three.test.ts': 45 },
      ]
    );

    expect(result.ok).toBe(true);
    expect(result.missing).toEqual([]);
    expect(result.duplicates).toEqual([]);
    expect(result.ranCount).toBe(3);
  });

  test('fails loudly when any expected test file is omitted from all shards', () => {
    const result = verifyShardCoverage(
      ['packages/a/one.test.ts', 'packages/b/two.test.ts'],
      [{ 'packages/a/one.test.ts': 100 }]
    );

    expect(result.ok).toBe(false);
    expect(result.missing).toEqual(['packages/b/two.test.ts']);
  });

  test('fails loudly when a test file is executed by more than one shard', () => {
    const result = verifyShardCoverage(
      ['packages/a/one.test.ts', 'packages/b/two.test.ts'],
      [
        { 'packages/a/one.test.ts': 100 },
        { 'packages/a/one.test.ts': 90, 'packages/b/two.test.ts': 50 },
      ]
    );

    expect(result.ok).toBe(false);
    expect(result.duplicates).toEqual(['packages/a/one.test.ts']);
  });
});
