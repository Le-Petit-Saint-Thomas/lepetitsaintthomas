// The Cloudflare edge in front of the sites: the three zones, a tunnel from
// Cloudflare to the server (so the server needs no public web port), the
// zones' TLS and security settings, a firewall and a Turnstile widget for
// the public forms and Cloudflare Access in front of the backoffice.
//
// Nothing here exists until the stack sets `edge.enabled`. The zones are
// created at Cloudflare without changing who answers DNS: that happens when
// the registrar's name servers are changed by hand
// (this package's README, "Moving DNS and the edge to Cloudflare").
import * as cloudflare from '@pulumi/cloudflare';
import * as pulumi from '@pulumi/pulumi';

import type { EdgeConfig, InfrastructureConfig } from './config.js';

/** One public host name and where it lives. */
interface Host {
  readonly name: string;
  readonly zone: ZoneKey;
}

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

// Origin & redirect hosts the Hetzner server's Caddy answers
// (deploy/hetzner/Caddyfile). The three public web apps (`lepetitsaintthomas.com`,
// `admin.lepetitsaintthomas.com`, `leclosdupetitsaintthomas.com`) are deployed as
// Cloudflare Workers via Alchemy (`src/workers.stack.ts`), which owns their
// custom-domain routing directly on Cloudflare's edge.
export const WORKER_CUSTOM_DOMAINS: readonly Host[] = [
  { name: 'lepetitsaintthomas.com', zone: 'restaurant' },
  { name: ADMIN_HOST, zone: 'restaurant' },
  { name: 'leclosdupetitsaintthomas.com', zone: 'housing' },
];

export const HOSTS: readonly Host[] = [
  { name: 'www.lepetitsaintthomas.com', zone: 'restaurant' },
  { name: API_HOST, zone: 'restaurant' },
  { name: ASSETS_HOST, zone: 'restaurant' },
  { name: 'www.leclosdupetitsaintthomas.com', zone: 'housing' },
  { name: 'restaurant-petit-st-thomas.com', zone: 'legacy' },
  { name: 'www.restaurant-petit-st-thomas.com', zone: 'legacy' },
];

// What each zone is set to, by Cloudflare's setting id. Strict TLS to the
// origin, HTTPS everywhere, nothing older than TLS 1.2, and HSTS for a year
// across subdomains (every host of these zones is served over HTTPS).
const ZONE_SETTINGS = {
  // A returning visitor's first request rides the TLS handshake. Cloudflare
  // only does so for requests that are safe to replay (GET, no body).
  '0rtt': 'on',
  always_use_https: 'on',
  automatic_https_rewrites: 'on',
  browser_check: 'on',
  // The browser starts on a page's styles and fonts while the server is
  // still rendering it.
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

// The public forms that send mail, both on the API directly and through the
// Cloudflare Worker proxy routes on the restaurant and housing zones. Both
// bare and trailing-slash variants are listed because Astro defaults to
// `trailingSlash: 'ignore'` and routes `POST /api/booking/` identically to
// `POST /api/booking`. The server keeps its own budget (lpst-server,
// src/submissions/limit.ts); these rules stop floods at the Cloudflare edge
// before burning Worker invocations or origin connections. Each zone keeps a
// single rate-limit rule to fit Cloudflare's Free plan limit.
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

// Worker-to-origin subrequests from our own Cloudflare Workers arrive at
// `api.*` from Cloudflare's shared Worker egress IP (`2a06:98c0:3600::103`).
// Skipping `http_ratelimit` on `api.*` ONLY when Cloudflare's trusted
// `cf.worker.upstream_zone` matches our two public Worker zones prevents 6+
// concurrent real visitors in the same colo from self-DDoSing each other on
// `api.*`, while keeping external callers to `api.*` and every visitor on the
// Worker zones strictly rate-limited per IP.
const trustedWorkerApiSkipExpression = `(http.host eq "${API_HOST}" and http.request.method eq "POST" and cf.worker.upstream_zone in {"${ZONES.restaurant}" "${ZONES.housing}"})`;

export interface EdgeOutputs {
  /** The name servers to set at the registrar, per zone. */
  readonly nameServers: Record<ZoneKey, pulumi.Output<string[]>>;
  /** What the server's cloudflared runs with (deploy/hetzner/env/tunnel.env). */
  readonly tunnelToken: pulumi.Output<string>;
  /** Turnstile's public key, passed into the Cloudflare Workers (PUBLIC_TURNSTILE_SITE_KEY). */
  readonly turnstileSiteKey: pulumi.Output<string>;
  /** Turnstile's secret, the server's TURNSTILE_SECRET_KEY (deploy/hetzner/env/backend.env). */
  readonly turnstileSecretKey: pulumi.Output<string>;
}

// Cloudflare reaches the server's own Caddy over the loopback, under the
// public host name, so Caddy's routes and redirects stay exactly as they
// are. Certificate challenges go to Caddy's plain port, through the
// tunnel, so Caddy renews its certificates with the public ports closed.
// The tunnel does not check that certificate: visitors see Cloudflare's
// own, the hop is the server's loopback, and a renewal that ever failed
// must not take the sites down.
const loopbackTls = (name: string) => ({
  http2Origin: true,
  noTlsVerify: true,
  originServerName: name,
});

export const createEdge = (
  config: InfrastructureConfig,
  edge: EdgeConfig,
  serverIpv4: pulumi.Input<string>
): EdgeOutputs => {
  const accountId = config.cloudflareAccountId;

  // Zone keys in a fixed order, so resources are registered the same way
  // on every run.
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

  const tunnel = new cloudflare.ZeroTrustTunnelCloudflared(
    'lpst-tunnel',
    { accountId, configSrc: 'cloudflare', name: 'lpst-prod' },
    { protect: true }
  );

  new cloudflare.ZeroTrustTunnelCloudflaredConfig('lpst-tunnel-routes', {
    accountId,
    config: {
      ingresses: [
        ...HOSTS.flatMap(({ name }) => [
          {
            hostname: name,
            path: String.raw`^/\.well-known/acme-challenge/`,
            service: 'http://localhost:80',
          },
          {
            hostname: name,
            originRequest: loopbackTls(name),
            service: 'https://localhost:443',
          },
        ]),
        { service: 'http_status:404' },
      ],
    },
    tunnelId: tunnel.id,
  });

  for (const { name, zone } of HOSTS) {
    // A direct zone answers with the server itself, unproxied, exactly as
    // before Cloudflare; the others go through the tunnel.
    const direct = edge.directZones.includes(zone);

    new cloudflare.DnsRecord(
      `lpst-host-${name.replaceAll('.', '-')}`,
      direct
        ? {
            comment: 'Managed by Pulumi (lpst-infra): the server, directly',
            content: serverIpv4,
            name,
            proxied: false,
            ttl: 300,
            type: 'A',
            zoneId: zones[zone].id,
          }
        : {
            comment: 'Managed by Pulumi (lpst-infra): the tunnel to the server',
            content: pulumi.interpolate`${tunnel.id}.cfargotunnel.com`,
            name,
            proxied: true,
            ttl: 1,
            type: 'CNAME',
            zoneId: zones[zone].id,
          },
      // One record replaces the other at the same name: the old one goes first.
      { deleteBeforeReplace: true }
    );
  }

  // The records the zones already had at the previous DNS host and that are
  // not the sites': mail (MX, SPF, DKIM, DMARC) and verifications. They are
  // never proxied.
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

    // Signed zones: the DS record Cloudflare shows goes to the registrar
    // once the name servers have moved.
    new cloudflare.ZoneDnssec(`lpst-${key}-dnssec`, {
      status: 'active',
      zoneId: zones[key].id,
    });

    // A cache miss in one Cloudflare location asks a location that already
    // holds the file before it asks the server.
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
          // The values every Cloudflare plan allows (ten seconds).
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

  // The menus' files have no extension Cloudflare caches by itself. They are
  // kept for as long as the server says (a minute), so a busy evening asks
  // the server once a minute instead of once a visitor.
  //
  // Pages and static Worker assets are served directly from Cloudflare Workers
  // with immutable `_astro/*` / hashed asset caching; this edge cache rule
  // covers only the Hetzner origin menu PDFs served via `assets.*`.
  new cloudflare.Ruleset('lpst-cache', {
    description: 'What the edge keeps besides static files',
    kind: 'zone',
    name: 'lpst-cache',
    phase: 'http_request_cache_settings',
    rules: [
      {
        action: 'set_cache_settings',
        actionParameters: { cache: true, edgeTtl: { mode: 'respect_origin' } },
        description: 'Menu files, for as long as the server allows',
        enabled: true,
        expression: `(http.host eq "${ASSETS_HOST}" and starts_with(http.request.uri.path, "/menus/"))`,
      },
    ],
    zoneId: zones.restaurant.id,
  });

  // Real visitors' page timings, without cookies: Cloudflare adds its
  // beacon to the public sites' pages.
  for (const key of ['restaurant', 'housing'] as const) {
    new cloudflare.WebAnalyticsSite(`lpst-${key}-web-analytics`, {
      accountId,
      autoInstall: true,
      zoneTag: zones[key].id,
    });
  }

  if (edge.access) {
    // A second lock on the backoffice, before its own sign-in: only the
    // restaurant's Google Workspace gets as far as the page. The API stays
    // public (the sites call it) and checks its own sessions.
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

  // The bot check on the public forms, on both sites (a widget's domains
  // cover their subdomains). Invisible: visitors never see it or click
  // anything; Cloudflare checks the browser in the background. The server
  // checks the tokens
  // (lpst-server, src/submissions/turnstile.ts).
  const turnstile = new cloudflare.TurnstileWidget('lpst-turnstile', {
    accountId,
    domains: [ZONES.restaurant, ZONES.housing],
    mode: 'invisible',
    name: 'Le Petit Saint Thomas — public forms',
  });

  const token = cloudflare.getZeroTrustTunnelCloudflaredTokenOutput({
    accountId,
    tunnelId: tunnel.id,
  });

  return {
    nameServers: {
      housing: zones.housing.nameServers,
      legacy: zones.legacy.nameServers,
      restaurant: zones.restaurant.nameServers,
    },
    tunnelToken: pulumi.secret(token.token),
    turnstileSecretKey: pulumi.secret(turnstile.secret),
    turnstileSiteKey: turnstile.sitekey,
  };
};
