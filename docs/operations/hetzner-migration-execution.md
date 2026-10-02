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

## Task 9 prepare and rehearsal — pending

| Evidence | Value / UTC / outcome |
| --- | --- |
| Reviewed main commit and tool versions | Pending |
| Verified AWS account/region and four current hosts | Pending |
| Source image/PostgreSQL digests, database/schema and writer inventory | Pending |
| Source actual per-table/session/migration counts | Pending; aggregate only |
| Source menus count/bytes and required metadata comparison | Pending |
| Existing admin 502 diagnosis | Pending |
| Registrar/Cloudflare zone export comparison; NS/DS before/after and propagation | Pending |
| Imported web/SSH IDs; protected prepare preview/update links | Pending |
| Adoption false persisted before PULUMI_STACK activation | Pending |
| CPX22 nbg1 IPv4, verified SSH fingerprint/bootstrap/root helper policy | Pending |
| Four candidate amd64 digests; private env/role/config recovery kit | Pending; no secrets |
| Config success/drain/disable before API maintenance; public POST 503 before/after app deploys | Pending |
| Restore-before-startup; table/schema/session/migration counts; menu rewrite count | Pending |
| Actual menu R2 upload/read/replace/delete, Range/CORS, backup-bucket isolation | Pending |
| Authorized STARTTLS delivery; synthetic record/object cleanup | Pending; outcome only |
| Genuine encrypted R2 backup -> isolated restore and application reads | Pending |
| Measured download/decrypt/restore/verification seconds | Pending |
| Actual hourly timer/marker advance; host health and workflow links | Pending |
| Disk percent, memory/swap, OOM count, check latency/minutes/notification latency | Pending |
| Final clean candidate and all no-go items resolved | Pending |
| Gates at stop: dnsPhase=prepare, adoption=false, DEPLOY_TARGET=ec2 | Pending |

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
