# Hetzner migration execution log

This is sanitized operational evidence for
[the runbook](hetzner-migration.md). Repository preparation does not establish
live readiness. **Tasks 9–11 have not been executed by Task 8.**

Use UTC timestamps and public resource identifiers, commit/image digests, workflow
links, aggregate counts, durations and outcomes only. No env values, credentials,
identity/private keys, dump paths/contents, customer records, sessions/cookies or
SMTP transcripts. Private recovery evidence lives in encrypted off-server storage.

## Task 8 repository preparation — 2026-10-02

- Candidate implementation/check/review evidence is in the migration plan's
  Task 8 handoff. SQL is exercised against disposable PostgreSQL 15, never production.
- Tested: literal/idempotent URL rewrites, null/foreign/encoded URLs, input safety,
  full rollback on SQL failure, real count/schema/session/migration coverage,
  custom-format recovery and a controlled old/new writer reverse restore. Real
  Caddy rejects public rehearsal writes while loopback backend reads succeed.
- Live S3/R2, server authentication/permissions, provider previews, public DNS/TLS,
  real email delivery, backups/scheduling and restore duration remain pending.

## Task 9 prepare and rehearsal — in progress, 2026-10-02

Recorded through 20:45 UTC. The target and private buckets have been provisioned; runtime, storage
and recovery acceptance are incomplete. EC2 remains the production writer and
public web target. Task 10/11 have not started.

| Evidence | Value / UTC / outcome |
| --- | --- |
| Reviewed main commit and tool versions | PR #20 merged at `36341426c2062a5f56024f234ea34c9dbf1e7858`; [passing CI](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37025597325). Node 24.19.0, pnpm 11.8.0, Pulumi 3.267.0. Frozen install, infra build/test/lint and root tests passed before operational preparation. |
| Verified AWS account/region and four current hosts | Account `879619422834`, `eu-west-2`; all four source instances from the design reverified running at the same public IPv4s. Current source security group allows 22/80/443; no 5432 ingress. |
| Source image/PostgreSQL digests, database/schema and writer inventory | All source app containers inspected running; digests below. PostgreSQL 15.3; full schema/session/migration inventory captured. Backend and PostgreSQL restart `always`, housing `unless-stopped`, restaurant/admin `no`. Source backend remains active; no writer freeze performed. |
| Source actual per-table/session/migration counts | Announcement 1, BlockedDate 45, Booking 2,279, GiftCard 240, Menu 3, NewsletterSubscription 138, User 1, migrations 10, sessions 2. Applied migrations 10; unfinished/rolled-back 0. These are live inspection counts, not a frozen or dump-matched snapshot. |
| Source menus count/bytes and required metadata comparison | Six S3 objects, 2,288,372 bytes; three database menu URLs use the legacy S3 origin. R2 copy/metadata verification pending. |
| Existing admin 502 diagnosis | Not reproduced: public admin returned 200 and its source container is running at the recorded digest. No source fix made; historical cause unestablished. Target acceptance still pending. |
| Registrar/zone export reconciliation and NS/DS state | Both active domains remain on their existing OVH nameservers and DNSSEC delegation. User retained OVH DNS; no NS/DS changes or Cloudflare zones created. Full authenticated zone exports remain pending. |
| Protected resource adoption and prepare update | Protected local Pulumi imports: server `168428319`, Primary IP `153041321`, firewall `11723788`, SSH key `130809914`. Both protected EU Standard R2 buckets now exist, both managed `r2.dev` endpoints are disabled, and backup retention is 30 days. Following network repair described below, refreshed preview and saved-plan apply succeeded with all 10 resources unchanged. No DNS resources or web records imported. |
| Approved PDF-delivery revision and local checks | OVH assets → Hetzner Caddy → streaming GET/HEAD/Range backend route with separate credential-free CORS and cache validators. Backend build/lint and all 121 tests passed, including 34 new real HTTP/S3-command tests; infra build/lint, 28 mock/workspace tests and all 78 Linux deployment checks passed. Full amd64 backend Docker build passed. These are local checks, not live R2/TLS evidence. |
| R2 credential permissions and bucket access | User elevated the existing operator token to Admin Read & Write; bucket-management API now returns HTTP 200. Operator S3 credentials successfully performed HeadBucket on both EU buckets. Separate menu-only and backup-only Object Read & Write credential forms are prepared; creation/installation and actual object/permission-isolation checks remain pending. Operator/Admin credentials must stay off the target. |
| Pulumi backend and workflow gate | Private local backend, `prod` stack, passphrase secrets provider; FileVault verified on. Updated age-encrypted full state/configuration recovery archive decrypted/listed successfully (47 members) at 20:45:13 UTC, including backend state, project/stack configuration and local settings. Separate encrypted operator-credential recovery archive verified. Repository `PULUMI_STACK` remains unset; infrastructure Actions remain dormant. |
| CPX22 nbg1 IPv4, SSH trust/bootstrap/root helper policy | Dedicated Hetzner project `16242859`, context `lpst`; `lpst-prod`, CPX22/nbg1/Ubuntu 24.04, IPv4 `188.245.18.89`. Retained IPv4, delete/rebuild protection, backups and 22/80/443 firewall verified by API. Console fingerprint/login, host bootstrap and root helper verification pending; no target SSH connection made. |
| Four candidate amd64 digests; private env/role/config recovery kit | Source app digests below match Task 7 app code, unchanged in the merged Task 8 candidate. Actual per-host env/Compose/Caddy files captured through trusted SSH; configuration/roles and initial full logical dump encrypted off-server. Recovery performance not yet measured. |
| Config success/drain/disable before API maintenance; public POST 503 before/after app deploys | Pending |
| Restore-before-startup; table/schema/session/migration counts; menu rewrite count | Pending |
| Actual menu R2 upload/read/replace/delete, Range/CORS, backup-bucket isolation | Pending |
| Authorized STARTTLS delivery; synthetic record/object cleanup | Pending; outcome only |
| Genuine encrypted R2 backup -> isolated restore and application reads | Pending |
| Measured download/decrypt/restore/verification seconds | Pending |
| Actual hourly timer/marker advance; host health and workflow links | Pending |
| Disk percent, memory/swap, OOM count, check latency/minutes/notification latency | Pending |
| Final clean candidate and all no-go items resolved | Pending |
| Current gates: public DNS/writers unchanged; automatic deploys on EC2 | `DEPLOY_TARGET` and `PULUMI_STACK` both unset. No app workflow dispatched to Hetzner, no target app containers/data installed, no source writer or production web DNS changed. Final Task 9 readiness pending. |

Verified source image references; these have not yet been deployed to the target:

| Service | Digest |
| --- | --- |
| Backend | `lepetitsaintthomas/backend@sha256:8249a999cd5b4941ae5ecca2d43d70399db8c12231fc395208fdda435bd1f4f4` |
| Restaurant | `lepetitsaintthomas/web-restaurant@sha256:12d1e0c062b3243a69fc9f0c25f3a3a92b2107a26e1cd1d0ca2c663ef7c129ae` |
| Admin | `lepetitsaintthomas/web-admin@sha256:ee9c293b065419960157c3c12620db0008b9054b8e38fa4e7b6759ac068b9200` |
| Housing | `lepetitsaintthomas/web-housing@sha256:2d8f31029d73a256815f06bcc87440c7670b372d2d464478730b515b44a79758` |
| PostgreSQL | `postgres@sha256:4ca65a9209f164bdb30f715ac2ed9182cc0737d0f0a549031b3c1b0b7e652f3a` |

The prepare apply exposed a pinned-provider import defect: adding `publicNets`
to an imported server whose saved inputs omitted that block powered off the
empty target and detached its retained Primary IP. The provider then attempted
to delete the protected IP, failed, and could not power on without an interface.
EC2 production was unaffected. The operator reassigned Primary IP `153041321`
to server `168428319` and powered it on; the API confirmed the original IPv4,
firewall, backup window and delete/rebuild protections. Imported servers now
ignore `publicNets` changes; fresh servers still receive the explicit network
configuration. This means network drift on an imported server requires separate
operator repair and API verification before/after applies. A new mock regression
failed before this guard and passed afterward. The imported SSH key also retains
the exact provider text, including its terminal newline; validation accepts that
one line ending without normalizing away provider identity.

The source app tag is `80464792bf3663079a39a4a8cbdcd96aaf17d508`; it does not
contain the new PDF route. A reviewed/merged revised backend candidate is needed
before its main-only deployment rehearsal. Bucket-scoped runtime credentials,
OVH zone export and target console SSH-fingerprint verification remain current
prerequisites. No public
target TLS, functional rehearsal, encrypted R2 backup/recovery, timer or workflow
success is claimed by this preparation record.

## Task 10 single-writer cutover — pending

| Event / evidence | UTC / outcome |
| --- | --- |
| Agreed maintenance window, accepted candidate and recovery kit | Pending |
| Workflows/timer disabled and drained; both backends stopped | Pending |
| Source and target writer NOLOGIN, connected writers terminated, old API maintenance | Pending |
| Final frozen source snapshot/counts and S3 delta/metadata verification | Pending |
| Target restore/rewrite/count/schema/session/migration match | Pending |
| Retained old DB; compatible reverse-recovery image/schema identified | Pending |
| writer_opened_at (conservative rollback boundary, before app LOGIN/backend) | Pending |
| DNS/deploy switch, every canonical/alias A/CNAME and stale AAAA handling | Pending |
| Authoritative/recursive DNS and all target/public TLS/redirects | Pending |
| Staff auth/session/cookies/CORS, menu and business-function acceptance | Pending |
| Authorized SMTP test and synthetic cleanup | Pending |
| Single target writer; cached old clients receive maintenance | Pending |
| Hourly backups/isolated restore/health; workflows resumed on Hetzner | Pending |
| Automatic deployment evidence for each app | Pending |

## Rollback / incident — only if used

Record the incident time, writer-open state, selected pre-write or post-write
path, workflow/timer drain and writer freeze, authoritative fresh snapshot/counts,
reverse R2 -> S3 copy/metadata result, retained databases, schema compatibility,
URL reversal count, source verification, DNS/AAAA/deploy switch and **sole** source
activation. If any state is uncertain, use the post-write path. Record unresolved
checks and maintenance status; never record a stale-source DNS switch as recovery.

## Task 11 observation and retirement — pending

Record seven healthy days, real restore and functional acceptance, one automatic
deployment per app, reviewed London resource ownership/billing, separately scoped
Irish/test/CDK decisions, explicit retirement authorization and post-retirement
billing verification. No termination/volume/bucket deletion is authorized by this log.
