// The Cloudflare edge for all three zones: zones, non-proxied mail/verification
// records, strict TLS/DNSSEC/Tiered Cache settings, form rate limits, WAF rules,
// menu PDF edge caching, Web Analytics, Cloudflare Access for the backoffice,
// and an invisible Turnstile widget for public forms.
//
// All public hostnames (`lepetitsaintthomas.com`, `www.*`, `admin.*`, `api.*`,
// `assets.*`, `leclosdupetitsaintthomas.com`, `restaurant-petit-st-thomas.com`)
// are routed directly by the four Alchemy Cloudflare Workers stacks
// (`src/api.stack.ts`, `src/restaurant.stack.ts`, `src/housing.stack.ts`,
// `src/admin.stack.ts`) using custom domains, aliases, and edge 301 redirects.
import * as cloudflare from '@pulumi/cloudflare';
import * as pulumi from '@pulumi/pulumi';

import type { EdgeConfig, InfrastructureConfig } from './config.js';

export type ZoneKey = 'restaurant' | 'housing' | 'legacy';

/** The zones this project owns, by the name the stack's records use. */
export const ZONES: Readonly<Record<ZoneKey, string>> = {
  housing: 'leclosdupetitsaintthomas.com',
  legacy: 'restaurant-petit-st-thomas.com',
  restaurant: 'lepetitsaintthomas.com',
};

export const ADMIN_HOST = 'admin.lepetitsaintthomas.com';
export const API_HOST = 'api.lepetitsaintthomas.com';
export const ASSETS_HOST = 'assets.lepetitsaintthomas.com';

// What each zone is set to, by Cloudflare's setting id. Strict TLS, HTTPS
// everywhere, nothing older than TLS 1.2, and HSTS for a year across subdomains.
const ZONE_SETTINGS = {
  '0rtt': 'on',
  always_use_https: 'on',
  automatic_https_rewrites: 'on',
  browser_check: 'on',
  early_hints: 'on',
  http3: 'on',
  min_tls_version: '1.2',
  security_header: {
    strict_transport_security: {
      enabled: true,
      include_subdomains: true,
      max_age: 31_536_000,
      nosniff: true,
      preload: false,
    },
  },
  ssl: 'strict',
  tls_1_3: 'on',
} as const;

// The public forms that send mail, both on the API Worker directly and through
// the Astro Worker proxy routes on the restaurant and housing zones. Both bare
// and trailing-slash variants are listed because Astro defaults to
// `trailingSlash: 'ignore'`. The API Worker also enforces a persistent
// D1-backed sliding-window budget (`lpst-server/src/submissions/limit.ts`);
// these edge rules stop floods before burning Worker invocations.
const withTrailingSlashes = (paths: readonly string[]): readonly string[] =>
  paths.flatMap((path) => (path.endsWith('/') ? [path] : [path, `${path}/`]));

const API_FORM_PATHS = withTrailingSlashes(['/booking', '/contact', '/newsletterSubscription']);
const RESTAURANT_WORKER_FORM_PATHS = withTrailingSlashes(['/api/booking', '/api/newsletter']);
const HOUSING_WORKER_FORM_PATHS = withTrailingSlashes(['/api/contact']);

const formExpression =
  `(http.request.method eq "POST" and (` +
  `(http.host eq "${API_HOST}" and http.request.uri.path in {${API_FORM_PATHS.map((path) => `"${path}"`).join(' ')}}) or ` +
  `(http.host eq "${ZONES.restaurant}" and http.request.uri.path in {${RESTAURANT_WORKER_FORM_PATHS.map((path) => `"${path}"`).join(' ')}})))`;

const housingFormExpression = `(http.host eq "${ZONES.housing}" and http.request.method eq "POST" and http.request.uri.path in {${HOUSING_WORKER_FORM_PATHS.map((path) => `"${path}"`).join(' ')}})`;

// Worker-to-Worker subrequests from our Astro sites arrive at `api.*` from
// Cloudflare's shared Worker egress IP. Skipping `http_ratelimit` on `api.*`
// ONLY when Cloudflare's trusted `cf.worker.upstream_zone` matches our two
// public Worker zones prevents concurrent real visitors in the same colo from
// colliding on the shared egress IP, while keeping external callers to `api.*`
// and every visitor on the site zones strictly rate-limited per IP.
const trustedWorkerApiSkipExpression = `(http.host eq "${API_HOST}" and http.request.method eq "POST" and cf.worker.upstream_zone in {"${ZONES.restaurant}" "${ZONES.housing}"})`;

export interface EdgeOutputs {
  /** The name servers to set at the registrar, per zone. */
  readonly nameServers: Record<ZoneKey, pulumi.Output<string[]>>;
  /** Turnstile's public key, passed into the site Workers (`PUBLIC_TURNSTILE_SITE_KEY`). */
  readonly turnstileSiteKey: pulumi.Output<string>;
  /** Turnstile's secret, passed into the API Worker (`TURNSTILE_SECRET_KEY`). */
  readonly turnstileSecretKey: pulumi.Output<string>;
}

export const createEdge = (config: InfrastructureConfig, edge: EdgeConfig): EdgeOutputs => {
  const accountId = config.cloudflareAccountId;
  const zoneKeys: ZoneKey[] = ['restaurant', 'housing', 'legacy'];

  const createZone = (key: ZoneKey) =>
    new cloudflare.Zone(
      `lpst-zone-${key}`,
      { account: { id: accountId }, name: ZONES[key], type: 'full' },
      // A zone holds the records of a live site and its mail.
      { protect: true }
    );

  const restaurantZone = createZone('restaurant');
  const housingZone = createZone('housing');
  const legacyZone = createZone('legacy');

  const zones: Record<ZoneKey, cloudflare.Zone> = {
    housing: housingZone,
    legacy: legacyZone,
    restaurant: restaurantZone,
  };

  // Non-proxied records preserved beside the Workers' custom domains:
  // Google Workspace mail (MX, SPF, DKIM, DMARC) and domain verifications.
  for (const [index, record] of edge.records.entries()) {
    const recordArgs: cloudflare.DnsRecordArgs = {
      comment: 'Managed by Pulumi (lpst-infra)',
      content: record.content,
      name: record.name,
      proxied: false,
      ttl: 3600,
      type: record.type,
      zoneId: zones[record.zone].id,
    };

    if (record.priority !== undefined) {
      recordArgs.priority = record.priority;
    }

    new cloudflare.DnsRecord(`lpst-record-${index + 1}`, recordArgs);
  }

  for (const key of zoneKeys) {
    for (const [settingId, value] of Object.entries(ZONE_SETTINGS)) {
      new cloudflare.ZoneSetting(`lpst-${key}-${settingId.replaceAll('_', '-')}`, {
        settingId,
        value,
        zoneId: zones[key].id,
      });
    }

    new cloudflare.ZoneDnssec(`lpst-${key}-dnssec`, {
      status: 'active',
      zoneId: zones[key].id,
    });

    new cloudflare.TieredCache(`lpst-${key}-tiered-cache`, {
      value: 'on',
      zoneId: zones[key].id,
    });
  }

  new cloudflare.Ruleset('lpst-form-rate-limit', {
    description: 'Public forms: a visitor address sends a handful a minute',
    kind: 'zone',
    name: 'lpst-form-rate-limit',
    phase: 'http_ratelimit',
    rules: [
      {
        action: 'block',
        description: 'Public form floods',
        enabled: true,
        expression: formExpression,
        ratelimit: {
          characteristics: ['ip.src', 'cf.colo.id'],
          mitigationTimeout: 10,
          period: 10,
          requestsPerPeriod: 5,
        },
      },
    ],
    zoneId: zones.restaurant.id,
  });

  new cloudflare.Ruleset('lpst-housing-form-rate-limit', {
    description: 'Le Clos public contact form: block floods before Worker invocation',
    kind: 'zone',
    name: 'lpst-housing-form-rate-limit',
    phase: 'http_ratelimit',
    rules: [
      {
        action: 'block',
        description: 'Housing contact form floods',
        enabled: true,
        expression: housingFormExpression,
        ratelimit: {
          characteristics: ['ip.src', 'cf.colo.id'],
          mitigationTimeout: 10,
          period: 10,
          requestsPerPeriod: 5,
        },
      },
    ],
    zoneId: zones.housing.id,
  });

  new cloudflare.Ruleset('lpst-firewall', {
    description: 'API method guard and trusted first-party Worker subrequest rate-limit bypass',
    kind: 'zone',
    name: 'lpst-firewall',
    phase: 'http_request_firewall_custom',
    rules: [
      {
        action: 'block',
        description: 'The API takes the methods its routes use, nothing else',
        enabled: true,
        expression: `(http.host eq "${API_HOST}" and not http.request.method in {"GET" "HEAD" "POST" "PUT" "PATCH" "DELETE" "OPTIONS"})`,
      },
      {
        action: 'skip',
        actionParameters: { phases: ['http_ratelimit'] },
        description: 'Trusted first-party Worker subrequests already rate-limited on Worker zones',
        enabled: true,
        expression: trustedWorkerApiSkipExpression,
      },
    ],
    zoneId: zones.restaurant.id,
  });

  // Edge caching for menu PDFs served via `assets.lepetitsaintthomas.com/menus/*`
  // (backed by the API Worker + private R2 bucket).
  new cloudflare.Ruleset('lpst-cache', {
    description: 'Menu PDF edge cache honoring origin Cache-Control',
    kind: 'zone',
    name: 'lpst-cache',
    phase: 'http_request_cache_settings',
    rules: [
      {
        action: 'set_cache_settings',
        actionParameters: { cache: true, edgeTtl: { mode: 'respect_origin' } },
        description: 'Menu files, for as long as the API Worker allows',
        enabled: true,
        expression: `(http.host eq "${ASSETS_HOST}" and starts_with(http.request.uri.path, "/menus/"))`,
      },
    ],
    zoneId: zones.restaurant.id,
  });

  for (const key of ['restaurant', 'housing'] as const) {
    new cloudflare.WebAnalyticsSite(`lpst-${key}-web-analytics`, {
      accountId,
      autoInstall: true,
      zoneTag: zones[key].id,
    });
  }

  if (edge.access) {
    const staff = new cloudflare.ZeroTrustAccessPolicy('lpst-admin-staff', {
      accountId,
      decision: 'allow',
      includes: [{ emailDomain: { domain: ZONES.restaurant } }],
      name: 'Le Petit Saint Thomas staff',
    });

    new cloudflare.ZeroTrustAccessApplication('lpst-admin-access', {
      accountId,
      appLauncherVisible: false,
      domain: ADMIN_HOST,
      httpOnlyCookieAttribute: true,
      name: 'Le Petit Saint Thomas — administration',
      policies: [{ id: staff.id, precedence: 1 }],
      sessionDuration: '24h',
      type: 'self_hosted',
    });
  }

  const turnstile = new cloudflare.TurnstileWidget('lpst-turnstile', {
    accountId,
    domains: [ZONES.restaurant, ZONES.housing],
    mode: 'invisible',
    name: 'Le Petit Saint Thomas — public forms',
  });

  return {
    nameServers: {
      housing: zones.housing.nameServers,
      legacy: zones.legacy.nameServers,
      restaurant: zones.restaurant.nameServers,
    },
    turnstileSecretKey: pulumi.secret(turnstile.secret),
    turnstileSiteKey: turnstile.sitekey,
  };
};
