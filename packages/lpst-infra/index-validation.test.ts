import assert from 'node:assert/strict';

import { describe, test } from 'vitest';

import { baseConfig, run } from './test-support/stack.js';
import type { FixtureConfiguration } from './test-support/stack.js';

describe('rejects incomplete, malformed, and retired Hetzner/legacy stack input before registering provider resources', () => {
  const cases: [string, FixtureConfiguration, RegExp][] = [
    ['missing account', { ...baseConfig, cloudflareAccountId: undefined }, /cloudflareAccountId/u],
    [
      'malformed account id',
      { ...baseConfig, cloudflareAccountId: 'not-a-32-hex-id' },
      /cloudflareAccountId/u,
    ],
    [
      'retired restaurant zone',
      { ...baseConfig, restaurantZoneId: 'b'.repeat(32) },
      /restaurantZoneId/u,
    ],
    ['retired housing zone', { ...baseConfig, housingZoneId: 'c'.repeat(32) }, /housingZoneId/u],
    ['retired DNS phase', { ...baseConfig, dnsPhase: 'cutover' }, /dnsPhase/u],
    [
      'retired adoption flag',
      { ...baseConfig, importExistingWebRecords: false },
      /importExistingWebRecords/u,
    ],
    ['retired record ownership', { ...baseConfig, webRecords: [] }, /webRecords/u],
    ['retired Hetzner serverType', { ...baseConfig, serverType: 'cpx22' }, /serverType/u],
    ['retired Hetzner location', { ...baseConfig, location: 'nbg1' }, /location/u],
    ['retired Hetzner image', { ...baseConfig, image: 'ubuntu-24.04' }, /image/u],
    ['retired SSH keys', { ...baseConfig, sshPublicKeys: ['ssh-ed25519 AAAA'] }, /sshPublicKeys/u],
    ['retired monitoring VPS', { ...baseConfig, monitoring: { enabled: true } }, /monitoring/u],
  ];

  for (const [name, config, expected] of cases) {
    test(name, () => {
      const result = run(config);
      assert.notEqual(result.status, 0, `${name} must fail before provider registration`);
      assert.match(result.stderr, expected);
    });
  }
});
