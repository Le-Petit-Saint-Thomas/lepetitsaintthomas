import assert from 'node:assert/strict';

import { test } from 'vitest';

import { baseConfig, run, runStack } from '../test-support/stack.js';
import type {
  FixtureConfiguration,
  ResourceOfType,
  ResourceType,
  StackResult,
} from '../test-support/stack.js';

const ofType = <Type extends ResourceType>(result: StackResult, type: Type) =>
  result.resources.filter((resource): resource is ResourceOfType<Type> => resource.type === type);

const HOSTS = [
  'api.lepetitsaintthomas.com',
  'assets.lepetitsaintthomas.com',
  'restaurant-petit-st-thomas.com',
  'www.leclosdupetitsaintthomas.com',
  'www.lepetitsaintthomas.com',
  'www.restaurant-petit-st-thomas.com',
];

const WORKER_DOMAINS = [
  'admin.lepetitsaintthomas.com',
  'leclosdupetitsaintthomas.com',
  'lepetitsaintthomas.com',
];

const edge = (settings: FixtureConfiguration = {}) =>
  runStack({ ...baseConfig, edge: { enabled: true, ...settings } });

test('without the edge, the stack registers nothing at Cloudflare but storage', () => {
  for (const config of [baseConfig, { ...baseConfig, edge: { enabled: false } }]) {
    const result = runStack(config);

    assert.deepEqual(
      [...new Set(result.resources.map((resource) => resource.type))]
        .filter((type) => type.startsWith('cloudflare:'))
        .toSorted(),
      [
        'cloudflare:index/r2Bucket:R2Bucket',
        'cloudflare:index/r2BucketLifecycle:R2BucketLifecycle',
        'cloudflare:index/r2ManagedDomain:R2ManagedDomain',
      ]
    );
  }
});

test('the three zones are created protected, in this account', () => {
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
});

test('every host Caddy answers has a proxied record and a tunnel route to the loopback', () => {
  const result = edge();

  const records = ofType(result, 'cloudflare:index/dnsRecord:DnsRecord');

  assert.deepEqual(records.map((record) => record.inputs.name).toSorted(), HOSTS);

  // Worker custom domains are managed by Alchemy Cloudflare Workers stacks and
  // must not have conflicting Hetzner Tunnel CNAME records.
  for (const workerDomain of WORKER_DOMAINS) {
    assert.ok(
      !records.some((record) => record.inputs.name === workerDomain),
      `${workerDomain} must be routed by Alchemy Workers, not Hetzner tunnel CNAME`
    );
  }

  for (const record of records) {
    assert.equal(record.inputs.type, 'CNAME');
    assert.equal(record.inputs.proxied, true);
    assert.match(record.inputs.content, /\.cfargotunnel\.com$/u);
  }

  const [routes] = ofType(
    result,
    'cloudflare:index/zeroTrustTunnelCloudflaredConfig:ZeroTrustTunnelCloudflaredConfig'
  );

  assert.ok(routes);

  const { ingresses } = routes.inputs.config;

  // The last rule refuses any host the list does not name.
  assert.deepEqual(ingresses.at(-1), { service: 'http_status:404' });

  for (const host of HOSTS) {
    const [challenge, site] = ingresses.filter((rule) => rule.hostname === host);

    // Certificate challenges reach Caddy's plain port; the rest goes to its
    // TLS port under the public name, so its certificate verifies.
    assert.equal(challenge?.service, 'http://localhost:80');
    assert.equal(challenge?.path, String.raw`^/\.well-known/acme-challenge/`);
    assert.equal(site?.service, 'https://localhost:443');
    assert.equal(site?.originRequest?.originServerName, host);
    // An expired certificate on the loopback must not take a site down.
    assert.equal(site?.originRequest?.noTlsVerify, true);
    assert.equal(site?.path, undefined);
  }

  assert.equal(ingresses.length, HOSTS.length * 2 + 1);
});

test("the stack hands over the token the server's tunnel runs with", () => {
  // The token is wrapped with pulumi.secret in src/edge.ts; this harness
  // unwraps outputs, so only its presence is checked here.
  assert.match(
    JSON.stringify(edge().outputs),
    /"edge":\{[^}]*\}[^}]*"tunnelToken":"mock-tunnel-token"/u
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

  // The secret is wrapped with pulumi.secret in src/edge.ts; this harness
  // unwraps outputs, so only the values handed over are checked here.
  const outputs = JSON.stringify(edge().outputs);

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

test('the edge keeps menu files, and neither pages nor optimised images', () => {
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

test('the public forms are rate-limited at the edge', () => {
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

  // First-party Worker subrequests on `api.*` skip `http_ratelimit` via a
  // WAF custom rule keyed on Cloudflare's trusted `cf.worker.upstream_zone`
  // so 6+ concurrent visitors never self-DDoS on the shared Worker egress IP.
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

  const carried = ofType(result, 'cloudflare:index/dnsRecord:DnsRecord').filter(
    (record) => record.inputs.type !== 'CNAME'
  );

  assert.equal(carried.length, 3);

  for (const record of carried) {
    assert.equal(record.inputs.proxied, false);
  }

  assert.equal(carried.find((record) => record.inputs.type === 'MX')?.inputs.priority, 1);
});

test('a direct zone answers with the server itself, unproxied, the others through the tunnel', () => {
  const result = edge({ directZones: ['housing'] });
  const records = ofType(result, 'cloudflare:index/dnsRecord:DnsRecord');

  const housing = records.filter((record) =>
    record.inputs.name.endsWith('leclosdupetitsaintthomas.com')
  );

  const restaurant = records.find((record) => record.inputs.name === 'api.lepetitsaintthomas.com');

  assert.equal(housing.length, 1);

  for (const record of housing) {
    assert.equal(record.inputs.type, 'A');
    assert.equal(record.inputs.content, '203.0.113.10');
    assert.equal(record.inputs.proxied, false);
  }

  assert.equal(restaurant?.inputs.type, 'CNAME');
  assert.equal(restaurant?.inputs.proxied, true);

  // The ports cannot close while a zone is still served from them.
  const refused = run({
    ...baseConfig,
    edge: { closePublicWeb: true, directZones: ['housing'], enabled: true },
  });

  assert.notEqual(refused.status, 0);
});

const firewallPorts = (result: StackResult) =>
  ofType(result, 'hcloud:index/firewall:Firewall')[0]
    ?.inputs.rules.map((rule) => rule.port)
    .toSorted();

test('the web ports stay open until the stack says the tunnel serves the sites', () => {
  assert.deepEqual(firewallPorts(edge()), ['22', '443', '80']);
  assert.deepEqual(firewallPorts(edge({ closePublicWeb: true })), ['22']);
});
