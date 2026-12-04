import assert from 'node:assert/strict';

import { describe, test } from 'vitest';

import { publicKey, baseConfig, run } from './test-support/stack.js';
import type { FixtureConfiguration } from './test-support/stack.js';

describe('rejects incomplete, malformed and unsafe stack input before registering provider resources', () => {
  const cases: [string, FixtureConfiguration, RegExp][] = [
    ['missing account', { ...baseConfig, cloudflareAccountId: undefined }, /cloudflareAccountId/u],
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
    ['wrong server size', { ...baseConfig, serverType: 'cpx32' }, /serverType/u],
    ['wrong placement', { ...baseConfig, location: 'fsn1' }, /location/u],
    ['wrong OS', { ...baseConfig, image: 'ubuntu-22.04' }, /image/u],
    [
      'private key',
      { ...baseConfig, sshPublicKeys: ['-----BEGIN OPENSSH PRIVATE KEY-----'] },
      /sshPublicKeys/u,
    ],
    [
      'malformed public key',
      { ...baseConfig, sshPublicKeys: ['ssh-ed25519 AAAA'] },
      /sshPublicKeys/u,
    ],
    [
      'key injection',
      { ...baseConfig, sshPublicKeys: [`${publicKey()}\n  sudo: ALL`] },
      /sshPublicKeys/u,
    ],
    ['no SSH keys', { ...baseConfig, sshPublicKeys: [] }, /sshPublicKeys/u],
    ['partial SSH imports', { ...baseConfig, sshKeyImportIds: [] }, /sshKeyImportIds/u],
    ['invalid SSH import', { ...baseConfig, sshKeyImportIds: ['not-an-id'] }, /sshKeyImportIds/u],
    ['partial server import', { ...baseConfig, serverImportId: '501' }, /ImportId/u],
    [
      'invalid server import',
      { ...baseConfig, primaryIpImportId: '601', serverImportId: 'server-501' },
      /serverImportId/u,
    ],
    [
      'oversized bootstrap',
      { ...baseConfig, sshPublicKeys: Array.from({ length: 300 }, (_, i) => publicKey(i)) },
      /32 KiB/u,
    ],
  ];

  for (const [name, config, expected] of cases) {
    test(`${name}`, () => {
      const result = run(config);
      assert.notEqual(result.status, 0, `${name} must fail before provider registration`);
      assert.match(result.stderr, expected);
    });
  }
});
