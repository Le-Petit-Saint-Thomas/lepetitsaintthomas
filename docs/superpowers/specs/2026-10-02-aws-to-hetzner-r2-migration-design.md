# AWS to Hetzner and Cloudflare R2 migration design

Date: 2026-10-02. Status: agreed architecture, awaiting implementation.

The user approved one **CPX22 in Nuremberg**, Cloudflare R2 as the S3 replacement, and **Pulumi with TypeScript**. They requested a written plan to execute task by task in new chats. This document records the decisions and assumptions that those chats need; it does not authorize this planning chat to provision resources or change production.

## Outcome and scope

Run the four existing applications and their PostgreSQL database on one Hetzner server, retain all public application URLs, and preserve automatic deployment after successful CI. Manage the cloud infrastructure in the monorepo. Keep Docker builds on GitHub runners.

The London production services are in scope. The Irish EC2 instance was a disposable test and needs no application migration; inventory it for later retirement. The second S3 bucket is CDK bootstrap storage for separate test infrastructure, not a second application storage bucket. Do not copy it to R2 or destroy its stack by assumption.

This migration does not introduce Kubernetes, a load balancer, multi-server availability, Rust infrastructure code, or unrelated application/toolchain upgrades. One server is a shared failure point. Restore capability, off-server backups and external health checks are therefore part of the migration.

## Source inventory and sharp edges

Read-only AWS inspection on 2026-10-02 found the following. Recheck before operating; identifiers and addresses are a snapshot, not discovery logic.

| Service | London instance | Observed IPv4 | Deployment directory |
| --- | --- | --- | --- |
| Restaurant | `i-00f1db84e6d801883` | `18.171.248.165` | `/home/ubuntu/app` |
| Housing | `i-004be7b55348d5a33` | `35.176.108.254` | `/home/ubuntu/app` |
| Backend + PostgreSQL | `i-0796ba15d74b6238b` | `13.41.80.159` | `/home/ubuntu/backend` |
| Admin | `i-07df11f066a92e3e1` | `16.60.167.54` | `/home/ubuntu/app` |

- Four `t2.micro` instances in `eu-west-2`, with 98 GiB of EBS in total. No London RDS, load balancer, NAT gateway, Elastic IP or EBS snapshot was found in the inspected inventory.
- PostgreSQL was 15.3, approximately 9 MB. Copy **all** schemas/tables, including `_prisma_migrations` and the non-Prisma `session` table. Estimated statistics are not authoritative row counts.
- S3 `lpst-menus` is in `eu-west-2`: six objects, 2,251,671 bytes at inspection. Database menu rows contain absolute S3 URLs; enumerate them again before rewriting.
- September average CPU was low: restaurant 1.78%, housing 1.32%, backend 8.47%, admin 0.73%. Backend/PostgreSQL and housing runtime memory were inspected; these observations support trying CPX22, not a guarantee under future load.
- Admin returned 502 during the audit. Record that existing failure and diagnose it before declaring the target healthy; never treat 502 as the migration baseline to preserve.
- The Irish `t3.micro` was `i-0cf3e60765720698a`. CDKToolkit/Polybot resources also exist in Ireland; a recorded stack instance ID differed from this instance. Verify ownership before cleanup.
- Authoritative backend secrets are in the existing server's `.env.production`; housing also has a server-only environment file. Copy these through a secure channel, never into Git or chat output.
- Current website deploys collide on `/home/ubuntu/app`, `container_name: app`, host port 3000 and `/etc/caddy/Caddyfile`. They cannot be reused unchanged on one host.
- Read root and app `AGENTS.md`. Preserve pnpm overrides, backend TypeScript 4.8, existing CI gating and the deliberately separate audit-advisory backlog.

Temporary audit files under `/tmp/lpst-migration-audit-20261002` helped the original investigation, but a new chat must not depend on them existing. The facts needed to start are recorded here; repeat discovery for operational tasks.

## Target topology

```mermaid
flowchart LR
    GH[GitHub Actions] -->|Pulumi TypeScript| H[Hetzner CPX22]
    GH -->|Image build and SSH deployment| H
    GH -->|Pulumi Cloudflare provider| R[Cloudflare R2 and DNS]
    Visitors[Both website domains] --> C[Caddy on CPX22]
    C --> Restaurant[Restaurant container]
    C --> Admin[Admin container]
    C --> Housing[Housing container]
    C --> API[Backend container]
    API --> PG[PostgreSQL container]
    API --> R
    PG -->|Encrypted logical backups| R
```

### Server and runtime

- `serverType: cpx22`, `location: nbg1`, `image: ubuntu-24.04`: two AMD vCPUs, 4 GiB RAM, 80 GB local disk, x86/amd64. Provision with Pulumi; import an already purchased matching server instead of creating a second one.
- One separately managed IPv4 Primary IP with `autoDelete: false`; preserve its assignment through server recovery. Resolve and keep the server/IP in a compatible Hetzner datacenter. Enable daily Hetzner server backups.
- Enable Pulumi `protect` on the server, Primary IP and buckets, and Hetzner delete/rebuild protection on the server. SSH key or bootstrap changes must not silently replace a data-bearing server. SSH rotation after creation belongs in host configuration.
- Host Caddy through systemd. Docker Compose runs five services: `postgres`, `backend`, `restaurant`, `admin`, `housing`. Omit fixed `container_name`; use project name `lpst`.
- Stable root: `/opt/lpst`. Keep Compose/configuration, image references, runtime environment files and `/opt/lpst/data/postgres` separate. Never store database data in a release directory or remove it with deployment cleanup.
- Backend reads `/opt/lpst/env/backend.env` through Compose `env_file` and a read-only bind at `/repo/apps/backend/.env.production`, which its existing migration/start command expects. Preserve `SESSION_KEY` and Google credentials; set `DATABASE_URL` to the Compose PostgreSQL service, `SERVER_URL=https://api.lepetitsaintthomas.com`, `CLIENT_URL=https://lepetitsaintthomas.com` and `ADMIN_CLIENT_URL=https://admin.lepetitsaintthomas.com`. Keep credentials out of images.
- Publish only loopback application ports. Restaurant `127.0.0.1:3000` to container 80; admin `127.0.0.1:3001` to 80; housing `127.0.0.1:3002` to 3000; backend `127.0.0.1:4000` to 4000. PostgreSQL has **no host port**.
- Housing retains its Dockerfile's non-root `node` user and listens on 3000. The old production Compose override running it as root on port 80 is removed from the shared target.
- Use PostgreSQL major 15. For the first rehearsal preserve the inspected `postgres:15.3-alpine` image and record its digest; revalidate the source image before restoring. A major-version upgrade is a separate operation.
- Initial memory limits: backend 512 MiB, PostgreSQL 768 MiB, restaurant 768 MiB, admin 512 MiB, housing 768 MiB. Total 3,328 MiB leaves 768 MiB for the host. Add 2 GiB swap. Adjust limits from rehearsal evidence within the 4 GiB budget; do not silently upgrade to CPX32.
- Log rotation: Docker `json-file`, `max-size: 10m`, `max-file: 3`. All services restart unless stopped. PostgreSQL readiness gates backend startup; local HTTP checks gate application deployment. `/health` alone does not prove database connectivity, so functional database reads are also required.
- Allow inbound TCP 80/443 and TCP 22 with SSH keys. For the initial design SSH must remain reachable from changing GitHub-hosted runner addresses; do not restrict it to an operator IP and break CD. Disable password login. A narrower SSH transport can be a later change. Do not expose the Docker socket or database publicly.

### Host routing

| Public hostname | Destination |
| --- | --- |
| `lepetitsaintthomas.com` | Restaurant on loopback 3000 |
| `admin.lepetitsaintthomas.com` | Admin on loopback 3001 |
| `api.lepetitsaintthomas.com` | Backend on loopback 4000 |
| `leclosdupetitsaintthomas.com` | Housing on loopback 3002 |
| `assets.lepetitsaintthomas.com` | Cloudflare R2 menus bucket |

Preserve website security headers, admin `X-Robots-Tag`, `www` redirects, the legacy `restaurant-petit-st-thomas.com`/`www` redirects, and restaurant `/admin` redirects with path/query intact. Keep `CLIENT_URL`, `ADMIN_CLIENT_URL`, `SERVER_URL`, Google callback and frontend build-time API URL on the existing production names. No broad CORS relaxation is required.

The default design moves DNS for the two active domains to Cloudflare Free, keeping registration at OVH. Export and preserve all existing MX, TXT, SPF/DKIM/DMARC, CAA and verification records. Handle the registrar's DNSSEC DS delegation when switching authoritative nameservers. Initially preserve EC2 application targets and use DNS-only application records. R2's custom asset domain belongs to the same Cloudflare account/zone. Keep the retired restaurant domain at its current DNS provider unless a separate transfer is requested; its web records still need the new server address at cutover.

### Storage and application compatibility

Create R2 Standard buckets `lpst-menus` and `lpst-db-backups`, both with `jurisdiction: eu`. Jurisdiction is fixed at creation and gives an EU storage guarantee; a `weur` location hint alone does not. Use `https://<account-id>.eu.r2.cloudflarestorage.com` and region `auto` for S3 API access. [R2 data location](https://developers.cloudflare.com/r2/reference/data-location/).

Expose only menus through `https://assets.lepetitsaintthomas.com`, minimum TLS 1.2. Disable `r2.dev` access on both buckets and provide no public/custom domain for backups. Menu CORS allows GET/HEAD from the restaurant, admin and housing canonical/`www` origins; PDF viewers must be able to read Range-related headers. Backup lifecycle deletes encrypted dumps older than 30 days. Use distinct bucket-scoped S3 credentials for backend menus and backup uploads.

Keep `IStorageService` unchanged. Extend the existing S3 adapter with `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_BASE_URL` and `STORAGE_FORCE_PATH_STYLE`. Retain the existing `AWS_*` fallback when the new configuration is absent so code can land on EC2 before cutover. R2 requires explicit complete credentials and public base URL; reject partial configuration instead of falling back to EC2 metadata credentials.

Generate public URLs by encoding key path segments once. Replace both `.amazonaws.com/` splits in menu routes with one tested object-key helper accepting configured public URLs and the application's legacy S3 bucket URLs. Reject unrelated origins, malformed URLs and empty keys. Preserve signed URL expiry and use the S3 API endpoint for signing, not the public asset hostname.

Copy S3 objects with the same keys and metadata. Rewrite stored menu URL prefixes only in the restored target database, transactionally and idempotently, after object verification. Do not edit the source database during rehearsal. Preserve the source bucket during the rollback period.

Gmail currently uses port 465, which Hetzner blocks by default. Use `smtp.gmail.com:587`, `MAIL_SECURE=false`, `MAIL_REQUIRE_TLS=true`; add explicit `MAIL_REQUIRE_TLS` handling while preserving existing implicit-TLS and plaintext-test behavior. Verify a real authorized test delivery. [Hetzner SMTP policy](https://docs.hetzner.com/cloud/servers/faq/#why-can-i-not-send-any-mails-from-my-server).

## Infrastructure ownership and state

One Pulumi project `lepetitsaintthomas`, one `prod` stack, located under `infra/`. Use the existing root pnpm lockfile and Nx name `infra`. Offline build/test/lint must not need cloud credentials. Preview/apply are explicitly uncached targets and are never dependencies of root build/test/lint.

Initial pins verified at planning: Pulumi CLI/core SDK 3.267.0, hcloud 1.42.0, Cloudflare 6.21.0, TypeScript 5.9.3, tsx 4.21.0. Infrastructure CI uses Node 24 and existing pnpm 11.8.0. Backend tooling stays separate. Adding the workspace package requires copying its manifest into all four app Docker build contexts before frozen-lockfile installation.

Use Pulumi Cloud Free state for one operator; its current free edition includes state management. Tokens are GitHub environment secrets and any persisted Pulumi secret config is encrypted. Do not keep authoritative state on the CPX22 or an ephemeral runner. R2 state is an optional future alternative, not an extra bucket/bootstrap dependency in this plan. [Pulumi pricing](https://www.pulumi.com/pricing/), [state documentation](https://www.pulumi.com/docs/iac/concepts/state-and-backends/).

`dnsPhase` is `prepare` by default and `cutover` only during the explicit cutover task. Prepare provisions the server/buckets and preserves existing EC2 application DNS; cutover points application records to the managed IPv4. Import existing Cloudflare records before managing them; never create duplicate records or claim ownership of unrelated mail records. Other DNS providers/registrar operations are recorded in the runbook.

Cloud-init installs the host tools and public SSH access, not application secrets. Host environment files are transferred separately with restricted permissions. Compose, Caddy and application images are maintained by deployment scripts/Actions, not by competing Pulumi Docker resources. Preserve existing images and database during host/config updates.

Bootstrap the initial configuration as an operator before the first CI/CD deployment. Install a root-owned `/usr/local/sbin/lpst-apply-config` helper and allow the `deploy` account to invoke that helper with passwordless sudo; application deployments need Docker-group access but no sudo. The helper validates a staged configuration and applies Caddy/systemd changes under the same deployment lock. Keep privileged executable files root-owned and do not permit arbitrary sudo commands. Install Compose/image references and start only PostgreSQL before the first database restore; start the backend afterward.

## Deployment contract and rollout

- Retain Docker Hub repositories `lepetitsaintthomas/backend`, `web-restaurant`, `web-admin`, `web-housing`. Build `linux/amd64`. Publish commit tags and deploy exact image digests; keep the existing unversioned tag during EC2 coexistence.
- Retain four path-filtered application workflows, same-commit `ci.yml` polling gate, manual recovery dispatch and public health checks. Shared library changes still trigger their consumers.
- Repository variable `DEPLOY_TARGET` defaults to `ec2`. Add a manual dispatch option `current`/`hetzner` so the new host can be rehearsed without changing automatic production deployments. Switch the variable only during cutover.
- Application deploys share `/opt/lpst/deploy.lock` through server-side `flock`. Each changes one entry in `image-refs.env` and starts only its service with `docker compose up -d --no-deps`; no Compose `down` or volume removal.
- Restrict service/image arguments to the four known repositories and digest format. Transfer each invocation's inputs through unique staging paths; lock the commit/update phase and atomically replace image state. Preserve other applications' references.
- On health failure revert that service's previous image and return failure. Image rollback does not reverse database migrations; require compatible migrations and take a fresh backup before a backend rollout.
- Shared Compose/Caddy/script updates use their own configuration deployment path under the same lock, validate before installation and preserve previous configuration. Application workflows never overwrite the shared Caddyfile individually.
- Infrastructure PRs run preview on trusted branches; apply only infra changes merged to main after same-commit CI or an explicit operator dispatch. Use one non-cancelling production update concurrency group. In the default prepare phase merge/apply cannot redirect production.

## Backups, migration and recovery

Hourly custom-format `pg_dump` covers the whole database. Encrypt with `age` using a public recipient on the server; store the private recovery key separately off-server. Upload to private R2, retain 30 days, report failure and monitor backup age externally. Daily Hetzner backups complement the logical backup. Save environment/configuration recovery material encrypted off-server; a database dump alone is not a complete server recovery kit.

Use a GitHub Actions health workflow every six hours and on dispatch after activation. Check the four public sites and inspect the server over SSH; fail for missing/stale backups (>90 minutes), filesystem usage >=85% or unavailable services. Report available memory, swap and OOM events to guide CPX22 sizing. GitHub run/failure reporting is the initial alert path; record its latency and Actions usage. No separate paid monitoring account is required.

Demonstrate decrypt + `pg_restore` into an isolated database before cutover, comparing actual table counts, session/schema coverage and application reads. Targets: scheduled database RPO at most one hour; zero intended data loss for the planned move through a final write freeze. Record measured recovery time during rehearsal rather than promise an untested RTO.

Sequence: implement code; set up credentials/DNS zones preserving old records; provision in prepare phase; copy files and rehearse database restore; deploy/test all applications; verify backup recovery; freeze both old and new writers; take final dump/file delta; restore and verify target; switch DNS/deploy target; validate TLS/auth/mail/menus/bookings; retain AWS for rollback and observation; retire verified resources.

Before final dump, old HTTP clients must receive maintenance responses for writes; stop the old backend, including background writers, rather than trusting DNS TTL alone. New backend stays stopped until restore/rewrite verification completes. During DNS propagation old hosts serve maintenance or proxy to the new API, never accept independent writes. Caddy can issue fresh certificates once validation DNS reaches the new host; pre-cutover local HTTP checks must not be described as public TLS verification.

Before any new target writes, rollback can use the frozen source database and old code/configuration. After new writes, freeze Hetzner, dump the current target, restore compatible data to AWS, copy newly created R2 menu files back to S3 and reverse URL prefixes, then redirect DNS and resume **one** writer. Never switch DNS back to the stale source and lose new bookings. No server or source bucket is destroyed during this window.

After at least seven healthy days, one successful automatic deployment per app, a real restore test and successful functional checks, review the retirement inventory. London instances, attached/delete-on-termination EBS, temporary snapshots, charged logs/alarms and stale secrets are cleanup candidates. The Irish test/Polybot/CDK assets require ownership verification and their own explicit resource scope. Stopping EC2 alone leaves EBS charges. Recheck billing after usage reporting catches up.

## Evidence and completion

Repository tasks prove behavior with Pulumi mocks, existing backend Jest tests, deployment command fakes, Compose/Caddy validation and relevant Docker builds. Operational tasks record sanitized dates, image digests, DNS evidence, row/object counts, delivery/restore outcomes and CI run links in an execution log. Never commit credentials, dumps, customer data, session contents or SMTP transcripts.

Completion means all four canonical sites work over HTTPS; auth/cookies/redirects work; booking/contact/newsletter/gift-card/menu functions preserve behavior; automatic deployments target Hetzner; backups restore; monitored memory/disk fit CPX22; rollback is documented; and selected obsolete AWS charges cease. Repository preparation alone is not production migration completion.

Useful primary references: [Hetzner Pulumi tutorial](https://community.hetzner.com/tutorials/pulumi-getting-started-hetzner-typescript/), [hcloud Server](https://www.pulumi.com/registry/packages/hcloud/api-docs/server/), [Pulumi resource protection](https://www.pulumi.com/docs/iac/concepts/resources/options/protect/), [R2Bucket](https://www.pulumi.com/registry/packages/cloudflare/api-docs/r2bucket/), [R2 CORS](https://www.pulumi.com/registry/packages/cloudflare/api-docs/r2bucketcors/), [R2 custom domains](https://www.pulumi.com/registry/packages/cloudflare/api-docs/r2customdomain/), [Pulumi GitHub Actions](https://www.pulumi.com/docs/iac/operations/continuous-delivery/github-actions/).
