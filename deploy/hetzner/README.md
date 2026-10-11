# Shared Hetzner runtime

These files prepare the target; production activation is Task 10. The migration [design](../../docs/superpowers/specs/2026-10-02-aws-to-hetzner-r2-migration-design.md) and [plan](../../docs/superpowers/plans/2026-10-02-aws-to-hetzner-r2-migration.md) define provisioning/rehearsal and the later backup/cutover gates.

## Host files and routing

| Path | Purpose |
| --- | --- |
| `/opt/lpst/compose.yaml` | Original five services plus optional Mercurial in Compose project `lpst` |
| `/opt/lpst/Caddyfile`, `/etc/caddy/Caddyfile` | Shared routing source and host Caddy configuration |
| `/opt/lpst/image-refs.env` | Four original Docker Hub digests, optionally a fifth `MERCURIAL_IMAGE`; parsed as data |
| `/opt/lpst/env/{backend,postgres,restaurant,admin,housing}.env` | Private runtime environment files (mode 0600) |
| `/opt/lpst/env/mercurial.env` | Optional private literal Mercurial runtime settings (mode 0600), installed from Pulumi secret stdin |
| `/opt/lpst/scripts/` | Installed rollout, health, backup and isolated restore commands |
| `/opt/lpst/env/backup.env` | Separate private EU R2 credentials and public age recipient, owned by `deploy`, mode 0600 |
| `/opt/lpst/data/postgres` | Persistent PostgreSQL data, outside configuration/history |
| `/opt/lpst/deploy.lock` | One lock for deployments, configuration, backups and isolated restores |
| `/opt/lpst/state/last-backup-success` | Atomic Unix UTC upload-completion timestamp, mode 0600 |
| `/opt/lpst/state/backup.*`, `/opt/lpst/state/restore.*` | Private transient ciphertext and diagnostics; removed on handled exit |
| `/opt/lpst/state/deploy.*` | Temporary, unique image transactions; removed on exit |
| `/opt/lpst/staging/config.*` | Unique configuration uploads |
| `/var/lib/lpst/config-history/config.*` | Root-private snapshots of installed/previous configuration |
| `/usr/local/sbin/lpst-apply-config` | Trusted root-owned configuration installer, installed in Task 9 |

| Public URL | Loopback destination | Container port | Memory limit |
| --- | --- | --- | --- |
| `https://lepetitsaintthomas.com` | `127.0.0.1:3000` | 80 | 768 MiB |
| `https://admin.lepetitsaintthomas.com` | `127.0.0.1:3001` | 80 | 512 MiB |
| `https://leclosdupetitsaintthomas.com` | `127.0.0.1:3002` | 3000, user `node` | 768 MiB |
| `https://api.lepetitsaintthomas.com` | `127.0.0.1:4000` | 4000 | 512 MiB |
| `https://mercurial.lepetitsaintthomas.com` | `127.0.0.1:3003` | 3000, user `node` | 2 GiB, pending measured PDF workload qualification |
| PostgreSQL | No host port | 5432 | 768 MiB |

`https://assets.lepetitsaintthomas.com` reaches Hetzner through OVH DNS. Caddy forwards only GET/HEAD/OPTIONS `/menus/*` to the backend's read-only PDF route, which streams from private EU R2 with separate CORS and no sessions. It strips Cookie/Authorization/Set-Cookie; other paths and writes cannot reach the backend on this host. During rollback the normal backend stays stopped/NOLOGIN; the runbook's section 8a starts `node dist/assets-server.js` from the reviewed backend image as a separate loopback-only process. It serves PDFs without initializing database sessions, OAuth, SMTP or migrations; application paths remain 503. Rehearse that command before cutover and retain R2/asset routing while URLs need it. R2 has no public custom domain or `r2.dev` access. Caddy retains canonical and legacy domain redirects and website security headers, and supplies proxy headers for backend secure sessions. The restaurant image keeps its `/admin` redirects with path/query intact. Public TLS/auth and database reads are verified during rehearsal/cutover; loopback HTTP health alone does not establish them.

All services restart unless stopped and rotate three 10 MB JSON logs. PostgreSQL stays on `15.3-alpine` for the initial restore; Task 9 checks the source and records the resolved digest. Backend receives its env file both through `env_file` and a read-only mount at `/repo/apps/backend/.env.production` for its migration command. Keep its session/Google credentials and canonical URLs. Frontend public API URLs must be set during image builds, rather than through runtime env files.

## Configuration installation

Task 9's operator installs the reviewed `scripts/apply-config.sh` independently as `/usr/local/sbin/lpst-apply-config` (`root:root`, 0755) and permits `deploy` to sudo only that entrypoint. Keep sudo environment reset enabled; do not grant `SETENV` or preserve `LPST_*`, shell startup variables or arbitrary commands. The helper never updates its privileged copy from staging and never executes staged scripts. Its `LPST_ROOT`, `LPST_CADDY_CONFIG` and `LPST_CONFIG_HISTORY` overrides allow the offline tests to stay within temporary directories; normal sudo uses host defaults.

Transfer filled environment files privately before installation. Copy `compose.yaml`, `Caddyfile`, the five rollout/config/health/backup/restore shell scripts and `scripts/check-mercurial-env.py` into a fresh directory created with `mktemp -d /opt/lpst/staging/config.XXXXXXXX`. On the **first** installation only, include `image-refs.env` containing all four real build digests. Subsequent config uploads must omit it; app rollouts own live image references. Four original refs remain valid without Mercurial; five refs require those same four plus a real `lepetitsaintthomas/mercurial@sha256:…` digest. Missing original refs, unknown keys, tags and duplicate refs fail installation.

```bash
sudo /usr/local/sbin/lpst-apply-config /opt/lpst/staging/config.UNIQUE_ID
```

The helper takes the shared lock, snapshots staging privately without following symlinks, restricts allowed files, checks shell syntax and runs Compose `config --quiet`. It adapts/validates Caddy as the unprivileged `caddy` user, passing the private snapshot over stdin and keeping validation state in a temporary home directory. Only the inline `security_headers` snippet may be imported; external imports, environment substitutions, file/network log writers and explicit storage are rejected before provisioning. Use default console logging and daemon TLS storage. Changes needing those features require an explicit installer policy update.

The helper then atomically installs each file. It retains previous files and restores them if installation or Caddy reload fails. Failed copying never renames a partial temporary file over installed configuration, and failed recovery is reported for operator attention. It reloads Caddy only when its configuration changed. It neither copies secrets nor starts/recreates containers. Compose changes needing recreation are applied through explicit service rollouts.

For the initial restore, the operator starts only PostgreSQL using the installed Compose file and refs, and leaves the backend stopped until data verification:

```bash
docker compose -p lpst -f /opt/lpst/compose.yaml \
  --env-file /opt/lpst/image-refs.env up -d --no-deps postgres
```

Do not run this bootstrap step as part of an ordinary configuration update. Keep configuration history for recovery; manage its retention separately from database data.

## Service deployment

```bash
/opt/lpst/scripts/deploy-service.sh admin \
  lepetitsaintthomas/web-admin@sha256:REPLACE_WITH_64_LOWERCASE_HEX_CHARACTERS
/opt/lpst/scripts/check-service.sh admin
```

Only `backend`, `restaurant`, `admin`, `housing`, `mercurial` and their exact Docker Hub repositories are accepted. A rollout holds `flock` while reading refs, validating, pulling, committing state, starting just that service and checking health. Image state is replaced atomically and inherited image variables cannot override it. Service startup uses [`up -d --no-deps`](https://docs.docker.com/reference/cli/docker/compose/up/) and retains unrelated services, PostgreSQL, volumes and previous images.

A failed pull leaves state untouched. Failed startup/health or a handled termination restores previous refs and attempts the previous image; the deployment still exits nonzero. Failed recovery reports operator attention. Image rollback cannot undo database migrations. After pulling the candidate and before changing image refs, a backend rollout requires a new completed encrypted R2 backup, using its inherited lock descriptor. Any dump/encryption/upload failure aborts before startup, even when the existing marker is recent. Website rollouts do not back up the database. Keep migrations compatible with the previous image. SIGKILL/power loss cannot run shell traps; retained config/images and the later recovery runbook cover that case.

Health checks use backend `/health` and each original website `/`, accepting 2xx/3xx. Mercurial requires exact 200 from `/api/auth/ok` and exact 401 from an anonymous `/api/mercurial/inventories` request. Checks discard response bodies and never follow redirects. The timeout is 120 seconds maximum; `LPST_HEALTH_TIMEOUT_SECONDS=1..120` can shorten diagnostics.

## Optional Mercurial runtime

Mercurial uses the existing shared host, lock and digest transaction, with its existing Neon database and app-managed Google/Better Auth. It has no local database or application data volume. Its `mercurial` Compose profile and optional raw env file leave the original services usable before configuration. The absent-image fallback is a nonrunnable sentinel; the rollout script accepts only a real immutable Mercurial digest. Compose must support `env_file.required` and `env_file.format: raw` (2.30 or newer). The raw environment uses literal `KEY=value` lines, without shell quotes or interpolation; see [the example](env/mercurial.env.example).

`check-mercurial-env.py` validates Neon PostgreSQL with required TLS, the canonical HTTPS Mercurial origin, a Better Auth secret of at least 32 characters, the existing private R2 account/bucket credentials and an optional complete Clef HTTPS/key pair. It also qualifies exact invoice providers (`opencode-go`, the absent default; `deepseek`; `openai`) and reasoning efforts (absent defaults to `max`; Go accepts only `max`, direct DeepSeek accepts `low`/`high`/`max`, direct Luna accepts `none`/`low`/`medium`/`high`/`xhigh`/`max`). Direct OpenAI uses `gpt-6-luna` Responses and ignores `OPENCODE_GO_MODEL`. Explicit `MERCURIAL_SCREENING_PROVIDER=openai-decisions` selects Decisions independently; absence retains optional Clef, and selecting Decisions rejects either Clef setting. Either OpenAI selection requires its own `OPENAI_API_KEY` with 32–4096 characters from `A-Z`, `a-z`, `0-9`, `_` or `-`, without fallback to other provider keys. `OPENAI_API_REGION` accepts exact `global` or `eu`, defaulting to `global` when absent; empty or invalid values fail when OpenAI is selected. The validator emits field names only.

An initial Mercurial rollout requires at least 2 GiB plus 256 MiB of available host memory; later rollouts require 256 MiB available. These checks are capacity preconditions, not PDF workload qualification. Measure peak PDF/import RSS, CPU, OOM and the original applications' health before accepting the 2 GiB limit for production.

`infra/src/mercurial-runtime.ts` reads optional `mercurialRuntime: { enabled, sshHostKey, reconcileGeneration }`, `mercurialRuntimeSshPrivateKey` and the complete `mercurialRuntimeEnv` secret. The host key must be console-verified. The protected retained remote command stages an exact artifact-name/digest set over secret stdin, calls the trusted root installer and keeps stdout/stderr private. It does not start Mercurial or install a scheduler. `reconcileGeneration` explicitly requests another update; the pinned Command provider's replacement triggers are ignored so protected reconciliations remain updates.

Before enabling runtime reconciliation, update `/usr/local/sbin/lpst-apply-config` through an independent trusted root SSH session pinned to the console-verified host key. Transfer the reviewed `scripts/apply-config.sh` from the exact qualified checkout to a root-owned private directory, compare its SHA-256 with the locally reviewed digest, run `bash -n`, then atomically install root:root mode 0755 while holding `/opt/lpst/deploy.lock`. This is a separate operator action; deploy-user configuration staging must never replace the privileged helper. The runtime installer compares the installed helper's SHA-256 with its reviewed artifact before touching environment/configuration and fails if they differ. The reviewed helper supports root-only `--lock-held`, validating inherited FD 9's device/inode before a reentrant flock.

`scripts/install-mercurial-runtime.sh` requires trusted root execution, root-owned protected artifacts and a root-owned mode-0600 secret input. It atomically installs `mercurial.env`, calls the existing privileged config helper under the same lock, and restores the previous environment if configuration installation fails. Reconciliation preserves all live image refs, backup units, privileged entrypoints and PostgreSQL data. It keeps environment data out of configuration history. An unchanged environment/configuration can be reconciled again safely. Container recreation remains an explicit digest rollout.

The first failed Mercurial startup/health check restores the original four refs and removes only its failed container with `compose rm -s -f mercurial`; it never runs the fallback image or recreates an original service. After a successful first rollout, later failure restores the previous Mercurial digest alongside the four original refs. Neither path runs Compose `down`. Host/public health checks include Mercurial only after its digest exists, so an unconfigured optional application does not fail the original production checks.

Mercurial's Neon schema is an independent operator gate. The canonical-schema release retains the eight historical migrations and appends a ninth guarded cleanup migration. Stop Mercurial writers, keep deployment/mailbox workflows drained, attest the completed historical checksums and apply committed migrations from the frozen qualified checkout with the protected Neon `DATABASE_URL` under the shared lock before the matching digest rollout. Twenty application tables remain; older images cannot serve the renamed tables. Recovery requires a canonical-schema-compatible image and matching environment. Startup auth health alone cannot detect an incompatible fallback; require authenticated inventory/documents/mailbox reads and stop only Mercurial if they fail. The standalone runtime image contains no Prisma development CLI. Local `backup-db.sh` covers only the shared LPST PostgreSQL database and must not be used as a Neon backup or migration gate; rolling back a Mercurial image cannot reverse Neon schema changes.

The persistent Next server continues bounded `after()` import work after sending a response. Interrupted work resumes through the existing durable import receipts/checkpoints; shutdown or rollback cannot establish import completion. Compose, the ordinary runtime resource and the deployment workflow do not enable mailbox synchronization; the separate Pulumi scheduler below owns it. No legacy Gmail drain is enabled. Clef remains optional private screening; it does not replace the financial extraction provider or admit business data.

Automatic mailbox synchronization uses `systemd/lpst-mercurial-mailboxes.{service,timer}` on this host, independently of GitHub Actions billing. The committed timer retains its persistent 03:00 UTC firing, starts catch-up five minutes after boot and resumes five minutes after the same service deactivates, including after an idle, deferred or failed batch. Enabling it after the boot interval already elapsed can start work immediately. Systemd never starts another instance while that oneshot service is active. This keeps one scheduler and lets durable catch-up resume without a separate queue or state file.

The service runs as `deploy` under the shared deployment lock, waiting at most 120 seconds. Its 1,800-second startup limit covers at most three sequential requests, each bounded by curl's 510-second deadline and a 530-second subprocess limit. The automatic cron batch has a 480-second budget; collection and message fetching reserve the full import admission window plus setup and the next operation's deadline. Manual/UI mailbox requests keep their existing shorter budgets and can leave durable imports for the timer. `scripts/sync-mercurial-mailboxes.py` reads the literal private runtime's `GMAIL_CRON_SECRET`, supplies it to curl through stdin and deletes each private response. Redirects, transport/authentication errors, malformed or inconsistent continuation counts, and any reported failure fail the service without private output. Collection failures still drain previously durable PDF tasks before the response reports failure.

Immediate continuation requires outstanding `continued`/`deferred` work and a positive count-only `progressed` receipt (new durable Gmail messages, handled messages and import work). No progress ends the invocation; leases, backoff and provider suspension remain effective until later scheduling or explicit repair. The three-call limit also ends a progressing run. Journal messages distinguish quiescence from waiting/continued work. An older app receipt without `progressed` completes at most one batch and waits for the timer, so scheduler/image rollout order cannot create an immediate loop. The 2026-10-06 activation record describes the prior daily version; deploy the qualified matching image and reconcile the reviewed scheduler artifacts before claiming these new limits are active.

`infra/src/mercurial-mailbox-schedule.ts` owns the timer through the protected retained `lpst-mercurial-mailbox-schedule` Pulumi Command, using the existing runtime's console-verified root SSH connection and depending on its installation. Configure `mercurialMailboxSchedule: { enabled: true, reconcileGeneration: REVIEWED_GENERATION }` only after cutover/provider qualification and owner authorization. Absent configuration creates no scheduler; explicit `enabled:false` retains the resource/artifacts and stops its timer/service under the shared lock. Keep the configuration object when suspending it. Change the generation to request reconciliation after an operational override; protected updates use command bytes and ignore the pinned Command provider's replacement triggers.

The command stages its exact four-file artifact set beneath `/var/lib/lpst`, requiring every ancestor to be a root-owned directory without group/other write permission or symlinks. This prevents a deploy-owned parent from replacing verified installer bytes before root execution. It verifies the artifact names and SHA-256 before invoking `scripts/install-mercurial-mailboxes.sh` as trusted root. That installer validates protected inputs and systemd units, atomically installs root-owned mode-0644 script/units under the shared lock, reloads systemd and reconciles the timer. It never reads/copies the cron credential or changes app images, environments, backups or monitoring. Staged deploy-user configuration and the ordinary runtime installer cannot install these privileged units. Review a saved refreshed plan and apply it with refresh; require only the intended scheduler create/update and no replacements/deletions or unrelated changes. If a full preview proposes unrelated reconciliations, exclude those exact resources from a new saved preview and apply with identical exclusions. A not-yet-created scheduler URN cannot be an exact refresh target. Run the real service once and require `Result=success` / `ExecMainStatus=0` before recording activation:

```bash
systemctl start lpst-mercurial-mailboxes.service
systemctl show lpst-mercurial-mailboxes.service -p Result -p ExecMainStatus
systemctl list-timers lpst-mercurial-mailboxes.timer
```

Use exactly one scheduler. Keep the separate [GitHub mailbox workflow](../../.github/workflows/mercurial-mailboxes.yml) disabled and `MERCURIAL_CRON_ENABLED=false` while the host timer is enabled. To switch back after restoring Actions capacity, first reconcile Pulumi with `mercurialMailboxSchedule.enabled=false`, verify its service is drained, provision the matching `MERCURIAL_CRON_SECRET` in the `mercurial` environment, then enable the workflow and repository guard. During controlled provider tests, suspend the timer and drain its service; emergency `systemctl disable --now` must be reflected in the Pulumi enable switch before later reconciliation. Gmail callbacks, manual sync, uploads and retries can also start work. This scheduling changes no parsing/business admission rules.

### Codex subscription daily imports

Select `mercurialMailboxSchedule.runner: codex`; absence retains the HTTP scheduler above. Retain `enabled:false` until migration, committed image digest, original-source accuracy, compatible recovery, installed-service and authorized UI gates pass. The owner approved daily data with price holds on 2026-10-11: the first release requires accurate reusable observations and visible holds for uncertain prices; a usable inventory price is deferred. Preserve failed first measurements and all admission guards. Encrypted `mercurialCodex: { reconcileGeneration, bindings }` installs protected retained `lpst-mercurial-codex-runtime` before the existing scheduler. Exactly the two selected accounts share one existing owner/establishment. Never create memberships through an operator import or put Gmail bindings/credentials in arguments or logs.

The isolated `lpst-codex-trial` account preserves its actual passwd home and `.codex/auth.json` under `/var/lib/lpst-codex-trial` (home 0700, auth 0600). Root-owned code/configuration, fixed Compose snapshot, stable bridge and import lock live under `/opt/lpst-codex`; deploy-owned `/opt/lpst` ancestors cannot protect privileged code. The account has no Docker/deploy membership. The same-digest worker mounts only the bridge and receives R2/Neon configuration without reading subscription authentication. Official CLI 0.160.0 and helper archives have committed SHA-256 pins. All inference uses `gpt-6.1-sol` / `max`; retained paid-provider settings and protected Clef resources remain recovery inputs.

The Codex timer fires only at 03:00 UTC with `Persistent=true`; it has no boot/five-minute repeat trigger. Its fixed root launcher holds `/opt/lpst-codex/control/import.lock`, never the deploy lock, and permits at most 50 downloads, six attempts and 7,200 seconds. Systemd's 7,500-second startup and 240-second stop limits include lock wait and cancellation. Image/env/runner changes take the deploy lock, stop/drain daily work, then acquire the stable import lock before mutation. Node cancellation aborts inference, releases fenced leases and preserves original PDFs/partial acknowledgments for resumption. An active persistent catch-up can leave `NextElapseUSecRealtime` empty; verify the loaded calendar and actual invocation separately, and require a completed root receipt/journal before claiming service success.

The launcher records only completion time and exit code in readable `/opt/lpst-codex/status`. Existing host checks report failed/suspended jobs or success older than 25 hours only while scheduling is enabled. Exit 3 needs checking the server subscription login and selected Gmail connections, then explicit profile-verified owner `resume`. Rebinding increments source revisions and preserves checkpoints/originals. Disable the retained timer before repair and attest zero active leases before qualification or rollback.

The explicit owner `retry-source` command repairs only failed unsupported attachment metadata after fresh selected-profile and unchanged binding checks, with no active lease. It retains each prior failure in bounded append-only `codex_message.recoveryHistory`; counters, windows, accepted receipts and business data remain intact. Gmail attachment IDs have a separate 4096-character transport bound. The [production runbook](../../docs/operations/mercurial-production.md#codex-subscription-worker-qualification) defines eligibility and the matching additive migration/image release; retain the failed first service evidence.

Root reconciliation stages verified artifacts beneath protected `/var/lib/lpst`. Upgrade privileged `/usr/local/sbin/lpst-deploy-service` and `/usr/local/sbin/lpst-apply-config` separately from the qualified commit before runtime reconciliation; staged configuration must not replace them. Review a saved refreshed Pulumi plan and apply with identical exclusions for unrelated reconciliations. Keep GitHub scheduling disabled and its guard false. Run the actual installed oneshot with its timer disabled, match ordinary R2/Neon receipts and authorized UI readback, then enable one timer and verify its next calendar event/non-overlap.

Rollback requires a qualified feature-compatible image/environment with Codex paused; retain originals and all eleven applied migration files unchanged. Use the current compatible image and full genuine migration ledger in the qualified recovery pair; an older image cannot establish recovery. Private provider captures remain in the account's receipts directory. Retain first qualification failures and source/reference manifests off-server, then remove routine captures older than seven days only while the runner is idle. R2 originals and business records are not capture cleanup targets.

## Encrypted database backups and isolated recovery

`backup-db.sh` reads `/opt/lpst/env/backup.env` as literal data, not shell code. Use [the example](env/backup.env.example), with the EU endpoint, region `auto`, private `lpst-db-backups` bucket, its own bucket-scoped credentials and one public age recipient. The private identity stays in off-server recovery storage and is supplied only for restoration. Menu credentials, ambient AWS profiles/session tokens and EC2 roles cannot redirect a backup. The bucket's 30-day expiration is defined in `infra/src/cloudflare.ts`; this command never deletes retained backups. Docker exec uses an empty private CLI configuration within the backup transaction, so the timer can keep `ProtectHome=true` without reading registry credentials.

```bash
/opt/lpst/scripts/backup-db.sh
```

The whole configured PostgreSQL database is dumped in [custom format](https://www.postgresql.org/docs/15/app-pgdump.html), including all schemas, session data, migration history, sequences and large objects. Plaintext passes directly from `pg_dump` into [age](https://github.com/FiloSottile/age). Only ciphertext is staged in a private temporary directory; the complete pipeline must succeed before [upload](https://docs.aws.amazon.com/cli/latest/reference/s3/cp.html). Objects use unique UTC `postgres/YYYY-MM-DD/YYYYMMDDTHHMMSSZ-ID.dump.age` keys. After successful upload the marker is atomically replaced with completion seconds since the Unix epoch. Dump, encryption, upload or handled interruption leaves its previous value intact. Reserve disk for one encrypted dump. SIGKILL/power loss can leave ciphertext/private diagnostics in `state/backup.*`; inspect and remove those after confirming no operation holds the lock. Stage failures produce generic errors, without printing credentials or row contents.

Task 9's operator installs the reviewed `systemd/lpst-db-backup.{service,timer}` as root-owned units under `/etc/systemd/system`, then reloads systemd. Enable the timer only after the target database is restored, backup credentials are installed and a first backup/recovery succeeds. It runs on every UTC hour with persistent catch-up after downtime. The service runs as `deploy`, has Docker access, uses private temporary files and a 15-minute timeout, and fails visibly in the journal. Staged configuration cannot install privileged units; unit changes use the trusted operator path. Task 7 adds external missing/stale-marker checks.

Recovery requires a new isolated database name of at most 63 lowercase ASCII letters/digits/underscores, starting with a letter or underscore. Download a trusted encrypted archive privately and temporarily supply an identity owned by the caller with mode 0600 or 0400:

```bash
AGE_BACKUP_IDENTITY_FILE=/secure/temporary-recovery-identity \
  /opt/lpst/scripts/restore-db.sh /secure/downloaded.dump.age recovery_check
```

The command takes the shared lock, reads the configured live database from the PostgreSQL container, refuses that name and maintenance databases, and creates a new target from `template0`. It refuses an existing target. Decryption streams into [`pg_restore --exit-on-error --single-transaction`](https://www.postgresql.org/docs/15/app-pgrestore.html), without a database-creation or cleaning option. Failure removes only the database created by this invocation; success retains it for schema/count/application checks. Remove that isolated database and temporary identity after verification. Neither this recovery check nor an image rollback replaces the live database; stopped-target migration and write-preserving rollback are the later operator runbook's procedures. Logical database dumps do not include cluster roles or host configuration; preserve those recovery materials encrypted off-server too.

## Offline checks

```bash
pnpm nx run infra:test:deploy
```

This runs real Bash/flock transactions with Docker/curl/systemctl fakes in temporary directories. Caddy ordinary failures use fakes; validation security regressions use the real Caddy binary and service UID. The runner builds a tool-only fixture image from Node `24.14.1-bookworm-slim` and Caddy `2.11.4`, adding PostgreSQL 15, age and systemd verification tools, with a read-only workspace mount and no container networking during tests. A root Linux runner with `/usr/bin/caddy` and the `caddy` service user, age, PostgreSQL 15 (`initdb` on `PATH`, `postgres` user) and `systemd-analyze` can use the native runner. It verifies units against a disposable filesystem and runs both `*.test.mjs` suites. The recovery fixture starts a private PostgreSQL server on a Unix socket, generates a temporary age identity, checks real schema/table/session/migration/sequence recovery, and rejects a corrupt archive. Only Docker transport and off-server upload are faked; fixture data and identities are deleted afterward. Fixtures never touch live host configuration. The same tests are included in `infra:test`; Nx inputs include `deploy/hetzner/**`.

Also run `bash -n` for each script, Compose `config` with populated disposable env/image inputs, and [`caddy validate`](https://caddyserver.com/docs/command-line#caddy-validate) against the shared Caddyfile. Real application image/runtime checks belong to Tasks 7/9. Never print a populated production Compose configuration or env file.

## Migration and single-writer recovery

The [operator runbook](../../docs/operations/hetzner-migration.md) and [sanitized execution log](../../docs/operations/hetzner-migration-execution.md) define prepare/rehearsal, stopped-target restore, writer freeze, DNS activation and rollback after new writes. `scripts/verify-database.sql` emits read-only actual counts and coverage; `scripts/rewrite-menu-urls.sql` accepts quoted psql `old_base` and `new_base` values and changes only their literal matching prefix in one transaction. Transfer SQL separately and run it via `compose exec -T postgres psql -X -v ... -f -`; the config installer's allowed payload does not include it. The Linux runner automatically includes `scripts/rewrite-menu-urls.test.mjs`, using real PostgreSQL 15 to check exact/idempotent rewriting, private aggregate reports and reverse restore with retained post-switch bookings/sessions. Repository checks authorize no operational phase. `restore-db.sh` remains isolated-only; live stopped-target restoration uses the runbook's distinct operator procedure.

## Tests

Run `pnpm nx run infra:test:deploy` for the Vitest suites beside the shell scripts and Caddy configuration, including real PostgreSQL migration checks and systemd validation. The runner in `test-support/test-deploy.sh` uses an isolated Linux container when privileged tools are unavailable locally. It mounts source read-only and seeds an anonymous dependency volume from the shared fixture image; host-native dependencies are never used. Workflow contracts live beside their YAML in `.github/workflows/deployment.test.mjs` and run separately with `pnpm --filter @lpst/infra test:workflows`.
