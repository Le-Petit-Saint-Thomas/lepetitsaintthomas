import assert from 'node:assert/strict';

import { describe, test } from 'vitest';

import { baseConfig, run } from '../test-support/stack.js';
import type { FixtureConfiguration } from '../test-support/stack.js';

describe('refuses edge settings it does not understand', () => {
  for (const [name, settings] of [
    ['a missing switch', {}],
    ['an unknown key', { enabled: true, tunnel: true }],
    ['retired closePublicWeb', { closePublicWeb: true, enabled: true }],
    ['retired directZones', { directZones: ['housing'], enabled: true }],
    [
      'an MX record without a priority',
      {
        enabled: true,
        records: [
          {
            content: 'mx.example.com',
            name: 'lepetitsaintthomas.com',
            type: 'MX',
            zone: 'restaurant',
          },
        ],
      },
    ],
    [
      'a record in an unknown zone',
      {
        enabled: true,
        records: [{ content: 'x', name: 'example.com', type: 'TXT', zone: 'other' }],
      },
    ],
    [
      'a record with a line break',
      {
        enabled: true,
        records: [
          { content: 'a\nb', name: 'lepetitsaintthomas.com', type: 'TXT', zone: 'restaurant' },
        ],
      },
    ],
  ] satisfies [string, FixtureConfiguration][]) {
    test(name, () => {
      const result = run({ ...baseConfig, edge: settings });

      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Invalid infrastructure configuration: edge/u);
      assert.doesNotMatch(result.stdout, /LPST_MOCK_RESULT=/u);
    });
  }
});
