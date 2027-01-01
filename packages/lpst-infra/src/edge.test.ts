import assert from 'node:assert/strict';

import { test } from 'vitest';

import { baseConfig, runStack } from '../test-support/stack.js';
import type {
  FixtureConfiguration,
  ResourceOfType,
  ResourceType,
  StackResult,
} from '../test-support/stack.js';

const ofType = <Type extends ResourceType>(result: StackResult, type: Type) =>
  result.resources.filter((resource): resource is ResourceOfType<Type> => resource.type === type);

const edge = (settings: FixtureConfiguration = {}) =>
  runStack({ ...baseConfig, edge: { enabled: true, ...settings } });

test('without the edge, the stack registers nothing at Cloudflare but menus storage', () => {
  for (const config of [baseConfig, { ...baseConfig, edge: { enabled: false } }]) {
    const result = runStack(config);

    assert.deepEqual(
      [...new Set(result.resources.map((resource) => resource.type))]
        .filter((type) => type !== 'pulumi:pulumi:Stack')
        .toSorted(),
      ['cloudflare:index/r2Bucket:R2Bucket', 'cloudflare:index/r2ManagedDomain:R2ManagedDomain']
    );
  }
});

test('the three zones are created protected, in this account, with zero tunnel or Hetzner host records', () => {
  const result = edge();
  const zones = ofType(result, 'cloudflare:index/zone:Zone');

  assert.deepEqual(zones.map((zone) => zone.inputs.name).toSorted(), [
    'leclosdupetitsaintthomas.com',
    'lepetitsaintthomas.com',
    'restaurant-petit-st-thomas.com',
  ]);

  for (const zone of zones) {
    assert.equal(zone.inputs.account.id, 'a'.repeat(32));
    assert.equal(zone.inputs.type, 'full');
    assert.equal(result.options[zone.name].protect, true);
  }

  // All web, API, assets, and redirect hostnames are managed directly by Alchemy
  // Cloudflare Workers custom domains / aliases / redirects, never tunnel CNAMEs.
  assert.equal(ofType(result, 'cloudflare:index/dnsRecord:DnsRecord').length, 0);
  assert.ok(
    !result.resources.some((resource) => resource.type.includes('Tunnel')),
    'Cloudflare Tunnel must be completely removed after cutting Hetzner'
  );
});

test('one invisible Turnstile widget covers both sites, and its keys are handed over', () => {
  const result = edge();
  const widgets = ofType(result, 'cloudflare:index/turnstileWidget:TurnstileWidget');

  assert.equal(widgets.length, 1);

  const [widget] = widgets;

  assert.equal(widget?.inputs.accountId, 'a'.repeat(32));
  assert.equal(widget?.inputs.mode, 'invisible');
  assert.deepEqual(widget?.inputs.domains.toSorted(), [
    'leclosdupetitsaintthomas.com',
    'lepetitsaintthomas.com',
  ]);

  const outputs = JSON.stringify(result.outputs);

  assert.match(outputs, /"turnstileSiteKey":"mock-turnstile-sitekey"/u);
  assert.match(outputs, /"turnstileSecretKey":"mock-turnstile-secret"/u);
});

test('each zone is strict about TLS and signed', () => {
  const result = edge();
  const settings = ofType(result, 'cloudflare:index/zoneSetting:ZoneSetting');
  const byId = (id: string) => settings.filter((setting) => setting.inputs.settingId === id);

  for (const [id, value] of [
    ['ssl', 'strict'],
    ['always_use_https', 'on'],
    ['min_tls_version', '1.2'],
    ['tls_1_3', 'on'],
  ] as const) {
    assert.equal(byId(id).length, 3, `${id} is set on the three zones`);

    for (const setting of byId(id)) {
      assert.equal(setting.inputs.value, value);
    }
  }

  assert.equal(byId('security_header').length, 3);

  const dnssec = ofType(result, 'cloudflare:index/zoneDnssec:ZoneDnssec');

  assert.deepEqual(
    dnssec.map((zone) => zone.inputs.status),
    ['active', 'active', 'active']
  );
});

test('the edge keeps menu PDF files cached, with tiered cache and web analytics enabled', () => {
  const result = edge();

  const cache = ofType(result, 'cloudflare:index/ruleset:Ruleset').find(
    (ruleset) => ruleset.inputs.phase === 'http_request_cache_settings'
  );

  assert.equal(cache?.inputs.rules.length, 1);
  assert.equal(cache?.inputs.rules[0]?.actionParameters?.edgeTtl?.mode, 'respect_origin');
  assert.ok(cache?.inputs.rules[0]?.expression.includes('assets.lepetitsaintthomas.com'));
  assert.ok(cache?.inputs.rules[0]?.expression.includes('"/menus/"'));
  assert.ok(!cache?.inputs.rules[0]?.expression.includes('_next'));

  assert.equal(ofType(result, 'cloudflare:index/tieredCache:TieredCache').length, 3);
  assert.equal(ofType(result, 'cloudflare:index/webAnalyticsSite:WebAnalyticsSite').length, 2);
});

test('the public forms are rate-limited at the edge, with trusted first-party Worker bypass on api.*', () => {
  const result = edge();
  const rulesets = ofType(result, 'cloudflare:index/ruleset:Ruleset');
  const rateLimits = rulesets.filter((ruleset) => ruleset.inputs.phase === 'http_ratelimit');
  const restaurantRule = rateLimits.find((ruleset) => ruleset.name === 'lpst-form-rate-limit')
    ?.inputs.rules[0];
  const housingRule = rateLimits.find((ruleset) => ruleset.name === 'lpst-housing-form-rate-limit')
    ?.inputs.rules[0];

  assert.equal(rateLimits.length, 2);
  assert.ok(restaurantRule);
  assert.ok(housingRule);

  assert.equal(restaurantRule.action, 'block');
  assert.equal(restaurantRule.ratelimit?.requestsPerPeriod, 5);

  for (const path of [
    '/booking',
    '/booking/',
    '/contact',
    '/contact/',
    '/newsletterSubscription',
    '/newsletterSubscription/',
    '/api/booking',
    '/api/booking/',
    '/api/newsletter',
    '/api/newsletter/',
  ]) {
    assert.ok(restaurantRule.expression.includes(`"${path}"`), path);
  }

  assert.ok(restaurantRule.expression.includes('api.lepetitsaintthomas.com'));
  assert.ok(restaurantRule.expression.includes('lepetitsaintthomas.com'));

  assert.equal(housingRule.action, 'block');
  assert.equal(housingRule.ratelimit?.requestsPerPeriod, 5);
  assert.ok(housingRule.expression.includes('leclosdupetitsaintthomas.com'));
  assert.ok(housingRule.expression.includes('"/api/contact"'));
  assert.ok(housingRule.expression.includes('"/api/contact/"'));

  const firewall = rulesets.find((ruleset) => ruleset.name === 'lpst-firewall');
  assert.equal(firewall?.inputs.phase, 'http_request_firewall_custom');
  assert.equal(firewall?.inputs.rules.length, 2);
  assert.equal(firewall?.inputs.rules[0]?.action, 'block');
  const workerSkipRule = firewall?.inputs.rules[1];
  assert.equal(workerSkipRule?.action, 'skip');
  assert.deepEqual(workerSkipRule?.actionParameters?.phases, ['http_ratelimit']);
  assert.ok(workerSkipRule?.expression.includes('http.host eq "api.lepetitsaintthomas.com"'));
  assert.ok(workerSkipRule?.expression.includes('cf.worker.upstream_zone in'));
  assert.ok(workerSkipRule?.expression.includes('"lepetitsaintthomas.com"'));
  assert.ok(workerSkipRule?.expression.includes('"leclosdupetitsaintthomas.com"'));
});

test('Access guards the backoffice only, for the staff domain, unless turned off', () => {
  const result = edge();

  const [application] = ofType(
    result,
    'cloudflare:index/zeroTrustAccessApplication:ZeroTrustAccessApplication'
  );

  const [policy] = ofType(result, 'cloudflare:index/zeroTrustAccessPolicy:ZeroTrustAccessPolicy');

  assert.equal(application?.inputs.domain, 'admin.lepetitsaintthomas.com');
  assert.equal(application?.inputs.type, 'self_hosted');
  assert.equal(policy?.inputs.decision, 'allow');
  assert.deepEqual(policy?.inputs.includes, [
    { emailDomain: { domain: 'lepetitsaintthomas.com' } },
  ]);

  const open = edge({ access: false });

  assert.equal(
    ofType(open, 'cloudflare:index/zeroTrustAccessApplication:ZeroTrustAccessApplication').length,
    0
  );
});

test('mail and verification records are carried over, never proxied', () => {
  const result = edge({
    records: [
      {
        content: 'aspmx.l.google.com',
        name: 'lepetitsaintthomas.com',
        priority: 1,
        type: 'MX',
        zone: 'restaurant',
      },
      {
        content: 'v=spf1 include:_spf.google.com ~all',
        name: 'lepetitsaintthomas.com',
        type: 'TXT',
        zone: 'restaurant',
      },
      {
        content: 'v=DMARC1; p=none',
        name: '_dmarc.leclosdupetitsaintthomas.com',
        type: 'TXT',
        zone: 'housing',
      },
    ],
  });

  const carried = ofType(result, 'cloudflare:index/dnsRecord:DnsRecord');

  assert.equal(carried.length, 3);

  for (const record of carried) {
    assert.equal(record.inputs.proxied, false);
  }

  assert.equal(carried.find((record) => record.inputs.type === 'MX')?.inputs.priority, 1);
});
