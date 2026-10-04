# Uptime Kuma on a dedicated Hetzner server

Status: approved by the user on 2026-10-04 ("Yes, that's good. Go ahead."). The
user selected a new cost-optimized CX23 in Nuremberg, hosting Kuma there and
managing it with Pulumi. The purchase is authorized; this document defines the
deployment and acceptance contract. It supersedes the Coolify installation
proposal and the subsequent proposal to put Kuma on the application server.

## Outcome and constraints

The operator wants a dashboard showing whether LPST's running services are
healthy, with alerts on their phone when a service fails and when it recovers.
Recovery remains manual through SSH or Hetzner. Pulumi continues to manage
infrastructure through the existing local, passphrase-encrypted backend.

Kuma checks the live services independently of Pulumi checkpoints. The four
applications, PostgreSQL, Caddy, their CI/CD and their backup procedures stay on
the current production host. Kuma receives neither cloud-provider credentials
nor authority to deploy or restart those applications.

The selected implementation adds a separate monitoring component to the
existing infrastructure project. A separate Pulumi project would duplicate the
local backend, SSH and recovery conventions. Hosting Kuma alongside LPST would
require a separate external service to report complete server outages. The
user's dedicated-server selection avoids that dependency for host failures.

## Server and verified cost

Use the existing Hetzner project selected explicitly through the `lpst` CLI
context, independently of the workstation's currently active context:

| Setting | Value |
| --- | --- |
| Server name | `lpst-kuma` |
| Server type | `cx23`, type ID 114, category `cost_optimized` |
| Location | `nbg1`, Nuremberg |
| Architecture and capacity | x86, 2 vCPUs, 4 GiB RAM, 40 GiB disk |
| Image | Ubuntu 24.04 |
| Address | Dedicated retained IPv4 Primary IP, `lpst-kuma-ipv4` |
| Protection | Pulumi protection, Hetzner delete/rebuild protection |
| Provider backups | Daily Hetzner backups enabled |

Authenticated API checks on 2026-10-04 found `cx23.locations[nbg1].available=true`
and no existing monitoring server in this project. Availability is an indicator;
check it again before provisioning. If CX23 capacity is exhausted, stop with the
provider's result rather than choosing a different type or location.

The account's API pricing is EUR with 20% VAT. The current monthly caps are
EUR 5.49 net for the server, EUR 0.50 net for IPv4, and EUR 1.098 net for backups
(20% of the server price). Total: EUR 7.088 net, approximately **EUR 8.51 including
VAT per month**. Allocation is billed hourly up to those monthly caps. No volume,
load balancer or new paid notification service is part of this design.

Both production and monitoring are in Nuremberg, as selected by the user. This
separates machine and application failures, but a Nuremberg-wide or
Hetzner-wide outage could also interrupt monitoring. An independent external
watchdog can be added separately if the operator later wants that coverage.

## Pulumi ownership and deployment

Add an opt-in `monitoring` configuration to `infra` and a dedicated monitoring
module. With monitoring disabled, the current resource graph and outputs remain
unchanged. Enabling it registers only the new monitoring SSH key, Primary IP,
firewall and server, plus monitoring outputs. Runtime reconciliation is a second
explicit stage enabled after bootstrap and host-key verification; an initial
provisioning apply must not attempt an unverified SSH connection.

Keep the current production resource names, imports, protection and
`ignoreChanges` contract intact, especially the imported server's `publicNets`
guard. The authenticated preview must contain no production server, production
Primary IP or existing R2 updates, replacements or deletions. Do not activate the
Pulumi Cloud CI workflow or set repository `PULUMI_STACK`.

Use the pinned Pulumi CLI/core 3.267.0 and hcloud provider 1.42.0, adding the
Command provider 1.2.1 for reproducible runtime reconciliation. Use location
fields for new API calls; Hetzner removed the Data Center endpoints on
2026-10-01. Verify compatibility with the current API before allocating anything.

Generate a dedicated operator SSH key locally and store its private half in
private recovery storage. Pulumi manages the public key. Cloud-init installs
Docker, Compose and Caddy, configures key-only SSH and creates the monitoring
directories. User-data contains no passwords, Telegram tokens, provider tokens
or private keys.

After bootstrap, verify the new host's SSH key through the authenticated
Hetzner console before enabling Pulumi SSH commands. An SSH keyscan can discover
a candidate key but cannot establish trust. Runtime commands use that pinned
key, bounded timeouts, encrypted connection inputs and suppressed secret output.
No shell execution mutates resources during a Pulumi preview.

Runtime updates reconcile an exact, reviewed artifact digest. Preserve the data
directory on reapply; do not attach destructive delete commands to the runtime
resource. Record and encrypt local state/configuration recovery after a
successful operation. The existing backend remains authoritative.

## Kuma runtime and access

Use Uptime Kuma **2.5.5**, upstream commit
`c98982ac60eccb74cdab1d04c30e18057895ce87`, verified through GitHub's commit API.
The verified amd64 image is
`louislam/uptime-kuma@sha256:22f93b4ee7d963be1222cbe198e024cf3eb8898b397bd0339e2ff4988797329e`.
Record these in a release lock before deployment; the release number alone must
not select a floating image tag.

Run one dedicated Compose project at `/opt/lpst-monitoring`, with a persistent
local SQLite data directory and bounded Docker logs. Kuma's port 3001 binds to
loopback on this new server. Caddy owns ports 80/443 and proxies the dashboard
with WebSocket support. The firewall permits only SSH and HTTPS/HTTP; it exposes
neither a database nor Docker's API. Do not mount a Docker socket in Kuma.

Use `https://monitoring.lepetitsaintthomas.com` as the dashboard URL. DNS and
DNSSEC remain at OVH; add only this new A record after the protected bootstrap is
ready. The hostname currently has no A record. Preserve the existing domains and
DNSSEC configuration.

Create the initial Kuma owner through a verified SSH tunnel while public
dashboard routing is closed. Use username `maxime` and a strong generated
password, handed over through a mode-0600 private local file. Reapply logs into
the existing installation instead of repeating setup or resetting its owner.
Publish the authenticated dashboard only after owner setup and recovery checks
pass. Offer Kuma's two-factor authentication during handoff; subsequent
configuration must respect it and request fresh operator authentication when
required.

The owner can inspect monitors and incidents in Kuma. Provisioning and Kuma
deployment remain in Pulumi/code. Keep a committed monitor definition file and
an idempotent configuration helper so managed checks and their alert association
are reproducible. Use the pinned release's own Socket.IO protocol; do not rely
on an unmaintained third-party dashboard or edit the live database to configure
monitors. Update known managed checks without deleting unrelated owner-created
checks.

## Checks and alerts

Start with the following checks:

| Check | What it verifies |
| --- | --- |
| Restaurant HTTPS | `https://lepetitsaintthomas.com/` |
| Admin HTTPS | `https://admin.lepetitsaintthomas.com/` |
| Housing HTTPS | `https://leclosdupetitsaintthomas.com/` |
| API liveness | `https://api.lepetitsaintthomas.com/health`, HTTP 200 |
| Application database read | API `/blocked-dates?from=2000-01-01&to=2000-01-01`, HTTP 200 |
| Production host reachability | TCP port 22 on the retained production IPv4 |
| Private host health | Push check covering the existing host-health script |

Public checks run every 60 seconds, with two retries at 60-second intervals and
bounded request timeouts. Send a DOWN alert after the retries fail and a recovery
alert on the next successful check. Frontend checks accept successful responses
and normal redirects; API checks require HTTP 200. Disable response-body
retention. The bounded database read discards its body and requires no new
public PostgreSQL port or monitoring database credentials.

On production, a small unprivileged systemd service runs the existing
`check-host.sh` and pushes its sanitized result over HTTPS. Its timer checks
approximately once per minute and its Kuma push window is 180 seconds. A failed
check sends DOWN; a missing heartbeat also becomes DOWN. This push monitor uses
no additional retries beyond that window. This checks all four
loopback apps, a real Prisma/PostgreSQL read, filesystem usage below 85% and a
successful encrypted R2 backup no older than 90 minutes. Existing memory/swap and
OOM readings remain diagnostic information rather than new speculative paging
thresholds.

The push endpoint is a secret held in a private production environment file.
Redact its URL from logs and diagnostics. Install only the new script/timer and
its private input; preserve the shared deploy lock, root-owned entrypoints,
existing backup timer, application containers and PostgreSQL identity. The
existing six-hour GitHub health workflow continues to provide independent
operational evidence.

Use **Telegram** as the initial phone-alert channel. The operator creates or
selects their bot and starts its private chat. Receive the bot token and chat ID
through private local files; keep them out of Git, user-data, chat and nonsecret
Pulumi outputs. Configure the integration and associate all managed monitors
with it. The existing installation must keep its notification identity on
reapply. WhatsApp gateways and automatic resource restarts are outside this
initial setup.

## Recovery and lifecycle

Daily Hetzner backups preserve the monitoring host. In addition, capture a
consistent SQLite backup and reviewed runtime configuration, encrypt them with
the existing off-server age recovery identity and retain an operator copy after
initial setup and subsequent configuration changes. Restore that archive into
an isolated Kuma instance and verify owner login and monitor definitions before
accepting the live installation.

Keep recovery private keys and authoritative Pulumi state off both servers.
Pinned-image upgrades require a fresh consistent backup and a reviewed
reconciliation. A failed update retains the data and reports the failure;
automatically starting an older image against a migrated database is forbidden.
Server replacements and destruction remain explicit protected operations.

Archive the interrupted, uncommitted Coolify test work privately before cleaning
it from the active suite. Remove unused committed Coolify runtime artifacts in
a separate reviewable change and mark its prior spec/plan superseded. Preserve
the completed EC2 retirement work and its evidence. Update the existing draft
PR's title/body to its final retirement-and-monitoring scope after implementation.

## Acceptance

1. Offline tests prove the disabled graph is unchanged, the enabled graph creates
   only the monitoring component, secrets do not enter user-data/outputs and
   existing imported resource identities and network guards remain intact.
2. Linux/runtime tests exercise bootstrap idempotency, persistent data, private
   initial ownership, monitor upsert and recovery. Simulate unhealthy HTTP,
   stale backups and lost push heartbeats in fixtures without stopping a real
   production service.
3. Review the exact authenticated preview before applying; it must satisfy the
   zero-production-change contract above. After apply, verify the requested
   server type/location, IP assignment, protection and daily backups through the
   API. Verify bootstrap completion and SSH trust before runtime reconciliation.
4. Verify dashboard TLS and authenticated owner access, closed initial setup,
   public port restrictions, all managed checks UP and current production health.
5. Use one temporary test service on the Kuma host to demonstrate a DOWN and
   recovery notification in the operator's configured Telegram chat. Record API
   acceptance separately from human confirmation of phone delivery. Remove only
   the temporary monitor/service afterwards.
6. Complete the genuine encrypted Kuma recovery test and checkpoint recovery.
   Confirm a repeated preview/apply is stable, does not duplicate monitors or
   reset credentials, and keeps all production container/database identities.
7. Record sanitized resource IDs, URL, release/digest, cost and check/alert
   evidence in the operator runbook and existing PR. Finish the required code
   review and CI checks before requesting a main merge.

If Telegram credentials are unavailable, finish all independent validated work
and report alert activation as pending. Do not call monitoring fully accepted
until the configured DOWN/recovery alert test passes.

## Sources

- [Hetzner cost-optimized servers](https://www.hetzner.com/cloud/cost-optimized/)
- [Hetzner price adjustment effective 2026-06-15](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/)
- [Hetzner API reference and account-specific prices](https://docs.hetzner.cloud/reference/cloud)
- [Hetzner API changes and location availability](https://docs.hetzner.cloud/changelog)
- [Uptime Kuma 2.5.5](https://github.com/louislam/uptime-kuma/releases/tag/2.5.5)
- [Kuma deployment documentation](https://github.com/louislam/uptime-kuma/wiki/%F0%9F%94%A7-How-to-Install)
- [Pinned Kuma owner/monitor/notification protocol](https://github.com/louislam/uptime-kuma/blob/2.5.5/server/server.js)
- [Telegram Bot API](https://core.telegram.org/bots/api)
- [Pulumi Command provider](https://www.pulumi.com/registry/packages/command/)
