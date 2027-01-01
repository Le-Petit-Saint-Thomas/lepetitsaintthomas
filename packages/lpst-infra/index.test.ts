import assert from 'node:assert/strict';

import { test } from 'vitest';

import { runStack as stack } from './test-support/stack.js';
import type { ResourceOfType, ResourceType, StackResult } from './test-support/stack.js';

const ofType = <Type extends ResourceType>(result: StackResult, type: Type) =>
  result.resources.filter((resource): resource is ResourceOfType<Type> => resource.type === type);

test('protects the private EU menus R2 bucket without public domains, CORS, or Hetzner resources', () => {
  const result = stack();
  const buckets = ofType(result, 'cloudflare:index/r2Bucket:R2Bucket');

  assert.deepEqual(
    buckets.map((bucket) => bucket.inputs.name),
    ['lpst-menus']
  );

  for (const bucket of buckets) {
    assert.equal(bucket.inputs.accountId, 'a'.repeat(32));
    assert.equal(bucket.inputs.jurisdiction, 'eu');
    assert.equal(bucket.inputs.storageClass, 'Standard');
    assert.equal(result.options[bucket.name].protect, true);
  }

  const managed = ofType(result, 'cloudflare:index/r2ManagedDomain:R2ManagedDomain');
  assert.equal(managed.length, 1);
  assert.equal(managed[0]?.inputs.enabled, false);
  assert.equal(managed[0]?.inputs.jurisdiction, 'eu');

  assert.equal(ofType(result, 'cloudflare:index/r2CustomDomain:R2CustomDomain').length, 0);
  assert.equal(ofType(result, 'cloudflare:index/r2BucketCors:R2BucketCors').length, 0);
  assert.ok(
    result.resources
      .filter((resource) => resource.type !== 'pulumi:pulumi:Stack')
      .every((resource) => resource.type.startsWith('cloudflare:')),
    'stack must provision Cloudflare resources exclusively (no Hetzner or SSH providers)'
  );
  assert.equal(result.outputs.menusBucketName, 'lpst-menus');
  assert.equal(result.outputs.menusPublicBaseUrl, 'https://assets.lepetitsaintthomas.com');
  assert.doesNotMatch(JSON.stringify(result.outputs), /test-cloudflare-secret/u);
});

test('registers no Cloudflare zones or DNS records when edge is disabled', () => {
  const result = stack();
  assert.equal(ofType(result, 'cloudflare:index/zone:Zone').length, 0);
  assert.equal(ofType(result, 'cloudflare:index/dnsRecord:DnsRecord').length, 0);
});
