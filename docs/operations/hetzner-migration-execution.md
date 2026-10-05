# Hetzner migration execution log

This is sanitized operational evidence for
[the runbook](hetzner-migration.md). Repository preparation does not establish
live readiness. Tasks 9 and 10 are accepted, including production activation,
functional checks and all four actual automatic Hetzner deployments. Observation
began at 2026-10-04 10:55:20 UTC. The user subsequently authorized early EC2
retirement: all four instances and disks are deleted, with encrypted recovery
retained off AWS. On 2026-10-05 the user also authorized deleting all remaining
AWS services, including both S3 buckets and the CDK/test resources; evidence
follows below. Billing settlement remains pending. The legacy
registrar/nameserver transfer is still pending.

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
in the Task 10 section below.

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
One Minor planning-prose correction was deferred for Task 10's retired DNS phase
label; Task 10 fixes it.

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

**At the Task 9 handoff, Task 10 acceptance still required:** final frozen snapshot/object delta,
production application hostname TLS, real Google callback/session/cookie behavior,
financial checkout if required, DNS/deployment switch and sole-writer checks.
The translated preview and synthetic staff session do not establish those
cutover outcomes. At that handoff `DEPLOY_TARGET`/`PULUMI_STACK` remained unset
and OVH application targets/mail/NS/DS were intact. Task 10 outcomes follow;
no AWS resource has been retired.

## Task 10 single-writer cutover — live, 2026-10-04

Production now runs on Hetzner at `188.245.18.89`. The source backend is stopped,
its restart policy is disabled, and its application role is NOLOGIN with no
actual writer connections. AWS hosts and S3 remain available for recovery.
Task 10 is complete, with one actual automatic deployment per app and final
health, resource, recovery and observation evidence accepted. Task 11 retirement
is separately scoped and requires at least seven healthy days.

The user authorized maintenance after readiness, deferred the existing production
Audit findings until after migration, and confirmed exposed `reltide`/`gloups`
tokens are unrelated to this project's separate `lpst` context. The fresh audit
reported 105 findings: 3 critical, 47 high, 49 moderate and 6 low. Those findings
remain open and Audit remains red. No dependency versions changed.

Preflight verified trusted source/target access, the accepted Task 9 image refs,
protected infrastructure, encrypted off-server runtime/registry/role recovery,
source/target PostgreSQL 15.3 compatibility, UTF-8 / `en_US.utf8` libc collation,
155 schema facts, 28 relations and ten migration checksums. A provisional consistent
snapshot at 08:07 UTC was superseded by the final frozen capture below. Required
STARTTLS/587 authentication passed without sending mail at 08:46 UTC. The recovery
identity remains off the server. Pulumi retains the adopted local passphrase stack;
`PULUMI_STACK` stays unset and infra owns no DNS.

The five OVH web TTLs above 300 seconds were lowered at 08:12:51 UTC; their prior
one-hour caches drained before the 09:19 UTC freeze. Shorter TTLs were preserved.
Authenticated exports and both-authority comparisons recorded exact values/TTLs,
mail/verification records and parent NS/DS. No application AAAA existed to remove.

| Event / evidence | UTC / outcome |
| --- | --- |
| Maintenance and workflow/timer drain | Freeze began 09:19:54; all six deployment/config/infra workflows and the hourly timer were held and drained. Both backends stopped before capture; no active app connections or enabled subscriptions remained. |
| Source maintenance / writer freeze | Accepted 09:20:28. Source API HTTP and HTTPS return 503, direct backend port unavailable, container stopped with restart `no`, app role NOLOGIN and actual writer connections zero. PostgreSQL's passwordless internal replication launcher is distinguished from database-connected writers; subscription inventory was empty. |
| Final frozen objects | 09:24:25: all six S3 objects / 2,288,372 bytes copied/verified in 15.39 s, matching downloaded hashes, lengths and required metadata. Original source objects unchanged. |
| Final consistent source snapshot | 09:24:56: exported read-only transaction shared by the full custom dump and counts, encrypted off server in 3.32 s / 255,849 bytes. Complete decryption stream and archive index verified, including sessions/migrations. Announcement 1, BlockedDate 45, Booking 2,282, GiftCard 242, Menu 3, NewsletterSubscription 138, User 1, session 1, migrations 10; 28 relations, zero sequences, no unfinished/rolled-back migrations. |
| Stopped-target restore | Accepted 09:25:33 after 9.87 s. Counts, relation ownership/schema, sessions, migrations, encoding/collation matched. Three literal menu prefixes rewritten transactionally; repeat changed zero. Prior target database retained. Both writer roles stayed frozen through restore. |
| Conservative writer boundary | `writer_opened_at = 2026-10-04 09:26:24 UTC`, recorded **before** LOGIN/backend startup. Post-write reverse recovery is required from this boundary onward; a stale-source DNS rollback is unsafe. No rollback was performed. |
| Target activation | Accepted 09:26:47. Tested Task 9 backend digest started behind the canonical reviewed Caddy configuration, with a fresh encrypted R2 backup before startup. All four loopbacks, application DB reads and frozen snapshot counts passed. Source remains frozen. |
| Genuine pre-start backup recovery | Accepted 09:28:17: the real helper-generated R2 archive was downloaded, fully decrypted off server and restored into a new isolated DB. Full schema/count/session/migration and ORM checks passed in 11.94 s. Isolated database removed; recovery identity never installed on target. |
| Live DNS / DNSSEC | Seven web A records changed to `188.245.18.89`; legacy `www` CNAME preserved. At 09:35:02, both authorities and public recursors matched the approved addresses, existing NS/DS and all mail/verification values. DNSSEC validated for the two active OVH domains. |
| Live public TLS / routes / PDFs | At 09:35:02, 10:05:38 and after all four automatic deployments at 10:45:34, 50 direct-target/public checks passed: all eight app/alias hostname certificates, four canonical sites, path/query redirects, admin noindex/security headers, seven credentialed CORS origins, foreign-origin rejection and anonymous management denial. All six original PDF hashes/lengths, GET/HEAD/Range 206, content type/CORS and absence of session cookies passed. |
| Automation resumed | `DEPLOY_TARGET=hetzner` verified; all six held workflows resumed at 09:37 UTC. [Main production health 37192769342](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37192769342) passed at 09:37:47, including public HTTPS and host/DB checks. Local Pulumi state remains authoritative, with `PULUMI_STACK` unset. |
| Existing session / real Google login | Existing restored staff session successfully read target menus before logout. User completed a fresh Google login; authenticated target `/menu` returned 200 at 09:47:31. Actual browser session cookie Secure/HttpOnly/SameSite=Lax. Reservations, availability and announcement views subsequently loaded with fresh target API 200s; no production records were edited. |
| Approved business / mail tests | Restaurant booking, catering, newsletter and housing contact displayed success. Seven messages, seven STARTTLS sessions and seven Gmail 250 acknowledgements, only to the two approved staff inboxes; within the ten-message cap. The single standard newsletter notification had an explicit label exception. Inbox arrival was not independently inspected in Task 10. No customer notifications replayed. |
| Exact synthetic cleanup | Accepted 09:56:10. Exactly five owned test rows removed transactionally with ID/marker/email/date guards: one booking, one catering booking, one newsletter subscription and two gift cards. Two distinct sequential gift-card IDs verified without PayPal payment. Concurrent legitimate submissions preserved. |
| Live menu CRUD / ownership | Accepted 09:59:25 for an unused menu type, within an exclusive editing window. Upload/activate/deactivate/replace/delete and encoded object keys passed; current R2 URLs and retained S3-style URLs deleted only owned R2 fixtures. All three original menu rows/six original objects unchanged; exact test rows/objects removed, no S3 writes or messages. |
| Exclusive menu-window closure | Window 09:58:20–09:59:56. Config workflow and timer held/drained; case-insensitive public menu mutations guarded, backend briefly drained/restarted from the exact accepted image after a fresh encrypted backup. Canonical Caddy hash restored, test nonce removed, config/timer active again. PostgreSQL container ID/start timestamp unchanged. |
| Mail TTL reconciliation | OVH's text import normalized the mixed-TTL root TXT RRset. Narrow edits restored original SPF and verification-record stored TTLs to 3600; the shorter Brevo stored TTL stays 300. Final authenticated export matches all approved RDATA/stored TTLs, ignoring record order/SOA serial; effective authoritative TXT RRset TTL restored to 3600. |
| Natural hourly backup / sole writer / host | At 10:05:29, actual 10:00 UTC timer dispatch succeeded and marker advanced to 10:00:01. Timer enabled/active, four loopbacks and application DB read healthy; disk 18%, 2,588 MiB RAM available, swap unused, OOM kills zero. Source stopped/restart disabled, NOLOGIN, zero actual writer connections/subscriptions; target LOGIN and no enabled subscriptions. |
| Automatic deployment evidence for each app | User-approved PR #22 merged at 10:37:04 as `aa5e0e4a18335686a01bd830a9b947e37d49b9cf`. Main CI and all four actual push-triggered, same-commit CI-gated Hetzner deployments passed; EC2 steps skipped. Saved and running digests match the workflow outputs below. |
| Independent rollouts / PostgreSQL continuity | Bounded Docker events prove all four app replacements occurred independently, with at least four of five services running throughout. PostgreSQL container ID, image and start time remained unchanged; all five running containers have zero restarts. The backend rollout uploaded a fresh encrypted R2 backup before startup. |
| Post-deploy production health / SMTP | [Main health 37196436657](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37196436657) passed at 10:46:23 on the merged commit, including public HTTPS and host/DB checks. Required STARTTLS/587 authentication passed again at 10:43:41 without sending another message. |
| Current encrypted recovery | Accepted 10:48:21: current 20-file runtime/config/registry archive and target roles encrypted off server, complete decryption verified. Six private env files match accepted originals; saved automatic image refs, canonical Caddy and privileged helper match. Current frozen source roles were also encrypted and fully verified. Recovery identity stays off both hosts. |
| Final sole writer / capacity / infrastructure | Accepted 10:50:08: source backend stopped/restart disabled, NOLOGIN, zero actual app connections and enabled subscriptions; target LOGIN with no enabled subscriptions or PostgreSQL host-port bindings. Timer enabled/active, natural run successful, latest backup 10:43:01 (425 s old). Four loopbacks/DB read healthy; disk 20%, available RAM 2,813 MiB, swap 0, OOM kills 0. Protected CPX22, retained Primary IP/daily backups and four running AWS recovery instances verified. |
| Final staff session | At 10:54:45, the authenticated menu screen remained usable after all four new images; fresh `/auth/status` and `/menu` returned 200 from `188.245.18.89`. Temporary browser cache disabling restored; no production records edited. |
| Accepted observation start | `2026-10-04 10:55:20 UTC` / `13:55:20 Europe/Helsinki`. Retain AWS/S3 for at least seven healthy days; earliest retirement review `2026-10-11 10:55:20 UTC` / `13:55:20 Europe/Helsinki`, subject to healthy observation and separately authorized Task 11. No retirement occurred. |

Applied DNS records:

| Provider / owner | Live value / TTL seconds |
| --- | --- |
| OVH / `lepetitsaintthomas.com` A | `188.245.18.89` / 300 |
| OVH / `www.lepetitsaintthomas.com` A | `188.245.18.89` / 300 |
| OVH / `admin.lepetitsaintthomas.com` A | `188.245.18.89` / 300 |
| OVH / `api.lepetitsaintthomas.com` A | `188.245.18.89` / 300 |
| OVH / `leclosdupetitsaintthomas.com` A | `188.245.18.89` / 300 |
| OVH / `www.leclosdupetitsaintthomas.com` A | `188.245.18.89` / 300 |
| Hostinger / `restaurant-petit-st-thomas.com` A | `188.245.18.89` / 60 |
| Hostinger / `www.restaurant-petit-st-thomas.com` CNAME | `restaurant-petit-st-thomas.com.` / 300, preserved |
| OVH / `assets.lepetitsaintthomas.com` A | `188.245.18.89` / 300, preserved |

Task 9's app references above were used for initial activation. The following
references are now accepted in `/opt/lpst/image-refs.env` and running containers:

| App / actual automatic deployment | Accepted immutable image reference |
| --- | --- |
| [Backend 37195944547](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944547) | `lepetitsaintthomas/backend@sha256:26d0d67c7a9801bcd044465a09f2d47c94ff7555b74b3f677e706456a03e322f` |
| [Restaurant 37195944543](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944543) | `lepetitsaintthomas/web-restaurant@sha256:5f03a270212f7ffffe2bf8d429d668450341c5bb505333ba689e5b70eb56e8ec` |
| [Admin 37195944545](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944545) | `lepetitsaintthomas/web-admin@sha256:7723ec57adf36f254e62b29f9a333b0d3f6febd27a5a972bd5f20efd6b9e00c8` |
| [Housing 37195944579](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944579) | `lepetitsaintthomas/web-housing@sha256:8511d7114e4ded6fc0387fe650878dc47e9447220afa89d1bbf22f46685f1d12` |

PostgreSQL remains the original `postgres:15.3-alpine` container, verified image
identity `sha256:4ca65a9209f164bdb30f715ac2ed9182cc0737d0f0a549031b3c1b0b7e652f3a`,
started `2026-10-02T21:20:23.576156952Z`. Neither app rollout nor the menu editing
window restarted it. Provider checks confirmed the same running/protected CPX22
server and retained Primary IP/daily backups. All four AWS recovery instances
remain running; no AWS instance, volume, bucket or credential was retired.

[PR #22](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/22) merged
after exact-head CI, final review and the user's explicit approval. Its four
workflow comment/manual-input description edits exercised existing path filters;
target selection, CI gates and deploy commands are unchanged. Each deployment
used the merged commit `aa5e0e4` and passed its
[same-commit main CI](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944548)
gate before deploying only its own app on Hetzner and checking public health.
Preparation checks passed under Node 24.14.1/pnpm 11.8.0: frozen install, full root
tests (backend 132, infra 28, Linux 79 and website checks), 21 workflow contracts,
actionlint and diff checks. Fresh 21/21 workflow contracts on Node 24.19.0,
four-workflow actionlint and diff checks passed after the live evidence edits.
Operational command review findings were resolved
before execution: restart-policy restoration, complete archive drain, menu-type
ownership concurrency and case-insensitive menu guards. No product logic changed.
Final post-merge evidence review matched the actual workflow, recovery and health
summaries, with no Critical/Important discrepancies; documentation diff checks passed.

### Legacy registrar transfer — separate, pending

The user requested Hostinger → OVH for `restaurant-petit-st-thomas.com`, approved
unlocking/WHOIS privacy disablement and sending its EPP code only to OVH within
€10 including VAT. Those Hostinger settings were changed; the user completed
€0 OVH shadow-zone order `260847324`. The €9.59 transfer checkout remains
unsubmitted, with a user handoff pending for EPP regeneration/direct OVH entry
and legal checkout acceptance. Authoritative web A already targets Hetzner at
Hostinger; legacy NS still `ns1.dns-parking.com` / `ns2.dns-parking.com`.
At 10:15:55 both OVH shadow authorities and the authenticated export matched
the live A/CNAME: root A `188.245.18.89` TTL 60, `www` CNAME to the legacy root
TTL 300, no MX/TXT/AAAA/CAA. Hostinger's nameserver form is staged but unsaved
for `dns111.ovh.net` / `ns111.ovh.net`, awaiting the separate at-action approval.
Preserve both zones through the old delegation's 86,400-second cache after any
handover before the paid registrar transfer. No paid transfer or nameserver change
is claimed complete. This secondary operation does not block the existing
Hostinger web cutover.

## Rollback / incident — only if used

Record the incident time, writer-open state, selected pre-write or post-write
path, workflow/timer drain and writer freeze, authoritative fresh snapshot/counts,
reverse R2 -> S3 copy/metadata result, retained databases, schema compatibility,
URL reversal count, source verification, DNS/AAAA/deploy switch and **sole** source
activation. If any state is uncertain, use the post-write path. Record unresolved
checks and maintenance status; never record a stale-source DNS switch as recovery.

## Task 11 EC2 retirement — 2026-10-04

The user explicitly requested erasing EC2 content after successful Hetzner
migration. This superseded the original seven-day retention rule **for EC2**;
seven healthy days were not observed or claimed. Deletion was limited to the
four positively identified migrated London hosts and their dedicated EC2
resources. S3 and unrelated AWS infrastructure were outside this request.

| Migrated service | Terminated instance | Deleted root volume | GiB |
| --- | --- | --- | --- |
| Restaurant | `i-00f1db84e6d801883` | `vol-04db0b5f472be4a8d` | 30 |
| Housing | `i-004be7b55348d5a33` | `vol-06ed9d36ea767faf5` | 30 |
| Backend | `i-0796ba15d74b6238b` | `vol-0cc598ac37e4d53a8` | 30 |
| Admin | `i-07df11f066a92e3e1` | `vol-0f5ac9c785e624259` | 8 |

| Verification / operation | Accepted evidence (UTC) |
| --- | --- |
| Inventory and ownership | Scanned all 17 enabled regions. Only the four recorded London instances and their 98 GiB attached EBS existed; no detached volumes, owned snapshots, private AMIs or Elastic IPs. No Irish EC2 instance remained. London had no Auto Scaling instances or CloudFormation stacks; instance/volume/tag/IP identities matched the migration inventory. |
| Recovery before destruction | Eight off-AWS encrypted files fully decrypted: final frozen source database, previously recovered R2 database backup, four source runtime archives, current accepted target runtime and target roles. The earlier genuine isolated restore and functional/automatic deployment acceptance remained valid. All 50 public/direct-target TLS, redirects, CORS, access and original PDF checks passed again at 11:05:07. |
| Final operational preconditions | At 11:06:01, source backend stopped/restart-disabled, application role NOLOGIN, zero actual application connections and enabled subscriptions. `DEPLOY_TARGET=hetzner`, `PULUMI_STACK` unset, no active deployment workflow. All four root volumes had DeleteOnTermination enabled; termination permission dry-run passed. |
| Actual termination | Requested at 11:06:38; all four instances confirmed terminated at 11:07:14. All 98 GiB EBS, four source network interfaces and public instance IPv4 allocations were removed. London volumes, Elastic IPs and network interfaces were empty. |
| Dedicated access cleanup | At 11:09:53, unused `sg-0fdff489a36e5afee` and key pair `key-0217fe0f3eaa83e51` deleted after confirming no ENI or security-group references. Default VPC/security group retained. Operator/Hetzner SSH keys untouched. Twelve obsolete `EC2_HOST`, `EC2_USERNAME`, `EC2_PRIVATE_KEY` secrets removed from the four app GitHub environments; every other environment secret, including all `HETZNER_*`, preserved. Repository/org secrets untouched. |
| Latest current R2 recovery | At 11:12:05, downloaded the genuine 11:00 UTC hourly encrypted backup (256,010 bytes, age 716 s at download), fully decrypted and restored into a new isolated PostgreSQL database. Ten completed migrations, one session, three menus and application ORM reads passed; 2,282 bookings / 243 gift cards reflect this backup's state. Restore/read/cleanup took 5.02 s; the isolated database was removed. Production database and recovery identity stayed in their existing locations. |
| Post-retirement resource scan | At 11:13:02, all 17 enabled regions had zero non-terminated EC2 instances, EBS volumes and Elastic IPs. Previous owned snapshot/private-AMI inventory was empty. This is resource evidence, not a claim that the whole AWS invoice is zero. |
| Post-retirement production | At 11:13:12, all 50 public checks passed again. Four loopbacks and application database read healthy; latest successful backup age 792 s, disk 20%, available RAM 2,803 MiB, swap unused and OOM kills zero. |
| Independent production health workflow | Fresh main [Production Health run 37198313768](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37198313768), started at 11:18:56 and completed successfully at 11:19:14 against `aa5e0e4`, confirmed public HTTPS and privileged host/database/backup checks after retirement. |
| Repository cleanup candidate | Four app workflows remove EC2 actions/secrets and default to Hetzner while rejecting the retired target. Manual/public health checks run against production. Existing 21 workflow contracts passed after proving the retired-target regressions fail on old workflows; actionlint and diff checks passed. The candidate is not yet merged into main. |

EC2/EBS/public instance IPv4 resources are retired. Cost Explorer/invoice
settlement must be checked after AWS usage reporting catches up; no billing
follow-up automation was requested. The retained source S3 bucket and separate
CDK/test storage can still incur charges and were not deleted. The enabled-region
EC2 scan does not establish absence of all non-EC2 services.

There are no source hosts to restart for reverse recovery. Reprovision replacement
infrastructure from encrypted off-server configuration, carry current Hetzner
DB/files from the sole writer and review DNS before any reverse cutover. Preserve
both the current hourly R2 backup and the encrypted migration recovery material.

## Remaining AWS service retirement — 2026-10-05

The user explicitly requested verifying and shutting down **all** remaining AWS
services after migration to Hetzner/R2. This superseded the earlier retention of
S3 and exclusion of CDK/test infrastructure. Operations were restricted to the
verified migration account `879619422834`; Hetzner/R2 and off-AWS encrypted
database/runtime recovery material were preserved.

| Verification / operation | Accepted evidence (UTC) |
| --- | --- |
| Inventory and billing | 17 enabled regions; 98 primary inventory operations per region, repeated after cleanup. Recent service/region billing corroborated EC2/VPC history plus S3, ECR and CloudWatch leftovers. Global CloudFront, Route 53 zones/domains/health checks and Global Accelerator were empty. No Savings Plans, EC2/RDS/ElastiCache/Redshift reservations, Marketplace purchase agreements or Shield Advanced subscription. |
| Source object proof | 10:16:09: all six retained S3 PDFs / 2,288,372 bytes matched the live R2-backed PDF route byte for byte, with matching SHA-256, lengths and PDF content types. Active public menu URLs already used `assets.lepetitsaintthomas.com`. |
| S3 and ECR retirement | `lpst-menus` and `cdk-hnb659fds-assets-879619422834-eu-west-1` deleted, including all seven object versions across both buckets; no delete markers or incomplete uploads remained. `polybot` (five images) and the CDK ECR repository deleted. CDK's retained S3 bucket was explicitly deleted after its stack completed; deleting the stack alone would have left storage behind. Global bucket and regional repository lists confirmed empty. |
| Stacks and access | `PolybotStack` deleted before `CDKToolkit` so its execution role remained available. Both stacks completed deletion, including their IAM/SSM resources. Retired S3 runtime key first disabled, then user/key/policy deleted. Old LPST EC2 role/profile, `lpst-server` SSM configuration and remaining Ireland EC2 key pair removed. IAM users, custom policies and instance profiles confirmed empty. Root/MFA access retained. |
| Monitoring/discovery | Four LPST CloudWatch alarms and SNS `LPST-Alerts` deleted. Three Resource Explorer indexes/views deleted; service-linked role deletion `SUCCEEDED`. AWS forbids deletion of default Storage Lens configuration, so it was disabled and verified `IsEnabled=false`. |
| Final regional scans | Primary sweep completed 10:22:34; supplementary 289 snapshot/database/network/access checks completed 10:23:48. No billable workloads found: compute, databases, disks/snapshots/AMIs, registries, storage, paid network services, application endpoints, logs/alarms and custom schedules/rules were empty. Supplementary DocumentDB/Neptune, cache/Redshift snapshots, FSx backups, private CAs and network appliances were also empty. |
| Scan exceptions | Primary sweep: 1,601 successful calls, 65 exceptions. Security Hub/Macie were explicitly not enabled; other unavailable regional endpoints were recorded as unavailable. Six Bedrock custom-model lists returned unknown-operation errors; four were retried through AWS MCP with the same result despite catalog availability. These calls do **not** establish empty custom-model inventories. Provisioned Bedrock capacity lists succeeded and were empty across all 17 regions; recent billing showed no Bedrock usage. Supplementary sweep: 288 successful calls, one unavailable Osaka MemoryDB endpoint. |
| Production continuity | 10:25:32: after S3 deletion, all four public application URLs returned 200 at the Hetzner IPv4 and all six R2 PDFs retained their verified hashes. Final global scan confirmed empty S3, CloudFront, Route 53 zones, alarms/SNS, IAM users and Resource Explorer indexes. |

Remaining objects are account defaults: default VPC security groups/event buses,
two AWS-managed KMS keys, Support/Trusted Advisor service roles and billing anomaly
monitoring. The AWS account remains open. No remaining billable workload was found;
the scan exceptions above bound that statement. Pre-retirement usage and audit
API calls can still appear on the invoice after
[Cost Explorer refreshes](https://docs.aws.amazon.com/cost-management/latest/userguide/ce-what-is.html).
Reverse recovery now also requires provisioning replacement S3 storage; the
source bucket no longer exists. Recover current files from R2 and current data
from Hetzner with the retained encrypted off-AWS recovery material.

Coolify is a separate proposed addition. Its read-only preflight and
[written design](../superpowers/specs/2026-10-04-coolify-on-lpst-design.md) are
prepared; no Coolify container, host SSH authorization or DNS record has been
created. Design approval precedes its implementation plan and installation.
