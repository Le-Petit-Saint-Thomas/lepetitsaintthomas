# Hetzner migration execution log

This is sanitized operational evidence for
[the runbook](hetzner-migration.md). Repository preparation does not establish
live readiness. Task 9 is accepted; Task 10 preflight is in progress and Task 11
remains pending.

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

## Task 9 prepare and rehearsal — accepted, 2026-10-02/03

**Task 9 operational rehearsal is complete.** Final main-artifact acceptance at
2026-10-03 14:45 UTC verified all five healthy containers, clean restored data,
public assets and the API guard. Shared configuration and all four main-only app
deployment workflows passed. Fresh encrypted runtime/registry/role recovery was
verified afterward. EC2 remains the production application writer and public web
target at that handoff. Cutover was held for the dependency Audit and exposed-token
questions recorded below. The user's subsequent Task 10 decisions are recorded
in the current preflight section.

The user retained OVH DNS/DNSSEC, selected passphrase-encrypted local Pulumi state,
and approved a read-only Hetzner PDF route backed by private EU R2. These decisions
supersede the original Cloudflare DNS/Pulumi Cloud plan. The only DNS change so far
is the new `assets.lepetitsaintthomas.com A 188.245.18.89`, TTL 300.

Prepare and pre-merge evidence is followed by final main-workflow acceptance:

| Evidence | Value / UTC / outcome |
| --- | --- |
| Base and accepted candidate | Task 8 PR #20 merged at `36341426c2062a5f56024f234ea34c9dbf1e7858`. User approved [PR #21](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/21) after pre-merge E2E proof; merged at `83681785f6352c862cd0fe7ffeb43ff493cb3232` on 2026-10-03 14:03:58 UTC. [Merged-candidate CI passed](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37128336357). |
| Source account, hosts and writer | AWS account `879619422834`, `eu-west-2`; all four recorded EC2 instances running, source images/configuration inventoried through trusted SSH. PostgreSQL 15.3; no public 5432 ingress. Historical admin 502 was not reproduced: public admin returned 200. EC2 remained the production writer; no migration writer freeze was performed. |
| Consistent initial source snapshot | At 2026-10-02 21:11:07 UTC a read-only exported snapshot was shared by the full custom-format dump and counts. Announcement 1, BlockedDate 45, Booking 2,279, GiftCard 240, Menu 3, NewsletterSubscription 138, User 1, migrations 10, sessions 2; 28 relations, zero sequences, no unfinished/rolled-back migrations. Capture/encryption: 3.34 seconds, 255,618 encrypted bytes. This is not the final frozen snapshot and has no zero-RPO claim. |
| Initial object copy | Six S3 objects, 2,288,372 bytes, copied to R2 in 18.29 seconds at 2026-10-02 20:52:17 UTC. Downloaded hashes, lengths and required content metadata matched. All six original objects remained unchanged after browser menu tests. Final frozen delta is a Task 10 gate. |
| Zone export and final reconciliation | Authenticated OVH exports captured for both active domains. At 2026-10-03 13:41 UTC, all existing exported records reconciled against authoritative DNS: 34 LPST and 10 housing RRsets; 9/3 mail and verification RRsets unchanged. Existing NS and parent DS unchanged; DNSSEC validated. No existing AAAA or CAA records at checked owners. Production application A/CNAME targets remain EC2; the new assets A is the sole change. |
| Protected infrastructure | Hetzner project `16242859`, context `lpst`; server `168428319`, CPX22/nbg1/Ubuntu 24.04, IPv4 `188.245.18.89`; retained Primary IP `153041321`, firewall `11723788`, SSH key `130809914`. Delete/rebuild protections and provider backups verified. Protected local imports and repaired network assignment verified by API; subsequent preview/saved-plan apply left all 10 resources unchanged. |
| Local state and recovery kit | Pulumi 3.267.0, local `prod` stack with passphrase secrets provider, FileVault enabled. Full state/configuration, source per-host configuration/roles, runtime credentials and registry configuration have separately verified encrypted off-server recovery. No Pulumi Cloud or provider/recovery credentials in GitHub; `PULUMI_STACK` remains unset. |
| SSH and bootstrap | User approved trust on first use; ED25519 `SHA256:hNHzQbPgC+ts56XjkQXj+s1JzuBVNI5O7QS3gQr/7QA` pinned for all later connections. Initial identity was not independently checked out of band. Reviewed bootstrap completed; key-only SSH, 2 GiB swap, root-owned helper/source hash and narrow NOSETENV sudo policy verified. Root password relocked and temporary password removed. |
| Private R2 and credentials | EU Standard `lpst-menus` and `lpst-db-backups`, managed public endpoints disabled, no public custom R2 domain; backup retention 30 days. Separate bucket-only Object Read & Write runtime credentials installed privately and encrypted recovery verified. Real CRUD/HEAD/Range/replacement passed; cross-bucket read/write and unsigned access denied; test objects deleted/404. Operator Admin credentials remain off target. |
| Registry pulls | Supplied token pulled all four private images. Registry authorization also grants push; user explicitly authorized this broader persistent credential after disclosure. Hetzner Docker directory/configuration permissions are 0700/0600, encrypted recovery verified. Only pulls performed in this task. |
| GitHub preparation and API guard | Dedicated CI key accepts `deploy`, rejects root; four `HETZNER_*` SSH secrets installed in all app environments and main-restricted infrastructure environment. Shared config succeeded, then its workflow was disabled and drained before installing the rehearsal API guard. Target public API POST remains 503, including after final cleanup. `DEPLOY_TARGET` and `PULUMI_STACK` remain unset. |
| Restore before startup | PostgreSQL-only initial restore completed in 8.03 seconds. All nine table counts, migrations/sessions, 28 relation definitions/ownership and sequence inventory matched; three menu URLs rewritten, second rewrite changed zero. Backend started only after restore and a fresh encrypted R2 backup. |
| Pre-merge runtime artifact | Reviewed amd64 backend from candidate `9a122c8f326becf14dbc8ea89e7337a10c4de883` transferred through pinned SSH. Archive checksum, OCI manifest/config and all six uncompressed layer digests matched. Backend manifest below used in an isolated operator override with no registry publication; unchanged websites use verified source digests. All five containers healthy, all four loopback checks and application database reads passed. |
| Browser business flows | Real target frontend/API/Caddy tested over a loopback-only translated-origin gateway with an isolated database and internal SMTP capture. Restaurant booking, catering, newsletter and housing contact returned 201 and displayed success. One restaurant booking, one catering booking and one newsletter row verified; exactly seven expected messages captured internally. A 12:15 Paris slot persisted as 10:15 UTC despite the browser's Helsinki timezone. |
| Staff and menu rehearsal | Synthetic staff session displayed both bookings; anonymous management rejected with 401 and logout invalidated the session. Browser upload/activate/replace/deactivate/delete passed for an unused menu type. New PDFs matched hashes/HEAD/Range/allowed-origin CORS; replaced/deleted test URLs returned 404. All six original R2 objects/content/required metadata preserved. Two API gift cards received distinct sequential IDs; no payment transaction exercised. |
| Real SMTP delivery | One explicitly authorized STARTTLS/587 test to the staff address was accepted at 2026-10-02 21:36:53 UTC and receipt confirmed by the user. No customer notifications replayed; no second test sent. |
| Genuine backup recovery | Installed backup command produced a real encrypted R2 archive at 2026-10-02 21:32 UTC; downloaded using scoped credentials, decrypted off server and restored into a new isolated database. All nine table counts, schema/sequence inventories and representative ORM reads matched. Backup 2.68 s, download 0.49 s, local decryption 0.02 s, target decryption/restore 1.32 s, verification 6.69 s, complete rehearsal 19.74 s. Isolated database and temporary recovery identity removed. |
| Scheduled backup fix and proof | The 11:00 UTC run failed because `ProtectHome=true` hid Docker's home configuration and Compose discovery failed. A private empty Docker CLI config inside the backup transaction fixed the reproduced failure while retaining confinement. Regression failed before/passed after; all 79 Linux deployment checks passed. Reviewed script installed atomically under the shared lock. Actual timer dispatch, encrypted upload and marker advancement passed; temporary schedule removed, normal hourly UTC timer restored. Natural 12:00 UTC trigger succeeded and the 13:41 health run observed a fresh marker. |
| Final test cleanup | At 2026-10-03 12:02:57 UTC the gateway was stopped before real SMTP restoration. Three test browser tabs, isolated database, SMTP container and synthetic cookie removed. Original target's nine snapshot counts matched; normal database/SMTP and all five containers restored after another fresh encrypted backup. Four loopback checks passed; target public API POST 503 and source/application DNS remained EC2. |
| Pre-merge host and Actions health | [Fresh main health run](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37127042178) passed at 13:41 UTC: backup age 2,508 s, filesystem 14%, all four loopback services/database healthy, OOM events zero. Nearby host measurement: 3,814 MiB RAM total, 1,131 used, 2,682 available; 2,047 MiB swap unused. Check latency about 5 s, approximately one rounded Linux runner minute. Failure-notification timing was still pending then; final evidence follows. |
| Public assets DNS and TLS | Both OVH authoritative servers and 1.1.1.1/8.8.8.8 resolve the new assets A; recursive DNSSEC validation passed. At 13:41 UTC actual public HTTPS validated certificate chain and hostname; all six PDFs matched original hashes/lengths, HEAD/Range 206 and allowed-origin CORS passed, no session cookie. This proves assets TLS only. |

Initial source and pre-merge image references (historical; final refs below):

| Service | Digest |
| --- | --- |
| Pre-merge backend on target (direct transfer) | OCI manifest `sha256:0dc3378971386e477540450135eb26ad3059b181f00b7c9de2a05f74efbf4e54`; configuration `sha256:d3c65e47e1a45e2dd40112ce7ae845aa2a75fec7f02fbe94b4ba85a1b7fc9d0c` |
| Source backend / retained registry reference | `lepetitsaintthomas/backend@sha256:8249a999cd5b4941ae5ecca2d43d70399db8c12231fc395208fdda435bd1f4f4` |
| Restaurant | `lepetitsaintthomas/web-restaurant@sha256:12d1e0c062b3243a69fc9f0c25f3a3a92b2107a26e1cd1d0ca2c663ef7c129ae` |
| Admin | `lepetitsaintthomas/web-admin@sha256:ee9c293b065419960157c3c12620db0008b9054b8e38fa4e7b6759ac068b9200` |
| Housing | `lepetitsaintthomas/web-housing@sha256:2d8f31029d73a256815f06bcc87440c7670b372d2d464478730b515b44a79758` |
| PostgreSQL | `postgres@sha256:4ca65a9209f164bdb30f715ac2ed9182cc0737d0f0a549031b3c1b0b7e652f3a` |

Repository validation: backend build/lint and 132 tests; infra build/lint and
28 mock/workspace tests; full amd64 backend build; 79 Linux deployment checks
after the timer fix. Fresh whole-branch review identified one Important rollback
dependency: stopping the normal backend also stopped PDF reads. The fix provides
a standalone asset-only entrypoint with no database/OAuth/session/SMTP writer
initialization and 11 regression checks observed failing before/passing after.
One Minor planning-prose correction remains for Task 10's retired DNS phase label.

The pinned provider's initial adoption powered off the empty target and detached
its retained Primary IP when imported `publicNets` inputs were absent. EC2 was
unaffected. The operator reassigned the original IP and verified the running
server/firewall/backups/protections by API. Imported servers now ignore that input;
network changes require separate explicit operator repair and API verification
before and after applies. A failing-before/passing-after mock guards this behavior.

### Final main-workflow acceptance — 2026-10-03

| Workflow | Result / evidence |
| --- | --- |
| Shared configuration | [37128832539](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37128832539), success. Target apps stopped, role NOLOGIN plus connection termination verified and timer drained beforehand. Asset-only process served public HTTPS while the writer stayed frozen. Config then disabled/drained and API guard reinstalled **before** LOGIN/startup; fresh encrypted backup preceded normal backend restart. |
| Backend | [37129299743](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37129299743), success; fresh encrypted backup immediately before rollout. |
| Restaurant | [37129301705](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37129301705), success. |
| Admin | [37129303459](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37129303459), success. |
| Housing | [37129305425](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37129305425), success. |
| Final host health | [37130722937](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37130722937), success at 14:45 UTC: backup age 1,381 s, disk 18%, RAM 929/3,814 MiB used and 2,884 MiB available, swap 0/2,047 MiB, OOM events zero. Four loopback services and application DB read passed. Public application TLS step intentionally skipped while EC2 remains the public target. |
| Existing automatic EC2 pipeline | [37128336369](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37128336369), success for the same merged commit. This ordinary CI-gated backend update followed the authorized merge; it did not switch the production writer/host. Initial source backend digest above is historical. |

Every manual app run checked out `83681785f6352c862cd0fe7ffeb43ff493cb3232`,
selected Hetzner and skipped its EC2 deployment step. Actual healthy container image
IDs and saved `image-refs.env` match these workflow-produced immutable references:

| Service | Accepted target reference |
| --- | --- |
| Backend | `lepetitsaintthomas/backend@sha256:4f7df1cc7c8e4237c1e021b3dbd1939a8e51edd65893abce3459cad73253040e` |
| Restaurant | `lepetitsaintthomas/web-restaurant@sha256:f03461217cd36ac653c986425f25022eb50d5ac0af3959730a9f7dd158db5060` |
| Admin | `lepetitsaintthomas/web-admin@sha256:6335f0680fb6f0a4cbb699bb70c6d523ed2945f823699b3012f5cbd486d33a4c` |
| Housing | `lepetitsaintthomas/web-housing@sha256:b9760da2ecb2f4d66d975917fb1734c7f9734302abea20c39fc64314773c245c` |

Final verification matched all nine original snapshot counts, including two
sessions and ten migrations. Prisma read menus 3/bookings 2,279/gift cards 240 and
a representative booking. All six original PDF hashes/lengths, allowed-origin
CORS and public certificate/hostname checks passed on the merged backend.
Target public POST to booking/health/OAuth remains 503. No public PostgreSQL port
or temporary browser listener remains; pre-merge image override, asset-only
container/env and isolated browser/SMTP/database fixtures were removed.
Normal hourly backups remain enabled with `ProtectHome=true`; reviewed root-helper
and backup-script hashes match, registry config/directory modes remain 0600/0700,
and configuration workflow remains disabled with no outstanding runs.

Fresh off-server age-encrypted recovery contains the current runtime configuration,
all six original env files, reviewed scripts/root helper/policy/timer units,
current image refs/registry auth and separately captured current database roles.
Decryption and byte comparisons passed; the private recovery identity stays off
the target. Local Pulumi state and operator/CI credentials retain their separately
verified encrypted recovery archives.

The operator's organization-specific GitHub notification route was observed saved
to the connected mailbox during inspection. [Audit attempt 2](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37128336355)
failed at 14:31:25 UTC; the matching authenticated GitHub failure email reached
Inbox at 14:31:47.081 UTC, **22.081 seconds** later. This proves the existing
Actions failure-email channel; a production-health failure was not injected.
The scheduled health actor is the same operator; notification ownership follows
[GitHub's documented scheduled-workflow rules](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs).
Health runs four times daily after activation; queue/detection delay is additional
to that measured email-delivery latency.

**Gates recorded at the Task 9 handoff:** dependency Audit reports 105 findings, including
47 high and 3 critical. Task 8's baseline reported 103, including 45 high and
3 critical; Task 9 changed no lockfile or dependency manifests. This existing
security backlog needs separate remediation before approving cutover; this record
does not claim every workflow is green. Two unrelated Hetzner CLI tokens were
exposed in earlier tool output; the user was told to revoke/replace them, and
rotation is unverified. No credential values appear in this log or Git.

**Task 10 acceptance still required:** final frozen snapshot/object delta,
production application hostname TLS, real Google callback/session/cookie behavior,
financial checkout if required, DNS/deployment switch and sole-writer checks.
The translated preview and synthetic staff session do not establish those
cutover outcomes. The Task 10 planning-prose correction for its retired DNS-phase
label is also still pending. `DEPLOY_TARGET`/`PULUMI_STACK` remain unset, OVH
application targets/mail/NS/DS remain intact, and no AWS resource is retired.

## Task 10 single-writer cutover — preflight only, 2026-10-04

The user requested Task 10. The task branch carries the previously unmerged
Task 9 final acceptance record (`788b695`, copied as `70c13f2`) alongside main
`8368178`. All six Task 9 checklist items now reflect that accepted evidence;
Task 10's operational checklist remains open. Production freeze, final restore,
DNS activation, deployment-target switch and retirement have not occurred.

Readiness checks at **2026-10-04 07:25–07:28 UTC**:

- Hetzner's authenticated API confirmed server `168428319`, CPX22/nbg1,
  running at `188.245.18.89`, delete/rebuild protection and daily backups.
  Pinned SSH verified all five healthy containers with zero restarts; the four
  application references match Task 9's accepted workflow digests.
- Four loopback checks passed. The last encrypted backup was 1,578 seconds old,
  hourly timer active, disk 20.4% used, 2,845 MiB RAM available, swap unused.
  Root helper and backup script hashes match the reviewed repository. Database
  has no public listener; registry file/directory modes remain 0600/0700.
- API POSTs on the target `/health`, `/booking` and `/auth/google` still return
  503. All four source canonical HTTPS services return 200; the four website
  aliases/legacy names return 301 with valid TLS. This does not validate target
  production application certificates or real Google sign-in.
- OVH authority matches both saved zone exports plus the accepted assets A:
  35 LPST and 10 housing RRsets verified, including 9/3 mail/verification
  RRsets. Recursive DNSSEC validation passes. No application AAAA is present.
  The retired domain remains delegated to `ns1.dns-parking.com` and
  `ns2.dns-parking.com`. The user subsequently confirmed Hostinger management;
  its authenticated zone export contains only the root A (60 seconds) and `www`
  CNAME (300 seconds), matching authority. Registrar transfer to OVH is a separate
  requested operation; it does not block updating the existing Hostinger web A.
- GitHub confirms successful merged-candidate CI, shared configuration, four
  app deployments and final health runs at `8368178`. Four deployment workflows
  are active, config workflow disabled, repository activation variables unset.
- A fresh off-server age-encrypted runtime/registry/role recovery copy decrypts
  successfully: 20 runtime files, all six original environment files, current
  reviewed scripts and accepted image references match. Identity stays off target.
- Fresh production audit still reports 105 findings: 3 critical, 47 high,
  49 moderate and 6 low. The critical findings include deployed Next.js.
  The user explicitly deferred dependency remediation until after the Hetzner
  migration. This accepts the existing dependency risk for Task 10; the findings
  remain open and Audit remains red. No dependency versions were changed.
- The exposed tokens belong to unrelated Hetzner contexts `reltide` and `gloups`;
  the migration uses the separate `lpst` context. The user confirmed those
  unrelated revocations will be handled later and authorized proceeding.
- The user authorized AWS credential refresh and maintenance once readiness is
  confirmed. `aws login` succeeded; authenticated discovery verified account
  `879619422834` and all four running London instance identities/addresses.
  Pinned source SSH verified unchanged runtime/configuration files at
  **08:03:32 UTC**. Source data is current and still live: 2,282 bookings,
  242 gift cards, 138 newsletter subscriptions, 3 menus, 45 blocked dates,
  1 announcement, 1 user, 1 session and 10 clean migrations. All 28 public
  relations belong to the sole application role; no external database ingress
  or scheduled application writer was found. These are preflight counts, not
  final frozen capture evidence. S3 still contains six objects / 2,288,372 bytes.
- A consistent preflight source snapshot at **08:07:11 UTC** captured the full
  custom archive and counts in the same exported read-only transaction. Its
  255,848-byte age ciphertext decrypts and passes `pg_restore --list`, including
  sessions and migrations. It remains provisional while source writers are live.
  All six current S3 objects match R2 bytes and metadata at **08:09:02 UTC**;
  the final frozen snapshot and object delta remain required.
- At **08:21:11 UTC**, source/target compatibility matched all 155 schema facts,
  28 relations and ten migration names/checksums. Both databases use UTF-8 and
  the same `en_US.utf8` libc collation; final restore will preserve these settings.
- Source runtime/configuration and roles were encrypted off server at
  **08:22:29 UTC**, with byte/hash comparisons passing. A verified local-socket
  maintenance role has no password or new network ingress. The source application
  remains the live writer; the role will permit capture after its login is frozen.
- The exact accepted backend's standalone asset process passed at **08:28:03 UTC**:
  six original PDF hashes, HEAD/Range, allowed-origin CORS, application 503 and
  asset-write 405. Its temporary test container was removed. A minimal protected
  environment is ready for PDF service during the stopped-backend restore.
- Private cutover-command review found two Important issues, both resolved and
  re-reviewed without remaining Critical/Important findings: verify/restore the
  backend restart policy after a same-digest rollout, and drain the full encrypted
  archive after index inspection. A 5,877,221-byte disposable archive passed the
  complete drain/decryption check; this fixture did not reproduce the suspected
  broken pipe. No production data was used.
- Target Gmail authentication with required STARTTLS/587 passed at
  **08:46:13 UTC** without sending a message. The user subsequently authorized
  at most ten labelled post-cutover test messages to the two existing staff
  inboxes and cleanup of the exact synthetic records. Delivery remains pending.
- Legacy-domain transfer preparation is separately authorized within a €10
  total limit. Hostinger's transfer lock and WHOIS privacy were disabled with
  explicit approval; current DNS remains unchanged. The user completed the €0
  OVH shadow-zone checkout (order `260847324`). Zone provisioning, matching
  records and registrar/DNS handover still require verification; no transfer or
  nameserver change has been claimed complete.

The address changes below are prepared but **not applied**. The five one-hour
OVH web TTLs have been lowered to 300 seconds; existing shorter TTLs are preserved:

| Provider / owner | Current value / TTL seconds | Proposed value |
| --- | --- | --- |
| OVH / `lepetitsaintthomas.com` A | `18.171.248.165` / 300 | `188.245.18.89` |
| OVH / `www.lepetitsaintthomas.com` A | `18.171.248.165` / 300 | `188.245.18.89` |
| OVH / `admin.lepetitsaintthomas.com` A | `16.60.167.54` / 300 | `188.245.18.89` |
| OVH / `api.lepetitsaintthomas.com` A | `13.41.80.159` / 300 | `188.245.18.89` |
| OVH / `leclosdupetitsaintthomas.com` A | `35.176.108.254` / 300 | `188.245.18.89` |
| OVH / `www.leclosdupetitsaintthomas.com` A | `35.176.108.254` / 300 | `188.245.18.89` |
| Hostinger / `restaurant-petit-st-thomas.com` A | `18.171.248.165` / 60 | `188.245.18.89` |
| Hostinger / `www.restaurant-petit-st-thomas.com` CNAME | `restaurant-petit-st-thomas.com.` / 300 | Preserve |
| OVH / `assets.lepetitsaintthomas.com` A | `188.245.18.89` / 300 | Preserve |

Both authorities returned the five reduced TTLs at **08:12:51 UTC**. The original
3600-second cache window therefore drains no earlier than **09:12:51 UTC**, before
writer freeze. Refreshed authenticated exports and both-authority reconciliation
at **08:19:57 UTC** confirm exactly five TTL reductions, unchanged RDATA (apart
from the expected SOA serial), mail/verification records, parent DS and validating
DNSSEC. Refresh/review exports again before the address cutover. Mail, NS/DS and
the assets route remain preserved.

Repository preparation corrects Task 10's retired Pulumi DNS-phase sentence and
updates only comments/manual-input descriptions in the four app workflows.
Target selection, path filters, CI gate and deployment commands are unchanged.
The workflow-description commit must reach main only at the coordinated proof
stage, with `DEPLOY_TARGET=hetzner` already verified; merging it now would trigger
the existing automatic EC2 path. No merge authorization is inferred.

Preparation validation passed under Node 24.14.1/pnpm 11.8.0: frozen install,
fresh full root tests (backend 132, infra 28, Linux 79 and website checks), the
21 workflow contracts, actionlint on all four changed workflows and diff checks.
These checks validate the repository preparation; they do not fulfill the live
operational acceptance rows below.

Preparation `f0e37d4` is published in draft
[PR #22](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/22).
Fresh-context review found no blocking preparation defect; the general runbook
TTL wording now explicitly retains values below 300.
The exact five-record shortening list already preserves the legacy 60-second TTL.
The user has since resolved the Audit, unrelated-token and AWS-refresh questions
as recorded above. Authenticated DNS review/cache drain, current final-capture
readiness and live acceptance remain. Keep the draft off main until coordinated
activation.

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
