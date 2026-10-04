# Coolify on the production LPST Hetzner server

Status: superseded on 2026-10-04. The user chose live monitoring with Uptime Kuma
on a dedicated Pulumi-managed CX23 instead of Coolify. The earlier alongside
design and Native implementation plan were approved, but no live installation
occurred. This document remains as the historical proposal; see
[the Kuma design](2026-10-04-kuma-hetzner-monitoring-design.md).

## Intent and scope

The user requested Coolify on the existing Le Petit Saint Thomas Hetzner
server after the successful AWS migration. The proposed first step is an
alongside installation: the four existing apps continue using their tested
GitHub Actions, `/opt/lpst` deployment lock, Caddy routes and R2 backups;
Coolify supplies its dashboard and management of future Coolify resources.
The user approved this alongside installation. Transferring the existing apps
to Coolify is outside this first installation.

Two approaches were considered. Alongside installation keeps the accepted
production deployment and recovery contracts and makes Coolify available
without another application migration; this is recommended. Transferring the
four existing apps to Coolify would also need a design for their deployment
locks, database ownership, proxy routes, image digests and backup gates.

Use the existing protected CPX22 server `168428319`, IPv4 `188.245.18.89`,
in `nbg1`. No server purchase or resize is included. EC2 retirement is a
separate completed operation, recorded in the migration execution log.

## Deployment through Pulumi

The proposed implementation uses the existing `infra` TypeScript project and
its local, passphrase-encrypted production state. Pulumi's Command provider
orchestrates a reviewed, idempotent SSH deployment of the pinned Compose stack;
the existing privileged configuration installer retains Caddy ownership.
The Coolify component is opt-in, verifies the pinned SSH host key, and protects
its command resources without a destructive delete command. Existing Hetzner
and R2 resource identities and protection remain intact. DNS remains at OVH.

Preview exposes changes to deployment inputs; Command resources do not
automatically inspect Compose drift when their inputs are unchanged. Explicit
read-only health checks and a deliberate reconcile input cover that limitation.
Provider and SSH secrets stay encrypted in existing local state. Application
credentials are generated privately on the host and covered by encrypted recovery.

## Verified constraints

The 2026-10-04 read-only preflight found Ubuntu 24.04.5 LTS, two CPU cores,
3,814 MiB RAM, approximately 2,812 MiB available, unused 2 GiB swap and 58 GiB
free disk. Docker 29.8.2 and Compose 5.6.0 are already installed. All five
LPST containers, Caddy and the hourly application database backup are healthy.
Host Caddy occupies public ports 80 and 443. Ports 8000, 6001 and 6002 are free.

Coolify's documented minimum is two CPU cores, 2 GB RAM and 10 GB free disk.
Capacity is sufficient for a measured installation trial; acceptance still
requires at least 1 GiB available RAM, no new OOM event or sustained swap use,
and unchanged application health. Keep application builds on GitHub runners.
If the acceptance thresholds fail, stop only the new Coolify services and
retain their data for review; resizing requires a separate user decision.

## Components and ownership

Install the stable `v4.3.23` release using a separate Compose project and the
release's own Compose definitions. The official release points to commit
`e2e2d4010bcd590084b66d6f748f3eec8e2bbee9`. Resolve and record image digests
before rollout. Stable 4.3 uses four containers: Coolify, its PostgreSQL,
Redis and realtime service. Use `/data/coolify` and the dedicated `coolify`
network and volumes; validate network overlap before creation. Apply explicit
memory limits with a combined Coolify budget of at most 1.5 GiB.

Use the documented manual installation path. Do not run the automatic host
installer, change `/etc/docker/daemon.json`, reinstall Docker or restart the
Docker service. Compose overrides must replace, rather than append to, the
upstream published-port lists, binding 8000, 6001 and 6002 to `127.0.0.1`.
PostgreSQL and Redis remain internal to the Coolify network.

Coolify's production seeder creates a Traefik server and queues proxy and
sentinel startup. Bootstrap with its new localhost SSH key **not yet
authorized on the host**. Configure the server proxy as Custom (None), disable
automatic host cleanup, sentinel and automatic Coolify updates, and reconcile
queued bootstrap jobs before granting that dedicated key host access. This
ordering prevents the first boot from managing the production proxy or Docker.
Use validation without installation against the already installed runtime.

The pinned scheduler has no independent automatic-cleanup enable switch.
Keep the localhost server's `settings.force_disabled=true`: its cleanup job
checks `isFunctional()` and skips a disabled server. Also disable forced cleanup,
unused-volume/network deletion and sentinel. This prevents automatic localhost
deployment/cleanup while the existing apps remain under GitHub Actions. Prove
the disabled-server behavior with the real pinned release before host SSH access
is granted. A read-only host terminal check still belongs to acceptance; other
Coolify resource management requires an enabled, explicitly scoped server.

## Access and first administrator

The proposed URL is `https://coolify.lepetitsaintthomas.com`. Create its A
record at OVH with the existing server IPv4; preserve existing DNS and DNSSEC.
Keep the initial dashboard reachable only through an SSH tunnel until the
owner account exists and public registration is disabled. The owner email is
chosen by the user. Generate any initial password privately and hand it over
through a private local file, without committing credentials or printing them
in chat. Offer account MFA during the owner credential handoff.

Add one site to the repository's authoritative Hetzner Caddyfile. It proxies
the dashboard to `127.0.0.1:8000`, `/app/*` realtime connections to
`127.0.0.1:6001`, and `/terminal/ws` plus its subpaths to `127.0.0.1:6002`.
Preserve websocket upgrades and forwarded HTTPS headers. Apply the existing
security headers and `X-Robots-Tag: noindex, nofollow`. Validate and reload
through the existing reviewed configuration contract and shared lock.
The provider firewall needs no new public management-port rule.

## Recovery, upgrades and verification

Before installation capture the current LPST container identities, image
references, Docker configuration, Caddy hash, backup marker and host resources.
Take a fresh application backup under the shared lock. After owner setup,
encrypt the Coolify environment, SSH/configuration material and its database
dump using the existing age recipient; the private recovery identity stays
off the server. Store control-plane backups under a separate `coolify/`
prefix in the existing private EU R2 backup bucket, with a daily timer and
the existing 30-day retention. Verify decrypt and isolated restore before
publishing the dashboard. Application backups keep their current hourly
schedule and database scope.

Acceptance requires healthy Coolify containers, HTTPS login with registration
closed, working realtime updates and a read-only terminal check, closed public
management ports, a verified control-plane recovery archive, and the capacity
thresholds above. Re-run the four canonical site checks, redirects, API access
and original PDF checks. Every existing LPST container ID and start timestamp
must remain unchanged, especially PostgreSQL. Disable automated updates; future
upgrades use reviewed pinned releases and preserve the Compose overrides.

Rollback removes only the added Caddy site/DNS record and stops the Coolify
Compose project. Retain Coolify volumes and encrypted recovery files. Existing
LPST service references, database, routes, SSH credentials and timers retain
their original ownership throughout.

## Sources

- [Installation and manual setup](https://coolify.io/docs/start-with-self-hosted)
- [Proxy choices](https://coolify.io/docs/core/networking/proxy/overview)
- [Firewall and private port overrides](https://coolify.io/docs/core/infrastructure/servers/firewall)
- [Stable release v4.3.23](https://github.com/coollabsio/coolify/releases/tag/v4.3.23)
- [Release Compose](https://github.com/coollabsio/coolify/blob/v4.3.23/docker-compose.prod.yml)
- [Release bootstrap behavior](https://github.com/coollabsio/coolify/blob/v4.3.23/database/seeders/ProductionSeeder.php)
- [Pulumi Command provider](https://www.pulumi.com/registry/packages/command/)
- [SSH commands, triggers and logging](https://www.pulumi.com/registry/packages/command/api-docs/remote/command/)
- [Pinned cleanup job and disabled-server guard](https://github.com/coollabsio/coolify/blob/v4.3.23/app/Jobs/DockerCleanupJob.php)
