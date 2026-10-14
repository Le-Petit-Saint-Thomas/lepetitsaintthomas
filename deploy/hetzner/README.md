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

## Docker image retention

Successful app rollouts run image cleanup while holding `/opt/lpst/deploy.lock`. Each app keeps its current digest and its previous deployed image, recorded by the local `<repository>:lpst-rollback` tag. The private `/opt/lpst/state/image-retention-<service>.env` record binds `CURRENT_IMAGE` and `ROLLBACK_IMAGE` to the healthy deployment before updating the tag. A retry repairs the tag from that record, and reapplying the same digest preserves the recorded previous image. If saved refs belong to a candidate interrupted before its health check, the next different-digest deployment retains the last recorded healthy image as its rollback. Cleanup touches only the deployed app's exact repository and also retains every image referenced by a running or stopped container; it never prunes volumes, PostgreSQL or other repositories.

A failed candidate changes no retention record or rollback tag and triggers no cleanup. A cleanup failure fails the deployment command for operator attention but leaves the healthy candidate running. Missing or mismatched records defer same-digest cleanup: a legacy install or interruption between committing refs and recording retention cannot prove which unused image was last healthy. Wait for the next successful image change or bootstrap the record's two literal fields from reviewed current/previous repository digests under the shared lock, with mode 0600 and the runtime directory's owner; the next cleanup repairs the tag. Do not infer a rollback from image creation times. A first installation with no previous image records an empty `ROLLBACK_IMAGE` and keeps only its current image, plus any container references.

Root-run rollouts preserve the runtime directory's owner and mode 0600 on `image-refs.env`, including rollback, so the `deploy` backup timer can still read it.

## Optional Mercurial runtime

Mercurial uses the existing shared host, lock and digest transaction, with its existing Neon database and app-managed Google/Better Auth. It has no local database or application data volume. Its `mercurial` Compose profile and optional raw env file leave the original services usable before configuration. The absent-image fallback is a nonrunnable sentinel; the rollout script accepts only a real immutable Mercurial digest. Compose must support `env_file.required` and `env_file.format: raw` (2.30 or newer). The raw environment uses literal `KEY=value` lines, without shell quotes or interpolation; see [the example](env/mercurial.env.example).

`check-mercurial-env.py` validates Neon PostgreSQL with required TLS, the canonical HTTPS Mercurial origin, a Better Auth secret of at least 32 characters and the private R2 account/bucket credentials. The validator emits field names only. Inference always uses the installed Codex subscription runtime; API provider and screening credentials are no longer consumed.

An initial Mercurial rollout requires at least 2 GiB plus 256 MiB of available host memory; later rollouts require 256 MiB available. These checks are capacity preconditions, not PDF workload qualification. Measure peak PDF/import RSS, CPU, OOM and the original applications' health before accepting the 2 GiB limit for production.

`infra/src/mercurial-runtime.ts` reads optional `mercurialRuntime: { enabled, sshHostKey, reconcileGeneration }`, `mercurialRuntimeSshPrivateKey` and the complete `mercurialRuntimeEnv` secret. The host key must be console-verified. The protected retained remote command stages an exact artifact-name/digest set over secret stdin, calls the trusted root installer and keeps stdout/stderr private. It does not start Mercurial or install a scheduler. `reconcileGeneration` explicitly requests another update; the pinned Command provider's replacement triggers are ignored so protected reconciliations remain updates.

Before enabling runtime reconciliation, update `/usr/local/sbin/lpst-apply-config` through an independent trusted root SSH session pinned to the console-verified host key. Transfer the reviewed `scripts/apply-config.sh` from the exact qualified checkout to a root-owned private directory, compare its SHA-256 with the locally reviewed digest, run `bash -n`, then atomically install root:root mode 0755 while holding `/opt/lpst/deploy.lock`. This is a separate operator action; deploy-user configuration staging must never replace the privileged helper. The runtime installer compares the installed helper's SHA-256 with its reviewed artifact before touching environment/configuration and fails if they differ. The reviewed helper supports root-only `--lock-held`, validating inherited FD 9's device/inode before a reentrant flock.

`scripts/install-mercurial-runtime.sh` requires trusted root execution, root-owned protected artifacts and a root-owned mode-0600 secret input. It atomically installs `mercurial.env`, calls the existing privileged config helper under the same lock, and restores the previous environment if configuration installation fails. Reconciliation preserves all live image refs, backup units, privileged entrypoints and PostgreSQL data. It keeps environment data out of configuration history. An unchanged environment/configuration can be reconciled again safely. Container recreation remains an explicit digest rollout.

The first failed Mercurial startup/health check restores the original four refs and removes only its failed container with `compose rm -s -f mercurial`; it never runs the fallback image or recreates an original service. After a successful first rollout, later failure restores the previous Mercurial digest alongside the four original refs. Neither path runs Compose `down`. Host/public health checks include Mercurial only after its digest exists, so an unconfigured optional application does not fail the original production checks.

Mercurial's Neon schema is an independent operator gate. The canonical-schema release retains the eight historical migrations and appends a ninth guarded cleanup migration. Stop Mercurial writers, keep deployment/mailbox workflows drained, attest the completed historical checksums and apply committed migrations from the frozen qualified checkout with the protected Neon `DATABASE_URL` under the shared lock before the matching digest rollout. Twenty application tables remain; older images cannot serve the renamed tables. Recovery requires a canonical-schema-compatible image and matching environment. Startup auth health alone cannot detect an incompatible fallback; require authenticated inventory/documents/mailbox reads and stop only Mercurial if they fail. The standalone runtime image contains no Prisma development CLI. Local `backup-db.sh` covers only the shared LPST PostgreSQL database and must not be used as a Neon backup or migration gate; rolling back a Mercurial image cannot reverse Neon schema changes.

HTTP uploads and retries persist durable receipts for the daily Codex worker. The protected retained `lpst-mercurial-mailbox-schedule` Pulumi Command owns `systemd/lpst-mercurial-mailboxes.{service,timer}` and requires the installed Codex runtime. Its persistent calendar fires at 03:00 UTC, with no boot or inactivity triggers. The GitHub HTTP mailbox workflow and HTTP scheduler script are retired.

Use `mercurialMailboxSchedule: { runner: codex, enabled: false, reconcileGeneration: REVIEWED_GENERATION }` to suspend the timer while retaining its resource. The installer stages its exact three-file bundle under root-owned `/var/lib/lpst`, verifies names/hashes, stops the service under the deployment lock, drains the separate import lock and checks the idle verifier before installing the canonical units. Root-owned launcher, bridge and credentials remain under `/opt/lpst-codex`; app configuration cannot replace them. Enable only the qualified runtime and keep one automatic scheduler. This reconciliation changes no business admission rules.

### Codex subscription daily imports

Use `mercurialMailboxSchedule.runner: codex`; absence defaults to Codex and HTTP is rejected. Retain `enabled:false` until migration, committed image digest, original-source accuracy, compatible recovery, installed-service and authorized UI gates pass. The owner approved daily data with price holds on 2026-10-11: the first release requires accurate reusable observations and visible holds for uncertain prices; a usable inventory price is deferred. Preserve failed first measurements and all admission guards. Encrypted `mercurialCodex: { reconcileGeneration, bindings }` installs protected retained `lpst-mercurial-codex-runtime` before the existing scheduler. Exactly the two selected accounts share one existing owner/establishment. Never create memberships through an operator import or put Gmail bindings/credentials in arguments or logs.

The isolated `lpst-codex-trial` account preserves its actual passwd home and `.codex/auth.json` under `/var/lib/lpst-codex-trial` (home 0700, auth 0600). Root-owned code/configuration, fixed Compose snapshot, stable bridge and import lock live under `/opt/lpst-codex`; deploy-owned `/opt/lpst` ancestors cannot protect privileged code. The account has no Docker/deploy membership. The same-digest worker mounts only the bridge and receives R2/Neon configuration without reading subscription authentication. Official CLI 0.160.0 and helper archives have committed SHA-256 pins. All inference uses `gpt-6.1-sol` / `max`. Recovery uses a compatible Codex runner/image/configuration pair; paid API providers and screening services are retired.

The Codex timer fires only at 03:00 UTC with `Persistent=true`; it has no boot/five-minute repeat trigger. Its fixed root launcher holds `/opt/lpst-codex/control/import.lock`, never the deploy lock, and permits at most 50 downloads, six attempts and 7,200 seconds. Systemd's 7,500-second startup and 240-second stop limits include lock wait and cancellation. Image/env/runner changes take the deploy lock, stop/drain daily work, then acquire the stable import lock before mutation. Node cancellation aborts inference, releases fenced leases and preserves original PDFs/partial acknowledgments for resumption. An active persistent catch-up can leave `NextElapseUSecRealtime` empty; verify the loaded calendar and actual invocation separately, and require a completed root receipt/journal before claiming service success.

The launcher records only completion time and exit code in readable `/opt/lpst-codex/status`. Existing host checks report failed/suspended jobs or success older than 25 hours only while scheduling is enabled. Exit 3 needs checking the server subscription login and selected Gmail connections, then explicit profile-verified owner `resume`. Rebinding increments source revisions and preserves checkpoints/originals. Disable the retained timer before repair and attest zero active leases before qualification or rollback.

The explicit owner `retry-source` command handles guarded metadata and selected-original recovery. Gmail attachment IDs have a separate 4096-character transport bound. The [production runbook](../../docs/operations/mercurial-production.md#codex-subscription-worker-qualification) defines eligibility, retained receipts and the matching additive migration/image release; retain the failed first service evidence.

Root reconciliation stages verified artifacts beneath protected `/var/lib/lpst`. Upgrade privileged `/usr/local/sbin/lpst-deploy-service` and `/usr/local/sbin/lpst-apply-config` separately from the qualified commit before runtime reconciliation; staged configuration must not replace them. Review a saved refreshed Pulumi plan and apply with identical exclusions for unrelated reconciliations. The retired GitHub mailbox workflow must remain absent. Run the actual installed oneshot with its timer disabled, match ordinary R2/Neon receipts and authorized UI readback, then enable one timer and verify its next calendar event/non-overlap.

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
